<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
try {
    require dirname(__DIR__) . '/bootstrap.php';
    $db = \Artel36\Database::connect(\Artel36\Config::load());
    $sql = file_get_contents(dirname(__DIR__) . '/database/schema.sql');
    $db->exec($sql);
    // schema.sql is for fresh installs; detect foundation installations needing migration.
    $columns = $db->query('SHOW COLUMNS FROM notification_outbox')->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('lease_token', $columns, true)) {
        $db->exec(file_get_contents(dirname(__DIR__) . '/database/migrations/001_outbox_leases.sql'));
    }
    echo "Schema ready\n";
} catch (Throwable $e) {
    fwrite(STDERR, "MIGRATION_FAILED\n");
    exit(1);
}
