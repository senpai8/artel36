<?php
declare(strict_types=1);

namespace Artel36;

final class Security
{
    public static function originOf(string $url): ?string
    {
        if (preg_match('/[\x00-\x20\\\\]/', $url)) {
            return null;
        }
        $p = parse_url($url);
        if (!is_array($p) || isset($p['user']) || isset($p['pass'])
            || !isset($p['scheme'], $p['host']) || !in_array(strtolower($p['scheme']), ['http', 'https'], true)) {
            return null;
        }
        $scheme = strtolower($p['scheme']);
        $port = $p['port'] ?? ($scheme === 'https' ? 443 : 80);
        return $scheme . '://' . strtolower($p['host'])
            . (($scheme === 'https' && $port === 443) || ($scheme === 'http' && $port === 80) ? '' : ':' . $port);
    }

    public static function transportAllowed(Config $config, array $server): bool
    {
        $https = in_array(strtolower((string) ($server['HTTPS'] ?? '')), ['on', '1'], true);
        if ($https) {
            return str_starts_with($config->origin(), 'https://');
        }
        $host = parse_url($config->origin(), PHP_URL_HOST);
        return $config->local() && in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)
            && in_array($server['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
    }

    public static function sameOrigin(Config $config, array $server): bool
    {
        if (isset($server['HTTP_SEC_FETCH_SITE']) && !in_array($server['HTTP_SEC_FETCH_SITE'], ['same-origin', 'none'], true)) {
            return false;
        }
        if (isset($server['HTTP_ORIGIN'])) {
            // Origin is a serialized origin, never a URL with path or userinfo.
            return $server['HTTP_ORIGIN'] === $config->origin();
        }
        return isset($server['HTTP_REFERER']) && self::originOf($server['HTTP_REFERER']) === $config->origin();
    }

    public static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        $hex = bin2hex($bytes);
        return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-' . substr($hex, 12, 4)
            . '-' . substr($hex, 16, 4) . '-' . substr($hex, 20);
    }
}
