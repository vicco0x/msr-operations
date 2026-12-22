import { test } from 'node:test';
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
    Staff: [{ id: technician, fields: { Active: true } }],
    tbl9XH4MW3ZlEnoLU: [],
    [technician]: { id: technician, fields: { Name: 'Technician', Email: 'tecnico@test.test' } },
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
      { id: technician, fields: { Name: 'Technician', Email: 'tecnico@test.test' } },
      { id: manager, fields: { Name: 'Manager', Email: 'manager@test.test' } }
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
    const result = Array.isArray(datasets[table]) ? { records: datasets[table] } : datasets[table];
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

test('Debug tecnico - cosa contiene il body', async t => {
  const { get, technician, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(technician, expires);
  
  const result = await get(eventUrl, sessionCookie);
  
  console.log('Code:', result.code);
  console.log('Includes "Evento di test":', result.body.includes('Evento di test'));
  console.log('Includes "Technician":', result.body.includes('Technician'));
  console.log('Includes "Pianta.pdf":', result.body.includes('Pianta.pdf'));
  console.log('Includes "Montaggio":', result.body.includes('Montaggio'));
  console.log('Includes "Location":', result.body.includes('Location'));
  console.log('Includes "Milano":', result.body.includes('Milano'));
});

test('Debug manager - 403 o 200?', async t => {
  const { get, manager, id } = await fixture(t);
  const expires = 3600;
  const sessionCookie = await createSessionCookie(manager, expires);
  
  const result = await get(eventUrl, sessionCookie);
  console.log('Manager code:', result.code);
  console.log('Manager body (prima riga):', result.body.split('\n')[0]);
});
