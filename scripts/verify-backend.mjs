// Read-only checks. Never prints keys, tokens, records or response bodies.
try { process.loadEnvFile('.env.local'); } catch { /* CI can supply environment variables. */ }
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) {
  console.error('Configure the dedicated Recipe Spot Supabase URL and publishable key.');
  process.exit(1);
}
const checks = [
  ['Public recipe reads', '/rest/v1/recipes?select=id&limit=1', 'GET', [200]],
  ['Public profile reads', '/rest/v1/profiles?select=id&limit=1', 'GET', [200]],
  ['Auth settings', '/auth/v1/settings', 'GET', [200]],
  ...['kitchen-assistant', 'delete-account'].map(name => [name + ' deployment/preflight', '/functions/v1/' + name, 'OPTIONS', [200, 204]]),
  ['Assistant rejects missing sessions', '/functions/v1/kitchen-assistant', 'POST', [401]],
  ['Private cleanup endpoint', '/functions/v1/cleanup-photos', 'POST', [401]],
];
let failed = false;
for (const [label, path, method, expected] of checks) {
  try {
    const response = await fetch(url + path, { method, headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
    await response.body?.cancel();
    const ok = expected.includes(response.status);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: HTTP ${response.status}`);
    failed ||= !ok;
  } catch { console.log(`FAIL ${label}: connection failed`); failed = true; }
}
console.log('These checks do not verify migrations, RLS, email delivery, signed-in actions or AI responses.');
process.exitCode = failed ? 1 : 0;
