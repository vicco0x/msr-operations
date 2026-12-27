BEGIN;
CREATE TABLE IF NOT EXISTS staff_invitations (
  staff_id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'retry', 'invited', 'review')),
  guest_oid uuid,
  retry_at timestamptz,
  invited_at timestamptz,
  CHECK ((status = 'invited') = (guest_oid IS NOT NULL AND invited_at IS NOT NULL))
);

ALTER TABLE staff_invitations ADD COLUMN IF NOT EXISTS synced_at timestamptz;
CREATE INDEX IF NOT EXISTS staff_invitations_retry_at
  ON staff_invitations (retry_at)
  WHERE status IN ('retry', 'invited') AND synced_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS staff_invitations_guest_oid
  ON staff_invitations (guest_oid) WHERE guest_oid IS NOT NULL;
REVOKE ALL ON TABLE staff_invitations FROM PUBLIC;
COMMIT;
