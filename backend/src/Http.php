<?php
declare(strict_types=1);

namespace Artel36;

final class Http
{
    public static function run(): void
    {
        ini_set('display_errors', '0');
        $requestId = Security::uuid();
        $start = microtime(true);
        // Never buffer an unbounded attacker body, regardless of Content-Length.
        $body = file_get_contents('php://input', false, null, 0, 8193);
        try {
            $configStart = hrtime(true);
            $config = Config::load();
            Metrics::record('config', $configStart);
            [$status, $data, $extra] = (new Application($config))->handle($_SERVER, $body === false ? '' : $body);
        } catch (\Throwable $e) {
            [$status, $data, $extra] = [503, ['code' => 'SERVICE_UNAVAILABLE'], []];
        }
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: no-referrer');
        header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
        header('X-Request-ID: ' . $requestId);
        foreach ($extra as $name => $value) {
            header($name . ': ' . $value);
        }
        // A full/unwritable log must not turn a committed lead into an HTTP failure.
        @error_log(json_encode(['request_id' => $requestId, 'status' => $status, 'time' => gmdate('c'), 'duration_ms' => (int) ((microtime(true) - $start) * 1000)]));
        $encodeStart = hrtime(true);
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        Metrics::record('response_encode', $encodeStart);
    }
}
