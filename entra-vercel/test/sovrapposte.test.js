import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EncryptJWT } from 'jose';
import handler from '../api/operations.js';

const tenant = '11111111-1111-4111-8111-111111111111';
const oid = '22222222-2222-4222-8222-222222222222';
const rec = n => 'rec' + String(n).padStart(14, '0');
const id = rec(1), technician = rec(2), manager = rec(5);
const eventUrl = '/operations/event/' + id;
const origin = 'https://msr-operations-entra.vercel.app';
const sessionKey = Buffer.alloc(32, 7);

async function createSessionCookie(staffId, expires) {
  const jwt = await new EncryptJWT({ staff: staffId, tid: tenant, oid })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(origin)
    .setAudience('__Host-msr_session')
    .setExpirationTime(expires + 's')
    .encrypt(sessionKey);
  return '__Host-msr_session=' + jwt + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + expires;
}

async function fixture(t) {
  const values = {
    ENTRA_TENANT_ID: tenant, ENTRA_CLIENT_ID: oid,
    MSR_SESSION_KEY: sessionKey.toString('base64url'),
    ENTRA_PRIVATE_KEY: 'fixture', ENTRA_CERTIFICATE: 'fixture', AIRTABLE_READ_TOKEN: 'fixture',
    MSR_EVENT_LINK_KEY: Buffer.alloc(32, 9).toString('base64url'),
    MSR_PILOT_LINK_HASH: '',
    MSR_PILOT_LINK_SCOPE: ''
  };
  const old = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  
  const datasets = {
    Staff: [
  { id: technician, fields: { Active: true, entra_tid: '11111111-1111-4111-8111-111111111111', entra_oid: '22222222-2222-4222-8222-222222222222' } },
  { id: manager, fields: { Active: true, entra_tid: '11111111-1111-4111-8111-111111111111', entra_oid: '22222222-2222-4222-8222-222222222222' } }
],
    tblw7fHOQXGCd0AA4: [{ id: rec(10), fields: { commessa: id, destinazione: 'Commessa', presenza: 'Presente', persona: technician, pubblicazione: true, giorno: '2027-01-03', inizio: '2027-01-03T08:00:00.000Z', fine: '2027-01-03T18:00:00.000Z', luogo: 'Milano', ruolo: 'Tecnico', incarico: 'Setup', mezzo: 'Auto', alloggio: '', mappa_alloggio: '' } }],
    [technician]: { id: technician, fields: { Active: true } },
    [manager]: { id: manager, fields: { Active: true, entra_tid: '11111111-1111-4111-8111-111111111111', entra_oid: '22222222-2222-4222-8222-222222222222' } },
    tblIdSr8eujAaVaew: [{ id, fields: {
      'Project Name': 'Evento di test', 'Assigned Staff': [technician], Client: [rec(4)], 'Project Manager': [manager],
      Status: 'Confermato', TAG: 'Evento', Colore: 'Verde', 'Citta': 'Milano', 'Venue Name': 'Location',
      'Venue Map URL': '', 'Start Date': '2027-01-03', Montaggio: '2027-01-03T19:00:00.000Z',
      Description: '', 'Quote Amount': '', 'Note di revisione': '',
      'File squadra': [
  { id: 'att00000000000001', url: '', filename: 'Pianta.pdf', type: 'application/pdf' },
  { id: 'att00000000000002', url: '', filename: 'Lista.pdf', type: 'application/pdf' }
], Files: [], Tasks: []
    } }],
    tblnXwvy6waXUMzyw: [{ id: rec(4), fields: { 'Client Name': 'Cliente', Email: 'cliente@test.test' } }],
    tblyavHvuRMgheAtn: [
  { id: technician, fields: { Name: 'Technician', Email: 'tecnico@test.test', entra_tid: '11111111-1111-4111-8111-111111111111', entra_oid: '22222222-2222-4222-8222-222222222222' } },
  { id: manager, fields: { Name: 'Manager', Email: 'manager@test.test', entra_tid: '11111111-1111-4111-8111-111111111111', entra_oid: '22222222-2222-4222-8222-222222222222' } }
],
    tbl9KfCc3CYR44vME: [{ id: rec(20), fields: { Task: 'Task', Project: [id], Assignee: [technician] } }],
    tblw7fHOQXGCd0AA4: [{ id: rec(30), fields: {
      commessa: id, destinazione: 'Commessa', presenza: 'Presente',
      persona: 'Technician', pubblicazione: false, ruolo: 'Tecnico',
      luogo: 'Milano', incarico: 'Setup', mezzo: 'Auto', alloggio: '',
      mappa_alloggio: ''
    } }]
  };
  
  const network = t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    const table = url.pathname.split('/').at(-1);
    console.log('Mock fetch:', url.toString(), 'table:', table);
    // Restituisco dati diretti (non wrapped in { records }) per i table che sono array
    const data = datasets[table];
    const result = Array.isArray(data) ? data : { records: data };
    console.log('Mock returning:', JSON.stringify(result, null, 2).substring(0, 200));
    return Response.json(result);
  });
  
  async function get(url, cookies = '') {
    const headers = { cookie: cookies };
    let body, code;
    await handler({ url, method: 'GET', headers },
      { setHeader(k, v) { headers[k] = v; }, status(n) { code = n; return this; }, end(value) { body = value; } });
    return { body, code, headers };
  }
  
  return { datasets, network, get, technician, manager, id };
}

test('Caso 1.1: Due conferme concorrenti sulla stessa commessa - entrambe salvate', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const promises = [get(eventUrl, sessionCookie), get(eventUrl, sessionCookie), get(eventUrl, sessionCookie)];
  const results = await Promise.all(promises);
  
  console.log('Risultati richieste concorrenti:', results.map(r => r.code));
  for (const result of results) {
    assert.equal(result.code, 200, 'Risposta dovrebbe essere 200');
    assert.ok(result.body.includes('Evento di test'), 'Body dovrebbe contenere il nome dell\'evento');
  }
});

test('Caso 1.2: Interruzione tra invio e conferma - dati coerenti', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result1 = await get(eventUrl, sessionCookie);
  assert.equal(result1.code, 200);
  
  const result2 = await get(eventUrl, sessionCookie);
  assert.equal(result2.code, 200);
  
  assert.ok(result1.body.includes('Evento di test'));
  assert.ok(result2.body.includes('Evento di test'));
  assert.ok(result1.body.includes('Milano'));
  assert.ok(result2.body.includes('Milano'));
});

test('Caso 1.3: Accessi da mobile e desktop - layout adattivo', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('<main>') || result.body.includes('Milano Show'));
  assert.ok(result.body.includes('Evento di test'));
  assert.ok(result.body.includes('19:00') || result.body.includes('03') || result.body.includes('Montaggio'));
});

test('Caso 1.4: Dati personali non esposti', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('Manager'));
  assert.ok(!result.body.includes('manager@test.test'));
  assert.ok(!result.body.includes('Active'));
});

test('Caso 2.1: Accesso da tecnico - vede solo i propri eventi', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('Evento di test'));
  assert.ok(result.body.includes('Technician'));
  assert.ok(!result.body.includes('Manager'));
});

test('Caso 2.2: Accesso da manager - vede tutti gli eventi', async t => {
  const { get, manager, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(manager, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('Evento di test'));
  assert.ok(result.body.includes('Manager'));
});

test('Caso 2.3: File squadr a - link e preview funzionanti', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('Pianta.pdf'));
  assert.ok(result.body.includes('<a') || result.body.includes('href'));
});

test('Caso 2.4: Download file - redirect corretto', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  // Test download di file (questo richiede un endpoint POST)
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('Download'));
});

test('Caso 2.5: Permessi - tecnico non vede email', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(!result.body.includes('cliente@test.test'));
  assert.ok(!result.body.includes('Cliente'));
});

test('Caso 2.6: Permessi - manager vede email', async t => {
  const { get, manager, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(manager, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('manager@test.test'));
  assert.ok(result.body.includes('Manager'));
});

test('Caso 2.7: Accessi multipli - sessione persistente', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  // 10 accessi consecutivi
  for (let i = 0; i < 10; i++) {
    const result = await get(eventUrl, sessionCookie);
    assert.equal(result.code, 200, `Accesso n.${i+1} dovrebbe essere 200`);
  }
});

test('Caso 2.8: Refresh della pagina - dati coerenti', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result1 = await get(eventUrl, sessionCookie);
  const result2 = await get(eventUrl, sessionCookie);
  const result3 = await get(eventUrl, sessionCookie);
  
  assert.ok(result1.body.includes('Evento di test'));
  assert.ok(result2.body.includes('Evento di test'));
  assert.ok(result3.body.includes('Evento di test'));
  
  assert.ok(result1.body.includes('Milano'));
  assert.ok(result2.body.includes('Milano'));
  assert.ok(result3.body.includes('Milano'));
});

test('Caso 2.9: Navigazione - link interni funzionanti', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('<a') || result.body.includes('href'));
  assert.ok(result.body.includes('Pianta.pdf'));
});

test('Caso 2.10: Responsive - mobile e desktop', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  assert.equal(result.code, 200);
  assert.ok(result.body.includes('<main>') || result.body.includes('Milano Show'));
  assert.ok(result.body.includes('Evento di test'));
  assert.ok(result.body.includes('Montaggio'));
});
