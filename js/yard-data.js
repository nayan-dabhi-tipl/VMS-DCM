/* Data for the 3D yard. Two sources with the same shape:
   - liveSource(): the real Supabase project, through store.js (same login, same database functions, same security rules)
   - demoSource(): sample data in this page only, with the same business rules as the database functions
   A truck looks like toTruck() in store.js. The 3D page never decides a status, it only shows it. */

export const ZONES = {
  check: { label: 'Checks', color: '#d98407' },
  qad: { label: 'QAD', color: '#7a52e0' },
  hold: { label: 'On hold', color: '#dc3d43' },
  ready: { label: 'Ready', color: '#12914a' },
  gate: { label: 'Called', color: '#2b5ce6' },
  in: { label: 'Completed', color: '#5f6785' },
};
export const PRIO_NAMES = ['Normal', 'High', 'Urgent'];
export const isReady = t => t.safety == 'ok' && (t.dir == 'in' || (t.gps == 'yes' && t.sales == 'ok'));
export const isHeld = t => [t.gps, t.safety, t.sales].includes('no');
/* THE MOVEMENT RULE: the status of a truck gives its place in the yard. */
export const zoneOf = t => t.closed ? 'in' : t.called ? 'gate' : isHeld(t) ? 'hold' : isReady(t) ? 'ready' : t.qad == 'sent' ? 'qad' : 'check';
/* Work that is open on this truck right now. The teams work in any order, so there can be more than one.
   The database knows "pending" and "done", not "started": open work is shown as work in progress. */
export const TEAMS = {
  gps: { name: 'GPS', now: 'GPS fitting', done: 'GPS fitted', no: 'GPS: No' },
  safety: { name: 'Safety', now: 'Safety check', done: 'Safety OK', no: 'Safety rejected' },
  qad: { name: 'QAD', now: 'QAD check', done: 'QAD done', no: '' },
  sales: { name: 'Sales', now: 'Sales check', done: 'Sales OK', no: 'Sales rejected' },
};
export function workOf(t) {
  if (t.closed || t.called) return [];
  const w = [];
  if (t.gps == 'pending') w.push('gps');
  if (t.qad == 'sent') w.push('qad'); else if (t.safety == 'pending') w.push('safety');
  if (t.sales == 'pending') w.push('sales');
  return w;
}
export const parkLabel = n => !n || /parking/i.test(n) ? n || '' : n + ' parking';

/* Which buttons a truck shows now. role: null = demo, every team. Same rules as the SQL functions. */
export function actionsFor(t, role) {
  const can = r => !role || role == r, out = t.dir == 'out', A = [];
  const add = (team, fn, v, label, kind = '', off = '') => A.push({ team, fn, v, label, kind, off });
  if (t.closed) return A;
  if (t.called) { if (can('gate')) add('Gate', 'gate_entry', null, 'Save gate entry', 'pri'); return A; }
  if (can('guard') && !role) { /* nothing to do for the guard after the entry */ }
  if (out && can('gps')) {
    if (t.gps != 'yes') add('GPS', 'set_gps', true, 'Yes', 'pri');
    if (t.gps != 'no') add('GPS', 'set_gps', false, t.gps == 'yes' ? 'Change to No' : 'No', 'rej');
  }
  if (can('qad') && t.qad == 'sent') add('QAD', 'qad_done', null, 'QAD done', 'pri');
  if (can('safety')) {
    if (t.safety != 'ok') add('Safety', 'set_safety', true, 'OK', 'pri', t.qad == 'sent' ? 'Wait for QAD' : '');
    if (t.safety == 'pending' && !t.qad) add('Safety', 'send_to_qad', null, 'Send to QAD');
    if (t.safety != 'no') add('Safety', 'set_safety', false, t.safety == 'ok' ? 'Change to reject' : 'Reject', 'rej');
  }
  if (out && can('sales')) {
    if (t.sales != 'ok') add('Sales', 'set_sales', true, 'OK', 'pri');
    if (t.sales != 'no') add('Sales', 'set_sales', false, t.sales == 'ok' ? 'Change to reject' : 'Reject', 'rej');
  }
  if (isReady(t) && can('gate')) add('Gate', 'call_to_gate', null, 'Call to gate', 'pri');
  return A;
}
export const canPrio = (t, role) => !t.called && !t.closed && (!role || role == 'sales' || role == 'marketing');

/* ---------- live: Supabase ---------- */
/* store.js is a plain script; its S, D and ME are read here by name. */
export const hasLive = () => { try { return !!window.supabase && typeof loadTrucks == 'function' && !!sb; } catch (e) { return false; } };
export function liveSource() {
  const subs = new Set(), tell = () => subs.forEach(f => f());
  let timer = 0, want = new Set(), poll = 0, busy = false, status = 'Connecting';
  const refresh = async () => {
    if (busy) { timer = setTimeout(refresh, 300); return; }
    busy = true; const w = want; want = new Set();
    try {
      if (w.has('setup')) await loadSetup();
      if (w.has('trucks')) await loadTrucks();
      status = 'Live';
    } catch (e) { status = 'No connection'; w.forEach(x => want.add(x)); }
    busy = false; tell();
  };
  const ask = k => { want.add(k); clearTimeout(timer); timer = setTimeout(refresh, 250); };
  const wake = () => { if (!document.hidden) { ask('trucks'); ask('setup'); } };
  return {
    mode: 'live',
    async session() { return await loadMe(); },
    async login(id, pw) { await signIn(id, pw); return ME; },
    async logout() { await signOut(); },
    async start() {
      await loadSetup(); await loadTrucks(); status = 'Live';
      await startLive(t => ask(t == 'trucks' || t == 'popup_seen' ? 'trucks' : 'setup'), s => { status = s == 'SUBSCRIBED' ? 'Live' : s == 'CLOSED' ? status : 'Reconnecting'; if (s == 'SUBSCRIBED') ask('trucks'); tell(); });
      poll = setInterval(() => { if (!document.hidden) ask('trucks'); }, 60000);
      document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
    },
    stop() { stopLive(); clearInterval(poll); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); subs.clear(); },
    get role() { return ME?.role || 'none'; },
    get user() { return ME; },
    get status() { return status; },
    get trucks() { return S.trucks; },
    get setup() { return { parkings: D.parkings, units: D.units.map(u => ({ ...u, parking: D.parkingUnits.find(x => x.unit == u.id)?.parking || null })), gates: D.gates, products: D.products, customers: D.customers }; },
    async act(fn, id, v) {
      const a = { p_truck: id };
      if (fn == 'set_priority') a.p_priority = v; else if (v !== null && v !== undefined) a.p_ok = v;
      await rpc(fn, a); await loadTrucks(); tell();
    },
    /* every truck entered since a time, open or closed, for the reports */
    async history(since) {
      const rows = [];
      for (;;) {
        const r = must(await sb.from('trucks').select(TRUCK_COLS).gte('entered_at', new Date(since).toISOString()).order('entered_at', { ascending: false }).order('id').range(rows.length, rows.length + 999));
        rows.push(...r); if (r.length < 1000 || rows.length >= 20000) break;
      }
      return rows.map(toTruck);
    },
    /* log and photos of one truck */
    async details(id) { const d = await truckDetails(id); return { log: d.log.map(l => ({ who: l.user_name, action: l.action, at: Date.parse(l.at) })), photos: d.photos }; },
    on(f) { subs.add(f); },
  };
}

/* ---------- demo: sample data ---------- */
export function demoSource() {
  const subs = new Set(), tell = () => subs.forEach(f => f());
  const setup = {
    parkings: [{ id: 'p1', name: 'Uber Parking' }, { id: 'p2', name: 'Birla Parking' }],
    units: [['u1', 'Unit-01', 'p1'], ['u2', 'Unit-02', 'p1'], ['u3', 'Unit-03', 'p1'], ['u4', 'Unit-04', 'p2'], ['u5', 'Unit-05', 'p2']].map(([id, name, parking]) => ({ id, name, parking })),
    gates: [['g1', 'u1', 'Gate 1'], ['g2', 'u1', 'Gate 2'], ['g3', 'u2', 'Gate 1'], ['g4', 'u3', 'Gate 1'], ['g5', 'u4', 'Gate 1'], ['g6', 'u4', 'Gate 2'], ['g7', 'u5', 'Gate 1']].map(([id, unit, name]) => ({ id, unit, name })),
    customers: ['Customer A', 'Customer B', 'Customer C', 'Customer D'].map((name, i) => ({ id: 'c' + i, name })),
    products: [],
  };
  setup.gates.forEach((g, i) => {
    setup.products.push({ id: 'o' + i, name: 'Product ' + 'ABCDEFG'[i], dir: 'out', gateId: g.id, unit: g.unit });
    setup.products.push({ id: 'i' + i, name: 'Raw material ' + (i + 1), dir: 'in', gateId: g.id, unit: g.unit });
  });
  const rnd = n => Math.floor(Math.random() * n), pick = l => l[rnd(l.length)];
  const drivers = ['Ramesh', 'Suresh', 'Imran', 'Mahesh', 'Vikram', 'Jignesh', 'Salim', 'Dinesh', 'Prakash', 'Kiran'];
  let trucks = [], seq = 0; const logs = new Map(), past = [];
  const say = (id, who, action, at = Date.now()) => { if (!logs.has(id)) logs.set(id, []); logs.get(id).push({ who, action, at }); };
  const plate = () => { let n; do n = `GJ${pick(['01', '05', '06', '16'])} ${pick(['AB', 'BT', 'CX', 'DZ', 'TT'])} ${1000 + rnd(9000)}`; while (trucks.some(t => t.no == n)); return n; };
  function make(o = {}) {
    const p = o.product ? setup.products.find(x => x.id == o.product) : pick(setup.products.filter(x => (!o.dir || x.dir == o.dir) && (!o.parking || setup.units.find(u => u.id == x.unit).parking == o.parking)));
    const u = setup.units.find(x => x.id == p.unit), k = setup.parkings.find(x => x.id == u.parking), g = setup.gates.find(x => x.id == p.gateId), out = p.dir == 'out';
    return { id: ++seq, no: o.no || plate(), dir: p.dir, unit: u.id, unitName: u.name, gateId: g.id, gate: g.name, parkingId: k.id, parking: k.name, items: [p.name], customer: out ? o.customer ?? pick(setup.customers).name : '',
      driver: o.driver || pick(drivers), phone: '', t: o.t || Date.now(), gps: out ? 'pending' : null, sales: out ? 'pending' : null, safety: 'pending', qad: null, prio: o.prio || 0, prioBy: '', called: 0, closed: 0 };
  }
  /* a yard in the middle of the day */
  const M = 6e4, day0 = new Date().setHours(0, 0, 0, 0), ago = m => Math.max(day0, Date.now() - m * M);
  for (let i = 0; i < 14; i++) { const a = 60 + i * 24, t = make({ t: ago(a) }); const w = 22 + rnd(30); t.gps = t.dir == 'out' ? 'yes' : null; t.sales = t.dir == 'out' ? 'ok' : null; t.safety = 'ok'; t.called = ago(a - w); t.closed = ago(a - w - 6 - rnd(9)); trucks.push(t); }
  const seed = (parking, dir, m, x) => trucks.push(Object.assign(make({ parking, dir, t: ago(m) }), x));
  seed('p1', 'out', 48, { gps: 'yes', safety: 'ok', sales: 'ok', prio: 2 });
  seed('p1', 'in', 40, { safety: 'ok' });
  seed('p1', 'out', 34, { gps: 'yes', safety: 'pending', qad: 'sent' });
  seed('p1', 'out', 31, { gps: 'yes', safety: 'no' });
  seed('p1', 'out', 18, { sales: 'ok' });
  seed('p1', 'in', 9, {});
  seed('p1', 'out', 55, { gps: 'yes', safety: 'ok', sales: 'ok', called: ago(3) });
  seed('p2', 'out', 44, { gps: 'yes', safety: 'ok', sales: 'ok', prio: 1 });
  seed('p2', 'out', 22, { safety: 'ok' });
  seed('p2', 'in', 15, {});
  seed('p2', 'out', 12, { gps: 'yes' });
  seed('p2', 'in', 50, { safety: 'ok', called: ago(4) });
  for (const t of trucks) {   /* a log that fits the state */
    const end = t.called || Date.now() - 2 * M, at = k => t.t + (end - t.t) * k;
    say(t.id, 'Guard', 'Entry', t.t); if (t.prio) say(t.id, 'Marketing', 'Priority: ' + PRIO_NAMES[t.prio], at(.1));
    if (t.gps == 'yes') say(t.id, 'GPS team', 'GPS: Yes', at(.35)); if (t.qad) say(t.id, 'Safety team', 'Sent to QAD', at(.45));
    if (t.safety != 'pending') say(t.id, 'Safety team', t.safety == 'ok' ? 'Safety OK' : 'Safety rejected', at(.6)); if (t.sales == 'ok') say(t.id, 'Sales team', 'Sales OK', at(.8));
    if (t.called) say(t.id, 'Gate', 'Called to ' + t.gate, t.called); if (t.closed) say(t.id, 'Gate', 'Gate entry done, record closed', t.closed);
  }
  /* 60 earlier days for the reports */
  for (let d = 1; d <= 60; d++) {
    const day = new Date(day0 - d * 864e5), n = (day.getDay() == 0 ? 12 : 27) + rnd(9) - Math.floor(d / 12);
    for (let i = 0; i < n; i++) { const h = 7 + 12 * (Math.random() + Math.random()) / 2, a = day.getTime() + h * 36e5, w = (24 + rnd(34)) * M, t = make({ t: a }); t.gps = t.sales = null; t.safety = 'ok'; t.called = a + w; t.closed = a + w + (5 + rnd(9)) * M; past.push(t); }
  }

  const fail = m => { throw Error(m); };
  const api = {
    mode: 'demo', role: null, user: null, status: 'Demo', setup, auto: true, speed: 1,
    settled: () => true,   /* set by the page: has this truck reached its place? */
    skip: () => null,      /* set by the page: the truck the user works on */
    get trucks() { return trucks; },
    async session() { return null; },
    async start() { }, stop() { clearTimeout(clock); subs.clear(); },
    async history(since) { return trucks.concat(past).filter(t => t.t >= since); },
    async details(id) { return { log: logs.get(id) || [], photos: [] }; },
    async act(fn, id, v) {
      const i = trucks.findIndex(t => t.id == id), t = i < 0 ? fail('Truck not found.') : { ...trucks[i] };
      if (t.closed) fail('This record is already closed.');
      if (fn != 'gate_entry' && fn != 'qad_done' && t.called) fail('This truck is already called.');
      if ((fn == 'set_gps' || fn == 'set_sales') && t.dir != 'out') fail('This check is only for outward trucks.');
      if (fn == 'set_gps') t.gps = v ? 'yes' : 'no';
      else if (fn == 'set_safety') { if (v && t.qad == 'sent') fail('Wait for QAD.'); t.safety = v ? 'ok' : 'no'; }
      else if (fn == 'send_to_qad') { if (t.safety != 'pending' || t.qad) fail('This truck cannot be sent to QAD now.'); t.qad = 'sent'; }
      else if (fn == 'qad_done') { if (t.qad != 'sent') fail('No QAD is pending for this truck.'); t.qad = 'done'; }
      else if (fn == 'set_sales') t.sales = v ? 'ok' : 'no';
      else if (fn == 'set_priority') { t.prio = v; t.prioBy = 'Demo user'; }
      else if (fn == 'call_to_gate') { if (!isReady(t)) fail('This truck is not ready.'); t.called = Date.now(); }
      else if (fn == 'gate_entry') { if (!t.called) fail('Call this truck first.'); t.closed = Date.now(); }
      const T = { set_gps: ['GPS team', v ? 'GPS: Yes' : 'GPS: No'], set_safety: ['Safety team', v ? 'Safety OK' : 'Safety rejected'], send_to_qad: ['Safety team', 'Sent to QAD'], qad_done: ['QAD team', 'QAD done'], set_sales: ['Sales team', v ? 'Sales OK' : 'Sales rejected'], set_priority: ['Marketing', 'Priority: ' + PRIO_NAMES[v]], call_to_gate: ['Gate', 'Called to ' + t.gate], gate_entry: ['Gate', 'Gate entry done, record closed'] }[fn];
      say(id, ...T);
      trucks = trucks.with ? trucks.with(i, t) : trucks.map((x, j) => j == i ? t : x); tell();
    },
    add(o) {
      const key = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (o.no) { o.no = o.no.toUpperCase().replace(/\s+/g, ' ').trim(); if (key(o.no).length < 6) fail('Enter the full truck number.'); if (trucks.some(t => !t.closed && key(t.no) == key(o.no))) fail('This truck already has an open entry.'); }
      const t = make(o); say(t.id, 'Guard', 'Entry'); trucks = [...trucks, t]; tell(); return t;
    },
    on(f) { subs.add(f); },
  };
  /* Auto run: one team does one step at a time, only on trucks that have reached their place */
  function step() {
    const open = trucks.filter(t => !t.closed), l = open.filter(t => t.id != api.skip() && api.settled(t.id));
    if (open.length < 9 || (open.length < 14 && Math.random() < .22)) return void api.add({ prio: Math.random() < .2 ? 1 + rnd(2) : 0 });
    if (!l.length) return;
    const by = z => l.filter(t => zoneOf(t) == z), r = Math.random();
    const gate = by('gate').sort((a, b) => a.called - b.called), ready = by('ready').sort((a, b) => b.prio - a.prio || a.t - b.t);
    if (gate.length && r < .3) return api.act('gate_entry', gate[0].id);
    if (ready.length && r < .55) return api.act('call_to_gate', ready[0].id);
    const q = by('qad'); if (q.length && r < .68) return api.act('qad_done', q[0].id);
    const h = by('hold'); if (h.length && r < .74) { const t = h[0]; return api.act(t.gps == 'no' ? 'set_gps' : t.safety == 'no' ? 'set_safety' : 'set_sales', t.id, true); }
    const c = by('check').sort((a, b) => a.t - b.t); if (!c.length) return;
    const t = c[Math.min(c.length - 1, rnd(4))], todo = [];
    if (t.gps == 'pending') todo.push('set_gps'); if (t.sales == 'pending') todo.push('set_sales'); if (t.safety == 'pending') todo.push('set_safety');
    const f = pick(todo); if (!f) return;
    if (f == 'set_safety' && !t.qad && Math.random() < .35) return api.act('send_to_qad', t.id);
    return api.act(f, t.id, Math.random() > .07);
  }
  let clock = 0;
  const loop = () => { clock = setTimeout(async () => { if (api.auto && !document.hidden) try { await step(); } catch (e) { } loop(); }, 2600 / api.speed); };
  loop();
  return api;
}
