export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

function httpsUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function humanDate(value) {
  if (typeof value !== 'string') return '';
  const captured = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
  if (!captured) return value;
  const [, year, month, day, time, zone] = captured;
  return day + '/' + month + '/' + year + (time ? ' · ' + time + (zone ? ' ' + (zone === 'Z' ? 'UTC' : zone) : '') : '');
}

export async function renderProjectList(shifts, projects, now = new Date()) {
  if (!projects.length) return '<section class="empty"><h2>Nessuna commessa assegnata</h2>' +
    '<p>Le commesse compariranno qui quando sarai assegnato alla squadra.</p></section>';

  const roles = new Map();
  for (const project of projects) {
    if (project.manager) roles.set(project.id, new Set(['Responsabile']));
  }
  for (const shift of shifts) {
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
      '<li><a class="project-link" href="/applicazione/operations/event/' + escapeHtml(item.id) + '">' +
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
    ? f['File squadra'] : [];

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
    '<li><a href="/applicazione/operations/event/' + escapeHtml(event.id) + '/file/' + escapeHtml(file.id) + '">' +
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
const root=document.querySelector('#content');
const data=JSON.parse(root.dataset.view);
if(data.event){
  const f=data.event.fields;
  document.querySelector('.nav-link').removeAttribute('aria-current');
  document.querySelector('.page-head').insertAdjacentHTML('beforeend','<div class="hero-meta"><span class="status">'+
    escapeHtml(statusText(f.Status))+'</span><span class="place">'+escapeHtml([f['Venue Name'],f['Città']].filter(Boolean).join(' · '))+
    '</span>'+externalLink('Apri la mappa', f['Venue Map URL'])+'</div>');
  root.innerHTML=renderEventBody(data.event,data);
}else root.innerHTML=await renderProjectList(data.shifts,data.projects);
window.addEventListener('pagehide',()=>{document.body.hidden=true});
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()});
