USE Sql1031595_2;
CREATE TABLE IF NOT EXISTS msr_invites (
 staff_id CHAR(17) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 email_hash BINARY(32) NOT NULL UNIQUE,
 guest_oid CHAR(36) UNIQUE,
 status ENUM('pending','invited','synced','retry','review') NOT NULL,
 invited_at DATETIME NULL,
 retry_at DATETIME NULL,
 updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX due(status,retry_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
