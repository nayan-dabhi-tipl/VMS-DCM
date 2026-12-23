// change-password: the signed-in user sets a new password.
// Checks: active user, at least 8 characters, different from the old password,
// and the current password for a normal change (not needed for the first change after login).
// Then it sets the password, clears must_change_password and signs out the other devices.
// Old passwords are checked with a test sign-in, so the function never reads auth.users.
// Deploy with "Verify JWT" off: the function checks the caller itself with auth.getUser.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const URL = Deno.env.get('SUPABASE_URL') ?? '';
// New API keys come as JSON ({"default": "sb_..."}); the old names are a fallback.
const key = (many: string, one: string) => {
  try { const k = JSON.parse(Deno.env.get(many) ?? '{}').default; if (k) return k as string; } catch { /* use the fallback */ }
  return Deno.env.get(one) ?? '';
};
const SECRET = key('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const PUBLISHABLE = key('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, error: string) => reply(status, { error });

class Busy extends Error {}

// True when this email and password can sign in. The test session is signed out at once
// (and the final "sign out other devices" removes it anyway).
async function passwordWorks(email: string, password: string) {
  const test = createClient(URL, PUBLISHABLE, { auth: NO_SESSION });
  const { data, error } = await test.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'invalid_credentials') return false;
    if (error.status === 429) throw new Busy();
    throw error;
  }
  await test.auth.signOut({ scope: 'local' });
  return !!data.session;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'Use POST.');
  if (!URL || !SECRET || !PUBLISHABLE) return fail(500, 'The server is not set up.');
  try {
    const admin = createClient(URL, SECRET, { auth: NO_SESSION });
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    const { data: who } = jwt ? await admin.auth.getUser(jwt) : { data: { user: null } };
    const user = who?.user;
    if (!user?.email) return fail(401, 'Please sign in again.');

    const body = await req.json().catch(() => ({}));
    const current = typeof body?.current === 'string' ? body.current : '';
    const next = typeof body?.password === 'string' ? body.password : '';

    const { data: me, error: meErr } = await admin.from('profiles')
      .select('active, must_change_password').eq('id', user.id).maybeSingle();
    if (meErr) throw meErr;
    if (!me?.active) return fail(401, 'Please sign in again.');

    if (next.length < 8) return fail(400, 'The new password must have at least 8 characters.');
    if (new TextEncoder().encode(next).length > 72) return fail(400, 'The new password is too long.');
    if (!me.must_change_password) {
      if (!current) return fail(400, 'Enter your current password.');
      if (current === next) return fail(400, 'The new password must be different from the old one.');
      if (!(await passwordWorks(user.email, current))) return fail(400, 'The current password is wrong.');
    }
    // If the new password already signs in, it is the same as the old one.
    if (await passwordWorks(user.email, next)) return fail(400, 'The new password must be different from the old one.');

    const { error: setErr } = await admin.auth.admin.updateUserById(user.id, { password: next });
    if (setErr) {
      return fail(400, setErr.code === 'weak_password' ? 'This password is too weak. Choose another one.' : 'The password could not be changed. Try again.');
    }
    // Password is set: clear the flag right after it (one retry for a short network problem).
    let flag = await admin.from('profiles').update({ must_change_password: false }).eq('id', user.id);
    if (flag.error) flag = await admin.from('profiles').update({ must_change_password: false }).eq('id', user.id);
    if (flag.error) {
      console.error('flag not cleared', user.id, flag.error.message);
      return fail(500, 'The password is changed, but the setup did not finish. Choose another new password and save again.');
    }
    // Keep only this device signed in.
    const { error: outErr } = await admin.auth.admin.signOut(jwt, 'others');
    if (outErr) console.error('sign out others failed', user.id, outErr.message);
    return reply(200, { ok: true });
  } catch (e) {
    if (e instanceof Busy) return fail(429, 'Too many tries. Wait a few minutes and try again.');
    console.error(e);
    return fail(500, 'Something went wrong. Try again.');
  }
});
