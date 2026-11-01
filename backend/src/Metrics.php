<?php
declare(strict_types=1);
namespace Artel36;

final class Metrics
{
    public static function record(string $stage, int $start): void
    {
        if (getenv('ARTEL_TIMINGS') === 'true' && in_array(getenv('APP_ENV'), ['local', 'test'], true)) {
            @error_log(json_encode(['metric' => $stage, 'ms' => round((hrtime(true) - $start) / 1e6, 3)]));
        }
    }
}
