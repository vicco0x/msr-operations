import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EncryptJWT } from 'jose';
import { createHash } from 'node:crypto';
import handler from '../api/operations.js';

const origin = 'https://msr-operations-entra.vercel.app';
const tenant = '11111111-1111-4111-8111-111111111111';
const oid = '22222222-2222-4222-8222-222222222222';
const rec = n => 'rec' + String(n).padStart(14, '0');
const id = 'recJ9dC6dex16NLMp', technician = rec(2), other = rec(3), client = rec(4), manager = rec(5);
const publication = rec(6), replaced = rec(7), plan = rec(8);
const file = 'att00000000000001', internal = 'att00000000000002';
const tempUrl = 'https://files.airtableusercontent.com/temporary';
const eventUrl = '/operations/event/' + id;
const code = 'a'.repeat(32);

async function fixture(t) {
  const values = {
    ENTRA_TENANT_ID: tenant, ENTRA_CLIENT_ID: oid,
    MSR_SESSION_KEY: Buffer.alloc(32, 7).toString('base64url'),
    ENTRA_PRIVATE_KEY: 'fixture', ENTRA_CERTIFICATE: 'fixture', AIRTABLE_READ_TOKEN: 'fixture',
    MSR_EVENT_LINK_KEY: Buffer.alloc(32, 9).toString('base64url'),
    MSR_PILOT_LINK_HASH: createHash('sha256').update(code).digest('hex'),
    MSR_PILOT_LINK_SCOPE: [id, technician, Math.floor(Date.now()/1000) + 60].join(':')
  };
  const old = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const session = await new EncryptJWT({ staff: technician, tid: tenant, oid })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' }).setIssuer(origin).setAudience('__Host-msr_session')
    .setExpirationTime('1m').encrypt(Buffer.alloc(32, 7));

  const datasets = {
    Staff: [{ id: technician, fields: { Active: true, entra_tid: tenant, entra_oid: oid, 'Progetti assegnati': [id] } }],
    tbl9XH4MW3ZlEnoLU: [],
    [technician]: { id: technician, fields: { Active: true } },
    [manager]: { id: manager, fields: { Active: true } },
    tblIdSr8eujAaVaew: [{ id, fields: {
      'Project Name': 'Evento fittizio', 'Assigned Staff': [technician], Client: [client], 'Project Manager': [manager],
      Status: 'Confermato', TAG: 'Evento', Colore: 'Verde', 'Città': 'Milano', 'Venue Name': 'Location fittizia',
      'Venue Map URL': 'https://example.test/mappa', 'Start Date': '2027-01-03', Montaggio: '2027-01-03T19:00:00.000Z',
      Description: 'Briefing <script>non eseguire</script>', 'Quote Amount': 'Importo riservato',
      'Note di revisione': 'Note interne riservate',
      'File squadra': [{ id: file, url: tempUrl, filename: 'Pianta squadra.pdf' }],
      Files: [{ id: internal, url: tempUrl + '/private', filename: 'Contratto interno.pdf' }], Tasks: [rec(20), rec(21)]
    } }],
    tblnXwvy6waXUMzyw: [{ id: client, fields: { 'Client Name': 'Cliente fittizio', Email: 'privato@example.test' } }],
    tblyavHvuRMgheAtn: [{ id: manager, fields: { Name: 'Responsabile fittizio', Email: 'privato@example.test' } }],
    tbl9KfCc3CYR44vME: [
      { id: rec(20), fields: { Task: 'Cablaggio palco', Project: [id], Assignee: [technician] } },
      { id: rec(21), fields: { Task: 'Attività di un altro tecnico', Project: [id], Assignee: [other] } }
    ],
    tblw7fHOQXGCd0AA4: [
      { id: rec(30), fields: { persona: [technician], pubblicazione: [publication], commessa: id, destinazione: 'Commessa',
        presenza: 'Presente', inizio: '2027-01-03T18:00:00Z', fine: '2027-01-03T20:00:00Z',
        ruolo: 'Audio', incarico: 'Verifica cablaggio', mezzo: 'Bilico', alloggio: 'Hotel fittizio' } },
      { id: rec(31), fields: { persona: [technician], pubblicazione: [replaced], commessa: id, destinazione: 'Commessa',
        presenza: 'Presente', inizio: '2027-01-03T18:00:00Z', fine: '2027-01-03T20:00:00Z', incarico: 'Turno superato' } },
      { id: rec(32), fields: { persona: [other], pubblicazione: [publication], commessa: id, destinazione: 'Commessa',
        presenza: 'Presente', incarico: 'Turno altrui' } }
    ],
    tblzcDNTjgikJtFh7: [publication, replaced].map(id => ({
      id, fields: { stato: 'Pubblicata', piano: [plan], numero_pubblicazione: id === publication ? 2 : 1 }
    })),
    tblonapGA0tfUB6ZG: [{ id: plan, fields: { giorno: '2027-01-03', pubblicazione_corrente: [publication], numero_pubblicazione: 2 } }]
  };
  const network = t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    assert.equal(url.host, 'api.airtable.com');
    const table = url.pathname.split('/').at(-1);
    assert.ok(datasets[table], table);
    return Response.json(Array.isArray(datasets[table]) ? { records: datasets[table] } : datasets[table]);
  });
  async function get(url, authenticated = true) {
    const headers = {};
    let body, code;
    await handler({ url, method: 'GET', headers: typeof authenticated === 'string' ? { cookie: authenticated } : authenticated ? { cookie: '__Host-msr_session=' + session } : {} },
      { setHeader(k, v) { headers[k] = v; }, status(n) { code = n; return this; }, end(value) { body = value; } });
    return { body, code, headers };
  }
  return { datasets, network, get };
}

test('Capodanno: link email e cookie precedente non sostituiscono Entra', async t => {
  const { get } = await fixture(t);
  const oldCookie = await new EncryptJWT({ event: id, staff: technician, role: 'technician' })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(origin).setAudience('msr-event-session-v2')
    .setExpirationTime('1m').encrypt(Buffer.alloc(32, 9));
  const short = await get('/e/' + code, false);
  assert.equal(short.code, 303);
  assert.equal(short.headers.Location, eventUrl);
  assert.equal(short.headers['Set-Cookie'], undefined);
  for (const [path, credentials] of [[eventUrl, false], [eventUrl, '__Host-msr_event=' + oldCookie], [eventUrl + '/file/' + file, '__Host-msr_event=' + oldCookie]]) {
    const response = await get(path, credentials);
    assert.equal(response.code, 401);
    assert.match(response.body, /Accedi con Microsoft/);
    assert.doesNotMatch(response.body, /Evento fittizio|Pianta squadra/);
  }
  assert.equal((await get(eventUrl)).code, 200);
});
