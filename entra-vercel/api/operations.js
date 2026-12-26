import { X509Certificate, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import * as oidc from 'openid-client';
import { EncryptJWT, jwtDecrypt, importPKCS8 } from 'jose';
import { eventRole, fetchProjects, downloadUrl, fetchEvent, loadEventDetails, renderEventBody, renderProjectList } from '../lib/event-details.js';
import { operationsPage, styleHash } from '../lib/operations-layout.js';

const origin = 'https://msr-operations-entra.vercel.app';
const callback = origin + '/auth/callback';
const base = 'https://api.airtable.com/v0/appYzEN4yJpYopKBe/';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const eventPath = /^\/operations\/event\/(rec[a-zA-Z0-9]{14})$/;
const filePath = /^\/operations\/event\/(rec[a-zA-Z0-9]{14})\/file\/(att[a-zA-Z0-9]{14})$/;
const cookie = (name, value, age) => name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age;
const transaction = '__Host-msr_login';
const session = '__Host-msr_session';
const linkSession = '__Host-msr_event';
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

// Pace requests sharing a warm function instance. Never cache authorization results.
let nextRead = 0;
async function airtable(table, options) {
  const now = Date.now();
  const wait = Math.max(0, nextRead - now);
  if (wait > 5000) throw new Error('Airtable busy');
  nextRead = now + wait + 210;
  if (wait) await new Promise(resolve => setTimeout(resolve, wait));
  const url = new URL(table, base);
  if (options) url.search = options;
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + process.env.AIRTABLE_READ_TOKEN },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
    cache: 'no-store'
  });
  if (response.status === 404) return null;
  if (response.status === 429) nextRead = Date.now() + 30000;
  if (!response.ok) throw new Error('Airtable unavailable');
  return response.json();
}

async function findStaff(tid, oid) {
  if (!uuid.test(tid ?? '') || !uuid.test(oid ?? '')) return null;
  const query = new URLSearchParams({
    filterByFormula: 'AND({entra_tid}="' + tid + '",{entra_oid}="' + oid + '",{Active}=1)',
    maxRecords: '2'
  });
  for (const field of ['Active', 'entra_tid', 'entra_oid', 'Progetti assegnati', 'Progetti gestiti', 'Rimosso da Entra']) query.append('fields[]', field);
  const found = await airtable('Staff', query);
  if (found?.records?.length !== 1) return null;
  const person = found.records[0];
  const fields = person.fields;
  if (!recordId.test(person.id) || fields.Active !== true || fields['Rimosso da Entra'] ||
      fields.entra_tid !== tid || fields.entra_oid !== oid) return null;
  return person;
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

function expireSessions() {
  return [session, transaction, linkSession].map(name => cookie(name, '', 0));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'sha256-${styleHash}'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const url = new URL(req.url, origin);
  const path = typeof req.query?.route === 'string' ? req.query.route : url.pathname;
  if (req.method === 'POST' && path === '/auth/logout' && req.headers.origin === origin) {
    res.setHeader('Set-Cookie', expireSessions());
    return redirect(res, '/');
  }
  if (req.method !== 'GET') return page(res, 405, 'Metodo non disponibile');

  const file = filePath.exec(path);
  const event = eventPath.exec(path);
  const requested = event || file;
  // Legacy links resolve only a destination. Authorization always uses the signed-in identity.
  const short = shortPath.exec(path);
  if (short) {
    if (!process.env.AIRTABLE_READ_TOKEN) return page(res, 503, 'Scheda temporaneamente non disponibile');
    try {
      const match = await resolveShortLink(short[1]);
      if (!match || !recordId.test(match.event) || !recordId.test(match.staff) ||
          !['technician', 'manager'].includes(match.role) ||
          !Number.isSafeInteger(match.end) || match.end <= Date.now() / 1000) {
        return page(res, 404, 'Link scaduto o non disponibile');
      }
      return redirect(res, '/operations/event/' + match.event);
    } catch {
      return page(res, 503, 'Scheda temporaneamente non disponibile');
    }
  }

  const tenant = process.env.ENTRA_TENANT_ID;
  const clientId = process.env.ENTRA_CLIENT_ID;
  const key = Buffer.from(process.env.MSR_SESSION_KEY || '', 'base64url');
  if (!uuid.test(tenant ?? '') || !uuid.test(clientId ?? '') || key.length !== 32 ||
      !process.env.ENTRA_PRIVATE_KEY || !process.env.ENTRA_CERTIFICATE || !process.env.AIRTABLE_READ_TOKEN) {
    return page(res, 503, 'Operations temporaneamente non disponibile');
  }
  const cookies = new Map((req.headers.cookie || '').split(/;\s*/).map(value => value.split('=')));
  function seal(payload, purpose, age) {
    return new EncryptJWT(payload).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setIssuer(origin).setAudience(purpose).setIssuedAt().setExpirationTime(age + 's').encrypt(key);
  }
  async function unseal(name) {
    const value = cookies.get(name);
    if (!value) return null;
    try {
      return (await jwtDecrypt(value, key, {
        issuer: origin, audience: name, keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'], requiredClaims: ['exp']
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
        redirect_uri: callback, scope: 'openid profile', prompt: 'select_account',
        code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        state, nonce
      });
      res.setHeader('Set-Cookie', cookie(transaction, await seal({ verifier, state, nonce, destination }, transaction, 300), 300));
      return redirect(res, location.href);
    }
    if (path === '/auth/callback') {
      const pending = await unseal(transaction);
      res.setHeader('Set-Cookie', expireSessions());
      if (!pending) return page(res, 401, 'Accesso scaduto', '<a href="/auth/login">Riprova</a>');
      let claims;
      try {
        const tokens = await oidc.authorizationCodeGrant(await config(tenant, clientId), new URL(callback + url.search), {
          pkceCodeVerifier: pending.verifier, expectedState: pending.state, expectedNonce: pending.nonce, idTokenExpected: true
        });
        claims = tokens.claims();
      } catch {
        const destination = encodeURIComponent(safeReturn(pending.destination));
        return page(res, 401, 'Accesso Microsoft non completato',
          '<a href="/auth/login?next=' + destination + '">Riprova</a>');
      }
      const staff = claims?.tid === tenant && await findStaff(claims.tid, claims.oid);
      if (!staff) return page(res, 403, 'Accesso Operations non attivo');
      const value = await seal({ staff: staff.id, tid: claims.tid, oid: claims.oid, sid: randomBytes(16).toString('base64url') }, session, 28800);
      res.setHeader('Set-Cookie', [cookie(transaction, '', 0), cookie(linkSession, '', 0), cookie(session, value, 28800)]);
      return redirect(res, safeReturn(pending.destination));
    }

    const match = requested;
    if (path !== '/' && path !== '/operations' && !match) return page(res, 404, 'Pagina non disponibile');
    const login = '/auth/login?next=' + encodeURIComponent(safeReturn(file ? '/operations/event/' + file[1] : path));
    const identity = await unseal(session);
    if (!identity) return page(res, 401, 'Accedi a Operations', '', { login });
    const person = identity.tid === tenant && await findStaff(identity.tid, identity.oid);
    if (!person || person.id !== identity.staff) {
      res.setHeader('Set-Cookie', expireSessions());
      return page(res, 403, 'Accesso Operations non attivo');
    }
    res.setHeader('Referrer-Policy', 'same-origin');
    if (match) {
      const project = await fetchEvent(airtable, match[1], Boolean(file));
      const role = eventRole(project, identity.staff);
      if (!role) return page(res, 404, 'Commessa non disponibile',
        '<a class="action" href="/operations">Torna alle mie commesse</a>', { workspace: 'event' });
      if (file) {
        const url = downloadUrl(project, file[2]);
        return url ? redirect(res, url) : page(res, 404, 'File non disponibile');
      }
      const details = await loadEventDetails(airtable, project, identity.staff, role);
      return page(res, 200, project.fields['Project Name'] || 'Commessa', renderEventBody(project, details), { workspace: 'event', event: project.fields });
    }
    const projects = await fetchProjects(airtable, person);
    const projectList = await renderProjectList(airtable, projects, identity.staff);
    return page(res, 200, 'Le mie commesse', projectList, { workspace: 'projects' });
  } catch {
    res.setHeader('Retry-After', '30');
    return page(res, 503, 'Operations temporaneamente non disponibile');
  }
}
