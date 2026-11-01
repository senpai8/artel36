<?php
declare(strict_types=1);

// Warnings must never disclose request data, credentials or local paths.
ini_set('display_errors', '0');
set_error_handler(static function (int $severity): bool {
    if (!(error_reporting() & $severity)) {
        return false;
    }
    throw new ErrorException('RUNTIME_ERROR', 0, $severity);
});
$autoloadStart = hrtime(true);
require __DIR__ . '/vendor/autoload.php';
\Artel36\Metrics::record('autoload', $autoloadStart);
