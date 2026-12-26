import { X509Certificate, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import * as oidc from 'openid-client';
import { EncryptJWT, jwtDecrypt, importPKCS8 } from 'jose';
import { assignedTo, downloadUrl, escapeHtml as html, fetchEvent, hasEventAccess, loadEventDetails, renderEventBody, renderProjectList } from '../lib/event-details.js';
import { operationsPage } from '../lib/operations-layout.js';

const origin = 'https://msr-operations-entra.vercel.app';
const callback = origin + '/auth/callback';
const base = 'https://api.airtable.com/v0/appYzEN4yJpYopKBe/';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const eventPath = /^\/operations\/event\/(rec[a-zA-Z0-9]{14})$/;
const filePath = /^\/operations\/event\/(rec[a-zA-Z0-9]{14})\/file\/(att[a-zA-Z0-9]{14})$/;
const projectFields = ['Project Name', 'Assigned Staff', 'Start Date', 'End Date', 'Venue Name', 'Città'];
const cookie = (name, value, age) => name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
const transaction = '__Host-msr_login';
const session = '__Host-msr_session';
const linkSession = '__Host-msr_event';
const linkAudience = 'msr-event-session-v2';
const entraOnlyEvent = "recJ9dC6dex16NLMp";
const shortPath = /^\/e\/([a-f0-9]{32})$/;
const recordId = /^rec[a-zA-Z0-9]{14}$/;


async function config(tenant, clientId) {
  const privateKey = await importPKCS8(process.env.ENTRA_PRIVATE_KEY, 'PS256');
  const certificate = new X509Certificate(process.env.ENTRA_CERTIFICATE);
  const thumbprint = createHash('sha256').update(certificate.raw).digest('base64url');
  return oidc.discovery(
    new URL('https://login.microsoftonline.com/' + tenant + '/v2.0'),
    clientId,
    { token_endpoint_auth_method: 'private_key_jwt' },
    oidc.PrivateKeyJwt(privateKey, {[oidc.modifyAssertion]: header => { header['x5t#S256'] = thumbprint; }}),
    { execute: [oidc.enableNonRepudiationChecks] }
  );
}

async function airtable(table, options) {
  const url = new URL(table, base);
  if (options) url.search = options;
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + process.env.AIRTABLE_READ_TOKEN },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
    cache: 'no-store'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Airtable unavailable');
  return response.json();
}

async function findStaff(tid, oid) {
  if (!uuid.test(tid ?? '') || !uuid.test(oid ?? '')) return null;
  const query = new URLSearchParams({
    filterByFormula: 'AND({entra_tid}="' + tid + '",{entra_oid}="' + oid + '",{Active}=1)',
    maxRecords: '2'
  });
  for (const field of ['Active', 'entra_tid', 'entra_oid']) query.append('fields[]', field);
  const found = await airtable('Staff', query);
  return found?.records?.length === 1 ? found.records[0].id : null;
}

async function resolveShortLink(code) {
  const digest = createHash('sha256').update(code).digest();
  const expected = process.env.MSR_PILOT_LINK_HASH || '';
  if (/^[a-f0-9]{64}$/.test(expected) && timingSafeEqual(digest, Buffer.from(expected, 'hex'))) {
    const [event, staff, expires] = (process.env.MSR_PILOT_LINK_SCOPE || '').split(':');
    return { event, staff, end: Number(expires), role: 'technician' };
  }

  const query = new URLSearchParams({
    filterByFormula: '{Impronta}="' + digest.toString('hex') + '"', maxRecords: '2'
  });
  for (const field of ['Commessa ID', 'Staff ID', 'Scadenza Unix', 'Ambito']) query.append('fields[]', field);
  const links = await airtable('tbl9XH4MW3ZlEnoLU', query);
  if (links?.records?.length !== 1) return null;
  const fields = links.records[0].fields;
  return { event: fields['Commessa ID'], staff: fields['Staff ID'], end: fields['Scadenza Unix'], role: fields.Ambito };
}

function page(res, status, title, body = '', options) {
  return res.status(status).end(operationsPage(title, body, options));
}

function redirect(res, location) {
  res.setHeader('Location', location);
  return res.status(303).end();
}

function safeReturn(path) {
  return eventPath.test(path ?? '') ? path : '/operations';
}

async function projectsFor(staff) {
  const query = new URLSearchParams();
  for (const field of projectFields) query.append('fields[]', field);
  const projects = [];
  do {
    const batch = await airtable('Projects', query);
    if (!batch?.records) throw new Error('Projects unavailable');
    projects.push(...batch.records.filter(project => assignedTo(project, staff)));
    if (!batch.offset) return projects;
    query.set('offset', batch.offset);
  } while (true);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const url = new URL(req.url, origin);
  const path = typeof req.query?.route === 'string' ? req.query.route : url.pathname;
  if (req.method === 'POST' && path === '/auth/logout' && req.headers.origin === origin) {
    res.setHeader('Set-Cookie', cookie(session, '', 0));
    return redirect(res, '/');
  }
  if (req.method !== 'GET') return page(res, 405, 'Metodo non disponibile');

  const file = filePath.exec(path);
  const event = eventPath.exec(path);
  const requested = event || file;
  const eventCookie = (req.headers.cookie || '').split(/;\s*/).find(part => part.startsWith(linkSession + '='))
    ?.slice(linkSession.length + 1);
  const short = shortPath.exec(path);
  const linkKey = Buffer.from(process.env.MSR_EVENT_LINK_KEY || '', 'base64url');
  if (short) {
    if (linkKey.length !== 32 || !process.env.AIRTABLE_READ_TOKEN) return page(res, 503, 'Scheda temporaneamente non disponibile');
    try {
      const match = await resolveShortLink(short[1]);
      const age = Math.floor((match?.end ?? 0) - Date.now() / 1000);
      if (!match || !recordId.test(match.event ?? '') || !recordId.test(match.staff ?? '') ||
          !['technician', 'manager'].includes(match.role) || !Number.isSafeInteger(match.end) || age < 1) {
        return page(res, 404, 'Link scaduto o non disponibile');
      }
      if (match.event === entraOnlyEvent) return redirect(res, "/operations/event/" + match.event);
      const current = await airtable('Staff/' + match.staff);
      const project = await fetchEvent(airtable, match.event, true);
      if (current?.fields?.Active !== true || !hasEventAccess(project, match.staff, match.role)) {
        return page(res, 404, 'Commessa non disponibile');
      }
      const value = await new EncryptJWT({ event: match.event, staff: match.staff, role: match.role })
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
        .setIssuer(origin).setAudience(linkAudience).setIssuedAt().setExpirationTime(match.end).encrypt(linkKey);
      res.setHeader('Set-Cookie', cookie(linkSession, value, age));
      return redirect(res, '/operations/event/' + match.event);
    } catch { return page(res, 503, 'Scheda temporaneamente non disponibile'); }
  }
  if (requested && eventCookie && requested[1] !== entraOnlyEvent) {
    if (linkKey.length !== 32 || !process.env.AIRTABLE_READ_TOKEN) return page(res, 503, 'Scheda temporaneamente non disponibile');
    let claims;
    try {
      claims = (await jwtDecrypt(eventCookie, linkKey, {
        issuer: origin, audience: linkAudience, keyManagementAlgorithms: ['dir'],
        contentEncryptionAlgorithms: ['A256GCM'], requiredClaims: ['exp']
      })).payload;
    } catch {
      res.setHeader('Set-Cookie', cookie(linkSession, '', 0));
      return page(res, 404, 'Link scaduto o non disponibile');
    }
    if (claims.event !== requested[1] || !recordId.test(claims.staff ?? '')) {
      return page(res, 404, 'Commessa non disponibile');
    }
    try {
      const current = await airtable('Staff/' + claims.staff);
      if (current?.fields?.Active !== true) return page(res, 404, 'Commessa non disponibile');
      const project = await fetchEvent(airtable, requested[1], Boolean(file));
      const role = claims.role ?? 'technician';
      if (!hasEventAccess(project, claims.staff, role)) return page(res, 404, 'Commessa non disponibile');
      if (file) {
        const url = downloadUrl(project, file[2]);
        return url ? redirect(res, url) : page(res, 404, 'File non disponibile');
      }
      const details = await loadEventDetails(airtable, project, claims.staff, role);
      return page(res, 200, project.fields['Project Name'] || 'Commessa', renderEventBody(project, details, false), { workspace: "event-link", event: project.fields });
    } catch {
      return page(res, 503, 'Scheda temporaneamente non disponibile');
    }
  }
  if (requested && !process.env.ENTRA_CLIENT_ID) return page(res, 404, 'Apri il link ricevuto via email');

  const tenant = process.env.ENTRA_TENANT_ID;
  const clientId = process.env.ENTRA_CLIENT_ID;
  const key = Buffer.from(process.env.MSR_SESSION_KEY || '', 'base64url');
  if (!uuid.test(tenant ?? '') || !uuid.test(clientId ?? '') || key.length !== 32 ||
      !process.env.ENTRA_PRIVATE_KEY || !process.env.ENTRA_CERTIFICATE || !process.env.AIRTABLE_READ_TOKEN) {
    return page(res, 503, 'Collaudo in configurazione');
  }
  const cookies = new Map((req.headers.cookie || '').split('; ').map(value => value.split('=')));
  function seal(payload, purpose, age) {
    return new EncryptJWT(payload).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setIssuer(origin).setAudience(purpose).setIssuedAt().setExpirationTime(age + 's').encrypt(key);
  }
  async function unseal(name) {
    const value = cookies.get(name);
    if (!value) return null;
    try {
      return (await jwtDecrypt(value, key, {
        issuer: origin, audience: name, keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM']
      })).payload;
    } catch { return null; }
  }

  try {
    if (path === '/auth/login') {
      const verifier = oidc.randomPKCECodeVerifier();
      const state = oidc.randomState();
      const nonce = oidc.randomNonce();
      const destination = safeReturn(url.searchParams.get('next'));
      const location = oidc.buildAuthorizationUrl(await config(tenant, clientId), {
        redirect_uri: callback, scope: 'openid profile',
        code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        state, nonce
      });
      res.setHeader('Set-Cookie', cookie(transaction, await seal({ verifier, state, nonce, destination }, transaction, 300), 300));
      return redirect(res, location.href);
    }
    if (path === '/auth/callback') {
      const pending = await unseal(transaction);
      res.setHeader('Set-Cookie', cookie(transaction, '', 0));
      if (!pending) return page(res, 401, 'Accesso scaduto', '<a href="/auth/login">Riprova</a>');
      let claims;
      try {
        const tokens = await oidc.authorizationCodeGrant(await config(tenant, clientId), new URL(callback + url.search), {
          pkceCodeVerifier: pending.verifier, expectedState: pending.state, expectedNonce: pending.nonce, idTokenExpected: true
        });
        claims = tokens.claims();
      } catch {
        return page(res, 401, 'Accesso Microsoft non completato', '<a href="/auth/login">Riprova</a>');
      }
      const staff = claims?.tid === tenant && await findStaff(claims.tid, claims.oid);
      if (!staff) return page(res, 403, 'Accesso Operations non attivo');
      const value = await seal({ staff, tid: claims.tid, oid: claims.oid, sid: randomBytes(16).toString('base64url') }, session, 28800);
      res.setHeader('Set-Cookie', [cookie(transaction, '', 0), cookie(session, value, 28800)]);
      return redirect(res, safeReturn(pending.destination));
    }

    const match = requested;
    if (path !== '/' && path !== '/operations' && !match) return page(res, 404, 'Pagina non disponibile');
    const login = '/auth/login?next=' + encodeURIComponent(safeReturn(file ? '/operations/event/' + file[1] : path));
    const identity = await unseal(session);
    if (!identity) return page(res, 401, 'Accedi a Operations', '', { login });
    if (identity.tid !== tenant || await findStaff(identity.tid, identity.oid) !== identity.staff) {
      res.setHeader('Set-Cookie', cookie(session, '', 0));
      return page(res, 403, 'Accesso Operations non attivo');
    }
    res.setHeader('Referrer-Policy', 'same-origin');
    if (match) {
      const project = await fetchEvent(airtable, match[1], Boolean(file));
      if (!assignedTo(project, identity.staff)) return page(res, 404, 'Commessa non disponibile',
        '<a class="action" href="/operations">Torna alle mie commesse</a>', { workspace: 'event' });
      if (file) {
        const url = downloadUrl(project, file[2]);
        return url ? redirect(res, url) : page(res, 404, 'File non disponibile');
      }
      const details = await loadEventDetails(airtable, project, identity.staff);
      return page(res, 200, project.fields['Project Name'] || 'Commessa', renderEventBody(project, details), { workspace: 'event', event: project.fields });
    }
    const projects = await projectsFor(identity.staff);
    const projectList = await renderProjectList(airtable, projects, identity.staff);
    return page(res, 200, 'Le mie commesse', projectList, { workspace: 'projects' });
  } catch {
    return page(res, 503, 'Operations temporaneamente non disponibile');
  }
}
