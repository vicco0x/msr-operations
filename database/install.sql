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
-- Upgrade 002 for existing MSR installations. No data migration is required.
USE Sql1031595_2;
CREATE TABLE IF NOT EXISTS msr_invite_events (
 event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 staff_id CHAR(17) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 outcome VARCHAR(32) CHARACTER SET ascii NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX staff_history(staff_id,created_at),
 INDEX outcomes(outcome,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
USE Sql1031595_2;

CREATE TABLE IF NOT EXISTS msr_availability_requests (
 request_id CHAR(17) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 staff_id CHAR(17) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 project_id CHAR(17) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 email_hash BINARY(32) NOT NULL,
 token_hash BINARY(32) NOT NULL UNIQUE,
 starts_on DATE NOT NULL,
 ends_on DATE NOT NULL,
 expires_at DATETIME NOT NULL,
 decision ENUM('pending','available','unavailable') NOT NULL DEFAULT 'pending',
 decided_at DATETIME NULL,
 processed_at DATETIME NULL,
 UNIQUE KEY unique_assignment_request (staff_id,project_id,starts_on,ends_on,email_hash),
 INDEX staff_consent (staff_id, email_hash, decision, expires_at),
 INDEX decision_queue (processed_at, decision, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
