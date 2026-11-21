<?php
declare(strict_types=1);

namespace Artel36;

final class Worker
{
    public function __construct(private Outbox $outbox, private Notifier $notifier)
    {
    }

    public function run(int $batch): array
    {
        if ($batch < 1 || $batch > 100) {
            throw new \InvalidArgumentException('INVALID_BATCH');
        }
        $result = ['claimed' => 0, 'sent' => 0, 'deferred_or_failed' => 0, 'exhausted' => 0, 'lease_lost' => 0];
        $this->outbox->pruneRateLimits();
        $afterId = 0;
        for ($i = 0; $i < $batch; $i++) {
            $job = $this->outbox->claim($afterId);
            if ($job === null) {
                break;
            }
            $afterId = (int) $job['id'];
            if (isset($job['exhausted'])) {
                $result['exhausted']++;
                continue;
            }
            $result['claimed']++;
            try {
                $this->notifier->send($job['channel'], $this->outbox->lead($job['lead_id']));
            } catch (\Throwable $e) {
                $code = $job['channel'] === 'email' ? 'SMTP_FAILED' : 'TELEGRAM_FAILED';
                $result[$this->outbox->fail($job, $code) ? 'deferred_or_failed' : 'lease_lost']++;
                continue;
            }
            // If acknowledgement persistence fails, leave sending; reclaim after lease expiry.
            $result[$this->outbox->complete($job) ? 'sent' : 'lease_lost']++;
        }
        return $result;
    }
}
