import { X509Certificate, createHash, timingSafeEqual } from 'node:crypto';
import { importPKCS8 } from 'jose';
import * as oidc from 'openid-client';
import pg from 'pg';
import { inviteFreelancer, ledger, runInvitationRetries } from '../lib/invitations.js';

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
      redirect: 'error'
    });
    if (response.status === 404 && !fields) return null;
    if (!response.ok) throw new Error('Staff request failed');
    return (await response.json()).fields;
  }
  return { read: id => request(id), link: (id, fields) => request(id, fields) };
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
    return (await oidc.clientCredentialsGrant(config, { scope: 'https://graph.microsoft.com/.default' })).access_token;
  }
  return {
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
    if (env.INVITES_ENABLED !== 'true') return res.status(503).json({ status: 'disabled' });
    const presented = req.headers['x-hook-secret'];
    if (!env.INVITE_HOOK_SECRET || typeof presented !== 'string' ||
      !timingSafeEqual(digest(presented), digest(env.INVITE_HOOK_SECRET))) {
      return res.status(403).json({ status: 'forbidden' });
    }
    const retryBatch = req.body?.action === 'retry_due';
    const id = req.body?.recordId;
    if (!retryBatch && typeof id !== 'string') return res.status(400).json({ status: 'invalid_record' });
    try {
      const service = getService();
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
  if (keys.some(key => !env[key]) || env.INVITE_CLIENT_ID === env.ENTRA_CLIENT_ID) throw new Error('Missing provisioning configuration');
  pool ??= new pg.Pool({ connectionString: env.INVITE_DATABASE_URL, max: 2, connectionTimeoutMillis: 5000 });
  const journal = ledger(pool);
  const invite = inviteFreelancer({ staff: airtable(env.INVITE_AIRTABLE_TOKEN), graph: graph(env), journal, tenant: env.ENTRA_TENANT_ID });
  return { invite, retry: () => runInvitationRetries(journal, invite) };
});
