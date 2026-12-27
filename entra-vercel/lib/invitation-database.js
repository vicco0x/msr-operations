// Supply the CA as a Vercel secret when IT uses a private certificate authority.
export function invitationDatabaseOptions(env) {
  const url = new URL(env.INVITE_DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
      !url.username || !url.password || url.pathname.length < 2) {
    throw new Error('Missing PostgreSQL connection details');
  }
  for (const [option, value] of url.searchParams) {
    if (option !== 'sslmode' || !['require', 'verify-full'].includes(value)) {
      throw new Error('Unsupported PostgreSQL option');
    }
  }
  // Pass TLS configuration separately so URL options cannot replace certificate verification.
  url.search = '';
  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true, ca: env.INVITE_DATABASE_CA || undefined },
    max: 2,
    connectionTimeoutMillis: 5000,
    statement_timeout: 6000,
    query_timeout: 7000,
    idleTimeoutMillis: 10000
  };
}
