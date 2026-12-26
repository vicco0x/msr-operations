import { X509Certificate, createHash, timingSafeEqual, createPrivateKey } from 'node:crypto';
import { importPKCS8 } from 'jose';
import * as oidc from 'openid-client';
import pg from 'pg';
import { invitationDatabaseOptions } from '../lib/invitation-database.js';
import { inviteFreelancer, ledger, recordIdPattern, runInvitationRetries } from '../lib/invitations.js';

const base = 'https://api.airtable.com/v0/appYzEN4yJpYopKBe/tblyavHvuRMgheAtn/';
const destination = 'https://msr-operations-entra.vercel.app/operations';
let pool;

const digest = value => createHash('sha256').update(value).digest();

function airtable(token) {
  async function request(id, fields) {
    const response = await fetch(base + id, {
      method: fields ? 'PATCH' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: fields ? JSON.stringify({ fields }) : undefined,
      signal: AbortSignal.timeout(6000),
      cache: 'no-store', redirect: 'error'
    });
    if (response.status === 404 && !fields) return null;
    if (!response.ok) throw new Error('Staff request failed');
    return (await response.json()).fields;
  }
  async function list(query) {
    const data = await fetch(base.slice(0, -1) + '?' + query, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(6000),
      redirect: 'error', cache: 'no-store'
    });
    if (!data.ok) throw new Error('Staff check failed');
    const { records } = await data.json();
    if (!Array.isArray(records)) throw new Error('Staff records missing');
    return records;
  }
  async function check() {
    const query = new URLSearchParams({filterByFormula: 'FALSE()', maxRecords: '1'});
    for (const field of ['Name', 'Active', 'Email', 'Employment Type', 'entra_oid', 'entra_tid', 'Invitato il', 'Rimosso da Entra']) {
      query.append('fields[]', field);
    }
    await list(query);
  }
  async function identityInUse(id, oid) {
    const query = new URLSearchParams({
      filterByFormula: 'AND({entra_oid}="' + oid + '",RECORD_ID()!="' + id + '")',
      maxRecords: '1', 'fields[]': 'entra_oid'
    });
    return (await list(query)).length > 0;
  }
  return { read: id => request(id), link: request, identityInUse, check };
}

function graph(env) {
  async function token() {
    const key = await importPKCS8(env.INVITE_PRIVATE_KEY, 'PS256');
    const certificate = new X509Certificate(env.INVITE_CERTIFICATE);
    const thumbprint = createHash('sha256').update(certificate.raw).digest('base64url');
    const config = await oidc.discovery(
      new URL('https://login.microsoftonline.com/' + env.ENTRA_TENANT_ID + '/v2.0'),
      env.INVITE_CLIENT_ID,
      { token_endpoint_auth_method: 'private_key_jwt' },
      oidc.PrivateKeyJwt(key, {[oidc.modifyAssertion]: header => { header['x5t#S256'] = thumbprint; }})
    );
    const grant = await oidc.clientCredentialsGrant(config, { scope: 'https://graph.microsoft.com/.default' });
    if (!grant.access_token) throw new Error('Microsoft token unavailable');
    return grant.access_token;
  }
  return {
    async check() { await token(); },
    async invite(email, name) {
      let access;
      try {
        access = await token();
      } catch {
        // Graph was never called, so a retry is safe.
        return { status: 'retry', seconds: 3600 };
      }
      const response = await fetch('https://graph.microsoft.com/v1.0/invitations', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invitedUserEmailAddress: email, invitedUserDisplayName: name || undefined,
          inviteRedirectUrl: destination, sendInvitationMessage: true
        }),
        signal: AbortSignal.timeout(12000),
        redirect: 'error'
      });
      if (response.status === 429) {
        const after = response.headers.get('Retry-After');
        const seconds = /^\d+$/.test(after ?? '') ? Number(after) : (Date.parse(after) - Date.now()) / 1000;
        return { status: 'retry', seconds: Math.min(2147483647, Math.max(3600, Math.ceil(seconds) || 0)) };
      }
      if (response.status !== 201) return { status: 'review' };
      return { oid: (await response.json()).invitedUser?.id };
    }
  };
}

export function inviteHook(env, getService) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ status: 'method_not_allowed' });
    const checkOnly = req.body?.action === 'check';
    if (!checkOnly && env.INVITES_ENABLED !== 'true') return res.status(503).json({ status: 'disabled' });
    const presented = req.headers['x-hook-secret'];
    if (!env.INVITE_HOOK_SECRET || env.INVITE_HOOK_SECRET.length < 32 || typeof presented !== 'string' ||
      !timingSafeEqual(digest(presented), digest(env.INVITE_HOOK_SECRET))) {
      return res.status(403).json({ status: 'forbidden' });
    }
    const retryBatch = req.body?.action === 'retry_due';
    if (!req.body || typeof req.body !== 'object' || Object.keys(req.body).length !== 1) {
      return res.status(400).json({ status: 'invalid_record' });
    }
    const id = req.body?.recordId;
    if (!checkOnly && !retryBatch && (typeof id !== 'string' || !recordIdPattern.test(id))) {
      return res.status(400).json({ status: 'invalid_record' });
    }
    try {
      const service = getService();
      if (checkOnly) {
        const checks = await service.check();
        const ok = Object.values(checks).every(value => value === true);
        return res.status(ok ? 200 : 503).json({
          status: ok ? 'checked' : 'check_failed', enabled: env.INVITES_ENABLED === 'true', checks
        });
      }
      const result = retryBatch
        ? { status: 'completed', results: await service.retry() }
        : await service.invite(id);
      return res.status(result.status === 'invalid_record' ? 400 : 200).json(result);
    } catch {
      return res.status(503).json({ status: 'service_unavailable' });
    }
  };
}

export default inviteHook(process.env, () => {
  const env = process.env;
  const keys = ['INVITE_AIRTABLE_TOKEN', 'INVITE_DATABASE_URL', 'ENTRA_TENANT_ID',
    'INVITE_CLIENT_ID', 'INVITE_PRIVATE_KEY', 'INVITE_CERTIFICATE'];
  if (keys.some(key => !env[key]) || env.ENTRA_TENANT_ID !== '8a13ee82-2e25-4f16-aa6f-af4eac8a1125' ||
      env.INVITE_CLIENT_ID !== 'cdb2c916-d24d-4784-92c7-a196b52447f2' ||
      env.INVITE_CLIENT_ID === env.ENTRA_CLIENT_ID || env.INVITE_AIRTABLE_TOKEN === env.AIRTABLE_READ_TOKEN) {
    throw new Error('Invalid provisioning configuration');
  }
  const certificate = new X509Certificate(env.INVITE_CERTIFICATE);
  if (!certificate.checkPrivateKey(createPrivateKey(env.INVITE_PRIVATE_KEY)) ||
      Date.now() < Date.parse(certificate.validFrom) || Date.now() >= Date.parse(certificate.validTo) ||
      certificate.fingerprint256 === new X509Certificate(env.ENTRA_CERTIFICATE).fingerprint256) {
    throw new Error('Invalid invitation certificate');
  }
  if (!pool) {
    pool = new pg.Pool(invitationDatabaseOptions(env));
    pool.on('error', () => console.error('MSR invitation database connection closed'));
  }
  const journal = ledger(pool);
  const staff = airtable(env.INVITE_AIRTABLE_TOKEN);
  const microsoft = graph(env);
  const invite = inviteFreelancer({ staff, graph: microsoft, journal, tenant: env.ENTRA_TENANT_ID });
  async function check() {
    const [airtableCheck, databaseCheck, tokenCheck] = await Promise.allSettled([
      staff.check(), journal.check(), microsoft.check()
    ]);
    return {
      staffRead: airtableCheck.status === 'fulfilled',
      database: databaseCheck.status === 'fulfilled',
      microsoftToken: tokenCheck.status === 'fulfilled'
    };
  }
  return { invite, check, retry: () => runInvitationRetries(journal, invite) };
});
