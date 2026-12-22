const { createHash, timingSafeEqual } = require('node:crypto');

const eventId = 'recZGROC9mFCtTzZB';
const staffId = 'reciLwbVqKGajG1Li';
const projectUrl = 'https://api.airtable.com/v0/appYzEN4yJpYopKBe/tblIdSr8eujAaVaew/' + eventId;
const hash = (value) => createHash('sha256').update(value).digest();
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const reply = (status, heading, content = '') => res.status(status).end(
    '<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    escape(heading) + ' | MSR Operations</title><style>body{margin:0;background:#f2f4f6;color:#111c29;font:1rem/1.6 system-ui}main{max-width:40rem;margin:8vh auto;padding:2rem;background:white;border-radius:1rem}h1{line-height:1.15}dt{font-weight:650}dd{margin:0 0 1rem}a{color:#144982}@media(max-width:45rem){main{margin:1rem}}</style><main><p>Milano Show Rent · Operations</p><h1>' +
    escape(heading) + '</h1>' + content + '</main></html>'
  );
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return reply(405, 'Metodo non disponibile');
  }
  if (req.query.eventId !== eventId) return reply(404, 'Scheda non disponibile');

  const password = process.env.PILOT_ACCESS_CODE;
  const authorization = req.headers.authorization || '';
  if (!password || password.length < 24 || !authorization.startsWith('Basic ') ||
      !timingSafeEqual(hash(Buffer.from(authorization.slice(6), 'base64')), hash('vincenzo:' + password))) {
    res.setHeader('WWW-Authenticate', 'Basic realm="MSR Operations", charset="UTF-8"');
    return reply(401, 'Accesso riservato', '<p>Accedi con il tuo codice personale.</p>');
  }

  const token = process.env.AIRTABLE_READ_TOKEN;
  if (!token) return reply(503, 'Scheda temporaneamente non disponibile');
  let project;
  try {
    const response = await fetch(projectUrl, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6000),
      redirect: 'error'
    });
    if (response.status === 404) return reply(404, 'Scheda non disponibile');
    if (!response.ok) return reply(503, 'Scheda temporaneamente non disponibile');
    project = await response.json();
  } catch {
    return reply(503, 'Scheda temporaneamente non disponibile');
  }
  const fields = project.fields || {};
  const assigned = fields['Assigned Staff'];
  if (project.id !== eventId || !Array.isArray(assigned) || !assigned.includes(staffId)) {
    return reply(404, 'Scheda non disponibile');
  }

  const rows = [
    ['Assegnazione', 'Vincenzo Guarnieri'],
    ['Dal', fields['Start Date']],
    ['Al', fields['End Date']],
    ['Luogo', fields['Venue Name']]
  ].filter(([, value]) => typeof value === 'string' && value);
  let map = '';
  try {
    const url = new URL(fields['Venue Map URL']);
    if (url.protocol === 'https:') map = '<p><a rel="noreferrer" href="' + escape(url.href) + '">Apri la mappa</a></p>';
  } catch {}
  return reply(200, fields['Project Name'] || 'Scheda evento',
    '<dl>' + rows.map(([label, value]) => '<dt>' + escape(label) + '</dt><dd>' + escape(value) + '</dd>').join('') + '</dl>' + map);
};
