-- The migration and the clean installation must have the same columns and indexes.
USE Sql1031595_2;
SELECT staff_id,email_hash,guest_oid,status,invited_at,retry_at,updated_at FROM msr_invites LIMIT 0;
SELECT event_id,staff_id,outcome,created_at FROM msr_invite_events LIMIT 0;
SHOW CREATE TABLE msr_invites;
SHOW CREATE TABLE msr_invite_events;
SELECT request_id, staff_id, project_id, starts_on, ends_on, decision, expires_at
FROM msr_availability_requests LIMIT 0;
SHOW CREATE TABLE msr_availability_requests;
