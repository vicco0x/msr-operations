import { createHash, randomBytes } from 'node:crypto';

// Only generates random values. Registration and scope live in the private Airtable table.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const count = Number(req.query.count);
  if (req.method !== 'POST' || !Number.isInteger(count) || count < 1 || count > 25) {
    return res.status(400).json({ error: 'invalid_request' });
  }
  const codes = Array.from({ length: count }, () => {
    const code = randomBytes(16).toString('hex');
    return { code, hash: createHash('sha256').update(code).digest('hex') };
  });
  return res.status(200).json({ codes });
}
