-- Existing foundation DB only. New DB: import ../schema.sql instead.
-- Run once with a migration account; stop workers during this migration.
ALTER TABLE notification_outbox
  ADD COLUMN lease_token CHAR(32) NULL,
  ADD COLUMN lease_until DATETIME(6) NULL,
  ADD INDEX idx_outbox_lease (state, lease_until);

-- Old workers had no leases; never strand pre-migration sending jobs.
-- Workers must remain stopped until this update completes; delivery may repeat.
UPDATE notification_outbox
SET state = 'pending', next_attempt_at = UTC_TIMESTAMP(6)
WHERE state = 'sending';
