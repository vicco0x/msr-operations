const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const recordIdPattern = /^rec[a-zA-Z0-9]{14}$/;

export function ledger(db) {
  return {
    async check() {
      await db.query('SELECT staff_id,email,status,guest_oid,retry_at,invited_at,synced_at FROM staff_invitations LIMIT 0');
      const result = await db.query(
        "SELECT has_table_privilege('staff_invitations','INSERT') AND has_table_privilege('staff_invitations','UPDATE') AS allowed");
      if (result.rows[0]?.allowed !== true) throw new Error('Invitation role grants missing');
    },
    async reserve(id, email) {
      const insert = await db.query(
        "INSERT INTO staff_invitations (staff_id,email,status) VALUES ($1,$2,'pending') ON CONFLICT DO NOTHING RETURNING staff_id",
        [id, email]);
      if (insert.rows.length) return { status: 'reserved' };
      const retry = await db.query(
        "UPDATE staff_invitations SET status='pending', retry_at=NULL WHERE staff_id=$1 AND email=$2 AND status='retry' AND retry_at<=CURRENT_TIMESTAMP RETURNING staff_id",
        [id, email]);
      if (retry.rows.length) return { status: 'reserved' };
      const { rows } = await db.query(
        'SELECT staff_id,email,status,guest_oid,invited_at FROM staff_invitations WHERE staff_id=$1 OR email=$2',
        [id, email]);
      const row = rows[0];
      return row?.staff_id === id && row.email === email ? row : { status: 'conflict' };
    },
    async update(id, status, guest = null, retrySeconds = null) {
      const result = await db.query(
        `UPDATE staff_invitations SET status=$2, guest_oid=$3,
         retry_at=CASE WHEN $2='invited' THEN CURRENT_TIMESTAMP + INTERVAL '1 hour'
           WHEN $4::integer IS NULL THEN NULL ELSE CURRENT_TIMESTAMP + $4 * INTERVAL '1 second' END,
         invited_at=CASE WHEN $2='invited' THEN CURRENT_TIMESTAMP ELSE NULL END
         WHERE staff_id=$1 AND status='pending' RETURNING guest_oid, invited_at`,
        [id, status, guest, retrySeconds]);
      if (result.rows.length !== 1) throw new Error('Invalid invitation state');
      return result.rows[0];
    },
    async due(limit) {
      const { rows } = await db.query(
        `SELECT staff_id FROM staff_invitations
          WHERE status IN ('retry','invited') AND synced_at IS NULL AND retry_at<=CURRENT_TIMESTAMP
          ORDER BY retry_at, staff_id LIMIT $1`, [limit]);
      return rows.map(row => row.staff_id);
    },
    async synced(id, guest) {
      await db.query(
        "UPDATE staff_invitations SET synced_at=CURRENT_TIMESTAMP,retry_at=NULL WHERE staff_id=$1 AND guest_oid=$2 AND status='invited' AND synced_at IS NULL",
        [id, guest]);
    },
    async defer(id) {
      await db.query(
        `UPDATE staff_invitations SET retry_at=CURRENT_TIMESTAMP + INTERVAL '1 hour'
          WHERE staff_id=$1 AND status IN ('retry','invited') AND synced_at IS NULL`, [id]);
    },
    async park(id) {
      await db.query(
        "UPDATE staff_invitations SET retry_at=NULL WHERE staff_id=$1 AND status IN ('retry','invited')",
        [id]);
    }
  };
}

function eligible(fields = {}) {
  return fields.Active === true && !fields['Rimosso da Entra'] && fields['Employment Type'] === 'Freelance';
}

function emailFor(fields) {
  return typeof fields?.Email === 'string' ? fields.Email.trim().toLowerCase() : '';
}

export function inviteFreelancer({ staff, graph, journal, tenant }) {
  return async id => {
    if (typeof id !== 'string' || !recordIdPattern.test(id)) return { status: 'invalid_record' };
    const fields = await staff.read(id);
    if (!fields || !eligible(fields)) return { status: 'not_eligible' };
    if (fields.entra_oid || fields.entra_tid) {
      if (!uuid.test(fields.entra_oid ?? '') || fields.entra_tid !== tenant) {
        return { status: 'identity_conflict' };
      }
      await journal.synced(id, fields.entra_oid);
      return { status: 'already_linked' };
    }

    const email = emailFor(fields);
    if (email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return { status: 'invalid_email' };

    const row = await journal.reserve(id, email);
    if (row.status !== 'reserved' && row.status !== 'invited') {
      return { status: row.status };
    }
    let invite = row;
    if (row.status === 'reserved') {
      let result;
      try {
        result = await graph.invite(email, fields.Name);
      } catch {
        await journal.update(id, 'review');
        return { status: 'review' };
      }
      if (result.status === 'retry') {
        await journal.update(id, 'retry', null, result.seconds);
        return { status: 'retry' };
      }
      if (!uuid.test(result.oid ?? '')) {
        await journal.update(id, 'review');
        return { status: 'review' };
      }
      invite = await journal.update(id, 'invited', result.oid);
    }

    // Recheck before writing identity, including on retries after an Airtable outage.
    const current = await staff.read(id);
    if (!current || !eligible(current) || emailFor(current) !== email ||
        (current.entra_oid && current.entra_oid !== invite.guest_oid) ||
        (current.entra_tid && current.entra_tid !== tenant) ||
        await staff.identityInUse(id, invite.guest_oid)) {
      await journal.park(id);
      return { status: 'identity_conflict' };
    }
    try {
      await staff.link(id, { entra_tid: tenant, entra_oid: invite.guest_oid, 'Invitato il': new Date(invite.invited_at).toISOString() });
    } catch {
      await journal.defer(id);
      return { status: 'sync_pending' };
    }
    await journal.synced(id, invite.guest_oid);
    return { status: 'invited' };
  };
}

const stopRetry = new Set(['already_linked', 'invalid_record', 'invalid_email', 'not_eligible', 'identity_conflict', 'conflict']);

export async function runInvitationRetries(journal, invite, limit = 3) {
  const results = {};
  for (const id of await journal.due(limit)) {
    let status;
    try {
      ({ status } = await invite(id));
      if (stopRetry.has(status)) await journal.park(id);
    } catch {
      status = 'service_unavailable';
      try { await journal.defer(id); } catch { /* Leave the row for the next run. */ }
    }
    results[status] = (results[status] || 0) + 1;
  }
  return results;
}
