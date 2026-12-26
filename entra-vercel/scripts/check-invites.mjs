const secret = process.env.INVITE_HOOK_SECRET;
if (!secret || secret.length < 32) throw new Error('Configura INVITE_HOOK_SECRET');
const response = await fetch('https://msr-operations-entra.vercel.app/hooks/invita', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Hook-Secret': secret },
  redirect: 'error',
  signal: AbortSignal.timeout(25000),
  body: JSON.stringify({ action: 'check' })
});
const { status, enabled, checks } = await response.json();
console.log({ status, enabled, checks });
if (!response.ok || status !== 'checked' || enabled !== false ||
    !checks?.staffRead || !checks.database || !checks.microsoftToken) {
  process.exitCode = 1;
}
