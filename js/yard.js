/* 3D yard page: list, details, activity, reports, and the link between the data and the 3D scene. */
import { createYard } from './yard-scene.js';
import { ZONES, PRIO_NAMES, zoneOf, actionsFor, canPrio, parkLabel, hasLive, liveSource, demoSource } from './yard-data.js';

const el = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const clock = ms => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const mins = m => m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min';
const today = ms => ms >= new Date().setHours(0, 0, 0, 0);
let src = null, yard = null, tab = 'trucks', filter = '', q = '', sel = null, view = 'all', log = [], prev = new Map(), busy = false, shownHtml = '';

function toast(m) { const t = el('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3500); }
const byId = id => src.trucks.find(t => t.id == id);
const inside = t => zoneOf(t) == 'qad' ? 'check' : zoneOf(t);   /* the counters keep QAD with the checks */
function where(t) {
  const z = zoneOf(t), p = parkLabel(t.parking), g = t.gate + ', ' + t.unitName;
  if (yard?.moving(t.id)) return { check: `Driving into ${p}`, qad: 'Moving to the QAD bay', hold: 'Moving to the hold bay', ready: 'Moving to the ready line', gate: `On the way to ${g}`, in: `Entering ${t.unitName}` }[z];
  if (yard?.hidden(t.id)) return `${ZONES[z].label}. No place on the map for this truck.`;
  return { check: `Waiting for checks in ${p}`, qad: `With QAD in ${p}`, hold: `On hold in ${p}`, ready: `Ready line of ${p}`, gate: `At ${g}`, in: `Entry done at ${g}` }[z];
}

/* ---------- activity: what changed between two loads ---------- */
function changes() {
  const next = new Map(src.trucks.map(t => [t.id, t]));
  if (prev.size || log.started) for (const [id, t] of next) {
    const o = prev.get(id), say = a => log.unshift({ at: Date.now(), id, no: t.no, a });
    if (!o) { if (!t.closed && Date.now() - t.t < 120000) say(`Entry at ${parkLabel(t.parking)}`); continue; }
    if (o === t) continue;
    if (o.gps != t.gps) say(t.gps == 'yes' ? 'GPS: Yes' : t.gps == 'no' ? 'GPS: No' : 'GPS pending');
    if (o.qad != t.qad) say(t.qad == 'sent' ? 'Sent to QAD' : 'QAD done');
    if (o.safety != t.safety) say(t.safety == 'ok' ? 'Safety OK' : t.safety == 'no' ? 'Safety rejected' : 'Safety pending');
    if (o.sales != t.sales) say(t.sales == 'ok' ? 'Sales OK' : t.sales == 'no' ? 'Sales rejected' : 'Sales pending');
    if (o.prio != t.prio) say('Priority: ' + PRIO_NAMES[t.prio]);
    if (!o.called && t.called) say(`Called to ${t.gate}, ${t.unitName}`);
    if (!o.closed && t.closed) say(`Gate entry done at ${t.unitName}`);
  }
  log.length = Math.min(log.length, 80); log.started = true; prev = next;
}

/* ---------- panel ---------- */
const tag = t => `<span class="tag" style="--c:${ZONES[zoneOf(t)].color}">${ZONES[zoneOf(t)].label}</span>`;
const prio = t => t.prio ? `<span class="tag p${t.prio}">${PRIO_NAMES[t.prio]}</span>` : '';
function listHtml() {
  const k = q.toLowerCase().replace(/\s/g, ''), rank = { gate: 0, ready: 1, hold: 2, qad: 3, check: 4, in: 5 };
  const l = src.trucks.filter(t => (filter ? inside(t) == filter : !t.closed) && (!t.closed || today(t.closed)) && (!k || (t.no + t.driver + t.customer + t.unitName + t.gate + t.items.join('')).toLowerCase().replace(/\s/g, '').includes(k)))
    .sort((a, b) => rank[zoneOf(a)] - rank[zoneOf(b)] || b.prio - a.prio || (a.closed ? b.closed - a.closed : a.t - b.t));
  return l.length ? `<ul class="list">${l.map(t => `<li><button type="button" data-t="${esc(t.id)}"><strong>${esc(t.no)}</strong><span>${prio(t)} ${tag(t)}</span><small>${t.dir == 'out' ? 'Outward' : 'Inward'}, ${esc(t.items.join(', '))}. ${esc(t.unitName)}, ${esc(t.gate)}</small></button></li>`).join('')}</ul>`
    : `<div class="empty"><b>No trucks here</b>${q || filter ? 'Change the search or the filter.' : 'A truck appears as soon as the guard saves an entry.'}</div>`;
}
function track(t) {
  const c = v => v == 'yes' || v == 'ok' || v === true ? 'd' : v == 'no' ? 'x' : '', s = [['Entry', true]], out = t.dir == 'out';
  if (out) s.push(['GPS', t.gps]); if (t.qad) s.push(['QAD', t.qad == 'done']); s.push(['Safety', t.safety]); if (out) s.push(['Sales', t.sales]); s.push(['Called', !!t.called], ['Gate', !!t.closed]);
  return `<ol class="track">${s.map(([l, v]) => `<li class="${c(v)}">${l}</li>`).join('')}</ol>`;
}
function detail(t) {
  const acts = actionsFor(t, src.role), teams = [...new Set(acts.map(a => a.team))];
  const rows = teams.map(n => `<div><span class="t">${n}</span><span class="b">${acts.filter(a => a.team == n).map(a => `<button type="button" class="btn ${a.kind}" data-act="${a.fn}" data-v="${a.v}" ${a.off || busy ? `disabled title="${a.off}"` : ''}>${a.off || a.label}</button>`).join('')}</span></div>`).join('')
    + (canPrio(t, src.role) ? `<div><span class="t">Priority</span><span class="seg" role="group" aria-label="Priority">${PRIO_NAMES.map((p, i) => `<button type="button" data-act="set_priority" data-v="${i}" aria-pressed="${t.prio == i}" ${busy ? 'disabled' : ''}>${p}</button>`).join('')}</span></div>` : '');
  const info = [['Type', t.dir == 'out' ? 'Outward, to pick up' : 'Inward, to deliver'], ['Product', t.items.join(', ') || '-'], ...(t.customer ? [['Customer', t.customer]] : []), ['Goes to', t.gate + ', ' + t.unitName], ['Parking', parkLabel(t.parking)], ['Driver', t.driver], ...(t.phone?.trim() ? [['Mobile', t.phone]] : []), ['Entry', clock(t.t)], ...(t.called ? [['Called', clock(t.called)]] : []), ...(t.closed ? [['Gate entry', clock(t.closed)]] : [])];
  return `<div class="det"><button type="button" class="back" data-back><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>All trucks</button>
  <div><h2>${esc(t.no)} ${tag(t)} ${prio(t)}</h2><p class="now">${esc(where(t))}</p></div>${track(t)}
  ${rows ? `<div class="do">${rows}</div>` : ''}${src.mode == 'live' && !t.closed ? `<p class="note">Photos and new entries are in the <a href="index.html">main app</a>.</p>` : ''}
  <dl>${info.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl></div>`;
}
function report() {
  const T = src.trucks, done = T.filter(t => t.closed && today(t.closed)), open = T.filter(t => !t.closed), avg = (l, f) => l.length ? mins(l.reduce((s, t) => s + f(t), 0) / l.length / 6e4) : '-';
  const units = src.setup.units.map(u => ({ n: u.name, d: done.filter(t => t.unit == u.id).length, o: open.filter(t => t.unit == u.id).length })), max = Math.max(1, ...units.map(u => u.d + u.o));
  const pend = [['GPS', open.filter(t => !t.called && t.gps == 'pending').length], ['Safety', open.filter(t => !t.called && t.safety == 'pending').length], ['QAD', open.filter(t => t.qad == 'sent').length], ['Sales', open.filter(t => !t.called && t.sales == 'pending').length]], pm = Math.max(1, ...pend.map(p => p[1]));
  return `<div class="rep"><div class="kpi"><div><b>${done.length}</b><span>Completed today</span></div><div><b>${open.length}</b><span>In the yard now</span></div><div><b>${avg(done, t => t.called - t.t)}</b><span>Average, entry to call</span></div><div><b>${avg(done, t => t.closed - t.called)}</b><span>Average, call to gate entry</span></div></div>
  <div><h3>Trucks by unit, today</h3><ul class="bars">${units.map(u => `<li><span>${esc(u.n)}</span><span class="bar"><i style="width:${u.d / max * 100}%;background:#1f4068"></i><i style="width:${u.o / max * 100}%;background:#9db4cf"></i></span><b>${u.d + u.o}</b></li>`).join('')}</ul><div class="key"><span><i style="background:#1f4068"></i>Completed</span><span><i style="background:#9db4cf"></i>Open</span></div></div>
  <div><h3>Waiting for each team now</h3><ul class="bars">${pend.map(([n, v]) => `<li><span>${n}</span><span class="bar"><i style="width:${v / pm * 100}%;background:#b7791f"></i></span><b>${v}</b></li>`).join('')}</ul></div>
  ${src.role && !['admin', 'sales', 'marketing'].includes(src.role) ? '<p class="note">Only the trucks your role can see are counted.</p>' : ''}</div>`;
}
const logHtml = () => log.length ? `<ul class="log">${log.map(l => `<li><time>${clock(l.at)}</time><div><button type="button" data-t="${esc(l.id)}">${esc(l.no)}</button> ${esc(l.a)}</div></li>`).join('')}</ul>` : '<div class="empty"><b>Nothing yet</b>Changes appear here while this page is open.</div>';

/* no redraw while a finger or the mouse is down, or a tap on a button could get lost */
let held = false;
for (const [n, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) addEventListener(n, e => { held = v && !!e.target.closest?.('#panel'); if (!v) setTimeout(draw); }, true);
function draw() {
  if (!src || held) return;
  const p = el('panel'), t = sel != null && byId(sel);
  let html;
  if (t) html = `<div class="scroll">${detail(t)}</div>`;
  else {
    const n = {}; for (const x of src.trucks) if (!x.closed || today(x.closed)) n[inside(x)] = (n[inside(x)] || 0) + 1;
    html = `<div class="stats" role="group" aria-label="Filter by status">${[['check', 'Checks'], ['hold', 'Hold'], ['ready', 'Ready'], ['gate', 'Called'], ['in', 'Done']].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${filter == k}" style="--c:${ZONES[k].color}"><b>${n[k] || 0}</b>${l}</button>`).join('')}</div>
    <div class="tabs" role="tablist">${[['trucks', 'Trucks'], ['activity', 'Activity'], ['reports', 'Reports']].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab == k}">${l}</button>`).join('')}</div>
    <div class="scroll">${tab == 'trucks' ? `<div class="find"><input id="q" type="search" placeholder="Search truck, driver or product" aria-label="Search trucks" autocomplete="off"></div><div id="list">${listHtml()}</div>` : tab == 'activity' ? logHtml() : report()}</div>`;
  }
  if (html == shownHtml) return; shownHtml = html;   /* same content: keep focus and scroll */
  const key = t ? 'd' + sel : tab, top = p.dataset.k == key ? p.querySelector('.scroll')?.scrollTop || 0 : 0, a = document.activeElement, was = p.contains(a) ? a.id == 'q' ? '#q' : ['t', 'f', 'tab'].filter(k => a.dataset[k]).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`)[0] || (a.dataset.act ? `[data-act="${a.dataset.act}"][data-v="${a.dataset.v}"]` : '') : '';
  p.innerHTML = html; p.dataset.k = key; p.querySelector('.scroll').scrollTop = top;
  if (el('q')) el('q').value = q; if (was) p.querySelector(was)?.focus({ preventScroll: true });
}
function drawTop() {
  const live = src.mode == 'live', u = src.user;
  el('mode').innerHTML = `<div class="who">${live ? esc(u?.name || '') : 'Sample data'}<small>${live ? esc(src.status + ', ' + (typeof ROLES == 'object' ? ROLES[u?.role] || '' : '')) : 'Not real trucks'}</small></div>${hasLive() ? `<button type="button" data-m="${live ? 'demo' : 'live'}">${live ? 'Demo' : 'Live data'}</button>` : ''}`;
  el('run').hidden = live;
  if (!live) el('run').innerHTML = `<button type="button" class="pri" data-r="new"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>New truck</button><button type="button" data-r="auto" aria-pressed="${src.auto}" aria-label="${src.auto ? 'Pause auto run' : 'Start auto run'}"><svg viewBox="0 0 24 24"><path d="${src.auto ? 'M8 5v14M16 5v14' : 'M7 4l12 8-12 8z'}"/></svg><span class="txt">${src.auto ? 'Pause auto run' : 'Start auto run'}</span></button><span class="sp" role="group" aria-label="Speed">${[1, 2, 4].map(s => `<button type="button" data-s="${s}" aria-pressed="${src.speed == s}">${s}x</button>`).join('')}</span>`;
}
function drawViews() {
  const s = src.setup, V = [['all', 'Full yard'], ...s.parkings.map(p => ['p:' + p.id, parkLabel(p.name)]), ...s.units.map(u => ['u:' + u.id, u.name])];
  const html = V.map(([k, l]) => `<button type="button" data-view="${esc(k)}" aria-pressed="${view == k}">${esc(l)}</button>`).join(''); if (drawViews.h != html) el('views').innerHTML = drawViews.h = html;
}

/* ---------- actions ---------- */
function choose(id, go = true) { sel = id; yard?.select(id, go); if (id != null) { view = ''; drawViews(); if (el('main').classList.contains('big')) big(false); } draw(); }
function setView(v) { view = v; sel = null; yard?.select(null); yard?.show(v); drawViews(); draw(); }
function big(on) { el('main').classList.toggle('big', on); el('full').setAttribute('aria-pressed', on); }
async function run(fn, v) {
  if (busy) return; const id = sel; busy = true; draw();
  try { await src.act(fn, id, v); if (sel == id) yard?.select(id); } catch (e) { toast(e.message); }
  busy = false; draw();
}
function dialog(html) { const d = el('dlg'); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
function newTruck() {
  const s = src.setup, d = dialog(`<h2 id="dt">New truck</h2><p class="note">Sample entry. The gate comes from the product.</p><form>
  <label>Type<select id="nd"><option value="out">Outward, to pick up</option><option value="in">Inward, to deliver</option></select></label>
  <label>Unit<select id="nu">${s.units.map(u => `<option value="${u.id}">${u.name}, ${s.parkings.find(p => p.id == u.parking).name}</option>`).join('')}</select></label>
  <label>Product<select id="np"></select></label>
  <label>Truck number<input id="nn" autocomplete="off" autocapitalize="characters" placeholder="GJ16 AB 1234" maxlength="16"></label>
  <label>Priority<select id="nr">${PRIO_NAMES.map((p, i) => `<option value="${i}">${p}</option>`).join('')}</select></label>
  <p class="err" role="alert" hidden></p><div class="acts"><button type="button" class="btn" data-x>Cancel</button><button class="btn pri">Save entry</button></div></form>`);
  const fill = () => el('np').innerHTML = s.products.filter(p => p.unit == el('nu').value && p.dir == el('nd').value).map(p => `<option value="${p.id}">${p.name}, ${s.gates.find(g => g.id == p.gateId).name}</option>`).join('');
  fill(); el('nd').onchange = el('nu').onchange = fill;
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    try { const t = src.add({ product: el('np').value, no: el('nn').value.trim(), prio: +el('nr').value }); d.close(); choose(t.id); } catch (x) { const m = d.querySelector('.err'); m.textContent = x.message; m.hidden = false; }
  };
}
function loginBox() {
  const d = dialog(`<h2 id="dt">Sign in for live data</h2><p class="note">The same User ID and password as the main app.</p><form>
  <label>User ID or email<input id="li" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Password<input id="lp" type="password" autocomplete="current-password" required></label>
  <p class="err" role="alert" hidden></p><div class="acts"><button type="button" class="btn" data-x>Stay in demo</button><button class="btn pri">Sign in</button></div></form>`);
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = d.querySelector('.btn.pri'), m = d.querySelector('.err'); b.disabled = true; m.hidden = true;
    try { const s = liveSource(); await s.login(el('li').value, el('lp').value); d.close(); d.innerHTML = ''; await use(s); }
    catch (x) { m.textContent = x.message; m.hidden = false; } b.disabled = false;
  };
}
async function goLive() {
  const s = liveSource(); let u = null; try { u = await s.session(); } catch (e) { return toast('Cannot connect. Check the internet and try again.'); }
  if (u) await use(s); else loginBox();
}

/* ---------- start, and change between demo and live ---------- */
async function use(s) {
  if (s.mode == 'live' && s.user?.must_change_password) { toast('Set your new password in the main app first.'); return; }
  try { await s.start(); } catch (e) { s.stop(); toast(e.message || 'Cannot load the data.'); if (!src) await use(demoSource()); return; }
  src?.stop(); src = s; sel = null; filter = q = ''; view = 'all'; log = []; prev = new Map(); shownHtml = '';
  yard?.reset(); yard?.setSpeed(1);
  if (s.mode == 'demo') { s.settled = id => yard ? yard.settled(id) : true; s.skip = () => sel; }
  let was = ''; const update = () => {
    changes(); if (sel != null && !byId(sel)) sel = null;
    const set = src.setup, m = el('msg');
    if (!set.parkings.length && !set.units.length) { m.textContent = 'No parking or unit yet. The admin adds them in Setup of the main app.'; m.hidden = false; }
    else { if (yard) { m.hidden = true; yard.sync(src.trucks, set); } }
    if (was != src.status) { was = src.status; drawTop(); } drawViews(); draw();
  };
  s.on(update); drawTop(); update();
  /* on a narrow map start at the parking with the most trucks, so trucks are large enough to see */
  const st = el('stage'), P = s.setup.parkings; if (yard && st.clientWidth < 700 && P.length) { const n = p => s.trucks.filter(t => !t.closed && t.parkingId == p.id).length; view = 'p:' + [...P].sort((a, b) => n(b) - n(a))[0].id; yard.show(view, true); drawViews(); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.t != null) return choose(src.trucks.find(t => String(t.id) == d.t)?.id ?? null);
  if ('back' in d) return choose(null);
  if (d.f) { filter = filter == d.f ? '' : d.f; tab = 'trucks'; return draw(); }
  if (d.tab) { tab = d.tab; return draw(); }
  if (d.act) return run(d.act, d.v == 'null' ? null : d.act == 'set_priority' ? +d.v : d.v == 'true');
  if (d.view) return setView(d.view);
  if (d.z == 'full') return big(!el('main').classList.contains('big'));
  if (d.z) { yard?.zoom(d.z == 'in' ? .72 : 1.4); return; }
  if (d.m) return d.m == 'live' ? goLive() : use(demoSource());
  if (d.r == 'new') return newTruck();
  if (d.r == 'auto') { src.auto = !src.auto; drawTop(); return el('run').querySelector('[data-r=auto]').focus(); }
  if (d.s) { src.speed = +d.s; yard?.setSpeed(+d.s); drawTop(); return el('run').querySelector(`[data-s="${d.s}"]`).focus(); }
  if ('x' in d) el('dlg').close();
});
document.addEventListener('input', e => { if (e.target.id == 'q') { q = e.target.value; el('list').innerHTML = listHtml(); shownHtml = ''; } });
document.addEventListener('keydown', e => { if (e.key == 'Escape' && !el('dlg').open && sel != null) choose(null); });

try { await Promise.race([document.fonts.load('700 40px Inter'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
try { yard = createYard(el('stage'), el('pins'), { onSelect: id => choose(id) }); yard.onSettle(() => sel != null && draw()); }
catch (e) { console.error(e); el('msg').textContent = 'This device cannot show the 3D map. The list still works.'; }
window.__yard = yard;
let first = null; if (hasLive()) try { const s = liveSource(), u = await s.session(); if (u && !u.must_change_password) first = s; } catch (e) { }
await use(first || demoSource());
setInterval(() => { if (tab == 'reports' && sel == null && !document.hidden) draw(); }, 30000);
