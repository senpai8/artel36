-- Artel36 MySQL 8+/MariaDB; production credentials belong outside the repository.
-- Creation/migration executed manually/securely by backend agent.
CREATE TABLE IF NOT EXISTS leads (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  phone VARCHAR(24) NOT NULL,
  product_slug VARCHAR(64) NULL,
  message TEXT NULL,
  consent_version VARCHAR(20) NOT NULL,
  consent_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_leads_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_outbox (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id CHAR(36) NOT NULL,
  channel VARCHAR(16) NOT NULL,
  state VARCHAR(16) NOT NULL DEFAULT 'pending',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_error_code VARCHAR(40) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  sent_at DATETIME(6) NULL,
  lease_token CHAR(32) NULL,
  lease_until DATETIME(6) NULL,
  UNIQUE KEY uq_outbox_lead_channel (lead_id, channel),
  INDEX idx_outbox_ready (state, next_attempt_at),
  INDEX idx_outbox_lease (state, lease_until),
  CONSTRAINT fk_outbox_lead FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Key: HMAC SHA256 of IP + coarse time window using server-only secret.
-- Treat even pseudonymous abuse keys as potentially personal data.
CREATE TABLE IF NOT EXISTS lead_rate_limits (
  bucket_hash CHAR(64) NOT NULL PRIMARY KEY,
  hits SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME(6) NOT NULL,
  INDEX idx_rate_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

