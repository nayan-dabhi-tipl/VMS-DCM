/* Live 3D dashboard: the cards, details, pages and reports round the 3D yard. It only shows data;
   the work itself is done in the main app (index.html). Only the demo has buttons that move a truck. */
import { createYard } from './yard-scene.js';
import { ZONES, TEAMS, PRIO_NAMES, zoneOf, workOf, isReady, actionsFor, canPrio, parkLabel, hasLive, liveSource, demoSource } from './yard-data.js';

const el = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const clock = ms => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), DAY = 864e5;
const dur = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + m % 60 + ' min'; };
const day0 = (d = 0) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - d); return x.getTime(); }, today = ms => ms >= day0();
const plural = (n, a) => n + ' ' + a + (n == 1 ? '' : 's');
const P = {
  yard: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6', truck: 'M2 6h12v10H2zM14 10h4l4 4v2h-8M6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4', gatei: 'M4 21V7l8-4 8 4v14M8 21v-9h8v9M8 16h8', team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3.5 5.5', report: 'M5 20v-8M12 20V4M19 20v-5M3 20h18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4', bell: 'M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20.5h4', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 3v1M12 20v1M3 12h1M20 12h1M5.6 5.6l.7.7M17.7 17.7l.7.7M18.4 5.6l-.7.7M6.3 17.7l-.7.7', close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', left: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5', right: 'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5', home: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', tour: 'M3 7h11v10H3zM14 11l7-4v10l-7-4', full: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5', pause: 'M8 5v14M16 5v14', play: 'M7 4l12 8-12 8z', down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  gps: 'M12 21s-6-5.3-6-10.5a6 6 0 0 1 12 0C18 15.7 12 21 12 21M12 12.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4', safety: 'M12 3l7 3v5.500c0 4.5-3 7.7-7 9.5-4-1.8-7-5-7-9.500V6zM9 12l2 2 4-4', qad: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9', sales: 'M6 3h9l4 4v14H6zM9 11h7M9 15h5', hold: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16v.1', ready: 'M4 12.500l5 5L20 6.5', move: 'M4 12h15M13 6l6 6-6 6', check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2', park: 'M5 3h14v18H5zM10 17V8h3a2.5 2.5 0 0 1 0 5h-3', guard: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 21a7 7 0 0 1 14 0', out: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',
};
P.gate = P.gatei; P.in = P.ready; P.unit = 'M3 21V10l6 3v-3l6 3V6h6v15zM7 17h2M12 17h2';
const I = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.truck}"/></svg>`;
const TC = { gps: '#0787a6', safety: '#d96a06', qad: '#7a52e0', sales: '#2b5ce6' };

let src = null, yard = null, page = 'yard', tab = 'gates', pick = null, extra = null, log = [], prev = new Map(), started = false, busy = false, filter = 'open', find = '', range = 14, place = '', hist = null, histAt = 0, sheet = 1, theme = 'light', menu = '';
try { theme = localStorage.getItem('vms-yard-theme') || 'light'; } catch (e) { }
const all = () => src.trucks, open = () => all().filter(t => !t.closed), doneToday = () => all().filter(t => t.closed && today(t.closed)), byId = id => all().find(t => t.id == id);
const S0 = () => src.setup, gateOf = id => S0().gates.find(g => g.id == id), unitOf = id => S0().units.find(u => u.id == id), parkOf = id => S0().parkings.find(p => p.id == id);
const longest = (a, b) => a.t - b.t, urgent = (a, b) => b.prio - a.prio || a.t - b.t;
function toast(m) { const t = el('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3500); }

/* put html in a place only when it changed; keep scroll and focus. No change while a finger or the mouse is down. */
let held = false; for (const [n, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) addEventListener(n, e => { held = v && e.target.tagName != 'CANVAS'; if (!v) setTimeout(draw); }, true);
function put(id, html, key = '') {
  const p = el(id); if (p.h === html) return; p.h = html; const sc = () => p.querySelector('.scroll') || p, top = p.k == key ? sc().scrollTop : 0, a = document.activeElement, sel = p.contains(a) && (a.id ? '#' + a.id : a.dataset.a ? `[data-a="${a.dataset.a}"]${a.dataset.v != null ? `[data-v="${CSS.escape(a.dataset.v)}"]` : ''}` : ''), pos = a?.selectionStart;
  const val = sel && sel[0] == '#' ? a.value : null; p.innerHTML = html; p.k = key; sc().scrollTop = top;
  if (sel) { const n = p.querySelector(sel); if (n) { if (val != null && n.tagName == 'INPUT') n.value = val; n.focus({ preventScroll: true }); if (pos != null && n.setSelectionRange) try { n.setSelectionRange(pos, pos); } catch (e) { } } }
}

/* ---------- words for a truck ---------- */
const tag = t => `<span class="tag ${zoneOf(t)}">${ZONES[zoneOf(t)].label}</span>`, prio = t => t.prio ? `<span class="tag p${t.prio}">${PRIO_NAMES[t.prio]}</span>` : '', dirName = t => t.dir == 'out' ? 'Outward' : 'Inward';
function nowText(t) {
  const z = zoneOf(t), w = workOf(t);
  if (yard?.moving(t.id)) return { check: 'Going to a check bay', qad: 'Going to the QAD bay', hold: 'Going to the hold bay', ready: 'Going to the ready line', gate: `On the way to ${t.gate}`, in: `Entering ${t.unitName}` }[z];
  return z == 'hold' ? ['gps', 'safety', 'sales'].filter(k => t[k] == 'no').map(k => TEAMS[k].no).join(', ') : w.length ? w.map(k => TEAMS[k].now).join(', ') : { ready: 'All checks done, waiting for the gate', gate: `At ${t.gate}`, in: 'Gate entry done', check: 'Checks', qad: 'QAD check' }[z];
}
const iconOf = t => yard?.moving(t.id) ? 'move' : workOf(t)[0] || zoneOf(t), colorOf = t => { const w = workOf(t)[0]; return w && zoneOf(t) != 'hold' ? TC[w] : ZONES[zoneOf(t)].color; };
const item = t => `<li><button type="button" data-a="truck" data-v="${esc(t.id)}" style="--c:${colorOf(t)}"><i>${I(iconOf(t))}</i><b>${esc(t.no)}</b><span class="e">${prio(t) || (t.closed ? clock(t.closed) : dur(Date.now() - t.t))}</span><small>${esc(nowText(t))}</small></button></li>`;
const items = (l, b = 'No trucks', p = '') => l.length ? `<ul class="list">${l.map(item).join('')}</ul>` : `<div class="none"><b>${b}</b>${p}</div>`;
const bar = (l, v, max, c = '', e = v) => `<li><span>${esc(l)}</span><span class="bar"><i style="width:${max ? v / max * 100 : 0}%;${c ? '--c:' + c : ''}"></i></span><b>${e}</b></li>`;
const nums = l => `<div class="nums">${l.map(([v, s]) => `<div><b>${v}</b><span>${s}</span></div>`).join('')}</div>`;

/* ---------- cards on the yard ---------- */
function drawTop() {
  const live = src.mode == 'live', u = src.user, name = live ? u?.name || '' : 'Demo', role = live && typeof ROLES == 'object' ? ROLES[u?.role] || '' : 'Sample data', bad = live && src.status != 'Live', n = alerts().length;
  if (el('top').contains(document.activeElement) && document.activeElement.id == 'find' && el('top').h) return;
  put('top', `<div class="logo"><i>${I('truck')}</i><span>Vehicle Management<small>Live yard</small></span></div>
  <label class="seek">${I('search')}<input id="find" type="search" placeholder="${innerWidth < 700 ? 'Search' : 'Search truck, customer, gate'}" aria-label="Search trucks, customers, gates and units" autocomplete="off"></label>
  <div class="r"><span class="live ${live ? bad ? 'off' : '' : 'demo'}">${live ? esc(src.status) : 'Demo'} <b class="num" id="time">${clock(Date.now())}</b></span>
  <button type="button" class="ib" data-a="bell" aria-label="${plural(n, 'alert')}" aria-expanded="${menu == 'bell'}">${I('bell')}${n ? `<em>${n}</em>` : ''}</button>
  <button type="button" class="ib hx" data-a="theme" aria-label="${theme == 'dark' ? 'Light theme' : 'Dark theme'}">${I(theme == 'dark' ? 'sun' : 'moon')}</button>
  <button type="button" class="usr" data-a="user" aria-label="Account" aria-expanded="${menu == 'user'}"><i>${esc(name[0] || 'U').toUpperCase()}</i><div>${esc(name)}<small>${esc(role)}</small></div></button></div>`);
}
function drawRail() { put('rail', [['yard', 'Yard', 'yard'], ['trucks', 'Trucks', 'truck'], ['gates', 'Gates', 'gatei'], ['teams', 'Teams', 'team'], ['reports', 'Reports', 'report']].map(([k, l, i]) => `<button type="button" data-a="page" data-v="${k}" ${page == k ? 'aria-current="page"' : ''}>${I(i)}<span>${l}</span></button>`).join('')); }
function drawKpis() {
  const o = open(), z = k => o.filter(t => zoneOf(t) == k).length, w = o.filter(t => workOf(t).length).length, d = doneToday(), inT = all().filter(t => today(t.t)).length;
  put('kpis', [['open', 'In the yard', o.length, `${inT} today`, 'truck', '--b:var(--tint);--f:var(--blue)'], ['work', 'In checks', w, 'trucks', 'check', '--b:var(--waitb);--f:var(--wait)'], ['ready', 'Ready', z('ready'), 'call to gate', 'ready', '--b:var(--okb);--f:var(--ok)'], ['gate', 'Called', z('gate'), 'going to gate', 'gatei', '--b:var(--tint);--f:var(--blue)'], ['hold', 'On hold', z('hold'), 'to decide', 'hold', '--b:var(--nob);--f:var(--no)'], ['in', 'Completed', d.length, d.length ? 'today' : 'none yet', 'report', '--b:var(--viob);--f:var(--vio)']]
    .map(([k, l, v, s, i, c]) => `<button type="button" class="kpi" data-a="kpi" data-v="${k}" style="${c}"><i>${I(i)}</i><div><span>${l}</span><b>${v}</b><small>${s}</small></div></button>`).join(''));
}
const teamTiles = () => `<div class="teams">${Object.keys(TEAMS).map(k => { const l = open().filter(t => workOf(t).includes(k)).sort(longest); return `<button type="button" class="team ${l.length ? 'on' : ''}" data-a="team" data-v="${k}" style="--t:${TC[k]}"><i>${I(k)}</i><b>${TEAMS[k].now}</b><strong>${l.length}</strong><small>${l.length ? `${esc(l[0].no.slice(-4))} longest, ${dur(Date.now() - l[0].t)}` : 'No truck waiting'}</small></button>`; }).join('')}</div>`;
const demoBar = () => src.mode == 'demo' ? `<div class="demo"><button type="button" class="pri" data-a="new">${I('plus')}New truck</button><button type="button" data-a="auto">${I(src.auto ? 'pause' : 'play')}${src.auto ? 'Pause' : 'Run'}</button><span role="group" aria-label="Speed">${[1, 2, 4].map(s => `<button type="button" data-a="speed" data-v="${s}" aria-pressed="${src.speed == s}">${s}x</button>`).join('')}</span></div>` : '';
function drawTools() { const t = !!yard?.touring; put('tools', [['in', 'Zoom in', 'plus'], ['out', 'Zoom out', 'minus'], ['tl', 'Turn left', 'left', 1], ['tr', 'Turn right', 'right', 1], ['all', 'Full yard', 'home'], ['tour', t ? 'Stop the tour' : 'Automatic tour', 'tour'], ['full', 'Full screen', 'full', 1]].map(([k, l, i, h]) => `<button type="button" class="${h ? 'hs' : ''}" data-a="map" data-v="${k}" aria-label="${l}" title="${l}" ${k == 'tour' ? `aria-pressed="${t}"` : ''}>${I(i)}</button>`).join('')); }

const needs = () => { const A = alerts().slice(0, 4); return A.length ? `<h3 class="gh">Needs attention</h3><ul class="list">${A.map(alertItem).join('')}</ul>` : ''; };
function gatesTab() {
  const L = S0().gates.map(g => ({ g, u: unitOf(g.unit), at: open().filter(t => t.gateId == g.id && t.called), rd: open().filter(t => t.gateId == g.id && !t.called && isReady(t)) })).sort((a, b) => b.at.length - a.at.length || b.rd.length - a.rd.length);
  const n = needs(), need = n && n + '<h3 class="gh">Gates now</h3>';
  return L.length ? `${need}<ul class="list">${L.map(({ g, u, at, rd }) => `<li><button type="button" data-a="gate" data-v="${esc(g.id)}" style="--c:${at.length ? ZONES.gate.color : rd.length ? ZONES.ready.color : '#7c86a8'}"><i>${I('gatei')}</i><b>${esc(u?.name || '')}, ${esc(g.name)}</b><span class="e">${at.length ? `<span class="tag">${at.length} called</span>` : rd.length ? `<span class="tag ready">${rd.length} ready</span>` : 'Free'}</span><small>${at.length ? esc(at.map(t => t.no).join(', ')) : rd.length ? `Next: ${esc([...rd].sort(urgent)[0].no)}` : 'No truck now'}</small></button></li>`).join('')}</ul>` : '<div class="none"><b>No gates yet</b>The admin adds gates in Setup.</div>';
}
const logTab = () => log.length ? `<ul class="list">${log.map(l => `<li><button type="button" data-a="truck" data-v="${esc(l.id)}" style="--c:${l.c}"><i>${I(l.i)}</i><b>${esc(l.no)}</b><span class="e num">${clock(l.at)}</span><small>${esc(l.a)}</small></button></li>`).join('')}</ul>` : '<div class="none"><b>Nothing new yet</b>Every change appears here as it happens.</div>';

/* ---------- details of what was clicked ---------- */
const head = (i, title, sub, more = '') => `<button type="button" class="grab" data-a="sheet" aria-label="Change the size of this card"></button><div class="dh"><i>${I(i)}</i><div><h2>${esc(title)}</h2><p>${sub}</p></div><div class="x"><button type="button" data-a="close" aria-label="Close">${I('close')}</button></div>${more ? `<div class="g">${more}</div>` : ''}</div>`;
const section = (h, b) => `<div><h3>${h}</h3>${b}</div>`, inList = (h, l, no) => `<div><h3>${h}</h3><div class="in-list">${items(l, no)}</div></div>`;
function stepsOf(t) {
  const L = extra?.id == t.id ? extra.log : [], last = r => [...L].reverse().find(l => r.test(l.action)), out = t.dir == 'out', w = workOf(t), s = [];
  const add = (n, st, l, at) => s.push(`<li class="${st}"><i>${st == 'd' ? I('ready') : st == 'x' ? I('close') : ''}</i><b>${n}</b><small>${l ? `${clock(l.at)}${l.who ? ', ' + esc(l.who) : ''}` : at ? clock(at) : st == 'w' ? 'Going on now' : ''}</small></li>`);
  const check = (k, r) => { const v = t[k]; add(v == 'yes' || v == 'ok' ? TEAMS[k].done : v == 'no' ? TEAMS[k].no : TEAMS[k].now, v == 'yes' || v == 'ok' ? 'd' : v == 'no' ? 'x' : w.includes(k) ? 'w' : 't', v == 'pending' ? null : last(r)); };
  add('Entry at ' + esc(parkLabel(t.parking)), 'd', last(/entry/i) && { at: t.t, who: L[0]?.who }, t.t); if (out) check('gps', /^GPS:/);
  if (t.qad) add(t.qad == 'done' ? 'QAD done' : 'QAD check', t.qad == 'done' ? 'd' : 'w', t.qad == 'done' ? last(/^QAD done/) : null); check('safety', /^Safety/); if (out) check('sales', /^Sales/);
  add(t.called ? `Called to ${esc(t.gate)}` : 'Call to gate', t.called ? 'd' : 't', last(/^Called/), t.called); add('Gate entry', t.closed ? 'd' : t.called ? 'w' : 't', last(/^Gate entry/), t.closed); return `<ol class="steps">${s.join('')}</ol>`;
}
function truckCard(t) {
  const z = zoneOf(t), w = workOf(t), mv = yard?.moving(t.id), one = (i, c, a, b, st) => `<div class="nowb ${st ? 'still' : ''}" style="--t:${c}"><i>${I(i)}</i><div><b>${esc(a)}</b><small>${esc(b)}</small></div></div>`;
  const now = z == 'in' ? '' : (mv ? one('move', ZONES[z].color, nowText(t), parkLabel(t.parking)) : '') + (z == 'hold' ? one('hold', ZONES.hold.color, nowText(t), 'The truck waits for a decision', 1) : '') + w.map(k => one(k, TC[k], TEAMS[k].now, `${TEAMS[k].name} team, truck here for ${dur(Date.now() - t.t)}`)).join('') + (!mv && !w.length && z != 'hold' ? one(z, ZONES[z].color, nowText(t), z == 'gate' ? `Called ${dur(Date.now() - t.called)} ago` : `Truck here for ${dur(Date.now() - t.t)}`, 1) : '');
  const f = [['Product', t.items.join(', ') || '-'], ...(t.customer ? [['Customer', t.customer]] : []), ['Goes to', `${t.unitName}, ${t.gate}`], ['Parking', parkLabel(t.parking)], ['Driver', t.driver], ...(t.phone?.trim() ? [['Mobile', t.phone]] : []), ['Entry', clock(t.t)], ...(t.called ? [['Entry to call', dur(t.called - t.t)]] : []), ...(t.closed ? [['Total time', dur(t.closed - t.t)]] : [])];
  const pics = extra?.id == t.id ? extra.photos : [];
  return head('truck', t.no, `${dirName(t)}, ${t.dir == 'out' ? 'to pick up' : 'to deliver'}`, tag(t) + prio(t)) + `<div class="scroll"><div class="db">${now ? `<div class="now">${now}</div>` : ''}${section('Progress', stepsOf(t))}<dl>${f.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
  ${pics.length ? section('Photos', `<div class="pics">${pics.map(p => !p.url ? '<a class="f">Not available</a>' : /\.pdf$/i.test(p.path) ? `<a class="f" href="${esc(p.url)}" target="_blank" rel="noopener">Open PDF</a>` : `<a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="${esc(p.name)}" loading="lazy"></a>`).join('')}</div>`) : ''}${src.mode == 'demo' && !t.closed ? tryBox(t) : ''}</div></div>`;
}
function tryBox(t) {
  const A = actionsFor(t, null), teams = [...new Set(A.map(a => a.team))];
  return `<div class="try"><h3>Try it in the demo</h3>${teams.map(n => `<div><b>${n}</b><span class="acts">${A.filter(a => a.team == n).map(a => `<button type="button" class="btn ${a.kind}" data-a="act" data-v="${a.fn}|${a.v}" ${a.off || busy ? 'disabled' : ''}>${a.off || a.label}</button>`).join('')}</span></div>`).join('')}${canPrio(t, null) ? `<div><b>Priority</b><span class="seg">${PRIO_NAMES.map((p, i) => `<button type="button" data-a="act" data-v="set_priority|${i}" aria-pressed="${t.prio == i}">${p}</button>`).join('')}</span></div>` : ''}</div>`;
}
function detail() {
  const { type, id } = pick;
  if (type == 'truck') { const t = byId(id); return t ? truckCard(t) : ''; }
  if (type == 'unit') { const u = unitOf(id); if (!u) return ''; const o = open().filter(t => t.unit == id).sort(urgent), d = doneToday().filter(t => t.unit == id), G = S0().gates.filter(g => g.unit == id);
    return head('unit', u.name, esc(parkLabel(parkOf(u.parking)?.name) || 'No parking')) + `<div class="scroll"><div class="db">${nums([[o.length, 'Open trucks'], [o.filter(t => t.called).length, 'Called'], [d.length, 'Done today']])}${section('Gates', `<ul class="list in-list">${G.map(g => { const a = o.filter(t => t.gateId == g.id && t.called), r = o.filter(t => t.gateId == g.id && zoneOf(t) == 'ready'); return `<li><button type="button" data-a="gate" data-v="${esc(g.id)}" style="--c:${a.length ? ZONES.gate.color : '#7c86a8'}"><i>${I('gatei')}</i><b>${esc(g.name)}</b><span class="e">${plural(d.filter(t => t.gateId == g.id).length, 'truck')} today</span><small>${a.length ? esc(a.map(t => t.no).join(', ')) : r.length ? plural(r.length, 'truck') + ' ready' : 'Free'}</small></button></li>`; }).join('')}</ul>`)}${inList('Trucks for this unit', o, 'No open trucks')}</div></div>`; }
  if (type == 'gate') { const g = gateOf(id); if (!g) return ''; const L = open().filter(t => t.gateId == id), d = doneToday().filter(t => t.gateId == id).sort((a, b) => b.closed - a.closed), pr = S0().products.filter(p => p.gateId == id);
    return head('gatei', g.name, esc(unitOf(g.unit)?.name || '')) + `<div class="scroll"><div class="db">${nums([[L.filter(t => t.called).length, 'Called'], [L.filter(t => zoneOf(t) == 'ready').length, 'Ready'], [d.length, 'Done today']])}${inList('At the gate now', L.filter(t => t.called), 'Gate is free')}${inList('Ready to call', L.filter(t => zoneOf(t) == 'ready').sort(urgent), 'No truck is ready')}${inList('Still in checks', L.filter(t => !t.called && zoneOf(t) != 'ready').sort(longest), 'None')}${pr.length ? section('Products', `<dl>${pr.map(p => `<dt>${p.dir == 'out' ? 'Outward' : 'Inward'}</dt><dd>${esc(p.name)}</dd>`).join('')}</dl>`) : ''}${d.length ? inList('Completed today', d.slice(0, 12)) : ''}</div></div>`; }
  if (type == 'parking') { const p = parkOf(id); if (!p) return ''; const o = open().filter(t => t.parkingId == id), inP = o.filter(t => !t.called), c = k => inP.filter(t => zoneOf(t) == k).length, max = Math.max(1, ...['check', 'qad', 'hold', 'ready'].map(c));
    return head('park', parkLabel(p.name), 'Units: ' + (esc(S0().units.filter(u => u.parking == id).map(u => u.name).join(', ')) || 'none yet')) + `<div class="scroll"><div class="db">${nums([[inP.length, 'In parking'], [all().filter(t => t.parkingId == id && today(t.t)).length, 'Entered today'], [doneToday().filter(t => t.parkingId == id).length, 'Done today']])}${section('Where they stand', `<ul class="bars">${['check', 'qad', 'hold', 'ready'].map(k => bar(ZONES[k].label, c(k), max, ZONES[k].color)).join('')}</ul>`)}${inList('Trucks in this parking', inP.sort(urgent), 'The parking is empty')}</div></div>`; }
  if (type == 'guard') { const p = parkOf(id); if (!p) return ''; const l = all().filter(t => t.parkingId == id && today(t.t)).sort((a, b) => b.t - a.t);
    return head('guard', 'Guard cabin', esc(parkLabel(p.name))) + `<div class="scroll"><div class="db">${nums([[l.length, 'Entries today'], [l.filter(t => t.dir == 'out').length, 'Outward'], [l.filter(t => t.dir == 'in').length, 'Inward']])}${inList('Latest entries', l.slice(0, 20), 'No entry today')}</div></div>`; }
  if (type == 'team') { const l = open().filter(t => workOf(t).includes(id)).sort(longest), T = TEAMS[id], y = all().filter(t => (today(t.t) || !t.closed) && (id == 'qad' ? t.qad == 'done' : t[id] == 'yes' || t[id] == 'ok')).length;
    return head(id, T.now, `${T.name} team, all parkings`) + `<div class="scroll"><div class="db">${nums([[l.length, 'Going on'], [l.length ? dur(Date.now() - l[0].t) : '-', 'Longest'], [y, 'Done']])}${inList('Trucks with this team, longest first', l, 'No truck is waiting')}</div></div>`; }
  return '';
}
function drawSide() {
  let h = pick && detail(); if (pick && !h) { pick = null; yard?.select(null); }
  if (!h) h = `<button type="button" class="grab" data-a="sheet" aria-label="Change the size of this card"></button><div class="tabs" role="tablist">${[['work', 'Work', 'sm'], ['gates', 'Gates'], ['log', 'Activity']].map(([k, l, c = '']) => `<button type="button" role="tab" class="${c}" data-a="tab" data-v="${k}" aria-selected="${tab == k}">${l}</button>`).join('')}</div><div class="scroll">${tab == 'work' ? demoBar() + teamTiles() + needs() : tab == 'gates' ? gatesTab() : logTab()}</div>`;
  put('side', h, pick ? pick.type + pick.id : tab);
}

/* ---------- pages ---------- */
const FILTERS = { open: ['All open', t => !t.closed], work: ['Checks going on', t => !t.closed && workOf(t).length], qad: ['QAD', t => zoneOf(t) == 'qad'], hold: ['On hold', t => zoneOf(t) == 'hold'], ready: ['Ready', t => zoneOf(t) == 'ready'], gate: ['Called', t => zoneOf(t) == 'gate'], in: ['Completed today', t => t.closed && today(t.closed)] };
const flat = s => String(s).toLowerCase().replace(/\s/g, '');
function rows() { const q = flat(find); return all().filter(FILTERS[filter][1]).filter(t => (!place || t.parkingId == place) && (!q || flat(t.no + t.driver + t.customer + t.unitName + t.gate + t.items.join('')).includes(q))).sort(filter == 'in' ? (a, b) => b.closed - a.closed : urgent); }
const placeSelect = () => `<select id="place" aria-label="Parking"><option value="">All parkings</option>${S0().parkings.map(p => `<option value="${esc(p.id)}" ${place == p.id ? 'selected' : ''}>${esc(parkLabel(p.name))}</option>`).join('')}</select>`;
const PAGES = {
  trucks() {
    const l = rows(); return `<div class="ph"><h1>Trucks<small>${plural(l.length, 'truck')} in this list</small></h1>${placeSelect()}<div class="chips" role="group" aria-label="Status">${Object.entries(FILTERS).map(([k, [n, f]]) => `<button type="button" data-a="filter" data-v="${k}" aria-pressed="${filter == k}">${n} ${all().filter(f).length}</button>`).join('')}</div></div>
    <div class="card tb">${l.length ? `<table><thead><tr><th>Truck</th><th>Status</th><th>Now</th><th>Product</th><th>Goes to</th><th>${filter == 'in' ? 'Total time' : 'Time here'}</th></tr></thead><tbody>${l.slice(0, 300).map(t => `<tr data-a="row" data-v="${esc(t.id)}"><td><button type="button" class="no" data-a="row" data-v="${esc(t.id)}">${esc(t.no)}</button><small>${dirName(t)}, ${esc(t.driver)}</small></td><td>${tag(t)}${prio(t)}</td><td>${esc(nowText(t))}</td><td>${esc(t.items.join(', '))}${t.customer ? `<small>${esc(t.customer)}</small>` : ''}</td><td data-l="To">${esc(t.unitName)}<small>${esc(t.gate)}</small></td><td class="num" data-l="${filter == 'in' ? 'Total' : 'Here for'}">${dur((t.closed || Date.now()) - t.t)}</td></tr>`).join('')}</tbody></table>` : '<div class="none"><b>No trucks here</b>Choose another status or parking.</div>'}</div>`;
  },
  gates() {
    return `<div class="ph"><h1>Gates<small>Every unit, its gates and the next truck</small></h1></div><div class="grid">${S0().units.map(u => { const G = S0().gates.filter(g => g.unit == u.id); return `<section class="box"><h2>${I('unit')}${esc(u.name)}<small>${esc(parkLabel(parkOf(u.parking)?.name))}</small></h2>${G.map(g => { const L = open().filter(t => t.gateId == g.id), a = L.filter(t => t.called), r = L.filter(t => zoneOf(t) == 'ready').sort(urgent), d = doneToday().filter(t => t.gateId == g.id).length; return `<button type="button" class="gt" data-a="gate" data-v="${esc(g.id)}"><span><b>${esc(g.name)}</b>${a.length ? `<span class="tag">${a.length} called</span>` : ''}${r.length ? `<span class="tag ready">${r.length} ready</span>` : ''}${!a.length && !r.length ? '<span class="tag in">Free</span>' : ''}</span><span class="num" style="color:var(--mute)">${a.length ? 'Now: ' + esc(a.map(t => t.no).join(', ')) : r.length ? 'Next: ' + esc(r[0].no) : 'No truck now'}. ${L.length - a.length - r.length} in checks, ${d} done today</span></button>`; }).join('') || '<p style="color:var(--mute)">No gates yet</p>'}</section>`; }).join('') || '<div class="box none"><b>No units yet</b>The admin adds them in Setup.</div>'}</div>`;
  },
  teams() {
    const col = (n, i, c, l) => `<section class="col" style="--t:${c}"><h2>${I(i)}${n}<b>${l.length}</b></h2>${items(l, 'Nothing now')}</section>`;
    return `<div class="ph"><h1>Teams<small>Work going on now, longest waiting first</small></h1></div><div class="cols">${Object.keys(TEAMS).map(k => col(TEAMS[k].now, k, TC[k], open().filter(t => workOf(t).includes(k)).sort(longest))).join('')}${col('Ready to call', 'ready', ZONES.ready.color, open().filter(t => zoneOf(t) == 'ready').sort(urgent))}</div>`;
  },
  reports() {
    const h1 = `<div class="ph"><h1>Reports<small>${place ? esc(parkLabel(parkOf(place)?.name)) : 'All parkings'}, last ${range} days with today</small></h1>${placeSelect()}<div class="chips" role="group" aria-label="Period">${[7, 14, 30].map(d => `<button type="button" data-a="range" data-v="${d}" aria-pressed="${range == d}">${d} days</button>`).join('')}</div>${canSave() ? `<button type="button" class="btn" data-a="csv">${I('down')}Export CSV</button>` : ''}</div>`;
    if (!hist) return h1 + `<div class="box none"><b>${hist === false ? 'The report could not load' : 'Loading the report'}</b>${hist === false ? 'Check the internet and open this page again.' : ''}</div>`;
    const A = hist.filter(t => !place || t.parkingId == place), s = day0(range - 1), N = A.filter(t => t.t >= s), O = A.filter(t => t.t < s && t.t >= day0(range * 2 - 1)), dn = l => l.filter(t => t.closed), mean = (l, f) => l.length ? l.reduce((x, t) => x + f(t), 0) / l.length : 0;
    const cmp = (a, b, less) => { if (!b) return '<small>No earlier data</small>'; const p = Math.round((a - b) / b * 100); return `<small><b class="${p == 0 ? '' : (p > 0) != !!less ? 'up' : 'dn'}">${p > 0 ? '+' : ''}${p}%</b> against ${range} days before</small>`; };
    const k = (l, v, c) => `<section class="box k"><span>${l}</span><b>${v}</b>${c}</section>`, wait = l => mean(l.filter(t => t.called), t => t.called - t.t), gt = l => mean(dn(l), t => t.closed - t.called);
    const days = Array.from({ length: range }, (_, i) => { const a = day0(range - 1 - i), b = day0(range - 2 - i), l = N.filter(t => t.t >= a && t.t < b); return { l: new Date(a).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), o: l.filter(t => t.dir == 'out').length, i: l.filter(t => t.dir == 'in').length }; });
    const hr = Array.from({ length: 24 }, (_, h) => ({ l: `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`, o: N.filter(t => t.dir == 'out' && new Date(t.t).getHours() == h).length, i: N.filter(t => t.dir == 'in' && new Date(t.t).getHours() == h).length }));
    const chart = (D, xs) => { let m = Math.max(1, ...D.map(d => d.o + d.i)); m = m <= 4 ? 4 : Math.ceil(m / 10) * 10; return `<div class="ch"><div class="y"><span>${m}</span><span>${m / 2}</span><span>0</span></div><div class="plot">${D.map(d => `<button type="button" aria-label="${d.l}: ${d.o} outward, ${d.i} inward">${d.i ? `<i style="height:${d.i / m * 100}%;background:var(--in)"></i>` : ''}${d.o ? `<i style="height:${d.o / m * 100}%;background:var(--out)${d.i ? '' : ';border-radius:4px 4px 0 0'}"></i>` : ''}<em>${d.l}<br>Outward ${d.o}<br>Inward ${d.i}</em></button>`).join('')}</div><div class="xl">${xs.map(i => `<span>${D[i].l}</span>`).join('')}</div></div>`; };
    const key = '<span class="key"><span><i style="background:var(--out)"></i>Outward</span><span><i style="background:var(--in)"></i>Inward</span></span>', count = f => { const m = new Map(); for (const t of N) for (const v of [f(t)].flat()) if (v) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
    const top = (l, n = 6) => l.length ? `<ul class="bars">${l.slice(0, n).map(([a, v]) => bar(a, v, l[0][1])).join('')}</ul>` : '<p style="color:var(--mute)">No data in this period</p>';
    const U = S0().units.filter(u => !place || u.parking == place).map(u => [u.name, wait(N.filter(t => t.unit == u.id))]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    return h1 + `<div class="rep">${k('Trucks entered', N.length, cmp(N.length, O.length))}${k('Completed', dn(N).length, cmp(dn(N).length, dn(O).length))}${k('Entry to call', wait(N) ? dur(wait(N)) : '-', cmp(wait(N), wait(O), 1))}${k('Call to gate entry', gt(N) ? dur(gt(N)) : '-', cmp(gt(N), gt(O), 1))}
    <section class="box w"><h2>Trucks by day${key}</h2>${chart(days, range == 7 ? [0, 3, 6] : [0, Math.floor(range / 3), Math.floor(range * 2 / 3), range - 1])}</section><section class="box n"><h2>By unit</h2>${top(count(t => t.unitName), 8)}</section>
    <section class="box w"><h2>Entry time in the day${key}</h2>${chart(hr, [0, 6, 12, 18, 23])}</section><section class="box n"><h2>Time from entry to call, by unit</h2>${U.length ? `<ul class="bars">${U.map(([n, v]) => bar(n, v, U[0][1], '', dur(v))).join('')}</ul>` : '<p style="color:var(--mute)">No data in this period</p>'}</section>
    <section class="box"><h2>Top products</h2>${top(count(t => t.items))}</section><section class="box"><h2>Top customers</h2>${top(count(t => t.customer))}</section></div>`;
  },
};
let saver; const inFrame = !hasLive(); if (inFrame && window.claude?.use) window.claude.use('downloads').then(d => { saver = d; draw(); }).catch(() => { });
const canSave = () => !!hist && (!inFrame || !!saver);
async function csv() {
  const q = v => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, d = ms => ms ? new Date(ms).toLocaleString('en-IN') : '';
  const l = hist.filter(t => t.t >= day0(range - 1) && (!place || t.parkingId == place)), text = '\ufeff' + [['Truck', 'Type', 'Status', 'Priority', 'Parking', 'Unit', 'Gate', 'Products', 'Customer', 'Driver', 'Entry', 'Called', 'Gate entry', 'Entry to call (min)']].concat(l.map(t => [t.no, dirName(t), ZONES[zoneOf(t)].label, PRIO_NAMES[t.prio], parkLabel(t.parking), t.unitName, t.gate, t.items.join('; '), t.customer, t.driver, d(t.t), d(t.called), d(t.closed), t.called ? Math.round((t.called - t.t) / 6e4) : ''])).map(r => r.map(q).join(',')).join('\r\n'), name = `vms-report-${range}-days.csv`;
  if (saver) { try { await saver.save({ filename: name, data: text }); } catch (e) { } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function loadHist(force) {
  if (!force && Date.now() - histAt < 45000) return; histAt = Date.now(); const s = src;
  try { const h = await s.history(day0(59)); if (src === s) hist = h; } catch (e) { if (src === s && !hist) hist = false; histAt = 0; } if (page == 'reports') draw();
}

/* ---------- alerts, search, account ---------- */
function alerts() {
  const n = Date.now(), A = [];
  for (const t of open()) { const z = zoneOf(t); if (z == 'hold') A.push([0, t, nowText(t)]); else if (z == 'ready' && t.prio) A.push([t.prio == 2 ? -1 : 1, t, `${PRIO_NAMES[t.prio]} truck is ready, not called yet`]); else if (n - t.t > 90 * 6e4) A.push([2, t, `In the yard for ${dur(n - t.t)}`]); }
  return A.sort((a, b) => a[0] - b[0] || a[1].t - b[1].t);
}
const alertItem = ([, t, s]) => `<li><button type="button" data-a="truck" data-v="${esc(t.id)}" style="--c:${ZONES[zoneOf(t)].color}"><i>${I(zoneOf(t))}</i><b>${esc(t.no)}</b><span class="e">${prio(t)}</span><small>${esc(s)}</small></button></li>`;
function drawPop() {
  const p = el('pop'); p.hidden = !menu; p.classList.toggle('find', menu == 'find'); if (!menu) return;
  if (menu == 'bell') { const A = alerts(); put('pop', `<h2>Needs attention</h2>${A.length ? `<ul class="list">${A.slice(0, 30).map(alertItem).join('')}</ul>` : '<div class="none"><b>All good</b>No truck needs attention now.</div>'}`, 'bell'); }
  else if (menu == 'user') { const live = src.mode == 'live'; put('pop', `<h2>${live ? esc(src.user?.name) : 'Demo with sample data'}</h2><div class="m">${live ? '<button type="button" class="btn" data-a="main">Open the main app</button><button type="button" class="btn" data-a="demo">See the demo</button><button type="button" class="btn rej" data-a="out">Sign out</button>' : hasLive() ? '<button type="button" class="btn pri" data-a="live">Show live data</button>' : '<p style="color:var(--mute)">These are not real trucks. The version in your project shows live data after sign in.</p>'}<button type="button" class="btn" data-a="theme">${theme == 'dark' ? 'Light theme' : 'Dark theme'}</button></div>`, 'user'); }
  else {
    const q = flat(find), r = el('find').getBoundingClientRect(); p.style.setProperty('--px', r.left + 'px'); p.style.setProperty('--pw', Math.max(300, r.width) + 'px'); const has = s => flat(s).includes(q), it = (a, id, i, b, s) => `<li><button type="button" data-a="${a}" data-v="${esc(id)}" style="--c:#2b5ce6"><i>${I(i)}</i><b>${esc(b)}</b><span></span><small>${esc(s)}</small></button></li>`;
    const T = all().filter(t => has(t.no + t.driver + t.customer + t.items.join(''))).sort((a, b) => !!a.closed - !!b.closed || b.t - a.t).slice(0, 8), G = S0().gates.filter(g => has((unitOf(g.unit)?.name || '') + g.name)).slice(0, 4), U = S0().units.filter(u => has(u.name)).slice(0, 4), K = S0().parkings.filter(x => has(parkLabel(x.name))).slice(0, 3);
    put('pop', T.length + G.length + U.length + K.length ? `<ul class="list">${T.map(item).join('')}${K.map(x => it('parking', x.id, 'park', parkLabel(x.name), 'Parking')).join('')}${U.map(u => it('unit', u.id, 'unit', u.name, 'Unit')).join('')}${G.map(g => it('gate', g.id, 'gatei', `${unitOf(g.unit)?.name}, ${g.name}`, 'Gate')).join('')}</ul>` : '<div class="none"><b>Nothing found</b>Try the last 4 digits of the truck number.</div>', 'find');
  }
}

/* ---------- draw everything ---------- */
function draw() {
  if (!src || held) return;
  document.body.dataset.page = page; drawTop(); drawRail(); drawTools(); drawPop();
  if (page == 'yard') { drawKpis(); put('work', `<div class="wh"><h2>Work going on now</h2>${demoBar()}</div>${teamTiles()}`); drawSide(); }
  const pg = el('page'); pg.hidden = page == 'yard'; if (page != 'yard') put('page', PAGES[page](), page);
  yard?.pause(page != 'yard'); yard?.signs((ty, id) => { if (ty == 'parking') { const n = open().filter(t => t.parkingId == id && !t.called).length; return plural(n, 'truck') + ' inside'; } const a = open().filter(t => t.unit == id && t.called).length; return a ? a + ' at gate' : plural(doneToday().filter(t => t.unit == id).length, 'truck') + ' today'; });
}
function insets() {
  if (page != 'yard') return; const w = innerWidth, h = innerHeight, r = id => { const e = el(id), b = e.getBoundingClientRect(); return getComputedStyle(e).display == 'none' ? null : b; }, side = r('side'), work = r('work'), k = r('kpis'), rail = r('rail'), low = side && side.width > w * .8;
  yard?.setInset({ l: rail && rail.height > rail.width ? rail.right : 0, r: side && !low ? w - side.left + 44 : 0, t: k ? (k.height > 0 ? k.bottom : 60) : 60, b: work ? h - work.top : low ? h - side.top : 0 });
}

/* ---------- what changed between two loads ---------- */
function changes() {
  const next = new Map(all().map(t => [t.id, t]));
  if (started) for (const [id, t] of next) {
    const o = prev.get(id), say = (a, i, c) => log.unshift({ at: Date.now(), id, no: t.no, a, i, c });
    if (!o) { if (!t.closed && Date.now() - t.t < 120000) say(`Entry at ${parkLabel(t.parking)}`, 'truck', '#2b5ce6'); continue; } if (o === t) continue;
    if (o.gps != t.gps) say(t.gps == 'yes' ? 'GPS fitted' : t.gps == 'no' ? 'GPS: No' : 'GPS fitting', 'gps', TC.gps); if (o.qad != t.qad) say(t.qad == 'sent' ? 'Sent to QAD' : 'QAD done', 'qad', TC.qad);
    if (o.safety != t.safety) say(t.safety == 'ok' ? 'Safety OK' : t.safety == 'no' ? 'Safety rejected' : 'Safety check', 'safety', TC.safety); if (o.sales != t.sales) say(t.sales == 'ok' ? 'Sales OK' : t.sales == 'no' ? 'Sales rejected' : 'Sales check', 'sales', TC.sales);
    if (o.prio != t.prio) say('Priority: ' + PRIO_NAMES[t.prio], 'hold', '#d98407'); if (!o.called && t.called) say(`Called to ${t.unitName}, ${t.gate}`, 'gatei', '#2b5ce6'); if (!o.closed && t.closed) say(`Gate entry done at ${t.unitName}`, 'ready', '#12914a');
  }
  log.length = Math.min(log.length, 80); started = true; prev = next;
}

/* ---------- actions ---------- */
async function loadExtra() {
  const id = pick?.type == 'truck' ? pick.id : null, s = src; if (id == null) return;
  try { const d = await s.details(id); if (src === s && pick?.id === id) { extra = { id, ...d }; draw(); } } catch (e) { }
}
function choose(p, go = true) {
  pick = p && p.id != null ? p : null; extra = null; menu = ''; if (pick && page != 'yard') page = 'yard'; if (pick && sheet == 0) setSheet(1);
  if (go) yard?.tour(false); draw(); insets(); yard?.select(pick, go); if (pick) loadExtra();
}
function setSheet(n) { sheet = n; document.body.style.setProperty('--sheet', ['118px', '42dvh', '78dvh'][n]); setTimeout(insets, 280); }
function setTheme(t) { theme = t; document.documentElement.dataset.theme = t; yard?.setTheme(t); try { localStorage.setItem('vms-yard-theme', t); } catch (e) { } }
function dialog(html) { const d = el('dlg'); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
function newTruck() {
  const s = S0(), d = dialog(`<h2 id="dt">New truck</h2><form><label>Type<select id="nd"><option value="out">Outward, to pick up</option><option value="in">Inward, to deliver</option></select></label><label>Unit<select id="nu">${s.units.map(u => `<option value="${u.id}">${u.name}, ${parkOf(u.parking).name}</option>`).join('')}</select></label><label>Product<select id="np"></select></label><label>Truck number<input id="nn" autocomplete="off" autocapitalize="characters" placeholder="GJ16 AB 1234" maxlength="16"></label><label>Priority<select id="nr">${PRIO_NAMES.map((p, i) => `<option value="${i}">${p}</option>`).join('')}</select></label><p class="err" role="alert" hidden></p><div class="acts"><button type="button" class="btn" data-a="x">Cancel</button><button class="btn pri">Save entry</button></div></form>`);
  const fill = () => el('np').innerHTML = s.products.filter(p => p.unit == el('nu').value && p.dir == el('nd').value).map(p => `<option value="${p.id}">${p.name}, ${gateOf(p.gateId).name}</option>`).join(''); fill(); el('nd').onchange = el('nu').onchange = fill;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); try { const t = src.add({ product: el('np').value, no: el('nn').value.trim(), prio: +el('nr').value }); d.close(); choose({ type: 'truck', id: t.id }); } catch (x) { const m = d.querySelector('.err'); m.textContent = x.message; m.hidden = false; } };
}
function loginBox(note = '') {
  const L = el('login'); L.hidden = false; L.innerHTML = `<div class="card"><div class="logo"><i>${I('truck')}</i>Vehicle Management</div><h1>Sign in to the live yard</h1><p>Use the same User ID and password as the main app.</p><form><label>User ID or email<input id="li" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Password<input id="lp" type="password" autocomplete="current-password" required></label><p class="err" role="alert" ${note ? '' : 'hidden'}>${esc(note)}</p><button class="btn pri">Sign in</button><button type="button" class="btn" data-a="demo">See the demo with sample data</button></form></div>`;
  L.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = L.querySelector('.pri'), m = L.querySelector('.err'); b.disabled = true; m.hidden = true;
    try { const s = liveSource(); await s.login(el('li').value, el('lp').value); await use(s); } catch (x) { m.textContent = x.message; m.hidden = false; } b.disabled = false;
  };
}
async function goLive() { const s = liveSource(); let u = null; try { u = await s.session(); } catch (e) { return loginBox('Cannot connect. Check the internet and try again.'); } if (u) try { await use(s); } catch (e) { loginBox(e.message); } else loginBox(); }

/* ---------- start, and change between live and demo ---------- */
async function use(s) {
  if (s.mode == 'live' && s.user?.must_change_password) throw Error('Open the main app and set your new password first.');
  try { await s.start(); } catch (e) { s.stop(); throw Error(e.message || 'Cannot load the data.'); }
  src?.stop(); src = s; pick = extra = null; log = []; prev = new Map(); started = false; hist = null; histAt = 0; page = 'yard'; filter = 'open'; find = place = menu = ''; el('login').hidden = true; el('login').innerHTML = '';
  tab = getComputedStyle(el('work')).display == 'none' ? 'work' : 'gates'; yard?.reset(); yard?.setSpeed(1);
  if (s.mode == 'demo') { s.settled = id => yard ? yard.settled(id) : true; s.skip = () => pick?.type == 'truck' ? pick.id : null; }
  let extraKey = ''; const update = () => {
    if (src !== s) return; if (s.mode == 'live' && !s.user) { loginBox('Please sign in again.'); return; } changes(); draw();
    if (!s.setup.parkings.length && !s.setup.units.length) toast('No parking or unit yet. The admin adds them in Setup of the main app.'); yard?.sync(all(), s.setup);
    const t = pick?.type == 'truck' && byId(pick.id), k = t ? [t.id, t.gps, t.safety, t.sales, t.qad, t.called, t.closed].join() : ''; if (k != extraKey) { extraKey = k; if (k) loadExtra(); } if (page == 'reports') loadHist(); draw();
  };
  s.on(update); draw(); insets(); update();
  /* on a phone start at the parking with the most trucks, so that trucks are large enough to see */
  if (yard && innerWidth < 700 && s.setup.parkings.length) { const n = p => open().filter(t => t.parkingId == p.id).length; yard.show({ type: 'parking', id: [...s.setup.parkings].sort((a, b) => n(b) - n(a))[0].id }); } el('load').classList.add('off');
}

/* sections of the page are divs or buttons with data-a (what to do) and data-v (with what) */
const idOf = (list, v) => list.find(x => String(x.id) == v)?.id;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) { if (menu && !e.target.closest('#pop,#find')) { menu = ''; draw(); } return; } const v = b.dataset.v, a = b.dataset.a;
  if (a == 'truck' || a == 'row') { const id = idOf(all(), v); if (id != null) choose({ type: 'truck', id }); }
  else if (['gate', 'unit', 'parking'].includes(a)) choose({ type: a, id: idOf(S0()[a + 's'], v) }); else if (a == 'team') { choose({ type: 'team', id: v }, false); }
  else if (a == 'close') choose(null); else if (a == 'tab') { tab = v; if (sheet == 0) setSheet(1); draw(); }
  else if (a == 'page') { page = v; menu = ''; if (v == 'reports') loadHist(); draw(); insets(); } else if (a == 'kpi') { filter = v; page = 'trucks'; draw(); } else if (a == 'filter') { filter = v; draw(); }
  else if (a == 'range') { range = +v; draw(); } else if (a == 'csv') csv();
  else if (a == 'bell' || a == 'user') { menu = menu == a ? '' : a; draw(); } else if (a == 'theme') { setTheme(theme == 'dark' ? 'light' : 'dark'); draw(); }
  else if (a == 'sheet') setSheet(sheet == 1 ? 2 : 1);
  else if (a == 'map') { if (v == 'in' || v == 'out') { yard?.tour(false); yard?.zoom(v == 'in' ? .72 : 1.4); } else if (v[0] == 't' && v.length == 2) { yard?.tour(false); yard?.turn(v == 'tl' ? -.55 : .55); } else if (v == 'all') { choose(null); yard?.show(); } else if (v == 'tour') { const on = !yard?.touring; choose(null); yard?.tour(on); } else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast('Full screen is not available here.')); }
  else if (a == 'new') newTruck(); else if (a == 'auto') { src.auto = !src.auto; draw(); } else if (a == 'speed') { src.speed = +v; yard?.setSpeed(+v); draw(); }
  else if (a == 'act') { if (busy) return; const [fn, x] = v.split('|'), id = pick.id; busy = true; try { await src.act(fn, id, fn == 'set_priority' ? +x : x == 'null' ? null : x == 'true'); if (pick?.id == id) yard?.select(pick); } catch (x) { toast(x.message); } busy = false; draw(); }
  else if (a == 'main') location.href = 'index.html'; else if (a == 'live') { menu = ''; draw(); goLive(); } else if (a == 'demo') use(demoSource());
  else if (a == 'out') { try { await src.logout(); await use(demoSource()); loginBox(); } catch (x) { toast(x.message); } } else if (a == 'x') el('dlg').close();
});
document.addEventListener('input', e => { if (e.target.id == 'find') { find = e.target.value; if (page == 'trucks') { menu = ''; draw(); } else { menu = find.trim() ? 'find' : ''; drawPop(); } } });
document.addEventListener('change', e => { if (e.target.id == 'place') { place = idOf(S0().parkings, e.target.value) ?? ''; draw(); } });
document.addEventListener('keydown', e => {
  if (e.key == 'Escape' && !el('dlg').open) { if (menu) { menu = ''; draw(); } else if (pick) choose(null); else yard?.tour(false); }
  if (e.key == '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); el('find')?.focus(); }
  if (e.key == 'Enter' && e.target.id == 'find' && menu == 'find') el('pop').querySelector('button')?.click();
});
/* pull the card up or down on a phone */
{ let y = null; document.addEventListener('pointerdown', e => { y = e.target.closest('.grab') ? e.clientY : null; }); document.addEventListener('pointerup', e => { if (y == null) return; const d = e.clientY - y; y = null; if (Math.abs(d) > 24) { setSheet(Math.max(0, Math.min(2, sheet + (d < 0 ? 1 : -1)))); addEventListener('click', x => { x.stopPropagation(); }, { capture: true, once: true }); setTimeout(() => removeEventListener('click', () => { }), 0); } }); }
addEventListener('resize', () => { insets(); });

setTheme(theme);
try { await Promise.race([document.fonts.load('700 40px Inter'), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
try { yard = createYard(el('stage'), el('pins'), { onPick: p => choose(p), onTour: () => drawTools(), icon: I }); yard.setTheme(theme); yard.onSettle(() => draw()); }
catch (e) { console.error(e); toast('This device cannot show the 3D map. The other pages work.'); }
yard?.setTip(h => { const o = open(); if (h.type == 'unit') return `${unitOf(h.id)?.name}: ${plural(o.filter(t => t.unit == h.id).length, 'open truck')}`; if (h.type == 'gate') { const g = gateOf(h.id), a = o.filter(t => t.gateId == h.id && t.called).length; return `${unitOf(g?.unit)?.name}, ${g?.name}: ${a ? a + ' called' : 'free'}`; } if (h.type == 'parking') return `${parkLabel(parkOf(h.id)?.name)}: ${plural(o.filter(t => t.parkingId == h.id && !t.called).length, 'truck')}`; return h.type == 'guard' ? `Guard cabin: ${plural(all().filter(t => t.parkingId == h.id && today(t.t)).length, 'entry').replace('entrys', 'entries')} today` : ''; });
window.__yard = yard;
/* live data first; without a sign-in the demo runs behind the sign-in card */
if (hasLive()) { let ok = false, note = ''; try { const s = liveSource(), u = await s.session(); if (u) { await use(s); ok = true; } } catch (e) { note = /password/.test(e.message) ? e.message : ''; } if (!ok) { await use(demoSource()); loginBox(note); } } else await use(demoSource());
setInterval(() => { const c = el('time'); if (c) c.textContent = clock(Date.now()); if (!document.hidden) draw(); }, 20000);
