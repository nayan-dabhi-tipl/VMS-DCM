// admin-users: the admin adds users, resets passwords and disables or enables users.
// Only an active admin who has already changed the first password can call it.
// Actions (POST JSON):
//   { action: 'create', name, user_id, role, parking_id, gate_id, password }
//   { action: 'reset', id, password }        not for the caller (use Change password)
//   { action: 'set_active', id, active }     not for the caller; the database keeps one active admin
// Passwords are never saved here or written to the log.
// Deploy with "Verify JWT" off: the function checks the caller itself with auth.getUser.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

// A User ID signs in as <user id>@ID_DOMAIN.
// KEEP THIS THE SAME AS ID_DOMAIN IN js/config.js, or users cannot sign in with their User ID.
const ID_DOMAIN = 'vms.tavishinfotech.com';
// Same rule as USER_ID_RULE in js/config.js: 3 to 40 characters, a-z, 0-9, dot, _ and -.
const USER_ID_RULE = /^[a-z0-9._-]{3,40}$/;
const ROLES = ['admin', 'guard', 'gps', 'safety', 'qad', 'sales', 'marketing', 'gate'];
const AT_PARKING = ['guard', 'gps', 'safety'];
const BAN_FOREVER = '876000h'; // about 100 years

const URL = Deno.env.get('SUPABASE_URL') ?? '';
// New API keys come as JSON ({"default": "sb_..."}); the old name is a fallback.
const secretKey = () => {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default; if (k) return k as string; } catch { /* use the fallback */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
};
const SECRET = secretKey();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (status: number, error: string) => reply(status, { error });
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const badPassword = (p: string) =>
  p.length < 8 ? 'The temporary password must have at least 8 characters.'
  : new TextEncoder().encode(p).length > 72 ? 'The temporary password is too long.' : '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'Use POST.');
  if (!URL || !SECRET) return fail(500, 'The server is not set up.');
  try {
    const admin = createClient(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

    // Who is calling: an active admin whose first password change is done.
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    const { data: who } = jwt ? await admin.auth.getUser(jwt) : { data: { user: null } };
    if (!who?.user) return fail(401, 'Please sign in again.');
    const { data: me, error: meErr } = await admin.from('profiles')
      .select('id, role, active, must_change_password').eq('id', who.user.id).maybeSingle();
    if (meErr) throw meErr;
    if (!me?.active || me.role !== 'admin' || me.must_change_password) return fail(403, 'Only the admin can do this.');

    const body = await req.json().catch(() => ({}));
    const action = str(body?.action);

    if (action === 'create') {
      const name = str(body.name).trim();
      const userId = str(body.user_id).trim().toLowerCase();
      const role = str(body.role);
      const password = str(body.password);
      const parkingId = AT_PARKING.includes(role) ? str(body.parking_id) : '';
      const gateId = role === 'gate' ? str(body.gate_id) : '';
      if (!name || name.length > 80) return fail(400, 'Enter the name.');
      if (!USER_ID_RULE.test(userId)) return fail(400, 'User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -.');
      if (!ROLES.includes(role)) return fail(400, 'Choose a role.');
      if (AT_PARKING.includes(role) && !parkingId) return fail(400, 'Choose a parking.');
      if (role === 'gate' && !gateId) return fail(400, 'Choose a gate.');
      const pwErr = badPassword(password);
      if (pwErr) return fail(400, pwErr);

      const { data: taken } = await admin.from('profiles').select('id').eq('user_id', userId).maybeSingle();
      if (taken) return fail(400, 'This User ID already exists.');
      if (parkingId) {
        const { data } = await admin.from('parkings').select('id').eq('id', parkingId).maybeSingle();
        if (!data) return fail(400, 'This parking no longer exists.');
      }
      if (gateId) {
        const { data } = await admin.from('gates').select('id').eq('id', gateId).maybeSingle();
        if (!data) return fail(400, 'This gate no longer exists.');
      }

      const { data: made, error: makeErr } = await admin.auth.admin.createUser({
        email: `${userId}@${ID_DOMAIN}`, password, email_confirm: true,
      });
      if (makeErr || !made?.user) {
        if (makeErr?.code === 'weak_password') return fail(400, 'This password is too weak. Choose another one.');
        if (makeErr?.code === 'email_exists' || makeErr?.code === 'user_already_exists') return fail(400, 'This User ID already exists.');
        console.error('create user failed', userId, makeErr?.code, makeErr?.message);
        return fail(500, 'The user could not be added. Try again.');
      }
      const { error: profErr } = await admin.from('profiles').insert({
        id: made.user.id, user_id: userId, name, role,
        parking_id: parkingId || null, gate_id: gateId || null, active: true, must_change_password: true,
      });
      if (profErr) {
        // Do not leave a login without a profile.
        await admin.auth.admin.deleteUser(made.user.id);
        console.error('profile insert failed', userId, profErr.code, profErr.message);
        return fail(400, profErr.code === '23505' ? 'This User ID already exists.' : 'The user could not be added. Try again.');
      }
      return reply(200, { ok: true });
    }

    if (action === 'reset' || action === 'set_active') {
      const id = str(body.id);
      if (id === me.id) {
        return fail(400, action === 'reset' ? 'Use Change password for your own password.' : 'You cannot disable your own user.');
      }
      const { data: target } = await admin.from('profiles').select('id').eq('id', id).maybeSingle();
      if (!target) return fail(404, 'User not found.');

      if (action === 'reset') {
        const password = str(body.password);
        const pwErr = badPassword(password);
        if (pwErr) return fail(400, pwErr);
        // Flag first: if the password step then fails, the user only has to choose a new password.
        const { error: flagErr } = await admin.from('profiles').update({ must_change_password: true }).eq('id', id);
        if (flagErr) throw flagErr;
        // Setting the password also signs the user out on every device.
        const { error: setErr } = await admin.auth.admin.updateUserById(id, { password });
        if (setErr) {
          return fail(400, setErr.code === 'weak_password' ? 'This password is too weak. Choose another one.' : 'The password could not be reset. Try again.');
        }
        return reply(200, { ok: true });
      }

      const active = body.active === true;
      // The database refuses to disable the last active admin.
      const { error: actErr } = await admin.from('profiles').update({ active }).eq('id', id);
      if (actErr) {
        if (/one active admin/i.test(actErr.message)) return fail(400, 'At least one active admin is required.');
        throw actErr;
      }
      // Also block or allow the login itself; a ban signs the user out.
      const { error: banErr } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? 'none' : BAN_FOREVER });
      if (banErr) {
        console.error('ban change failed', id, banErr.message);
        return fail(500, active ? 'The user is enabled, but the login is still blocked. Try again.' : 'The user is disabled, but the login is not blocked yet. Try again.');
      }
      return reply(200, { ok: true });
    }

    return fail(400, 'Unknown action.');
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return fail(500, 'Something went wrong. Try again.');
  }
});
