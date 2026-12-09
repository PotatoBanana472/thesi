// Mint a sign-in code for a test account via the Supabase admin API (no email sent). The app uses PKCE, so an
// admin magic link (implicit tokens) won't sign in; type this 6-digit code on the sign-in screen instead.
// Usage: node scripts/dev-signin-link.mjs <path-to-.env.local> <email>   -> prints only the code (a secret; pipe it, don't log it).
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync(process.argv[2], 'utf8').split(/\r?\n/)
  .filter((l) => l.includes('=') && !l.startsWith('#'))
  .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
const url = env.EXPO_PUBLIC_SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ type: 'magiclink', email: process.argv[3] }),
});
const j = await res.json();
if (!res.ok) { console.error(res.status, j.msg ?? j.error_description ?? j.error); process.exit(1); }
console.log(j.email_otp ?? j.properties?.email_otp);
