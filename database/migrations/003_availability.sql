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
 INDEX staff_consent (staff_id, email_hash, decision, expires_at),
 INDEX decision_queue (processed_at, decision, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
