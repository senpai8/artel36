<?php
declare(strict_types=1);

// Test-only subprocess; never deployed under public/.
require __DIR__ . '/harness.php';

use Artel36\{Application, Config, Database, Notifier, Outbox, Worker};

try {
    $config = Config::load();
    if ($config->get('APP_ENV') !== 'test' || !str_starts_with($config->get('DB_NAME'), 'artel36_test_')) {
        exit(1);
    }
    if (($argv[1] ?? '') === 'intake') {
        $status = (new Application($config))->handle(testServer(['HTTP_ORIGIN' => $config->get('APP_ORIGIN')]), json_encode(sample()))[0];
        echo $status;
        exit(0);
    }
    $db = Database::connect($config);
    $notifier = new class($db) implements Notifier {
        public function __construct(private PDO $db)
        {
        }
        public function send(string $channel, array $lead): void
        {
            usleep(20000);
            $q = $this->db->prepare('INSERT INTO test_deliveries (lead_id, channel) VALUES (?, ?)');
            $q->execute([$lead['id'], $channel]);
        }
    };
    $result = (new Worker(new Outbox($db, $config), $notifier))->run(100);
    echo json_encode($result);
} catch (Throwable $e) {
    exit(1);
}
