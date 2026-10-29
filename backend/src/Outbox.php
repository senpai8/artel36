<?php
declare(strict_types=1);

namespace Artel36;

use PDO;

final class Outbox
{
    private int $maxAttempts;
    private int $lease;
    private int $backoff;

    public function __construct(private PDO $db, Config $config)
    {
        $this->maxAttempts = $config->integer('OUTBOX_MAX_ATTEMPTS', 8, 1, 20);
        $this->lease = $config->integer('OUTBOX_LEASE_SECONDS', 900, 900, 3600);
        $this->backoff = $config->integer('OUTBOX_BACKOFF_SECONDS', 60, 1, 3600);
    }

    /** Claim one job with a short row lock; never hold the transaction during I/O. */
    public function claim(int $afterId = 0): ?array
    {
        $this->db->beginTransaction();
        try {
            $query = $this->db->prepare("SELECT * FROM notification_outbox WHERE id > ? AND (
                (state = 'pending' AND next_attempt_at <= UTC_TIMESTAMP(6)) OR
                (state = 'sending' AND lease_until <= UTC_TIMESTAMP(6))
                ) ORDER BY id LIMIT 1 FOR UPDATE");
            $query->execute([$afterId]);
            $row = $query->fetch();
            if (!$row) {
                $this->db->commit();
                return null;
            }
            if ((int) $row['attempts'] >= $this->maxAttempts) {
                $q = $this->db->prepare("UPDATE notification_outbox SET state = 'failed', last_error_code = 'RETRIES_EXHAUSTED', lease_token = NULL, lease_until = NULL WHERE id = ?");
                $q->execute([$row['id']]);
                $this->db->commit();
                return ['exhausted' => true, 'id' => $row['id']];
            }
            $token = bin2hex(random_bytes(16));
            $q = $this->db->prepare("UPDATE notification_outbox SET state = 'sending', attempts = attempts + 1,
                lease_token = ?, lease_until = TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP(6)) WHERE id = ?");
            $q->execute([$token, $this->lease, $row['id']]);
            $this->db->commit();
            $row['lease_token'] = $token;
            $row['attempts'] = (int) $row['attempts'] + 1;
            return $row;
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function complete(array $job): bool
    {
        $q = $this->db->prepare("UPDATE notification_outbox SET state = 'sent', sent_at = UTC_TIMESTAMP(6),
            last_error_code = NULL, lease_token = NULL, lease_until = NULL
            WHERE id = ? AND state = 'sending' AND lease_token = ?");
        $q->execute([$job['id'], $job['lease_token']]);
        return $q->rowCount() === 1;
    }

    public function fail(array $job, string $code): bool
    {
        // Fixed vocabulary only: never persist exception messages/provider responses.
        if (!in_array($code, ['SMTP_FAILED', 'TELEGRAM_FAILED', 'CONFIG_INVALID', 'DELIVERY_FAILED'], true)) {
            $code = 'DELIVERY_FAILED';
        }
        $delay = min(86400, $this->backoff * (2 ** min(16, (int) $job['attempts'] - 1))) + random_int(0, 30);
        $state = (int) $job['attempts'] >= $this->maxAttempts ? 'failed' : 'pending';
        $q = $this->db->prepare("UPDATE notification_outbox SET state = ?, last_error_code = ?,
            next_attempt_at = TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP(6)), lease_token = NULL, lease_until = NULL
            WHERE id = ? AND state = 'sending' AND lease_token = ?");
        $q->execute([$state, $code, $delay, $job['id'], $job['lease_token']]);
        return $q->rowCount() === 1;
    }

    public function lead(string $id): array
    {
        $q = $this->db->prepare('SELECT * FROM leads WHERE id = ?');
        $q->execute([$id]);
        $row = $q->fetch();
        if (!$row) {
            throw new \RuntimeException('DELIVERY_FAILED');
        }
        return $row;
    }

    public function pruneRateLimits(): void
    {
        $this->db->exec('DELETE FROM lead_rate_limits WHERE expires_at < UTC_TIMESTAMP(6) LIMIT 500');
    }
}
