import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { inviteFreelancer, ledger, runInvitationRetries } from '../lib/invitations.js';
import { inviteHook } from '../api/invita.js';

const tenant = '11111111-1111-4111-8111-111111111111';
const oid = '22222222-2222-4222-8222-222222222222';
const id = 'rec00000000000001';
const id2 = 'rec00000000000002';
let db;
before(async () => {
  db = new PGlite();
  await db.exec(await readFile(new URL('../invitations.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../invitations.sql', import.meta.url), 'utf8'));
});
after(async () => db.close());

async function fixture() {
  await db.exec('TRUNCATE staff_invitations');
  const person = () => ({ Active: true, 'Employment Type': 'Freelance', Email: ' Test@EXAMPLE.test ', Name: 'Tecnico fittizio' });
  const staff = new Map([[id, person()], [id2, person()]]);
  const mock = { calls: [], result: { oid }, failWrite: false };
  const run = inviteFreelancer({ tenant, journal: ledger(db), staff: {
    identityInUse: async () => mock.duplicate === true,
    read: async key => staff.has(key) ? { ...staff.get(key) } : null,
    link: async (key, fields) => {
      if (mock.failWrite) throw Error('Airtable failure');
      Object.assign(staff.get(key), fields);
    }
  }, graph: { invite: async email => {
    mock.calls.push(email);
    if (mock.result instanceof Error) throw mock.result;
    return mock.result;
  } } });
  return { staff, mock, run };
}

test('invito, salvataggio ID e data, doppio invito sequenziale', async () => {
  const { staff, mock, run } = await fixture();
  assert.equal((await run(id)).status, 'invited');
  assert.equal(staff.get(id).entra_oid, oid);
  assert.equal(staff.get(id).entra_tid, tenant);
  assert.ok(Date.parse(staff.get(id)['Invitato il']));
  assert.equal((await run(id)).status, 'already_linked');
  assert.deepEqual(mock.calls, ['test@example.test']);
});

test('blocco atomico di inviti concorrenti e di due record con la stessa email', async () => {
  const { mock, run } = await fixture();
  const results = await Promise.all([run(id), run(id), run(id2)]);
  assert.ok(results.some(result => result.status === 'invited'));
  assert.equal(results.filter(result => result.status === 'conflict').length, 1);
  assert.equal(mock.calls.length, 1);
});

test('record assente, disattivato, interno o senza email', async () => {
  const { staff, mock, run } = await fixture();
  staff.delete(id2);
  assert.equal((await run(id2)).status, 'not_eligible');
  staff.get(id).Active = false;
  assert.equal((await run(id)).status, 'not_eligible');
  Object.assign(staff.get(id), { Active: true, 'Employment Type': 'Employee' });
  assert.equal((await run(id)).status, 'not_eligible');
  Object.assign(staff.get(id), { 'Employment Type': 'Freelance', Email: '' });
  assert.equal((await run(id)).status, 'invalid_email');
  staff.get(id).Email = 'senza-dominio';
  assert.equal((await run(id)).status, 'invalid_email');
  assert.equal(mock.calls.length, 0);
});

test('Graph limitato: retry differito, una sola nuova chiamata dopo la scadenza', async () => {
  const { mock, run } = await fixture();
  mock.result = { status: 'retry', seconds: 3600 };
  assert.equal((await run(id)).status, 'retry');
  assert.equal((await run(id)).status, 'retry');
  assert.equal(mock.calls.length, 1);
  await db.exec("UPDATE staff_invitations SET retry_at = CURRENT_TIMESTAMP - INTERVAL '1 second'");
  mock.result = { oid };
  assert.equal((await run(id)).status, 'invited');
  assert.equal(mock.calls.length, 2);
});

test('timeout Graph, rifiuto o risposta incompleta: nessun reinvio alla cieca', async () => {
  for (const result of [Error('timeout'), { status: 'review' }, {}]) {
    const { staff, mock, run } = await fixture();
    mock.result = result;
    assert.equal((await run(id)).status, 'review');
    assert.equal((await run(id)).status, 'review');
    assert.equal(mock.calls.length, 1);
    assert.equal(staff.get(id).entra_oid, undefined);
  }
});

test('Graph riuscito e scrittura Airtable fallita: riprende dalla scrittura', async () => {
  const { staff, mock, run } = await fixture();
  mock.failWrite = true;
  assert.equal((await run(id)).status, 'sync_pending');
  mock.failWrite = false;
  assert.equal((await run(id)).status, 'invited');
  assert.equal(mock.calls.length, 1);
  assert.equal(staff.get(id).entra_oid, oid);
});

test('un cambio email dopo Graph impedisce di collegare un ID al record sbagliato', async () => {
  const { staff, mock, run } = await fixture();
  mock.failWrite = true;
  assert.equal((await run(id)).status, 'sync_pending');
  staff.get(id).Email = 'modificato@example.test';
  mock.failWrite = false;
  assert.equal((await run(id)).status, 'conflict');
  assert.equal(mock.calls.length, 1);
  assert.equal(staff.get(id).entra_oid, undefined);
});

test('webhook disabilitato o con segreto errato: provisioning mai raggiunto', async () => {
  let calls = 0;
  let code;
  const res = { setHeader() {}, status(n) { code = n; return this; }, json() {} };
  const request = { method: 'POST', headers: { 'x-hook-secret': 'errato' }, body: { recordId: id } };
  const getService = () => { calls++; return async () => ({ status: 'invited' }); };
  await inviteHook({}, getService)(request, res);
  assert.equal(code, 503);
  await inviteHook({ INVITES_ENABLED: 'true', INVITE_HOOK_SECRET: 'valido' }, getService)(request, res);
  assert.equal(code, 403);
  assert.equal(calls, 0);
});

test('pianificazione: solo retry maturi, esclusi inviti sospesi o da verificare', async () => {
  const { mock, run } = await fixture();
  const journal = ledger(db);
  mock.result = { status: 'retry', seconds: 3600 };
  assert.equal((await run(id)).status, 'retry');
  const held = 'rec00000000000003', review = 'rec00000000000004';
  await journal.reserve(held, 'in-corso@example.test');
  await journal.reserve(review, 'da-verificare@example.test');
  await journal.update(review, 'review');
  assert.deepEqual(await runInvitationRetries(journal, run), {});
  await db.exec("UPDATE staff_invitations SET retry_at = CURRENT_TIMESTAMP - INTERVAL '1 second'");
  mock.result = { oid };
  assert.deepEqual(await runInvitationRetries(journal, run), { invited: 1 });
  assert.deepEqual(await runInvitationRetries(journal, run), {});
  assert.equal(mock.calls.length, 2);
});

test('pianificazione: recupero scrittura, nessun invito aggiuntivo', async () => {
  const { staff, mock, run } = await fixture();
  const journal = ledger(db);
  mock.failWrite = true;
  assert.equal((await run(id)).status, 'sync_pending');
  assert.deepEqual(await runInvitationRetries(journal, run), {});
  await db.exec("UPDATE staff_invitations SET retry_at = CURRENT_TIMESTAMP - INTERVAL '1 second'");
  mock.failWrite = false;
  assert.deepEqual(await runInvitationRetries(journal, run), { invited: 1 });
  assert.deepEqual(await runInvitationRetries(journal, run), {});
  assert.equal(mock.calls.length, 1);
  assert.equal(staff.get(id).entra_oid, oid);
});

test('pianificazione: freelance disattivato nel frattempo rimosso dalla coda', async () => {
  const { staff, mock, run } = await fixture();
  const journal = ledger(db);
  mock.result = { status: 'retry', seconds: 3600 };
  await run(id);
  await db.exec("UPDATE staff_invitations SET retry_at = CURRENT_TIMESTAMP - INTERVAL '1 second'");
  staff.get(id).Active = false;
  assert.deepEqual(await runInvitationRetries(journal, run), { not_eligible: 1 });
  assert.deepEqual(await runInvitationRetries(journal, run), {});
  assert.equal(mock.calls.length, 1);
});

test('il flag di rimozione IT esclude un nuovo invito e un OID duplicato blocca la scrittura', async () => {
  const { staff, mock, run } = await fixture();
  staff.get(id)['Rimosso da Entra'] = true;
  assert.equal((await run(id)).status, 'not_eligible');
  assert.equal(mock.calls.length, 0);
  staff.get(id)['Rimosso da Entra'] = false;
  mock.duplicate = true;
  assert.equal((await run(id)).status, 'identity_conflict');
  assert.equal(staff.get(id).entra_oid, undefined);
  assert.equal((await run(id)).status, 'identity_conflict');
  assert.equal(mock.calls.length, 1);
});

test('la registrazione non accetta un indirizzo con più destinatari', async () => {
  const { staff, mock, run } = await fixture();
  staff.get(id).Email = 'nome;altro@example.test';
  assert.equal((await run(id)).status, 'invalid_email');
  assert.equal(mock.calls.length, 0);
});

test('PostgreSQL richiede TLS con verifica del certificato', async () => {
  const { invitationDatabaseOptions } = await import('../lib/invitation-database.js');
  const url = 'postgresql://test:fixture@database.example.test/msr';
  assert.throws(() => invitationDatabaseOptions({ INVITE_DATABASE_URL: url + '?sslmode=disable' }));
  const dbOptions = invitationDatabaseOptions({ INVITE_DATABASE_URL: url + '?sslmode=verify-full', INVITE_DATABASE_CA: 'test CA' });
  assert.equal(dbOptions.ssl.rejectUnauthorized, true);
  assert.equal(dbOptions.ssl.ca, 'test CA');
  assert.equal(dbOptions.connectionString, url);
});

test('il webhook accetta solo un ID Staff oppure il comando di recupero', async () => {
  const secret = 'fixture'.repeat(8);
  const hook = inviteHook({ INVITES_ENABLED: 'true', INVITE_HOOK_SECRET: secret }, () => ({
    invite: async recordId => ({ status: recordId === id ? 'invited' : 'unexpected' }),
    retry: async () => ({ retry: 1 })
  }));
  function invoke(body) {
    return hook({ method: 'POST', headers: { 'x-hook-secret': secret }, body },
      { setHeader() {}, status(code) { return { json: result => ({ code, result }) }; } });
  }
  for (const body of [null, {}, {recordId:[id]}, {recordId:id,email:'prova@example.test'}, {recordId:id,action:'retry_due'}]) {
    assert.equal((await invoke(body)).code, 400);
  }
  assert.equal((await invoke({recordId:id})).result.status, 'invited');
  assert.equal((await invoke({action:'retry_due'})).result.status, 'completed');
});

test('il controllo riservato verifica le dipendenze a inviti spenti senza scrivere né invitare', async () => {
  const secret = 'fixture'.repeat(8);
  const hook = inviteHook({ INVITES_ENABLED: 'false', INVITE_HOOK_SECRET: secret }, () => ({
    check: async () => {
      await ledger(db).check();
      return { staffRead: true, database: true, microsoftToken: true };
    },
    invite: () => assert.fail('Unexpected invitation'),
    retry: () => assert.fail('Unexpected retry')
  }));
  function invoke(body, key = secret) {
    return hook({ method: 'POST', headers: { 'x-hook-secret': key }, body },
      { setHeader() {}, status(code) { return { json: result => ({ code, result }) }; } });
  }
  assert.equal((await invoke({ action: 'check' }, 'errato')).code, 403);
  assert.equal((await invoke({ recordId: id })).code, 503);
  assert.equal((await invoke({ action: 'retry_due' })).code, 503);
  assert.equal((await invoke({ action: 'check', recordId: id })).code, 400);
  const {code, result} = await invoke({ action: 'check' });
  assert.equal(code, 200);
  assert.equal(result.enabled, false);
  assert.equal(result.status, 'checked');
});
