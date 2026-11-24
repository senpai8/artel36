<?php
declare(strict_types=1);

require __DIR__ . '/harness.php';
require __DIR__ . '/telegram-curl-double.php';
error_reporting(E_ALL);

use Artel36\{Application, Config, Database, LeadRepository, Notifier, Outbox, ProductionNotifier, RateLimiter, TelegramReply, Worker};

$suite = new Suite();
$database = 'artel36_test_' . bin2hex(random_bytes(6));
$values = [
    'ARTEL_TIMINGS' => 'true', 'APP_ENV' => 'test', 'APP_ORIGIN' => 'http://localhost:8080', 'LEADS_ENABLED' => 'true',
    'DB_HOST' => getenv('TEST_DB_HOST') ?: '127.0.0.1',
    'DB_PORT' => getenv('TEST_DB_PORT') ?: '3307',
    'DB_USER' => getenv('TEST_DB_USER') ?: 'root',
    'DB_PASSWORD' => getenv('TEST_DB_PASSWORD') === false ? 'local_test_only' : getenv('TEST_DB_PASSWORD'),
    'DB_NAME' => 'mysql',
    'RATE_LIMIT_SECRET' => bin2hex(random_bytes(32)),
    'RATE_LIMIT_MAX' => '1000', 'RATE_LIMIT_WINDOW' => '3600',
    'OUTBOX_MAX_ATTEMPTS' => '3', 'OUTBOX_BACKOFF_SECONDS' => '3600',
];
$serverProcess = null;
$db = null;
$admin = null;
try {
    $dbStart = hrtime(true);
    $deadline = microtime(true) + 60;
    do {
        try {
            $admin = Database::connect(new Config($values));
            $admin->query('SELECT 1')->fetchColumn();
            break;
        } catch (PDOException $e) {
            if (microtime(true) >= $deadline) { throw new RuntimeException('DB_READINESS_TIMEOUT'); }
            usleep(100000);
        }
    } while (true);
    echo json_encode(['metric' => 'db_ready', 'ms' => (hrtime(true) - $dbStart) / 1e6]) . "\n";
    echo 'Database: ' . $admin->query('SELECT VERSION()')->fetchColumn() . "\n";
    // Never touch an existing DB. Identifier is generated internally, not an env input.
    $admin->exec('CREATE DATABASE `' . $database . '` CHARACTER SET utf8mb4');
    $values['DB_NAME'] = $database;
    $config = new Config($values);
    $db = Database::connect($config);
    $db->exec(file_get_contents(dirname(__DIR__) . '/database/schema.sql'));

    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    $port = (int) substr(strrchr(stream_socket_get_name($socket, false), ':'), 1);
    fclose($socket);
    $values['APP_ORIGIN'] = 'http://localhost:' . $port;
    $config = new Config($values);
    $runtime = __DIR__ . '/.runtime';
    if (!is_dir($runtime)) {
        mkdir($runtime, 0700, true);
    }
    $log = $runtime . '/' . $database . '.log';
    $startServer = static function () use (&$serverProcess, $values, $port, $log): void {
        $serverProcess = proc_open([PHP_BINARY, '-S', '127.0.0.1:' . $port, '-t', 'public', 'router.php'],
            [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, dirname(__DIR__), array_merge(getenv(), $values));
        fclose($pipes[0]);
        $started = hrtime(true);
        $deadline = microtime(true) + 60;
        do {
            if (!proc_get_status($serverProcess)['running']) { break; }
            $probe = curl_init('http://127.0.0.1:' . $port . '/api/v1/health');
            curl_setopt_array($probe, [CURLOPT_PROXY => '', CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT_MS => 500,
                CURLOPT_TIMEOUT_MS => max(1, (int) (($deadline - microtime(true)) * 1000))]);
            $reply = curl_exec($probe);
            $code = curl_getinfo($probe, CURLINFO_RESPONSE_CODE);
            $errno = curl_errno($probe);
            echo json_encode(['metric' => 'http_ready', 'ms' => round((hrtime(true) - $started) / 1e6, 3), 'status' => $code, 'curl_errno' => $errno]) . "\n";
            if ($code === 200 && json_decode((string) $reply, true) === ['status' => 'ok']) { return; }
            usleep(50000);
        } while (microtime(true) < $deadline);
        throw new RuntimeException('TEST_SERVER_UNAVAILABLE');
    };
    $stopServer = static function () use (&$serverProcess): void {
        if (is_resource($serverProcess)) {
            proc_terminate($serverProcess);
            proc_close($serverProcess);
            $serverProcess = null;
        }
    };
    $startServer();
    $http = static function (string $body, array $headers = [], string $path = '/api/v1/leads', string $method = 'POST') use ($port): array {
        $curl = curl_init('http://127.0.0.1:' . $port . $path);
        $responseHeaders = [];
        $requestHeaders = ['content-type' => 'Content-Type: application/json', 'origin' => 'Origin: http://localhost:' . $port];
        foreach ($headers as $header) {
            $requestHeaders[strtolower(explode(':', $header, 2)[0])] = $header;
        }
        curl_setopt_array($curl, [CURLOPT_PROXY => '', CURLOPT_CUSTOMREQUEST => $method, CURLOPT_POSTFIELDS => $body,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT_MS => 1000, CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => array_values($requestHeaders),
            CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$responseHeaders): int {
                $responseHeaders[] = trim($line);
                return strlen($line);
            }]);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        echo json_encode(['metric' => 'http_request', 'status' => $status, 'curl_errno' => curl_errno($curl),
            'connect_ms' => round(curl_getinfo($curl, CURLINFO_CONNECT_TIME) * 1000, 3),
            'ttfb_ms' => round(curl_getinfo($curl, CURLINFO_STARTTRANSFER_TIME) * 1000, 3),
            'total_ms' => round(curl_getinfo($curl, CURLINFO_TOTAL_TIME) * 1000, 3)]) . "\n";
        return [$status, is_string($raw) ? json_decode($raw, true) : null, $responseHeaders, $raw];
    };
    $count = static fn (string $table): int => (int) $db->query('SELECT COUNT(*) FROM ' . $table)->fetchColumn();
    $validJson = json_encode(sample(), JSON_UNESCAPED_UNICODE);

    $suite->test('HTTP health exact payload and safe headers', static function () use ($http): void {
        [$status, $body, $headers] = $http('', [], '/api/v1/health', 'GET');
        check($status === 200 && $body === ['status' => 'ok']);
        check(in_array('Cache-Control: no-store', $headers, true));
        check(in_array('X-Content-Type-Options: nosniff', $headers, true));
        check(count(array_filter($headers, static fn ($h) => str_starts_with($h, 'X-Request-ID: '))) === 1);
        check(count(array_filter($headers, static fn ($h) => str_starts_with($h, 'Access-Control-'))) === 0);
    });
    $suite->test('HTTP 201 commits lead and exactly two outbox records', static function () use ($http, $validJson, $db): void {
        [$status, $body] = $http($validJson);
        check($status === 201 && $body['status'] === 'accepted' && $body['message'] === 'Заявка сохранена');
        $q = $db->prepare('SELECT * FROM leads WHERE id = ?');
        $q->execute([$body['id']]);
        $lead = $q->fetch();
        check($lead['name'] === sample()->name && $lead['phone'] === sample()->phone);
        check($lead['consent_version'] === 'v1' && $lead['consent_at'] !== null);
        $q = $db->prepare('SELECT channel, state FROM notification_outbox WHERE lead_id = ? ORDER BY channel');
        $q->execute([$body['id']]);
        check($q->fetchAll() === [['channel' => 'email', 'state' => 'pending'], ['channel' => 'telegram', 'state' => 'pending']]);
    });
    $suite->test('body at 8KiB accepted; declared oversize rejected without write', static function () use ($http, $validJson, $values, $count): void {
        check($http(str_pad($validJson, 8192, ' '))[0] === 201);
        $before = $count('leads');
        $app = new Application(new Config($values));
        check($app->handle(testServer(['HTTP_ORIGIN' => $values['APP_ORIGIN'], 'CONTENT_LENGTH' => '8193']), $validJson)[0] === 400);
        check($count('leads') === $before);
    });
    foreach ([
        'malformed JSON' => ['{bad', [], 400],
        'invalid UTF8' => ["{\"name\":\"\xff\"}", [], 400],
        'deep JSON' => [str_repeat('[', 40) . str_repeat(']', 40), [], 400],
        'wrong content type' => [$validJson, ['Content-Type: text/plain'], 415],
        'compressed body rejected' => [$validJson, ['Content-Encoding: gzip'], 415],
        'body too large' => [str_repeat(' ', 8193), [], 400],
        'non-object JSON' => ['[]', [], 422],
        'false consent' => [json_encode(sample(['consent' => false])), [], 422],
        'string consent' => [json_encode(sample(['consent' => 'true'])), [], 422],
        'wrong consent version' => [json_encode(sample(['consent_version' => 'v2'])), [], 422],
        'fake product' => [json_encode(sample(['product_slug' => 'fake'])), [], 422],
        'unknown payment field' => [json_encode(sample(['payment' => 'ignored?'])), [], 422],
        'long message' => [json_encode(sample(['message' => str_repeat('Ж', 1001)]), JSON_UNESCAPED_UNICODE), [], 422],
        'honeypot' => [json_encode(sample(['website' => 'bot'])), [], 422],
        'forbidden Origin' => [$validJson, ['Origin: https://evil.test'], 403],
        'Origin path rejected' => [$validJson, ['Origin: http://localhost:' . $port . '/path'], 403],
        'missing Origin Referer' => [$validJson, ['Origin:'], 403],
        'cross-site Fetch metadata' => [$validJson, ['Sec-Fetch-Site: cross-site'], 403],
    ] as $label => [$raw, $headers, $expected]) {
        $suite->test('HTTP ' . $label . ' has no write', static function () use ($http, $count, $raw, $headers, $expected): void {
            $before = $count('leads');
            [$status, $body] = $http($raw, $headers);
            check($status === $expected && is_array($body));
            check($count('leads') === $before);
            check(!str_contains(json_encode($body), sample()->phone));
        });
    }
    $suite->test('Referer fallback and no-rewrite PATH_INFO route', static function () use ($http, $validJson, $port): void {
        check($http($validJson, ['Origin:', 'Referer: http://localhost:' . $port . '/form'], '/api/v1/index.php/leads')[0] === 201);
    });
    $suite->test('wrong methods and private routes inaccessible', static function () use ($http): void {
        check($http('', [], '/api/v1/leads', 'GET')[0] === 405);
        check($http('', [], '/api/v1/leads', 'OPTIONS')[0] === 405);
        foreach (['/.env', '/src/Config.php', '/database/schema.sql', '/bin/outbox.php', '/vendor/autoload.php', '/tests/unit.php'] as $path) {
            check($http('', [], $path, 'GET')[0] === 404);
        }
    });
    $suite->test('SQL injection stored as literal text; Unicode round trip', static function () use ($http, $db): void {
        $input = sample(['name' => "Тест '); DROP TABLE leads; --", 'message' => '😀 <script>alert(1)</script>']);
        [$status, $body] = $http(json_encode($input, JSON_UNESCAPED_UNICODE));
        check($status === 201);
        $q = $db->prepare('SELECT name, message FROM leads WHERE id = ?');
        $q->execute([$body['id']]);
        check($q->fetch() === ['name' => $input->name, 'message' => $input->message]);
    });
    $suite->test('failure inserting second outbox rolls back lead and first outbox', static function () use ($db, $http, $validJson, $count): void {
        $db->exec("CREATE TRIGGER test_reject_telegram BEFORE INSERT ON notification_outbox FOR EACH ROW BEGIN IF NEW.channel = 'telegram' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TEST_FAILURE'; END IF; END");
        $before = [$count('leads'), $count('notification_outbox')];
        try {
            [$status, $body] = $http($validJson);
            check($status === 503 && $body === ['code' => 'SERVICE_UNAVAILABLE']);
            check($before === [$count('leads'), $count('notification_outbox')]);
        } finally {
            $db->exec('DROP TRIGGER test_reject_telegram');
        }
    });
    $suite->test('DB unavailable never returns success; health stays minimal', static function () use ($values, $validJson, $count): void {
        $bad = new Application(new Config(array_merge($values, ['DB_PORT' => '1'])));
        $server = testServer(['HTTP_ORIGIN' => $values['APP_ORIGIN']]);
        $before = $count('leads');
        check($bad->handle($server, $validJson) === [503, ['code' => 'SERVICE_UNAVAILABLE'], []]);
        check($count('leads') === $before);
        check($bad->handle(array_merge($server, ['REQUEST_URI' => '/api/v1/health', 'REQUEST_METHOD' => 'GET']), '')[0] === 200);
    });
    $suite->test('rate limit 429 persists across PHP process restart and ignores XFF', static function () use ($db, $http, $validJson, $count, $stopServer, $startServer): void {
        $db->exec('UPDATE lead_rate_limits SET hits = 999');
        check($http($validJson)[0] === 201);
        $before = $count('leads');
        [$status, , $headers] = $http($validJson, ['X-Forwarded-For: 192.0.2.42']);
        check($status === 429 && count(array_filter($headers, static fn ($h) => str_starts_with($h, 'Retry-After: '))) === 1);
        $stopServer();
        $startServer();
        check($http($validJson, ['X-Forwarded-For: 198.51.100.77'])[0] === 429);
        check($count('leads') === $before);
        check((int) $db->query('SELECT MAX(hits) FROM lead_rate_limits')->fetchColumn() === 1001);
        $row = $db->query('SELECT bucket_hash FROM lead_rate_limits LIMIT 1')->fetchColumn();
        check(preg_match('/\A[a-f0-9]{64}\z/', $row) === 1);
        $db->exec('DELETE FROM lead_rate_limits');
    });

    $suite->test('concurrent flood admits exactly configured limit', static function () use ($values, $count): void {
        $processes = [];
        $env = array_merge(getenv(), $values, ['RATE_LIMIT_MAX' => '3']);
        $before = $count('leads');
        for ($i = 0; $i < 10; $i++) {
            $p = proc_open([PHP_BINARY, __DIR__ . '/concurrent.php', 'intake'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, dirname(__DIR__), $env);
            $processes[] = [$p, $pipes];
        }
        $statuses = [];
        foreach ($processes as [$p, $pipes]) {
            $statuses[] = trim(stream_get_contents($pipes[1]));
            stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            check(proc_close($p) === 0);
        }
        check(count(array_filter($statuses, static fn ($s) => $s === '201')) === 3);
        check(count(array_filter($statuses, static fn ($s) => $s === '429')) === 7);
        check($count('leads') === $before + 3);
    });

    // Independent fixtures for every remaining outbox scenario, even after failure.
    $suite->beforeEach = static function (string $label) use ($db): void {
        $db->exec('DELETE FROM leads'); // FK cascade, this suite's randomly named DB only.
        if (str_starts_with($label, 'SMTP and Telegram failure')
            || str_starts_with($label, 'foundation migration')) {
            (new LeadRepository($db))->save(sample());
        }
    };

    $suite->test('SMTP and Telegram failure preserve leads; backoff then successful retry', static function () use ($db, $config, $count): void {
        $before = $count('leads');
        $notifier = new class implements Notifier {
            public bool $fail = true;
            public array $channels = [];
            public function send(string $channel, array $lead): void
            {
                $this->channels[] = $channel;
                if ($this->fail) {
                    throw new RuntimeException('provider error containing secret that must not persist');
                }
            }
        };
        $worker = new Worker(new Outbox($db, $config), $notifier);
        $result = $worker->run(100);
        check($result['deferred_or_failed'] === $count('notification_outbox'));
        check(in_array('email', $notifier->channels, true) && in_array('telegram', $notifier->channels, true));
        check($count('leads') === $before);
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state = 'pending' AND attempts = 1 AND next_attempt_at > UTC_TIMESTAMP(6) AND last_error_code IN ('SMTP_FAILED', 'TELEGRAM_FAILED')")->fetchColumn() === $count('notification_outbox'));
        check($worker->run(100)['claimed'] === 0);
        $db->exec('UPDATE notification_outbox SET next_attempt_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND');
        $notifier->fail = false;
        check($worker->run(100)['sent'] === $count('notification_outbox'));
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state = 'sent' AND attempts = 2 AND sent_at IS NOT NULL AND last_error_code IS NULL")->fetchColumn() === $count('notification_outbox'));
        check($worker->run(100)['claimed'] === 0);
    });
    $suite->test('Telegram transport failure retries once and acknowledgement persists', static function () use ($db, $config): void {
        (new LeadRepository($db))->save(sample());
        $db->exec("DELETE FROM notification_outbox WHERE channel = 'email'");
        $worker = new Worker(new Outbox($db, $config), TelegramReply::notifier());
        TelegramReply::$calls = 0;
        TelegramReply::$body = false;
        TelegramReply::$status = 0;
        check($worker->run(1)['deferred_or_failed'] === 1);
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state = 'pending'
            AND attempts = 1 AND last_error_code = 'TELEGRAM_FAILED' AND next_attempt_at > UTC_TIMESTAMP(6)")->fetchColumn() === 1);
        $db->exec("UPDATE notification_outbox SET next_attempt_at = UTC_TIMESTAMP(6)");
        TelegramReply::$body = '{"ok":true}';
        TelegramReply::$status = 200;
        check($worker->run(1)['sent'] === 1);
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state = 'sent'
            AND attempts = 2 AND sent_at IS NOT NULL AND last_error_code IS NULL")->fetchColumn() === 1);
        check($worker->run(1)['claimed'] === 0 && TelegramReply::$calls === 2);
    });
    $suite->test('retry becoming due during batch is deferred to next run', static function () use ($db, $values): void {
        $config = new Config(array_merge($values, ['OUTBOX_BACKOFF_SECONDS' => '1']));
        (new LeadRepository($db))->save(sample());
        $notifier = new class($db) implements Notifier {
            public int $calls = 0;
            public function __construct(private PDO $db) {}
            public function send(string $channel, array $lead): void {
                $this->calls++;
                // Deterministic slow-machine boundary: previous failure is now due.
                $this->db->exec("UPDATE notification_outbox SET next_attempt_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND WHERE state = 'pending' AND attempts > 0");
                throw new RuntimeException('TEST_TRANSPORT_FAILURE');
            }
        };
        $worker = new Worker(new Outbox($db, $config), $notifier);
        check($worker->run(100)['claimed'] === 2);
        check($notifier->calls === 2);
        check((int) $db->query('SELECT MAX(attempts) FROM notification_outbox')->fetchColumn() === 1);
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state = 'pending'")->fetchColumn() === 2);
        $db->exec('UPDATE notification_outbox SET next_attempt_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND');
        check($worker->run(100)['claimed'] === 2);
        check($notifier->calls === 4);
    });
    $suite->test('crash lease recovery, stale owner fenced, retry ceiling terminal', static function () use ($db, $config): void {
        (new LeadRepository($db))->save(sample());
        $outbox = new Outbox($db, $config);
        $first = $outbox->claim();
        $other = $outbox->claim();
        check($first['id'] !== $other['id'] && $outbox->claim() === null);
        check($outbox->complete($other));
        $db->exec('UPDATE notification_outbox SET lease_until = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND WHERE id = ' . (int) $first['id']);
        $recovered = $outbox->claim();
        check($recovered['id'] === $first['id'] && $recovered['attempts'] === 2);
        check(!$outbox->complete($first) && !$outbox->fail($first, 'SMTP_FAILED'));
        $outbox->fail($recovered, 'untrusted provider details');
        check($db->query('SELECT last_error_code FROM notification_outbox WHERE id = ' . (int) $first['id'])->fetchColumn() === 'DELIVERY_FAILED');
        $db->exec('UPDATE notification_outbox SET next_attempt_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND');
        $last = $outbox->claim();
        check($last['attempts'] === 3);
        $db->exec('UPDATE notification_outbox SET lease_until = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND WHERE id = ' . (int) $last['id']);
        check(($outbox->claim()['exhausted'] ?? false) === true);
        check($db->query('SELECT state FROM notification_outbox WHERE id = ' . (int) $last['id'])->fetchColumn() === 'failed');
        check($outbox->claim() === null);
    });
    $suite->test('failed delivery at retry ceiling becomes terminal without another send', static function () use ($db, $config): void {
        $id = (new LeadRepository($db))->save(sample());
        $q = $db->prepare('UPDATE notification_outbox SET attempts = 2 WHERE lead_id = ?');
        $q->execute([$id]);
        $notifier = new class implements Notifier {
            public function send(string $channel, array $lead): void { throw new RuntimeException('test failure'); }
        };
        $worker = new Worker(new Outbox($db, $config), $notifier);
        check($worker->run(2)['deferred_or_failed'] === 2);
        $q = $db->prepare("SELECT COUNT(*) FROM notification_outbox WHERE lead_id = ? AND state = 'failed' AND attempts = 3");
        $q->execute([$id]);
        check((int) $q->fetchColumn() === 2 && $worker->run(2)['claimed'] === 0);
    });
    $suite->test('bounded batch, concurrent workers deliver each job once in normal operation', static function () use ($db, $values, $config): void {
        $db->exec('CREATE TABLE test_deliveries (id INT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36), channel VARCHAR(16)) ENGINE=InnoDB');
        for ($i = 0; $i < 10; $i++) {
            (new LeadRepository($db))->save(sample());
        }
        $notifier = new class($db) implements Notifier {
            public function __construct(private PDO $db) {}
            public function send(string $channel, array $lead): void {
                $q = $this->db->prepare('INSERT INTO test_deliveries (lead_id, channel) VALUES (?, ?)');
                $q->execute([$lead['id'], $channel]);
            }
        };
        check((new Worker(new Outbox($db, $config), $notifier))->run(1)['sent'] === 1);
        $workers = [];
        for ($i = 0; $i < 4; $i++) {
            $p = proc_open([PHP_BINARY, __DIR__ . '/concurrent.php', 'worker'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, dirname(__DIR__), array_merge(getenv(), $values));
            $workers[] = [$p, $pipes];
        }
        foreach ($workers as [$p, $pipes]) {
            stream_get_contents($pipes[1]);
            stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            check(proc_close($p) === 0);
        }
        check((int) $db->query('SELECT COUNT(*) FROM test_deliveries')->fetchColumn() === 20);
        check($db->query('SELECT lead_id, channel FROM test_deliveries GROUP BY lead_id, channel HAVING COUNT(*) > 1')->fetch() === false);
        check((int) $db->query("SELECT COUNT(*) FROM notification_outbox WHERE state IN ('pending', 'sending')")->fetchColumn() === 0);
    });
    $suite->test('production adapters fail closed with no credentials or refused SMTP', static function () use ($values): void {
        $lead = (array) sample() + ['id' => Artel36\Security::uuid(), 'created_at' => '2026-10-28 12:00:00', 'consent_at' => '2026-10-28 12:00:00'];
        foreach (['email', 'telegram'] as $channel) {
            $failed = false;
            try {
                (new ProductionNotifier(new Config($values)))->send($channel, $lead);
            } catch (RuntimeException $e) {
                $failed = true;
                check(in_array($e->getMessage(), ['SMTP_FAILED', 'TELEGRAM_FAILED'], true));
            }
            check($failed);
        }
        $smtp = new ProductionNotifier(new Config($values + [
            'SMTP_HOST' => '127.0.0.1', 'SMTP_PORT' => '1', 'SMTP_USER' => 'synthetic', 'SMTP_PASSWORD' => 'synthetic',
            'SMTP_FROM' => 'sender@example.test', 'NOTIFY_TO' => 'recipient@example.test', 'SMTP_RU_CONFIRMED' => 'true',
        ]));
        $failed = false;
        try { $smtp->send('email', $lead); } catch (RuntimeException $e) { $failed = $e->getMessage() === 'SMTP_FAILED'; }
        check($failed);
    });
    $suite->test('rate bucket cleanup bounded and privacy-safe application logs', static function () use ($db, $config, $log): void {
        $db->exec('UPDATE lead_rate_limits SET expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND');
        (new Outbox($db, $config))->pruneRateLimits();
        check((int) $db->query('SELECT COUNT(*) FROM lead_rate_limits')->fetchColumn() === 0);
        $logs = file_get_contents($log);
        check(!str_contains($logs, sample()->phone) && !str_contains($logs, sample()->name));
        check(!str_contains($logs, 'TEST_FAILURE') && !str_contains($logs, 'DROP TABLE'));
        check(str_contains($logs, 'request_id') && str_contains($logs, 'duration_ms'));
    });
    $suite->test('foundation migration preserves data; CLI migration is repeatable', static function () use ($db, $values, $count): void {
        $before = [$count('leads'), $count('notification_outbox')];
        $id = (int) $db->query('SELECT MIN(id) FROM notification_outbox')->fetchColumn();
        $db->exec("UPDATE notification_outbox SET state = 'sending' WHERE id = " . $id);
        $db->exec('ALTER TABLE notification_outbox DROP INDEX idx_outbox_lease, DROP COLUMN lease_token, DROP COLUMN lease_until');
        for ($i = 0; $i < 2; $i++) {
            $p = proc_open([PHP_BINARY, dirname(__DIR__) . '/bin/migrate.php'], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, dirname(__DIR__), array_merge(getenv(), $values));
            $out = stream_get_contents($pipes[1]);
            stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            check(proc_close($p) === 0 && trim($out) === 'Schema ready');
        }
        check($before === [$count('leads'), $count('notification_outbox')]);
        check($db->query('SELECT state FROM notification_outbox WHERE id = ' . $id)->fetchColumn() === 'pending');
        check(in_array('lease_until', $db->query('SHOW COLUMNS FROM notification_outbox')->fetchAll(PDO::FETCH_COLUMN), true));
    });
    foreach (file($log) as $line) {
        if (preg_match('/(\{"metric":.*\})/', $line, $match)) { echo $match[1] . "\n"; }
    }
    $stopServer();
} catch (Throwable $e) {
    $suite->test('integration environment available', static function (): void { check(false); });
    fwrite(STDERR, "Integration setup/runtime failed; check isolated MySQL and PHP extensions.\n");
} finally {
    if (is_resource($serverProcess)) {
        proc_terminate($serverProcess);
        proc_close($serverProcess);
    }
    if ($admin instanceof PDO) {
        $admin->exec('DROP DATABASE IF EXISTS `' . $database . '`');
    }
}
$suite->finish();
