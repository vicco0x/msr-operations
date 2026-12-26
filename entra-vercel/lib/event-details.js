const recordId = /^rec[a-zA-Z0-9]{14}$/;
const attachmentId = /^att[a-zA-Z0-9]{14}$/;
const valid = value => typeof value === 'string' && recordId.test(value);
const links = value => Array.isArray(value) ? value.filter(valid) : [];
const single = value => Array.isArray(value) && value.length === 1 && valid(value[0]) ? value[0] : null;
const includes = (value, id) => Array.isArray(value) && value.includes(id);

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

const tables = {
  projects: 'tblIdSr8eujAaVaew', clients: 'tblnXwvy6waXUMzyw', staff: 'tblyavHvuRMgheAtn',
  tasks: 'tbl9KfCc3CYR44vME', shifts: 'tblw7fHOQXGCd0AA4',
  publications: 'tblzcDNTjgikJtFh7', plans: 'tblonapGA0tfUB6ZG'
};

const sharedFields = [
  'Project Name', 'Assigned Staff', 'Client', 'Project Manager', 'Status', 'TAG', 'Colore',
  'Città', 'Venue Name', 'Venue Map URL', 'Venue', 'Start Date', 'End Date',
  'Montaggio', 'Fine Montaggio', 'Smontaggio', 'Fine Smontaggio',
  'Description', 'File squadra', 'Tasks'
];

const shiftFields = ['persona', 'pubblicazione', 'commessa', 'destinazione', 'presenza',
  'inizio', 'fine', 'ruolo', 'luogo', 'incarico', 'mezzo', 'alloggio', 'mappa_alloggio'];

async function list(airtable, table, fields, formula) {
  const query = new URLSearchParams({ filterByFormula: formula });
  for (const field of fields) query.append('fields[]', field);
  const rows = [];
  do {
    const batch = await airtable(table, query);
    if (!Array.isArray(batch?.records)) throw new Error('Dati evento non disponibili');
    rows.push(...batch.records);
    if (!batch.offset) return rows;
    query.set('offset', batch.offset);
  } while (true);
}

async function byIds(airtable, table, fields, ids) {
  const keys = [...new Set(links(ids))];
  const rows = [];
  for (let first = 0; first < keys.length; first += 40) {
    const matches = keys.slice(first, first + 40).map(id => 'RECORD_ID()="' + id + '"');
    rows.push(...await list(airtable, table, fields, 'OR(' + matches.join(',') + ')'));
  }
  return rows.filter(row => keys.includes(row.id));
}

export async function fetchEvent(airtable, id, onlyFiles = false) {
  const fields = onlyFiles ? ['Assigned Staff', 'Project Manager', 'File squadra'] : sharedFields;
  return (await byIds(airtable, tables.projects, fields, [id]))[0] ?? null;
}

export function eventRole(project, staffId) {
  if (!valid(staffId)) return null;
  if (includes(project?.fields?.['Assigned Staff'], staffId)) return 'technician';
  if (includes(project?.fields?.['Project Manager'], staffId)) return 'manager';
  return null;
}

export async function fetchProjects(airtable, person) {
  const ids = [...links(person.fields['Progetti assegnati']), ...links(person.fields['Progetti gestiti'])];
  const fields = ['Project Name', 'Assigned Staff', 'Project Manager', 'Start Date', 'End Date', 'Venue Name', 'Città'];
  const projects = await byIds(airtable, tables.projects, fields, ids);
  return projects.filter(project => eventRole(project, person.id));
}

async function personalShifts(airtable, projectIds, staffId) {
  const keys = [...new Set(links(projectIds))];
  const own = [];
  for (let first = 0; first < keys.length; first += 40) {
    const batch = new Set(keys.slice(first, first + 40));
    const matches = [...batch].map(id => '{commessa}="' + id + '"');
    const formula = 'AND(OR(' + matches.join(',') + '),{destinazione}="Commessa",{presenza}="Presente")';
    const rows = await list(airtable, tables.shifts, shiftFields, formula);
    own.push(...rows.filter(({fields: f}) => batch.has(f.commessa) &&
      f.destinazione === 'Commessa' && f.presenza === 'Presente' &&
      single(f.persona) === staffId && single(f.pubblicazione)));
  }

  const publications = await byIds(airtable, tables.publications, ['stato', 'piano', 'numero_pubblicazione'],
    own.map(({fields: f}) => single(f.pubblicazione)));
  const published = publications.filter(({fields: f}) => f.stato === 'Pubblicata' && single(f.piano));
  const plans = await byIds(airtable, tables.plans, ['giorno', 'pubblicazione_corrente', 'numero_pubblicazione'],
    published.map(({fields: f}) => single(f.piano)));
  const days = new Map(plans.map(row => [row.id, row.fields]));
  const current = new Map();
  for (const { id, fields } of published) {
    const day = days.get(single(fields.piano));
    if (day && single(day.pubblicazione_corrente) === id && Number.isInteger(day.numero_pubblicazione) &&
      day.numero_pubblicazione > 0 && day.numero_pubblicazione === fields.numero_pubblicazione &&
      /^\d{4}-\d{2}-\d{2}$/.test(day.giorno)) current.set(id, day.giorno);
  }
  return own.filter(({fields: f}) => current.has(single(f.pubblicazione)) &&
    Number.isFinite(Date.parse(f.inizio)) && Date.parse(f.fine) > Date.parse(f.inizio))
    .map(({fields: f}) => ({ ...f, giorno: current.get(single(f.pubblicazione)) }))
    .sort((a, b) => Date.parse(a.inizio) - Date.parse(b.inizio));
}

export async function loadEventDetails(airtable, event, staffId, role = 'technician') {
  if (!role || eventRole(event, staffId) !== role || !valid(event.id)) return null;
  const f = event.fields;
  const [clients, managers, tasks, shifts] = await Promise.all([
    byIds(airtable, tables.clients, ['Client Name'], f.Client),
    byIds(airtable, tables.staff, ['Name'], f['Project Manager']),
    byIds(airtable, tables.tasks, ['Task', 'Project', 'Assignee', 'Status', 'Priority', 'Start Date', 'Due Date', 'Ora MSR'], f.Tasks),
    personalShifts(airtable, [event.id], staffId)
  ]);
  return {
    clients: clients.map(row => row.fields['Client Name']).filter(Boolean).join(', '),
    managers: managers.map(row => row.fields.Name).filter(Boolean).join(', '),
    tasks: tasks.map(row => row.fields).filter(fields => includes(fields.Project, event.id) && includes(fields.Assignee, staffId)),
    shifts
  };
}

function httpsUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password ? url : null;
  } catch { return null; }
}

export function downloadUrl(event, requestedId) {
  if (!attachmentId.test(requestedId ?? '')) return null;
  const files = event?.fields?.['File squadra'];
  const file = Array.isArray(files) ? files.find(file => file?.id === requestedId) : null;
  const url = httpsUrl(file?.url);
  return url && (url.hostname === 'airtableusercontent.com' || url.hostname.endsWith('.airtableusercontent.com'))
    ? url.href : null;
}

function humanDate(value) {
  if (typeof value !== 'string') return '';
  const captured = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
  if (!captured) return value;
  const [, year, month, day, time, zone] = captured;
  return day + '/' + month + '/' + year + (time ? ' · ' + time + (zone ? ' ' + (zone === 'Z' ? 'UTC' : zone) : '') : '');
}

export async function renderProjectList(airtable, projects, staffId, now = new Date()) {
  if (!projects.length) return '<section class="empty"><h2>Nessuna commessa assegnata</h2>' +
    '<p>Le commesse compariranno qui quando sarai assegnato alla squadra.</p></section>';

  const roles = new Map();
  for (const project of projects) {
    if (eventRole(project, staffId) === 'manager') roles.set(project.id, new Set(['Responsabile']));
  }
  for (const shift of await personalShifts(airtable, projects.map(project => project.id), staffId)) {
    const role = typeof shift.ruolo === 'string' ? shift.ruolo.trim() : '';
    if (!role) continue;
    if (!roles.has(shift.commessa)) roles.set(shift.commessa, new Set());
    roles.get(shift.commessa).add(role);
  }

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(now);
  const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : '';
  const items = projects.map(({ id, fields }) => {
    const start = day(fields['Start Date']);
    const end = day(fields['End Date']);
    const date = start || end;
    const past = date && (end || start) < today;
    const range = start && end && start !== end ? humanDate(start) + ' – ' + humanDate(end) : humanDate(date);
    return {
      id, date, title: fields['Project Name'] || 'Commessa',
      priority: !date ? 2 : past ? 1 : 0,
      fields: [
        ['Data', range],
        ['Luogo', [fields['Venue Name'], fields['Città']].filter(Boolean).join(' · ')],
        ['Ruolo', [...(roles.get(id) ?? [])].join(' · ')]
      ]
    };
  });
  items.sort((a, b) => a.priority - b.priority ||
    (a.priority === 1 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) ||
    a.title.localeCompare(b.title, 'it'));

  const groups = ['In corso e in programma', 'Concluse', 'Senza data'];
  return groups.map((label, priority) => {
    const group = items.filter(item => item.priority === priority);
    if (!group.length) return '';
    return '<section class="project-group"><h2>' + label + '</h2><ul class="project-list">' + group.map(item =>
      '<li><a class="project-link" href="/operations/event/' + escapeHtml(item.id) + '">' +
      '<div><span class="project-title">' + escapeHtml(item.title) + '</span>' +
      rows(item.fields) + '</div><span class="project-arrow" aria-hidden="true">→</span></a></li>'
    ).join('') + '</ul></section>';
  }).join('');
}

const flycaseColors = new Set(['rosso', 'verde', 'blu', 'giallo']);

function flycaseBadge(value) {
  const name = value.trim();
  const color = name.toLowerCase();
  const tag = flycaseColors.has(color) ? ' data-color="' + color + '"' : '';
  return '<span class="flycase"' + tag + '>' + escapeHtml(name) + '</span>';
}

function rows(items) {
  const present = items.filter(([, value]) => typeof value === 'string' && value.trim());
  if (!present.length) return '';
  return '<dl>' + present.map(([label, value, render = escapeHtml]) => '<div class="detail"><dt>' + escapeHtml(label) + '</dt><dd>' +
      render(value) + '</dd></div>').join('') + '</dl>';
}

const statuses = new Map([
  ['Quote', 'Preventivo'], ['Confirmed', 'Confermato'], ['In Preparation', 'In preparazione'],
  ['On Site', 'In corso'], ['Completed', 'Completato'], ['Cancelled', 'Annullato'],
  ['To Do', 'Da fare'], ['In Progress', 'In corso'], ['Done', 'Completata']
]);

export function statusText(value) {
  return statuses.get(value) ?? value;
}

export function externalLink(title, value) {
  const url = httpsUrl(value);
  return url ? '<a class="action" rel="noreferrer" href="' + escapeHtml(url.href) + '">' + escapeHtml(title) + ' ↗</a>' : '';
}

function card(id, title, content) {
  return content ? '<section class="card"' + (id ? ' id="' + id + '"' : '') + '><h2>' + title + '</h2>' + content + '</section>' : '';
}

export function renderEventBody(event, details) {
  const f = event.fields;
  const { clients, managers, tasks, shifts } = details;
  const files = Array.isArray(f['File squadra'])
    ? f['File squadra'].filter(file => downloadUrl(event, file?.id)) : [];

  const locationLinks = externalLink('Sito della location', f.Venue);
  const summary = card('evento', 'Riepilogo', rows([
    ['Committente', clients], ['Responsabile', managers],
    ['Tipo', f.TAG], ['Colore flycase', typeof f.Colore === 'string' && f.Colore.trim() ? f.Colore : 'Non assegnato', flycaseBadge]
  ]) + (locationLinks ? '<div class="links">' + locationLinks + '</div>' : ''));

  const currentTime = Date.now();
  const nextShift = shifts.find(shift => Date.parse(shift.fine) > currentTime);
  const ongoing = nextShift && Date.parse(nextShift.inizio) <= currentTime;
  const shiftTitle = ongoing ? 'Fine turno in corso' : 'Prossimo turno';
  const shiftTime = ongoing ? nextShift.fine : nextShift?.inizio;
  const schedule = card('orari', 'Date e orari', rows([
    [shiftTitle, humanDate(shiftTime)],
    ['Dal', humanDate(f['Start Date'])], ['Al', humanDate(f['End Date'])],
    ['Inizio montaggio', humanDate(f.Montaggio)], ['Fine montaggio', humanDate(f['Fine Montaggio'])],
    ['Inizio smontaggio', humanDate(f.Smontaggio)], ['Fine smontaggio', humanDate(f['Fine Smontaggio'])]
  ]));

  const description = f.Description ? card('', 'Descrizione', '<p>' +
    escapeHtml(f.Description).replace(/\r?\n/g, '<br>') + '</p>') : '';

  const turni = card('turni', 'I miei turni pubblicati', shifts.length ? shifts.map(shift =>
    '<article class="block"><h3>' + escapeHtml(humanDate(shift.giorno)) + '</h3>' + rows([
      ['Inizio', humanDate(shift.inizio)], ['Fine', humanDate(shift.fine)], ['Luogo', shift.luogo],
      ['Ruolo', shift.ruolo], ['Incarico', shift.incarico],
      ['Mezzo', shift.mezzo], ['Alloggio', shift.alloggio]
    ]) + '<div class="links">' + externalLink('Mappa alloggio', shift.mappa_alloggio) + '</div></article>'
  ).join('') : '');

  const attivita = card('attivita', 'Le mie attività', tasks.length ? tasks.map(task =>
    '<article class="block"><h3>' + escapeHtml(task.Task) + '</h3>' + rows([
      ['Stato', statusText(task.Status)], ['Priorità', task.Priority], ['Dal', humanDate(task['Start Date'])],
      ['Entro', humanDate(task['Due Date'])], ['Ora MSR', task['Ora MSR']]
    ]) + '</article>').join('') : '');

  const attachments = card('file', 'File squadra', files.length ? '<ul class="files">' + files.map(file =>
    '<li><a href="/operations/event/' + escapeHtml(event.id) + '/file/' + escapeHtml(file.id) + '">' +
      '<span>' + escapeHtml(file.filename || 'File squadra') + '</span><small aria-hidden="true">Scarica ↓</small></a></li>'
  ).join('') + '</ul>' : '');

  const sections = [
    ['orari', 'Orari', schedule], ['turni', 'Turni', turni],
    ['attivita', 'Attività', attivita], ['file', 'File squadra', attachments]
  ].filter(([, , section]) => section);
  const jumps = sections.length > 1 ? '<nav class="section-nav" aria-label="Sezioni della commessa">' +
    sections.map(([id, label]) => '<a href="#' + id + '">' + label + '</a>').join('') + '</nav>' : '';

  const columns = [turni + attivita, summary + attachments + description].filter(Boolean);
  return jumps + (schedule ? '<div class="event-schedule">' + schedule + '</div>' : '') +
    '<div class="flow">' + columns.map(column => '<div>' + column + '</div>').join('') + '</div>';
}
