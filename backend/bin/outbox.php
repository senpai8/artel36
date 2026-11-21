<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
try {
    require dirname(__DIR__) . '/bootstrap.php';
    $config = \Artel36\Config::load();
    $worker = new \Artel36\Worker(new \Artel36\Outbox(\Artel36\Database::connect($config), $config), new \Artel36\ProductionNotifier($config));
    $result = $worker->run($config->integer('OUTBOX_BATCH', 20, 1, 100));
    echo json_encode(['time' => gmdate('c'), 'status' => 'completed'] + $result) . PHP_EOL;
    exit(($result['deferred_or_failed'] + $result['exhausted'] + $result['lease_lost']) > 0 ? 2 : 0);
} catch (Throwable $e) {
    fwrite(STDERR, '{"code":"WORKER_UNAVAILABLE"}' . PHP_EOL);
    exit(1);
}
