<?php
declare(strict_types=1);

ini_set('display_errors', '0');
try {
    // For a flat shared-hosting webroot, point ARTEL_BACKEND_ROOT to private/backend.
    $root = getenv('ARTEL_BACKEND_ROOT') ?: dirname(__DIR__, 3);
    require $root . '/bootstrap.php';
    \Artel36\Http::run();
} catch (Throwable $e) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo '{"code":"SERVICE_UNAVAILABLE"}';
}
