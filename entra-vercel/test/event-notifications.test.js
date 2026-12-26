import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import mint from '../api/link-codes.js';

const confirmation = await readFile(new URL('../../airtable/conferma-invio-commessa.js', import.meta.url), 'utf8');
const source = await readFile(new URL('../../airtable/notifica-accessi-commessa.js', import.meta.url), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const tech = 'rec00000000000001', manager = 'rec00000000000002', project = 'rec00000000000003';

async function run({ previous = [], managers = [manager], active = true, saved = [], added = [tech], reservations = [], beforeRecheck } = {}) {
  const output = {}, records = reservations;
  const projectRecord = {
    getCellValue: key => (key === 'flduuVX2r4I87rxYh' ? added : managers).map(id => ({ id })),
    getCellValueAsString: key => key === 'fldI9NkYsgoCZyVgX' ? JSON.stringify(previous) : 'Evento Fittizio'
  };
  const people = [...new Set([tech, manager, ...added])].map((id, i) => ({
    id, getCellValue: key => key === 'fld3oBhc5uHvzmAkS' && (i === 1 || active),
    getCellValueAsString: key => key === 'fldwTfE0HoSyxcam6' ? 'test' + i + '@example.test' : 'Nome fittizio ' + i
  }));
  const base = { getTable: id => ({
    tblIdSr8eujAaVaew: { selectRecordAsync: async () => projectRecord, updateRecordAsync: async () => {} },
    tblyavHvuRMgheAtn: { selectRecordsAsync: async () => ({ records: people }) },
    tbl9XH4MW3ZlEnoLU: {
      selectRecordsAsync: async () => {
        if (records.length) beforeRecheck?.(people);
        return { records: [...saved,...records].map(row => ({id: row.id, getCellValueAsString: key => row.fields[key] || ''})) };
      },
      createRecordsAsync: async batch => batch.map(row => {
        row.id = 'rec' + String(saved.length + records.length + 10).padStart(14, '0');
        records.push(row);
        return row.id;
      })
    }
  })[id] };
  await new AsyncFunction('input','output','base','fetch','console',source)(
    { config: () => ({ projectId: project }) }, { set: (k,v) => { output[k] = v; } }, base,
    async (url, opts) => {
      const endpoint = new URL(url);
      assert.equal(endpoint.pathname, '/api/link-codes');
      let status;
      return mint({ method: opts.method, query: { count: endpoint.searchParams.get('count') } },
        { setHeader() {}, status(value) { status = value; return this; }, json(value) { return Response.json(value, { status }); } });
    }, { log() {} }
  );
  return { output, records };
}

test('tecnico e project manager ricevono link distinti con solo hash in Airtable', async () => {
  const { output, records } = await run();
  assert.equal(output.totale, 2);
  assert.deepEqual(output.destinatari.map(x => x.role), ['technician','manager']);
  assert.match(output.destinatari[1].message, /Nuova assegnazione/);
  for (const [i, recipient] of output.destinatari.entries()) {
    const code = recipient.link.split('/').at(-1);
    assert.match(code, /^[a-f0-9]{32}$/);
    assert.equal(records[i].fields.Impronta, createHash('sha256').update(code).digest('hex'));
    assert.equal(records[i].fields['Commessa ID'], project);
    assert.equal(records[i].fields['Staff ID'], recipient.id);
    assert.ok(!JSON.stringify(records[i]).includes(code));
  }
  assert.notEqual(output.destinatari[0].link, output.destinatari[1].link);
});

test('nessun invio al ripristino, tecnico inattivo escluso, manager già tecnico deduplicato', async () => {
  assert.equal((await run({ previous: [tech] })).output.totale, 0);
  assert.equal((await run({ active: false })).output.destinatari[0].role, 'manager');
  assert.equal((await run({ managers: [tech] })).output.totale, 1);
});

test('tutte le conferme parallele sono salvate e un nuovo giro non rimanda le mail', async () => {
  const ids = [tech, 'rec00000000000004', 'rec00000000000005', 'rec00000000000006'];
  const { output, records } = await run({ added: ids });
  assert.equal(records.length, 5);
  const byId = new Map(records.map(row => [row.id, row.fields]));
  const confirm = new AsyncFunction('input', 'base', confirmation);
  const table = {
    selectRecordAsync: async id => ({
      getCellValueAsString: field => byId.get(id)?.[field] ?? ''
    }),
    updateRecordAsync: async (id, fields) => {
      await new Promise(resolve => setTimeout(resolve, 5));
      Object.assign(byId.get(id), fields);
    }
  };
  await Promise.all(output.destinatari.map(person => confirm(
    { config: () => ({ invitationId: person.invitationId, fingerprint: person.fingerprint }) },
    { getTable: () => table }
  )));
  assert.equal(records.filter(row => row.fields['Stato invio'] === 'Inviato').length, 5);
  assert.equal((await run({ added: ids, saved: records })).output.totale, 0);
});

test('anche una conferma incerta resta riservata e non provoca un reinvio', async () => {
  const { records } = await run();
  assert.ok(records.every(row => row.fields['Stato invio'] === 'Riservato'));
  assert.equal((await run({ saved: records })).output.totale, 0);
  const confirm = new AsyncFunction('input', 'base', confirmation);
  await assert.rejects(() => confirm(
    { config: () => ({ invitationId: records[0].id, fingerprint: records[1].fields.Impronta }) },
    { getTable: () => ({ selectRecordAsync: async () => ({ getCellValueAsString: key => records[0].fields[key] }) }) }
  ), /non corrisponde/);
});

test('due preparazioni sovrapposte sospendono gli invii ambigui e conservano le prenotazioni', async () => {
  const reservations = [];
  const attempts = await Promise.allSettled([run({ reservations }), run({ reservations })]);
  assert.equal(attempts.filter(result => result.status === 'fulfilled' && result.value.output.totale > 0).length, 0);
  assert.ok(attempts.every(result => result.status === 'rejected' && /sovrapposte/.test(result.reason.message)));
  assert.equal(reservations.length, 4);
  assert.equal((await run({ saved: reservations })).output.totale, 0);
});

test('la modifica del contatto durante la preparazione ferma Outlook', async () => {
  await assert.rejects(() => run({ beforeRecheck: people => {
    people[0].getCellValueAsString = () => 'modificato@example.test';
  } }), /contatto cambiato/);
});
