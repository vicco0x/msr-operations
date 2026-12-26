import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const reportSource = await readFile(new URL('../../airtable/report-mensile-guest-entra.js', import.meta.url), 'utf8');
const retrySource = await readFile(new URL('../../airtable/riprova-inviti-freelance.js', import.meta.url), 'utf8');
const tenantId = '11111111-1111-4111-8111-111111111111';
const oid = '22222222-2222-4222-8222-222222222222';
const eligible = {
  Name: 'Freelance fittizio', Email: 'freelance@example.test', 'Employment Type': 'Freelance',
  entra_tid: tenantId, entra_oid: oid, 'Data disattivazione': '18/12/2026'
};
const fakeRecord = values => ({
  id: 'rec00000000000001',
  getCellValue: key => values[key],
  getCellValueAsString: key => String(values[key] ?? '')
});
async function report(records, tenant = tenantId) {
  const values = {};
  await new AsyncFunction('input', 'output', 'base', 'fetch', reportSource)(
    { config: () => ({ tenantId: tenant }) }, { set: (k, v) => { values[k] = v; } },
    { getTable: () => ({ selectRecordsAsync: async () => ({ records: records.map(fakeRecord) }) }) },
    () => { throw Error('Il report non deve eseguire richieste esterne'); }
  );
  return values;
}

test('report: include solo freelance inattivi rimovibili del tenant MSR', async () => {
  const result = await report([
    eligible,
    { ...eligible, Email: 'attivo@example.test', Active: true },
    { ...eligible, Email: 'interno@example.test', 'Employment Type': 'Employee' },
    { ...eligible, Email: 'rimosso@example.test', 'Rimosso da Entra': true },
    { ...eligible, Email: 'senza-id@example.test', entra_oid: '' },
    { ...eligible, Email: 'altro-tenant@example.test', entra_tid: oid }
  ]);
  assert.equal(result.shouldSend, true);
  assert.equal(result.guestCount, 1);
  assert.match(result.body, /freelance@example.test .*18\/12\/2026/);
  assert.ok(result.body.includes(oid));
  assert.doesNotMatch(result.body, /attivo@|interno@|rimosso@|senza-id@|altro-tenant@/);
});

test('report vuoto non abilita Outlook; tenant errato ferma il report', async () => {
  assert.deepEqual(await report([]), { shouldSend: false, guestCount: 0, subject: '', body: '' });
  await assert.rejects(() => report([eligible], 'non-valido'), /Tenant MSR non configurato/);
});

test('trigger orario: invia al webhook solo l’azione retry_due, senza dati Staff', async () => {
  const outputs = {};
  await new AsyncFunction('input', 'output', 'fetch', retrySource)(
    { secret: key => key === 'hookSecret' ? 'fixture' : undefined },
    { set: (k, v) => { outputs[k] = v; } },
    async (url, options) => {
      assert.equal(url, 'https://msr-operations-entra.vercel.app/hooks/invita');
      assert.equal(options.headers['X-Hook-Secret'], 'fixture');
      assert.deepEqual(JSON.parse(options.body), { action: 'retry_due' });
      return Response.json({ status: 'completed', results: { invited: 1 } });
    }
  );
  assert.deepEqual(outputs.esiti, { invited: 1 });
});

test('il trigger Staff usa il segreto configurato e inoltra solo il record ID', async () => {
  const source = await readFile(new URL('../../airtable/invita-freelance.js', import.meta.url), 'utf8');
  const script = new AsyncFunction('input', 'output', 'fetch', source);
  const recordId = 'rec00000000000001';
  const input = {
    secret: key => key === 'hookSecret' ? 'fixture' : undefined,
    config: () => ({ recordId })
  };
  const output = {};
  await script(input, {set: (k,v) => { output[k] = v; }}, async (url, options) => {
    assert.equal(url, 'https://msr-operations-entra.vercel.app/hooks/invita');
    assert.equal(options.headers['X-Hook-Secret'], 'fixture');
    assert.deepEqual(JSON.parse(options.body), { recordId });
    return Response.json({status: 'already_linked'});
  });
  assert.equal(output.statoInvito, 'already_linked');
  await assert.rejects(() => script({secret: () => undefined}, {}, () => assert.fail()), /segreto/);
});
