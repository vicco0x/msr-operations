import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EncryptJWT } from 'jose';
import { createHash } from 'node:crypto';
import handler from '../api/operations.js';

const origin = 'https://msr-operations-entra.vercel.app';
const tenant = '11111111-1111-4111-8111-111111111111';
const oid = '22222222-2222-4222-8222-222222222222';
const rec = n => 'rec' + String(n).padStart(14, '0');
const id = rec(1), technician = rec(2), other = rec(3), client = rec(4), manager = rec(5);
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
    Staff: [{ id: technician, fields: { Active: true } }],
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

test('scheda completa per l’assegnatario con dati personali e file squadra', async t => {
  const { get } = await fixture(t);
  const { body, code } = await get(eventUrl);
  assert.equal(code, 200);
  assert.ok(body.includes('color-scheme:dark'));
  assert.ok(body.includes(encodeURIComponent('fill="#ffffff"')));
  for (const value of ['Evento fittizio', 'Cliente fittizio', 'Responsabile fittizio', 'Verde', '19:00 UTC',
    'Verifica cablaggio', 'Bilico', 'Hotel fittizio', 'Cablaggio palco', 'Pianta squadra.pdf', '&lt;script&gt;']) {
    assert.ok(body.includes(value), value);
  }
  for (const value of ['Importo riservato', 'Note interne riservate', 'Turno superato', 'Turno altrui',
    'Attività di un altro tecnico', 'Contratto interno.pdf', 'privato@example.test', tempUrl]) {
    assert.ok(!body.includes(value), value);
  }
});

test('scaricamento solo per assegnatario e solo da File squadra', async t => {
  const { get, datasets, network } = await fixture(t);
  const url = eventUrl + '/file/' + file;
  assert.equal((await get(url, false)).code, 401);
  assert.equal(network.mock.callCount(), 0);
  const download = await get(url);
  assert.equal(download.code, 303);
  assert.equal(download.headers.Location, tempUrl);
  assert.equal((await get(eventUrl + '/file/' + internal)).code, 404);
  datasets.tblIdSr8eujAaVaew[0].fields['Assigned Staff'] = [other];
  assert.equal((await get(url)).code, 404);
  assert.equal((await get(eventUrl)).code, 404);
});

test('URL esterni dei file limitati al dominio Airtable e turni senza pubblicazione corrente esclusi', async t => {
  const { get, datasets } = await fixture(t);
  datasets.tblIdSr8eujAaVaew[0].fields['File squadra'][0].url =
    'https://airtableusercontent.com.example.test/file';
  datasets.tblonapGA0tfUB6ZG[0].fields.pubblicazione_corrente = [];
  assert.equal((await get(eventUrl + '/file/' + file)).code, 404);
  const { body } = await get(eventUrl);
  assert.match(body, /Nessun turno pubblicato/);
  assert.doesNotMatch(body, /Verifica cablaggio|Pianta squadra\.pdf/);
});

test('link ricevuto via email: entra senza Microsoft, limita la commessa e revoca dopo rimozione', async t => {
  const { get, datasets } = await fixture(t);
  delete process.env.ENTRA_CLIENT_ID;
  const scope = process.env.MSR_PILOT_LINK_SCOPE;
  process.env.MSR_PILOT_LINK_SCOPE = [id, technician, Math.floor(Date.now()/1000) - 60].join(':');
  assert.equal((await get('/e/' + code, false)).code, 404);
  process.env.MSR_PILOT_LINK_SCOPE = scope;
  assert.equal((await get(eventUrl, false)).code, 404);
  assert.equal((await get('/e/' + 'b'.repeat(32), false)).code, 404);
  const opened = await get('/e/' + code, false);
  assert.equal(opened.code, 303);
  assert.equal(opened.headers.Location, eventUrl);
  const cookie = opened.headers['Set-Cookie'].split(';')[0];
  assert.equal((await get('/operations/event/' + other, cookie)).code, 404);
  const view = await get(eventUrl, cookie);
  assert.equal(view.code, 200);
  assert.match(view.body, /Evento fittizio/);
  assert.doesNotMatch(view.body, /Torna alle mie commesse/);
  assert.equal((await get(eventUrl + '/file/' + file, cookie)).code, 303);
  datasets.tblIdSr8eujAaVaew[0].fields['Assigned Staff'] = [other];
  assert.equal((await get(eventUrl, cookie)).code, 404);
  assert.equal((await get(eventUrl + '/file/' + file, cookie)).code, 404);
});

test('link salvato in Airtable per il project manager senza assegnazione tecnica', async t => {
  const { get, datasets } = await fixture(t);
  const managerCode = 'b'.repeat(32);
  datasets.tbl9XH4MW3ZlEnoLU.push({ fields: {
    'Commessa ID': id, 'Staff ID': manager, 'Scadenza Unix': Math.floor(Date.now()/1000) + 60, Ambito: 'manager'
  } });
  const result = await get('/e/' + managerCode, false);
  assert.equal(result.code, 303);
  const cookie = result.headers['Set-Cookie'].split(';')[0];
  const view = await get(eventUrl, cookie);
  assert.equal(view.code, 200);
  assert.doesNotMatch(view.body, /Verifica cablaggio|Cablaggio palco/);
  datasets.tblIdSr8eujAaVaew[0].fields['Project Manager'] = [];
  assert.equal((await get(eventUrl, cookie)).code, 404);
});

test('scheda senza navbar con badge per i quattro colori Airtable e fallback neutro', async t => {
  const { get, datasets } = await fixture(t);
  const fields = datasets.tblIdSr8eujAaVaew[0].fields;
  for (const color of ['Rosso', 'Verde', 'Blu', 'Giallo']) {
    fields.Colore = color;
    const { body, code } = await get(eventUrl);
    assert.equal(code, 200);
    assert.doesNotMatch(body, /<nav\b/);
    assert.ok(body.includes('<dt>Colore flycase</dt><dd><span class="flycase" data-color="' +
      color.toLowerCase() + '">' + color + '</span>'));
  }
  delete fields.Colore;
  assert.match((await get(eventUrl)).body, /<span class="flycase">Non assegnato<\/span>/);
  fields.Colore = '<colore nuovo>';
  const { body } = await get(eventUrl);
  assert.match(body, /<span class="flycase">&lt;colore nuovo&gt;<\/span>/);
  assert.ok(!body.includes('<colore nuovo>'));
});
