<?php
declare(strict_types=1);

namespace Artel36;

use PDO;

final class LeadRepository
{
    public function __construct(private PDO $db)
    {
    }

    public function save(\stdClass $data): string
    {
        $id = Security::uuid();
        $this->db->beginTransaction();
        try {
            $insert = $this->db->prepare('INSERT INTO leads (id, name, phone, product_slug, message, consent_version, consent_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))');
            $insert->execute([$id, $data->name, $data->phone, $data->product_slug ?? null, $data->message ?? null, $data->consent_version]);
            $event = $this->db->prepare('INSERT INTO notification_outbox (lead_id, channel) VALUES (?, ?)');
            foreach (['email', 'telegram'] as $channel) {
                $event->execute([$id, $channel]);
            }
            $this->db->commit();
            return $id;
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }
}
