<?php
declare(strict_types=1);

require __DIR__ . '/harness.php';
require __DIR__ . '/telegram-curl-double.php';
error_reporting(E_ALL);

use Artel36\{Application, Config, NotificationContent, Security, TelegramReply, Validator};

$suite = new Suite();
$validator = new Validator();
$suite->test('valid request and all eight product slugs', function () use ($validator): void {
    $products = json_decode(file_get_contents(dirname(__DIR__, 2) . '/contracts/products.json'), true);
    check(count($products) === 8);
    foreach ($products as $product) {
        check($validator->errors(sample(['product_slug' => $product['slug']])) === []);
    }
    check($validator->errors(sample(['product_slug' => null])) === []);
    $minimal = sample();
    unset($minimal->product_slug, $minimal->message, $minimal->website);
    check($validator->errors($minimal) === []);
});

foreach ([
    'name short' => ['name', 'Я'],
    'name long Unicode' => ['name', str_repeat('Ж', 81)],
    'name blank' => ['name', '  '],
    'name array' => ['name', []],
    'phone letters' => ['phone', 'invalid'],
    'phone too few digits' => ['phone', '++(123)'],
    'phone too many digits' => ['phone', '1234567890123456'],
    'phone newline' => ['phone', "1234567\n"],
    'phone too long' => ['phone', str_repeat(' ', 25) . '1234567'],
    'consent false' => ['consent', false],
    'consent number' => ['consent', 1],
    'consent string' => ['consent', 'true'],
    'consent null' => ['consent', null],
    'old consent version' => ['consent_version', 'v0'],
    'unknown slug' => ['product_slug', 'fake-slug'],
    'slug object' => ['product_slug', new stdClass()],
    'message over limit' => ['message', str_repeat('Я', 1001)],
    'message null' => ['message', null],
    'message NUL' => ['message', "a\0b"],
    'honeypot filled' => ['website', 'bot'],
    'honeypot not string' => ['website', false],
] as $label => [$key, $value]) {
    $suite->test($label, static function () use ($validator, $key, $value): void {
        check(isset($validator->errors(sample([$key => $value]))[$key]));
    });
}

$suite->test('Unicode boundaries use codepoints not bytes', static function () use ($validator): void {
    check($validator->errors(sample(['name' => str_repeat('😀', 80), 'message' => str_repeat('Ж', 1000)])) === []);
});
$suite->test('unknown fields and missing fields sanitized', static function () use ($validator): void {
    $input = sample(['untrusted_private_field' => 'secret']);
    unset($input->phone);
    $errors = $validator->errors($input);
    check($errors['_request'] === 'unknown_fields' && $errors['phone'] === 'required');
    check(!str_contains(json_encode($errors), 'private'));
});
$suite->test('random UUID v4 uniqueness', static function (): void {
    $ids = [];
    for ($i = 0; $i < 1000; $i++) {
        $id = Security::uuid();
        check(preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/', $id) === 1);
        $ids[] = $id;
    }
    check(count(array_unique($ids)) === 1000);
});

$config = new Config(['APP_ENV' => 'local', 'APP_ORIGIN' => 'http://localhost:8080']);
$suite->test('Origin required or exact Referer fallback', static function () use ($config): void {
    check(Security::sameOrigin($config, testServer()));
    foreach (['null', 'http://localhost:8080.evil.test', 'http://localhost:8080/path', 'http://other.test', ''] as $origin) {
        check(!Security::sameOrigin($config, testServer(['HTTP_ORIGIN' => $origin])));
    }
    $server = testServer();
    unset($server['HTTP_ORIGIN']);
    check(!Security::sameOrigin($config, $server));
    $server['HTTP_REFERER'] = 'http://localhost:8080/form?test=1';
    check(Security::sameOrigin($config, $server));
    $server['HTTP_ORIGIN'] = 'null';
    check(!Security::sameOrigin($config, $server));
    check(!Security::sameOrigin($config, testServer(['HTTP_SEC_FETCH_SITE' => 'cross-site'])));
});
$suite->test('TLS enforced, no spoofed proxy headers, local HTTP loopback only', static function () use ($config): void {
    check(Security::transportAllowed($config, testServer()));
    check(!Security::transportAllowed($config, testServer(['REMOTE_ADDR' => '192.0.2.1'])));
    $prod = new Config(['APP_ENV' => 'production', 'APP_ORIGIN' => 'https://example.test']);
    check(!Security::transportAllowed($prod, testServer(['HTTP_X_FORWARDED_PROTO' => 'https'])));
    check(Security::transportAllowed($prod, testServer(['HTTPS' => 'on'])));
    $badLocal = new Config(['APP_ENV' => 'local', 'APP_ORIGIN' => 'http://example.test']);
    check(!Security::transportAllowed($badLocal, testServer()));
});
$suite->test('public intake gate fails closed', static function () use ($config): void {
    check(!$config->intakeEnabled());
    check(!(new Config(['APP_ENV' => 'production', 'LEADS_ENABLED' => 'true']))->intakeEnabled());
    check((new Config(['APP_ENV' => 'production', 'LEADS_ENABLED' => 'true', 'OPERATOR_READY' => 'true', 'RU_STORAGE_CONFIRMED' => 'true']))->intakeEnabled());
    check((new Application($config))->handle(testServer(), '{}')[0] === 503);
});
$suite->test('private env file loads safely and process env takes precedence', static function (): void {
    $file = tempnam(sys_get_temp_dir(), 'artel-config-');
    $priorPath = getenv('ARTEL_ENV_FILE');
    $priorOrigin = getenv('APP_ORIGIN');
    try {
        copy(dirname(__DIR__) . '/.env.example', $file);
        putenv('ARTEL_ENV_FILE=' . $file);
        putenv('APP_ORIGIN=https://override.example.test');
        $loaded = Config::load();
        check($loaded->origin() === 'https://override.example.test');
        check(!$loaded->enabled('LEADS_ENABLED'));
        check($loaded->integer('OUTBOX_MAX_ATTEMPTS', 1, 1, 20) === 8);
        check($loaded->get('SMTP_PASSWORD') === '');
    } finally {
        putenv($priorPath === false ? 'ARTEL_ENV_FILE' : 'ARTEL_ENV_FILE=' . $priorPath);
        putenv($priorOrigin === false ? 'APP_ORIGIN' : 'APP_ORIGIN=' . $priorOrigin);
        unlink($file);
    }
});
$suite->test('health independent of DB and method restrictions', static function () use ($config): void {
    $app = new Application($config);
    check($app->handle(testServer(['REQUEST_URI' => '/api/v1/health', 'REQUEST_METHOD' => 'GET']), '') === [200, ['status' => 'ok'], []]);
    check($app->handle(testServer(['REQUEST_METHOD' => 'GET']), '')[0] === 405);
    check($app->handle(testServer(['REQUEST_METHOD' => 'OPTIONS']), '')[0] === 405);
    check($app->handle(testServer(['REQUEST_URI' => '/other']), '')[0] === 404);
});
$suite->test('email escapes HTML; Telegram payload has only event UUID UTC', static function (): void {
    $lead = (array) sample(['name' => '<script>alert(1)</script>', 'message' => '<img src="https://example.test/tracker">']);
    $lead += ['id' => Security::uuid(), 'created_at' => '2026-10-28 12:00:00.123456', 'consent_at' => '2026-10-28 12:00:00.123456'];
    $content = NotificationContent::email($lead);
    check(!str_contains($content['html'], '<script>') && !str_contains($content['html'], '<img'));
    check(str_contains($content['html'], '&lt;script&gt;'));
    check(str_contains($content['text'], $lead['phone']));
    check(NotificationContent::telegram($lead) === $lead['id'] . ' 2026-10-28T12:00:00.123456Z');
});
foreach ([
    'accepted' => [200, '{"ok":true}', true],
    'unauthorized' => [401, '{"ok":true}', false],
    'forbidden' => [403, '{"ok":true}', false],
    'rate limited' => [429, '{"ok":true}', false],
    'negative acknowledgement' => [200, '{"ok":false}', false],
    'invalid JSON' => [200, '{', false],
    'network/TLS failure' => [0, false, false],
] as $label => [$status, $body, $accepted]) {
    $suite->test('Telegram response: ' . $label, static function () use ($status, $body, $accepted): void {
        TelegramReply::$status = $status;
        TelegramReply::$body = $body;
        TelegramReply::$calls = 0;
        $error = null;
        try {
            TelegramReply::notifier()->send('telegram', ['id' => Security::uuid(), 'created_at' => '2026-11-24 00:00:00']);
        } catch (RuntimeException $e) {
            $error = $e->getMessage();
        }
        check($error === ($accepted ? null : 'TELEGRAM_FAILED'));
        check(TelegramReply::$calls === 1 && TelegramReply::$handle->get() === null);
    });
}

$suite->test('telegram-chat prints chat ID after successful getUpdates', static function (): void {
    $process = proc_open([PHP_BINARY, '-d', 'error_reporting=-1', '-d', 'disable_functions=curl_exec,curl_getinfo',
        '-d', 'auto_prepend_file=' . __DIR__ . '/get-updates-double.php', dirname(__DIR__) . '/bin/telegram-chat.php'],
        [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null,
        array_merge(getenv(), ['ARTEL_ENV_FILE' => __DIR__ . '/unused-test-env', 'TELEGRAM_BOT_TOKEN' => '1:fixture']));
    $output = stream_get_contents($pipes[1]);
    $errors = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    check(proc_close($process) === 0 && $output === '-42' . PHP_EOL && $errors === '');
});
$suite->finish();
