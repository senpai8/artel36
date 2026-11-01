<?php
declare(strict_types=1);

namespace Artel36;

use PDO;

final class RateLimiter
{
    public function __construct(private PDO $db, private Config $config)
    {
    }

    public function consume(string $ip): array
    {
        $secret = $this->config->get('RATE_LIMIT_SECRET');
        if (strlen($secret) < 32 || str_starts_with($secret, 'CHANGE_ME')) {
            throw new \RuntimeException('CONFIG_INVALID');
        }
        $limit = $this->config->integer('RATE_LIMIT_MAX', 5, 1, 1000);
        $window = $this->config->integer('RATE_LIMIT_WINDOW', 600, 1, 86400);
        $now = time();
        $end = (intdiv($now, $window) + 1) * $window;
        $packed = @inet_pton($ip);
        if ($packed === false) {
            throw new \RuntimeException('REMOTE_ADDRESS_INVALID');
        }
        // No raw IP is persisted, nor are untrusted proxy headers used.
        $hash = hash_hmac('sha256', bin2hex($packed) . ':' . intdiv($now, $window), $secret);
        $rateStart = hrtime(true);
        $this->db->beginTransaction();
        try {
            $query = $this->db->prepare('INSERT INTO lead_rate_limits (bucket_hash, hits, expires_at) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE hits = LEAST(hits + 1, ?)');
            $query->execute([$hash, gmdate('Y-m-d H:i:s', $end), $limit + 1]);
            $query = $this->db->prepare('SELECT hits FROM lead_rate_limits WHERE bucket_hash = ? FOR UPDATE');
            $query->execute([$hash]);
            $allowed = (int) $query->fetchColumn() <= $limit;
            $this->db->commit();
            Metrics::record('rate_sql_commit', $rateStart);
            return [$allowed, $end - $now];
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }
}
