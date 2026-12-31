/* The 3D yard: draws parkings, units and gates from the setup, drives each truck to the place its status gives,
   and shows the work that is open on it (GPS fitting, safety check, QAD, sales).
   Everything is drawn in code, no model files. x = along the road, z = depth (minus is north, the units). */
import * as THREE from 'three';
import { MapControls } from './../vendor/three/MapControls.js';
import { mergeGeometries } from './../vendor/three/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from './../vendor/three/RoundedBoxGeometry.js';
import { RoomEnvironment } from './../vendor/three/RoomEnvironment.js';
import { zoneOf, workOf, ZONES, TEAMS, parkLabel } from './yard-data.js';

/* sizes in metres (about) */
const BAY = 5.6, BAYS = 8, SIDE = 9, PARK_W = BAY * BAYS + SIDE * 2, NORTH = 16.5, AISLE = 26.5, SOUTH = 36.5, PITCH = 32, LOT0 = 9, LANE = 2.4;
const FRONT = -24, GATE_GAP = 12, SLOT_Z = [-18.8, -9.8], DEEP = 33;
const LAYOUT = [['qad', 0, 2], ['hold', 2, 2], ['ready', 4, 4]];   /* north row; the south row is all "check" */
const CAP = { check: BAYS, qad: 2, hold: 2, ready: 4 };

const THEME = {
  light: { sky: '#dbe3fa', land: '#ccd6f4', pad: '#e9edfb', lot: '#d3dcf6', edge: '#aebbe6', road: '#93a4d8', roadEdge: '#b6c3ea', mark: '#ffffff', bay: '#f2b843', wall: '#eef1fb', rib: '#c3cdec', roof: '#2b5ce6', roof2: '#1f48c4', tank: '#ffffff', tank2: '#c9d3ef', leaf: '#2f9e6b', leaf2: '#4cba86', trunk: '#8d7668', text: '#2b4a9f', glass: '#8fb2ff', sun: 2.15, sunC: '#fff4e2', hemi: .62, env: .3, glow: 0 },
  dark: { sky: '#0c1228', land: '#111935', pad: '#19234a', lot: '#1a2450', edge: '#2f3d74', road: '#26315e', roadEdge: '#1c2650', mark: '#8d9cd6', bay: '#c08f2c', wall: '#38467f', rib: '#303d72', roof: '#2450d3', roof2: '#1a3da8', tank: '#5665a3', tank2: '#3d4b85', leaf: '#1f6b56', leaf2: '#2a806a', trunk: '#4a4258', text: '#a9bcff', glass: '#ffd98a', sun: .75, sunC: '#a9c0ff', hemi: .55, env: .28, glow: 1 },
};
const TEAM_COLOR = { gps: '#0aa5c9', safety: '#ff8a1f', qad: '#7a52e0', sales: '#2b5ce6' };

/* ---------- drawing helpers: many shapes become one mesh ---------- */
class Batch {
  constructor() { this.g = []; }
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k != 'position' && k != 'normal') geo.deleteAttribute(k);
    if (rx) geo.rotateX(rx); if (rz) geo.rotateZ(rz); if (ry) geo.rotateY(ry); geo.translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(geo); return this;
  }
  box(w, h, d, color, x, y, z, ry, rz, rx) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry, rz, rx); }
  round(w, h, d, r, color, x, y, z) { return this.add(new RoundedBoxGeometry(w, h, d, 2, r), color, x, y, z); }
  cyl(r, h, color, x, y, z, seg = 14, r2 = r, rx = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, x, y, z, 0, rz, rx); }
  ball(r, color, x, y, z, a = 12, b = 8) { return this.add(new THREE.SphereGeometry(r, a, b), color, x, y, z); }
  geo() { const g = mergeGeometries(this.g); this.g.forEach(x => x.dispose()); return g; }
}
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .02 });
const FLAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, envMapIntensity: .4 });
const LIT = new THREE.MeshBasicMaterial({ vertexColors: true });
const see = (color, opacity, more = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...more });

/* flat plate with round corners */
function plate(w, d, r, x, z) {
  const s = new THREE.Shape(), a = -w / 2, b = -d / 2; r = Math.min(r, w / 2, d / 2);
  s.moveTo(a + r, b); s.lineTo(-a - r, b); s.quadraticCurveTo(-a, b, -a, b + r); s.lineTo(-a, -b - r); s.quadraticCurveTo(-a, -b, -a - r, -b); s.lineTo(a + r, -b); s.quadraticCurveTo(a, -b, a, -b - r); s.lineTo(a, b + r); s.quadraticCurveTo(a, b, a + r, b);
  return new THREE.ShapeGeometry(s, 5).rotateX(-Math.PI / 2).translate(x, 0, z);
}

/* ---------- trucks ---------- */
function truckGeo(dir) {
  const b = new Batch(), out = dir == 'out', cab = out ? '#2b5ce6' : '#f07f1c', cab2 = out ? '#1f48c4' : '#cf6510', dark = '#232a40';
  b.box(8.3, .32, 1.3, dark, 0, .88, 0);
  b.round(2, 2.05, 2.5, .22, cab, 3.12, 2, 0).round(1.55, .75, 2.36, .2, cab, 2.92, 3.2, 0);
  b.add(new THREE.BoxGeometry(.9, .75, 2.2), cab, 1.75, 3.35, 0, 0, .5);
  b.box(.1, .95, 2.14, '#16203c', 4.1, 2.45, 0).box(.95, .75, 2.54, '#16203c', 3.45, 2.45, 0);
  b.box(.12, .55, 1.7, cab2, 4.12, 1.55, 0); for (let i = 0; i < 3; i++) b.box(.14, .06, 1.5, '#dfe6fb', 4.14, 1.38 + i * .16, 0);
  b.round(.34, .5, 2.52, .1, dark, 4.12, .86, 0);
  b.box(.12, .24, .46, '#fffbe6', 4.28, 1.06, .92).box(.12, .24, .46, '#fffbe6', 4.28, 1.06, -.92);
  for (const s of [1, -1]) b.box(.12, .62, .28, dark, 3.95, 2.65, s * 1.42).cyl(.09, 1.7, '#aab4cf', 1.9, 2.7, s * 1.08, 8).box(1.5, .5, .1, '#8b96b5', .1, .95, s * 1.05);
  b.box(6.1, .2, 2.56, '#4a5575', -1.12, 1.2, 0);
  if (out) {            /* comes empty to pick up: open body */
    const s = '#f4f6fd', p = '#c3ccE6'.toLowerCase();
    b.box(6.1, 1.5, .12, s, -1.12, 2.05, 1.24).box(6.1, 1.5, .12, s, -1.12, 2.05, -1.24).box(.14, 1.9, 2.56, s, 1.9, 2.25, 0).box(.12, 1.5, 2.56, s, -4.12, 2.05, 0);
    for (let i = 0; i < 6; i++) b.box(.13, 1.56, 2.68, p, -4.05 + i * 1.18, 2.03, 0);
    b.box(6.14, .3, 2.7, cab, -1.12, 1.5, 0).box(5.9, .1, 2.3, '#a5876a', -1.12, 1.34, 0);
  } else {              /* comes loaded to deliver: covered load */
    b.box(6.1, 1.7, 2.56, '#f6f7fd', -1.12, 2.15, 0).round(6, 1.25, 2.5, .5, '#fff1df', -1.12, 3.3, 0).box(6.14, .3, 2.66, cab, -1.12, 1.6, 0);
    for (let i = 0; i < 5; i++) b.box(.1, 1.2, 2.58, '#e5cda9', -3.7 + i * 1.3, 3.15, 0);
  }
  b.box(.08, .28, .4, '#e5383b', -4.2, 1.16, 1).box(.08, .28, .4, '#e5383b', -4.2, 1.16, -1);
  return b.geo();
}
function wheelGeo() {
  const b = new Batch();
  for (const z of [1.1, -1.1]) { b.cyl(.54, .46, '#161b2b', 0, 0, z, 18, .54, Math.PI / 2).cyl(.31, .5, '#cfd7ee', 0, 0, z, 12, .31, Math.PI / 2).cyl(.12, .56, '#5f6b8e', 0, 0, z, 8, .12, Math.PI / 2); for (let i = 0; i < 5; i++) b.box(.09, .09, .54, '#5f6b8e', Math.cos(i * 1.257) * .21, Math.sin(i * 1.257) * .21, z); }
  return b.geo();
}

/* ---------- people ---------- */
const bodies = new Map();
function person(vest, helmet = '#ffd21f') {
  const k = vest + helmet; if (!bodies.has(k)) {
    const b = new Batch(); b.round(.36, .74, .58, .13, vest, 0, 1.22, 0).box(.38, .08, .6, '#fdf7c8', 0, 1.12, 0).box(.38, .08, .6, '#fdf7c8', 0, 1.3, 0).ball(.2, '#c8916b', 0, 1.8, 0).add(new THREE.SphereGeometry(.25, 14, 6, 0, 7, 0, 1.55), helmet, 0, 1.84, 0).box(.3, .04, .36, helmet, .12, 1.86, 0);
    const limb = (h, w, c, shoe) => { const l = new Batch().box(w, h, w, c, 0, -h / 2, 0); if (shoe) l.box(w * 1.5, .1, w * 1.1, '#1c2236', .04, -h + .04, 0); return l.geo(); };
    bodies.set(k, { body: b.geo(), leg: limb(.84, .2, '#2c3756', true), arm: limb(.66, .15, vest) });
  }
  const G = bodies.get(k), g = new THREE.Group(), m = geo => new THREE.Mesh(geo, MAT), body = m(G.body), l1 = m(G.leg), l2 = m(G.leg), a1 = m(G.arm), a2 = m(G.arm);
  body.castShadow = true; l1.position.set(0, .86, .14); l2.position.set(0, .86, -.14); a1.position.set(0, 1.52, .36); a2.position.set(0, 1.52, -.36);
  g.add(body, l1, l2, a1, a2); g.scale.setScalar(1.18);
  g.walk = p => { const s = Math.sin(p) * .6; l1.rotation.z = s; l2.rotation.z = -s; a1.rotation.z = -s * .8; a2.rotation.z = s * .8; };
  g.work = p => { l1.rotation.z = l2.rotation.z = 0; a1.rotation.z = 1.9 + Math.sin(p) * .35; a2.rotation.z = 1.6 + Math.sin(p * 1.3 + 1) * .3; };
  g.hold = () => { l1.rotation.z = l2.rotation.z = 0; a1.rotation.z = 1.25; a2.rotation.z = 1.25; };
  return g;
}

function canvasTexture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function textPlane(str, h, { color = '#fff', weight = 700, max = 0, opacity = 1 } = {}) {
  const px = 96, f = `${weight} ${px}px Inter, system-ui, sans-serif`, x = document.createElement('canvas').getContext('2d'); x.font = f; const W = Math.ceil(x.measureText(str).width + px * .3), H = Math.ceil(px * 1.3);
  const t = canvasTexture(W, H, c => { c.font = f; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, W / 2, H / 2 + px * .05); });
  let w = h * W / H; if (max && w > max) { h *= max / w; w = max; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.renderOrder = 2; return m;
}

/* ---------- a route: straight lines with round corners ---------- */
function route(points, rev = false) {
  const P = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > .05), out = [];
  const line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / .6)); for (let i = 1; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  let cur = P[0]; out.push(cur);
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1], d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(5.2, d1 / 2, d2 / 2);
    const s = [b[0] + (a[0] - b[0]) * r / d1, b[1] + (a[1] - b[1]) * r / d1], e = [b[0] + (c[0] - b[0]) * r / d2, b[1] + (c[1] - b[1]) * r / d2];
    line(cur, s); for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]); }
    cur = e;
  }
  if (P.length > 1) line(cur, P[P.length - 1]);
  const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { P: out, L, len: L[L.length - 1], rev };
}
function at(r, s) {   /* before the start and after the end the line goes on straight, so the truck stays straight */
  const { P, L } = r, n = P.length - 1; if (n < 1) return P[0];
  let i = 1; if (s >= r.len) i = n; else if (s > 0) { let a = 1, b = n; while (a < b) { const m = (a + b) >> 1; if (L[m] < s) a = m + 1; else b = m; } i = a; }
  const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k];
}

export function createYard(stage, pinBox, { onPick, onTour = () => { }, icon = () => '' }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 600; let ratio = Math.min(devicePixelRatio, small ? 1.75 : 2);
  renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '3D view of the parkings, units and trucks. The Trucks page has the same information as a list.');
  stage.prepend(cv);
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  const camera = new THREE.PerspectiveCamera(28, 1, 2, 1400), controls = new MapControls(camera, cv);
  Object.assign(controls, { enableDamping: true, dampingFactor: .1, minPolarAngle: .12, maxPolarAngle: 1.3, minDistance: 22, maxDistance: 620, zoomSpeed: 1.1 });
  const hemi = new THREE.HemisphereLight('#ffffff', '#c3cdf0', 1), sun = new THREE.DirectionalLight('#fff', 2.5); scene.add(hemi, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.bias = -.0005; sun.shadow.normalBias = .07; sun.shadow.radius = 3;

  const geos = { out: truckGeo('out'), in: truckGeo('in'), wheel: wheelGeo() }, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const ringGeo = plate(9.8, 4.2, .9, 0, 0), selGeo = (() => { const b = new Batch(); for (const x of [1, -1]) for (const z of [1, -1]) b.box(1.7, .1, .3, '#fff', x * 4.6, 0, z * 2.45).box(.3, .1, 1.3, '#fff', x * 5.3, 0, z * 1.95); return b.geo(); })();
  const coneGeo = (() => { const b = new Batch(); for (const x of [4.9, -4.9]) for (const z of [2.1, -2.1]) b.box(.62, .08, .62, '#e4572e', x, .05, z).cyl(.24, .85, '#ff6b35', x, .48, z, 12, .05).cyl(.18, .16, '#fff', x, .55, z, 12, .13); return b.geo(); })();
  const gpsGeo = new Batch().cyl(.34, .2, '#0e1730', 0, .1, 0, 18).cyl(.26, .14, '#19c3ea', 0, .24, 0, 18).cyl(.035, .95, '#0e1730', .16, .65, 0, 6).ball(.09, '#19c3ea', .16, 1.15, 0).geo();
  const caseGeo = new Batch().box(1.2, .08, .7, '#dfe5f8', 0, .95, 0).box(.07, .95, .6, '#8b96b5', .5, .47, 0).box(.07, .95, .6, '#8b96b5', -.5, .47, 0).cyl(.16, .3, '#7a52e0', -.25, 1.14, .05, 12, .06).cyl(.05, .3, '#19c3ea', .08, 1.14, .1, 8).cyl(.05, .3, '#ff8a1f', .25, 1.14, .1, 8).box(.35, .22, .25, '#26304f', .25, 1.1, -.18).geo();
  const wave = new THREE.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2), scanTex = canvasTexture(64, 64, (c, w, h) => { const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,.12)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.9)'; for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 1.5); });
  const arrowTex = canvasTexture(64, 64, c => { c.strokeStyle = '#fff'; c.lineWidth = 13; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(20, 12); c.lineTo(42, 32); c.lineTo(20, 52); c.stroke(); }); arrowTex.wrapS = THREE.RepeatWrapping;
  const softTex = canvasTexture(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const beamTex = canvasTexture(128, 64, c => { const g = c.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,240,200,.85)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 24); c.lineTo(128, 0); c.lineTo(128, 64); c.lineTo(0, 40); c.fill(); });
  const docTex = canvasTexture(96, 120, c => { c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(4, 4, 88, 112, 12); c.fill(); c.strokeStyle = '#2b5ce6'; c.lineWidth = 7; c.stroke(); c.lineWidth = 8; c.lineCap = 'round'; for (const [y, w] of [[34, 72], [54, 72], [74, 52]]) { c.beginPath(); c.moveTo(24, y); c.lineTo(w, y); c.stroke(); } });
  const okTex = canvasTexture(64, 64, c => { c.fillStyle = '#12a150'; c.beginPath(); c.arc(32, 32, 30, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 8; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(18, 33); c.lineTo(28, 43); c.lineTo(46, 22); c.stroke(); });
  const okMat = new THREE.MeshBasicMaterial({ map: okTex, transparent: true }), okGeo = new THREE.PlaneGeometry(1.15, 1.15);

  let world = null, W = null, sig = '', mods = {}, C = THEME.light, theme = 'light', setupNow = null, dirty = true, speed = 1, follow = null, goal = null, selected = null, firstView = true, firstLoad = true, paused = false, clock = 0, inset = { l: 0, r: 0, t: 0, b: 0 }, off = [0, 0];
  const T = new Map();   /* id -> truck on screen */
  let marks = [];        /* signs of parkings and units */

  /* ---------- build the place from the setup ---------- */
  function build(setup) {
    if (world) { scene.remove(world); world.traverse(o => { if (o.isMesh || o.isSprite) { if (o.isMesh && !o.userData.keep) o.geometry.dispose(); if (![MAT, FLAT, LIT].includes(o.material)) { if (o.material.map && ![softTex].includes(o.material.map)) o.material.map.dispose(); o.material.dispose(); } } }); }
    marks.forEach(m => m.el.remove()); marks = [];
    world = new THREE.Group(); scene.add(world); C = THEME[theme];
    scene.background = new THREE.Color(C.sky); scene.fog = new THREE.Fog(C.sky, 330, 760); scene.environmentIntensity = C.env; sun.intensity = C.sun; sun.color.set(C.sunC); hemi.intensity = C.hemi; hemi.groundColor.set(theme == 'light' ? '#c3cdf0' : '#1b2550');
    const b = new Batch(), flat = new Batch(), lit = new Batch(), R = { parks: {}, gates: {}, units: {}, bars: [], picks: [], smoke: [], men: [] };
    const gatesOf = u => setup.gates.filter(g => g.unit == u.id), uw = u => Math.max(1, gatesOf(u).length) * GATE_GAP + 17;
    const text = (s, h, x, y, z, o = {}, stand = false) => { const m = textPlane(s, h, o); m.position.set(x, y, z); if (!stand) m.rotation.x = -Math.PI / 2; world.add(m); return m; };
    const ground = (w, d, c, x, z, y, r = 0) => r ? flat.add(plate(w, d, r, x, z), c, 0, y, 0) : flat.box(w, .1, d, c, x, y - .05, z);
    const tree = (x, z, s = 1) => { b.cyl(.24 * s, 1.8 * s, C.trunk, x, .9 * s, z, 8).add(new THREE.SphereGeometry(1.55 * s, 12, 10).scale(1, 1.35, 1), C.leaf, x, 3.5 * s, z).add(new THREE.SphereGeometry(1.1 * s, 10, 8).scale(1, 1.3, 1), C.leaf2, x + .25 * s, 4.5 * s, z + .35 * s); };
    const pool = (x, z, r) => { if (!C.glow) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(r, r).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTex, color: '#ffce7a', transparent: true, opacity: .42, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, .16, z); world.add(m); };
    const lamp = (x, z, s) => { b.cyl(.13, 7.4, '#97a3c9', x, 3.7, z, 8, .08).box(.12, .12, 2.2, '#97a3c9', x, 7.4, z + s); (C.glow ? lit : b).box(.5, .14, 1, C.glow ? '#ffe9b3' : '#ffffff', x, 7.3, z + 2 * s); pool(x, z + 2.4 * s, 17); };
    const pick = (geo, x, y, z, data) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.position.set(x, y, z); m.visible = false; m.userData = data; world.add(m); m.updateMatrixWorld(); R.picks.push(m); };
    const man = (x, z, vest, ry = 0) => { const m = person(vest); m.position.set(x, 0, z); m.rotation.y = ry; world.add(m); m.hold(); m.traverse(o => o.userData.keep = true); R.men.push(m); return m; };
    const mark = (type, id, name, x, y, z) => { const el = document.createElement('button'); el.type = 'button'; el.className = 'mark ' + type; el.onclick = () => onPick({ type, id }); el.innerHTML = '<b></b><span></span>'; el.firstChild.textContent = name; pinBox.append(el); marks.push({ el, type, id, at: new THREE.Vector3(x, y, z) }); };
    const barrier = (x, z, len, side, kind) => {   /* arm across the lane, opens for a moving truck */
      b.round(.8, 1.35, .8, .12, C.roof2, x + side * len / 2, .68, z);
      const g = new THREE.Group(), a = new Batch(), n = 6; for (let i = 0; i < n; i++) a.box(len / n, .2, .16, i % 2 ? '#ffffff' : '#ef4444', -side * (i + .5) * len / n, 0, 0);
      const m = new THREE.Mesh(a.geo(), MAT), light = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 8), new THREE.MeshBasicMaterial({ color: '#ef4444' })); m.castShadow = true; g.add(m); g.position.set(x + side * len / 2, 1.3, z); light.position.set(x + side * len / 2, 1.6, z); world.add(g, light); R.bars.push({ g, light, x, z, side, open: 0, kind });
    };

    /* each parking stands in front of its own units */
    const groups = setup.parkings.map(p => ({ p, units: setup.units.filter(u => u.parking == p.id) })), loose = setup.units.filter(u => !setup.parkings.some(p => p.id == u.parking));
    if (loose.length) groups.push({ p: null, units: loose });
    let x = 0; const gap = 8;
    for (const g of groups) {
      const uSum = g.units.reduce((s, u) => s + uw(u), 0) + gap * Math.max(0, g.units.length - 1), w = Math.max(g.p ? PARK_W : 0, uSum), mid = x + w / 2;
      if (g.p) R.parks[g.p.id] = { x0: mid - PARK_W / 2, mods: mods[g.p.id] || 1, name: parkLabel(g.p.name) };
      let ux = mid - uSum / 2; for (const u of g.units) { R.units[u.id] = { x0: ux, w: uw(u), name: u.name, u }; ux += uw(u) + gap; }
      x += w + 12;
    }
    const X1 = Math.max(60, x - 12), deep = Math.max(1, ...Object.values(R.parks).map(p => p.mods)), Z1 = LOT0 + 35 + (deep - 1) * PITCH, Z0 = FRONT - DEEP - 1, long = X1 + 900;
    Object.assign(R, { x0: 0, x1: X1, z0: Z0, z1: Z1, start: -55 });

    /* land and road */
    ground(long, 900, C.land, X1 / 2, 0, -.14);
    ground(long, 14.5, C.roadEdge, X1 / 2, 0, -.06); ground(long, 11.4, C.road, X1 / 2, 0, 0);
    for (let i = -84; i < X1 + 90; i += 7) ground(3.2, .24, C.mark, i, 0, .03);
    ground(long, .16, C.mark, X1 / 2, -5.3, .03); ground(long, .16, C.mark, X1 / 2, 5.3, .03);

    /* parkings */
    for (const [pid, p] of Object.entries(R.parks)) {
      const cx = p.x0 + PARK_W / 2, d = 35 + (p.mods - 1) * PITCH, L = p.x0 + 4.4, E = p.x0 + PARK_W - 4.4, z2 = LOT0 + d; Object.assign(p, { L, E, cx });
      ground(PARK_W + 3, d + 3, C.edge, cx, LOT0 + d / 2, .02, 3.4); ground(PARK_W + 2.2, d + 2.2, C.pad, cx, LOT0 + d / 2, .04, 3); ground(PARK_W - 1, d - 1, C.lot, cx, LOT0 + d / 2, .06, 2);
      for (const lx of [L, E]) ground(6.8, 6.4, C.road, lx, 7, .07);
      const fence = (w, dd, fx, fz) => { b.box(w, .16, dd, C.roof, fx, 1.15, fz).box(w, .1, dd, C.wall, fx, .62, fz); const n = Math.max(w, dd) / 4; for (let i = 0; i <= n; i++) b.box(.2, 1.3, .2, C.wall, w > dd ? fx - w / 2 + w * i / n : fx, .65, w > dd ? fz : fz - dd / 2 + dd * i / n); };
      fence(.14, d, p.x0, LOT0 + d / 2); fence(.14, d, p.x0 + PARK_W, LOT0 + d / 2); fence(PARK_W, .14, cx, z2); fence(PARK_W - 18, .14, cx, LOT0);
      for (let m = 0; m < p.mods; m++) {
        const o = m * PITCH, bx = i => p.x0 + SIDE + BAY * (i + .5), rows = LAYOUT.map(([z, s, n]) => [z, s, n, NORTH, 1]).concat([['check', 0, BAYS, SOUTH, -1]]);
        for (const [z, s, n, rz, sg] of rows) {
          const w = n * BAY, mx = bx(s) - BAY / 2 + w / 2, col = theme == 'light' ? { check: '#fbe2ae', qad: '#d9ccfb', hold: '#f8c4ca', ready: '#b5e6c8' }[z] : { check: '#4a3c2a', qad: '#38306b', hold: '#4c2840', ready: '#1e4a48' }[z];
          for (let i = 0; i < n; i++) ground(BAY - .5, 9.8, col, mx - w / 2 + (i + .5) * BAY, rz + o, .08, .7);
          for (let i = 0; i <= n; i++) ground(.13, 9.8, C.bay, mx - w / 2 + i * BAY, rz + o, .1);
          text(ZONES[z].label, 1.75, mx, .13, rz + o + sg * 6.25, { max: w - .6, color: theme == 'light' ? ZONES[z].color : '#e8edff' });
        }
        for (const k of [.24, .44, .64]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), see(C.mark, theme == 'light' ? 1 : .35, { map: arrowTex.clone() })); a.position.set(p.x0 + PARK_W * k, .1, AISLE + o); world.add(a); }
      }
      pick(new THREE.BoxGeometry(PARK_W, .1, d), cx, .05, LOT0 + d / 2, { type: 'parking', id: pid });
      /* guard cabin at the way in */
      b.round(3.2, 2.7, 2.8, .15, C.wall, L + 6, 1.4, LOT0 + .3).round(3.9, .35, 3.5, .12, C.roof, L + 6, 2.92, LOT0 + .3); (C.glow ? lit : b).box(2.3, 1, .1, C.glass, L + 6, 1.7, LOT0 + 1.72).box(.1, 1, 1.7, C.glass, L + 4.38, 1.7, LOT0 + .3);
      pick(new THREE.BoxGeometry(4, 3.4, 3.6), L + 6, 1.7, LOT0 + .3, { type: 'guard', id: pid });
      man(L + 4, LOT0 + 3, '#2b5ce6', -2.2); barrier(L, LOT0, 6.2, 1, 'park'); barrier(E, LOT0, 6.2, -1, 'park');
      text('IN', 1.7, L, .13, LOT0 + 4.4, { color: C.text }); text('OUT', 1.7, E, .13, LOT0 + 4.4, { color: C.text });
      mark('parking', pid, p.name, cx, 0, z2 + 3.2);
      for (const [i, k] of [-4, 6, PARK_W - 8, PARK_W + 3].entries()) tree(p.x0 + k, z2 + 7 + (i % 2) * 3, 1 + (i % 3) * .16);
      tree(p.x0 - 4.4, LOT0 + 10, 1.05); tree(p.x0 - 4.8, LOT0 + 24, .9); tree(p.x0 + PARK_W + 4.6, LOT0 + 17, 1.1);
      lamp(p.x0 - 1.2, 21, 1); lamp(p.x0 + PARK_W + 1.2, 35, -1); lamp(cx, z2 + 1.2, -1);
    }

    /* units: wall, gates, plant */
    Object.values(R.units).forEach((U, n) => {
      const cx = U.x0 + U.w / 2, gs = gatesOf(U.u), zc = FRONT - DEEP / 2, bz = FRONT - 22;
      ground(U.w + 3, DEEP + 3, C.edge, cx, zc, .02, 3.4); ground(U.w + 2.2, DEEP + 2.2, C.pad, cx, zc, .04, 3); ground(U.w - 1, DEEP - 1, C.lot, cx, zc, .06, 2);
      const wall = (w, d, wx, wz) => b.box(w, 1.8, d, C.wall, wx, .9, wz).box(w + .12, .2, d + .12, C.roof, wx, 1.88, wz);
      wall(.3, DEEP, U.x0, zc); wall(.3, DEEP, U.x0 + U.w, zc); wall(U.w, .3, cx, FRONT - DEEP);
      const xs = gs.map((g, i) => cx + (i - (gs.length - 1) / 2) * GATE_GAP); let from = U.x0;
      for (const [i, gx] of xs.entries()) {
        const a = gx - 3.7; if (a - from > .5) wall(a - from, .3, (a + from) / 2, FRONT); from = gx + 3.7;
        ground(9.2, -FRONT - 5.6, C.road, gx + .9, (FRONT - 5.6) / 2, .03); ground(6.8, 11, C.road, gx, FRONT - 5.5, .08); ground(.16, 13, C.bay, gx + 2.85, FRONT + 9, .1);
        b.round(.9, 5.4, .9, .12, C.roof, gx - 3.8, 2.7, FRONT).round(.9, 5.4, .9, .12, C.roof, gx + 3.8, 2.7, FRONT).round(8.9, 1.55, 1.1, .14, C.roof, gx, 5.9, FRONT);
        text(gs[i].name, 1.25, gx, 5.9, FRONT + .58, { max: 8 }, true); barrier(gx, FRONT + 1.1, 6.4, 1, 'gate'); man(gx - 4.9, FRONT + 1.6, '#12a150', -.9);
        pick(new THREE.BoxGeometry(9.4, 6.8, 2), gx, 3.4, FRONT, { type: 'gate', id: gs[i].id }); R.gates[gs[i].id] = { x: gx, unit: U.u.id };
      }
      if (U.x0 + U.w - from > .5) wall(U.x0 + U.w - from, .3, (U.x0 + U.w + from) / 2, FRONT);
      /* plant hall with a ribbed blue roof */
      const bw = U.w - 12, bh = 6.6 + (n % 3) * .9, bx = U.x0 + 2 + bw / 2, dz = 13;
      b.box(bw, bh, dz, C.wall, bx, bh / 2, bz); for (let i = 0; i < bw / .9; i++) b.box(.16, bh, .1, C.rib, bx - bw / 2 + .45 + i * .9, bh / 2, bz + dz / 2 + .03);
      for (let i = 0; i < (dz - .5) / .9; i++) b.box(.1, bh, .16, C.rib, bx - bw / 2 - .03, bh / 2, bz - dz / 2 + .6 + i * .9);
      const rise = 1.9, sl = Math.hypot(dz / 2 + .5, rise), an = Math.atan2(rise, dz / 2 + .5); for (const s of [1, -1]) { b.box(bw + 1, .26, sl, C.roof, bx, bh + rise / 2 + .1, bz + s * (dz / 4 + .25), 0, 0, s * an); for (let i = 0; i <= bw / 1.5; i++) b.box(.14, .14, sl, C.roof2, bx - bw / 2 + i * 1.5, bh + rise / 2 + .3, bz + s * (dz / 4 + .25), 0, 0, s * an); }
      b.box(bw + 1.1, .3, .7, C.roof2, bx, bh + rise + .14, bz); { const g = new THREE.CylinderGeometry(.01, dz / 2, rise, 4, 1).rotateY(Math.PI / 4).scale(.02, 1, 1.41); b.add(g, C.wall, bx - bw / 2, bh + rise / 2, bz); }
      for (let i = 0; i < bw / 6 - .4; i++) b.cyl(.7, .9, C.tank2, bx - bw / 2 + 3.5 + i * 6, bh + 1.6, bz - 3.4, 12).cyl(.95, .25, C.tank, bx - bw / 2 + 3.5 + i * 6, bh + 2.1, bz - 3.4, 12);
      const doors = xs.length ? xs.map(v => Math.max(bx - bw / 2 + 3.2, Math.min(bx + bw / 2 - 3.2, v))) : [bx]; for (const gx of doors) { b.box(5, 4.5, .2, C.roof2, gx, 2.25, bz + dz / 2 + .08).box(5.6, .24, 1.8, C.roof, gx, 4.75, bz + dz / 2 + .9); for (let i = 0; i < 5; i++) b.box(4.4, .62, .1, C.rib, gx, .5 + i * .8, bz + dz / 2 + .2); }
      for (let i = 0; i < bw / 2.4 - 1; i++) { const wx = bx - bw / 2 + 1.7 + i * 2.4; if (doors.every(g => Math.abs(g - wx) > 3.6)) (C.glow ? lit : b).box(1.3, .8, .1, C.glass, wx, bh - 1.3, bz + dz / 2 + .1); }
      /* tanks, column, pipes, chimney */
      const tx = U.x0 + U.w - 5.2;
      for (const [k, r, h] of [[-6, 2.5, 7.6], [0, 2.5, 6.4]]) { b.cyl(r, h, C.tank, tx, h / 2, bz + k, 26).add(new THREE.SphereGeometry(r, 26, 8, 0, 7, 0, 1.57).scale(1, .38, 1), C.tank2, tx, h, bz + k).cyl(r + .06, .5, C.roof, tx, h * .72, bz + k, 26); for (let i = 0; i < 9; i++) b.box(.7, .06, .1, '#8b96b5', tx, .6 + i * .7, bz + k + r + .12); }
      b.cyl(1, 11.5, C.tank2, tx, 5.75, bz + 6, 18).add(new THREE.SphereGeometry(1, 16, 8, 0, 7, 0, 1.57), C.tank, tx, 11.5, bz + 6); for (const h of [3, 6, 9]) b.cyl(1.4, .14, C.roof, tx, h, bz + 6, 18);
      for (const [h, c] of [[3.6, '#f2a033'], [4.2, '#19b5d8'], [4.8, C.tank]]) b.box(.26, .26, 12, c, tx - 3, h, bz); for (const k of [-5, 0, 5]) b.box(.24, 5, .24, '#8b96b5', tx - 3, 2.5, bz + k);
      if (n % 2 == 0) { const sx = U.x0 + 4.2, sz = bz - 8.6; b.cyl(1.2, 18, C.tank, sx, 9, sz, 20, .82); for (const h of [14, 16.4]) b.cyl(1, 1, '#ef4444', sx, h, sz, 20, .95); for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: theme == 'light' ? '#ffffff' : '#7f8dc6', transparent: true, depthWrite: false })); s.userData = { x: sx, z: sz, p: i / 7 }; world.add(s); R.smoke.push(s); } }
      pick(new THREE.BoxGeometry(U.w - 1, 10, 19), cx, 5, bz - 1, { type: 'unit', id: U.u.id });
      mark('unit', U.u.id, U.name, bx, bh + 4.6, bz);
      tree(U.x0 - 2, FRONT + 7, .85); tree(U.x0 + U.w + 4, FRONT - 7, 1); tree(U.x0 + U.w + 4, FRONT - 21, 1.15); lamp(U.x0 + 1.4, FRONT - 2, -1);
    });
    for (let i = -80; i < X1 + 88; i += 26) { lamp(i, 6.7, -1); tree(i + 12, -66 - (Math.abs(i) % 7), 1.25); tree(i + 3, -72, 1.05); }
    for (let i = 0; i < 10; i++) { const z = -50 + i * 11.5, zz = Math.abs(z) < 11 ? z + 20 : z; tree(-18 - (i * 37 % 34), zz, 1 + (i % 3) * .2); tree(X1 + 16 + (i * 29 % 34), zz + 3, 1 + (i % 4) * .15); }
    const solid = new THREE.Mesh(b.geo(), MAT), f = new THREE.Mesh(flat.geo(), FLAT); solid.castShadow = solid.receiveShadow = f.receiveShadow = true; world.add(solid, f); if (lit.g.length) world.add(new THREE.Mesh(lit.geo(), LIT));

    const cx = X1 / 2, cz = (Z0 + Z1) / 2, half = Math.max(X1, Z1 - Z0) / 2 + 26;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx - 85, 125, cz + 88); Object.assign(sun.shadow.camera, { left: -half, right: half, top: half * .8, bottom: -half * .8, near: 10, far: 440 }); sun.shadow.camera.updateProjectionMatrix();
    W = R; dirty = true; for (const t of T.values()) t.beam.visible = !!C.glow;
  }

  /* ---------- places ---------- */
  const bayPos = s => { const p = W.parks[s.park]; return [p.x0 + SIDE + BAY * (s.i + .5), (s.north ? NORTH : SOUTH) + s.m * PITCH]; };
  const gatePos = s => [W.gates[s.gate].x + (s.n > 1 ? 4.1 : 0), SLOT_Z[s.n % 2]];
  const posOf = s => s.k == 'bay' ? bayPos(s) : gatePos(s);
  const same = (a, b) => a && b && a.k == b.k && (a.k == 'bay' ? a.park == b.park && a.m == b.m && a.i == b.i && a.north == b.north : a.k == 'gate' ? a.gate == b.gate && a.n == b.n : true);
  const start = z => LAYOUT.find(l => l[0] == z)?.[1] || 0;
  function freeBay(park, zone, id) {
    const p = W.parks[park]; if (!p) return null; const north = zone != 'check', s0 = start(zone);
    for (let m = 0; m < p.mods; m++) for (let j = 0; j < CAP[zone]; j++) {
      const s = { k: 'bay', park, zone, m, i: s0 + (zone == 'ready' ? CAP.ready - 1 - j : j), north };
      if (![...T.values()].some(t => t.id != id && same(t.spot, s))) return s;
    } return null;
  }
  /* where the status wants this truck; null = no place on the map (parking or gate was deleted, or no space) */
  function wanted(t) {
    const z = zoneOf(t.d);
    if (z == 'in') return { k: 'in' };
    if (z == 'gate') { if (!W.gates[t.d.gateId]) return null; const n = [...T.values()].filter(o => o.d.gateId == t.d.gateId && o.d.called && !o.d.closed && (o.d.called < t.d.called || (o.d.called == t.d.called && o.id < t.id))).length; return n < 4 ? { k: 'gate', gate: t.d.gateId, n } : null; }
    if (t.spot?.k == 'bay' && t.spot.zone == z && t.spot.park == t.d.parkingId) return t.spot;
    return freeBay(t.d.parkingId, z, t.id);
  }

  /* ---------- driving ---------- */
  const lane = m => AISLE + m * PITCH;
  function wayIn(p, s) { const [bx, bz] = bayPos(s); return [[W.start, -LANE], [p.L, -LANE], [p.L, lane(s.m)], [bx, lane(s.m)], [bx, bz]]; }
  function backOut(s, dir) { const [bx, bz] = bayPos(s); return route([[bx, bz], [bx, lane(s.m)], [bx - dir * 6.6, lane(s.m)]], true); }
  function legs(a, b, t) {
    if (!a) return b.k == 'bay' ? [route(wayIn(W.parks[b.park], b))] : [];
    if (a.k == 'bay' && b.k == 'bay') {
      const [ax] = bayPos(a), [bx, bz] = bayPos(b), za = lane(a.m), zb = lane(b.m), p = W.parks[b.park];
      if (a.park != b.park) return [];
      const dir = a.m != b.m || bx >= ax ? 1 : -1, s = [ax - dir * 6.6, za];
      return [backOut(a, dir), route(a.m == b.m ? [s, [bx, za], [bx, bz]] : [s, [p.E, za], [p.E, zb], [bx, zb], [bx, bz]])];
    }
    if (a.k == 'bay') {   /* out of the parking, over the road, to the gate */
      const [ax] = bayPos(a), p = W.parks[a.park], za = lane(a.m), g = W.gates[b.gate ?? t.d.gateId]; if (!g) return [];
      const [gx, gz] = b.k == 'gate' ? gatePos(b) : [g.x, SLOT_Z[0]], rz = gx > p.E ? -LANE : LANE;
      const r = [backOut(a, 1), route([[ax - 6.6, za], [p.E, za], [p.E, rz], [gx, rz], [gx, gz]])];
      if (b.k == 'in') r.push(route([[gx, gz], [gx, FRONT - 11.5]])); return r;
    }
    const [x, z] = posOf(a);
    if (b.k == 'gate') { const [nx, nz] = gatePos(b); return a.gate == b.gate ? [route(nx == x ? [[x, z], [nx, nz]] : [[x, z], [nx, Math.min(z, nz) + 1], [nx, nz]])] : []; }
    if (b.k == 'in') { const gx = W.gates[a.gate].x; return [route(gx == x ? [[x, z], [gx, FRONT - 11.5]] : [[x, z], [gx, FRONT + 1], [gx, FRONT - 11.5]])]; }
    return [];
  }
  /* the way of a moving truck, painted on the ground */
  function trail(t) {
    if (t.trail) { scene.remove(t.trail); t.trail.geometry.dispose(); t.trail.material.map.dispose(); t.trail.material.dispose(); t.trail = null; }
    const r = t.legs.filter(l => !l.rev).at(-1); if (!r || r.len < 8 || t.spot.k == 'in') return;
    const n = r.P.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    for (let i = 0; i < n; i++) { const a = r.P[Math.max(0, i - 1)], b = r.P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * .75, nz = (b[0] - a[0]) / l * .75, [x, z] = r.P[i]; pos.set([x + nx, .15, z + nz, x - nx, .15, z - nz], i * 6); uv.set([r.L[i] / 2.6, 0, r.L[i] / 2.6, 1], i * 4); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const map = arrowTex.clone(); map.needsUpdate = true; t.trail = new THREE.Mesh(g, see(ZONES[zoneOf(t.d)].color, .85, { map })); t.trail.renderOrder = 1; t.trail.frustumCulled = false; scene.add(t.trail);
  }
  function place(t, s) {   /* without driving: first load, or a status that goes back */
    t.spot = s; t.legs = []; t.v = 0; t.fade = 1; trail(t);
    if (!s || s.k == 'in') { t.gone = !!s; t.obj.visible = false; return; }
    const [x, z] = posOf(s); t.x = x; t.z = z; t.a = s.k == 'gate' || s.north ? Math.PI / 2 : -Math.PI / 2; t.obj.visible = true; pose(t);
  }
  const pose = t => { t.obj.position.set(t.x, .1, t.z); t.obj.rotation.y = t.a; t.obj.scale.setScalar(t.fade); };
  function plan(t) {
    const s = wanted(t); if (!s) { if (t.spot || t.obj.visible) { t.legs = []; trail(t); place(t, null); } return; }
    if (same(s, t.spot)) { t.spot = s; return; }
    if (t.gone) return;
    const l = legs(t.spot, s, t);
    if (!l.length || calm.matches || (!t.fresh && !t.spot)) { place(t, s); return; }
    if (!t.spot) t.obj.visible = true;
    t.legs = l; t.s = 0; t.v = 0; t.wait = 0; t.spot = s; t.fresh = false; trail(t); dirty = true;
  }
  function drive(t, dt) {
    const r = t.legs[0], left = r.len - t.s, H = [Math.cos(t.a), -Math.sin(t.a)];
    let top = r.rev ? 4.5 : Math.abs(t.z) < 6 ? 17 : t.z > 0 ? 9 : 8;
    if (t.legs.length > 1 || left < 14) top = Math.min(top, Math.sqrt(2 * 5 * left) + .7);
    /* keep a distance to a truck in front that goes the same way */
    if (!r.rev && t.wait < 5) for (const o of T.values()) if (o != t && o.legs?.length && !o.legs[0].rev) {
      const dx = o.x - t.x, dz = o.z - t.z, f = dx * H[0] + dz * H[1], sd = Math.abs(dx * H[1] - dz * H[0]);
      if (f > 0 && f < 14 && sd < 2 && Math.cos(o.a - t.a) > .4) { top = Math.min(top, Math.max(0, (f - 9.8) * 2.2)); if (top < .2) t.wait += dt; }
    }
    if (t.v > .5) t.wait = Math.max(0, t.wait - dt * .3);
    t.v += Math.max(-14 * dt, Math.min(6 * dt, top - t.v)); const ds = Math.max(0, t.v) * dt; t.s = Math.min(r.len, t.s + ds);
    const p = at(r, t.s), a = at(r, t.s - 2.6), b = at(r, t.s + 2.6), k = r.rev ? -1 : 1;
    t.x = p[0]; t.z = p[1]; t.a = Math.atan2(-(b[1] - a[1]) * k, (b[0] - a[0]) * k); for (const w of t.wheels) w.rotation.z -= ds / .54 * k;
    if (t.spot.k == 'in' && t.legs.length == 1) t.fade = Math.max(.02, Math.min(1, (r.len - t.s) / 3));
    if (r.len - t.s < .02) { t.legs.shift(); t.s = 0; t.v = 0; if (!t.legs.length) { trail(t); if (t.spot.k == 'in') { t.gone = true; t.obj.visible = false; } plan(t); look(t); onSettle(t.id); } }
    pose(t);
  }
  let onSettle = () => { };

  /* ---------- the work on a parked truck ---------- */
  function crew(t) {
    const w = t.legs.length || !t.obj.visible ? '' : [...workOf(t.d), ...(zoneOf(t.d) == 'hold' ? ['hold'] : [])].join();
    if (w == t.fxKey) return; t.fxKey = w; if (t.fx) { t.obj.remove(t.fx); t.fx.traverse(o => { if (o.userData.own) { o.material.dispose(); } }); } t.fx = null; t.run = []; if (!w) return;
    const g = t.fx = new THREE.Group(), own = m => { m.userData.own = true; return m; }, has = k => w.split(',').includes(k), ph = Math.random() * 6; t.obj.add(g);
    if (has('gps')) {   /* a technician at the cab, signal waves over the roof */
      const m = person(TEAM_COLOR.gps, '#ffffff'); m.position.set(3.1, 0, 2.05); m.rotation.y = Math.PI / 2; g.add(m);
      const R = [0, 1, 2].map(() => { const r = own(new THREE.Mesh(wave, see(TEAM_COLOR.gps, .8))); r.position.set(2.9, 4, 0); g.add(r); return r; });
      const d = new THREE.Mesh(gpsGeo, MAT); d.position.set(2.9, 3.6, 0); g.add(d);
      t.run.push(c => { m.work(c * 7 + ph); d.position.y = 3.62 + Math.abs(Math.sin(c * 2 + ph)) * .5; R.forEach((r, i) => { const k = (c * .55 + i / 3) % 1; r.scale.setScalar(.4 + k * 2.7); r.material.opacity = .85 * (1 - k); }); });
    }
    if (has('safety')) {   /* an inspector walks round the truck, a scan light goes along it */
      const m = person(TEAM_COLOR.safety, '#ffffff'), s = own(new THREE.Mesh(new THREE.PlaneGeometry(3.3, 4.1).rotateY(Math.PI / 2), see(TEAM_COLOR.safety, .6, { map: scanTex }))), f = own(new THREE.Mesh(new THREE.PlaneGeometry(.35, 4.3).rotateX(-Math.PI / 2), see(TEAM_COLOR.safety, .9))); g.add(m, s, f); f.position.y = .08;
      const P = [[4.95, 1.95], [-4.95, 1.95], [-4.95, -1.95], [4.95, -1.95]], L = 9.9, Q = 3.9, all = 2 * (L + Q);
      t.run.push(c => {
        let d = (c * 1.5 + ph * 4) % all, i = 0; for (const len of [L, Q, L, Q]) { if (d <= len) break; d -= len; i++; } const a = P[i], b = P[(i + 1) % 4], k = d / (i % 2 ? Q : L); m.position.set(a[0] + (b[0] - a[0]) * k, 0, a[1] + (b[1] - a[1]) * k); m.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); m.walk(c * 8);
        const x = Math.sin(c * .9 + ph) * 4.3; s.position.set(x, 2.05, 0); f.position.x = x;
      });
    }
    if (has('qad')) {   /* two people with a sample table, a violet ring goes up and down */
      const a = person(TEAM_COLOR.qad, '#ffffff'), b = person('#ffffff', TEAM_COLOR.qad), d = new THREE.Mesh(caseGeo, MAT); a.position.set(-1.6, 0, 2.05); a.rotation.y = Math.PI / 2; b.position.set(-3.6, 0, 2.15); b.rotation.y = .1; d.position.set(-2.6, 0, 2.2); d.castShadow = true; g.add(a, b, d);
      const R = [0, 1].map(i => { const r = own(new THREE.Mesh(ringLoop, see(i ? '#b79dff' : TEAM_COLOR.qad, .9))); g.add(r); return r; });
      t.run.push(c => { a.work(c * 5 + ph); b.hold(); R.forEach((r, i) => { r.position.y = 2.1 + Math.sin(c * 1.4 + ph + i * .7) * 1.8; r.material.opacity = i ? .35 : .9; }); });
    }
    if (has('sales')) {   /* office work: papers over the truck */
      const p = own(new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.56), new THREE.MeshBasicMaterial({ map: docTex, transparent: true, side: THREE.DoubleSide }))); g.add(p);
      t.run.push(c => { p.position.set(-1.2, 5.2 + Math.sin(c * 1.6 + ph) * .22, 0); p.rotation.y = c * 1.1 + ph; });
    }
    if (has('hold')) {
      const c0 = new THREE.Mesh(coneGeo, MAT); c0.castShadow = true; g.add(c0); const l = own(new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: '#ff3b3b' }))); l.position.set(3, 3.8, 0); const h = own(new THREE.Mesh(wave, see('#ff3b3b', .8))); h.position.set(0, .12, 0); g.add(l, h);
      t.run.push(c => { const k = c * .6 % 1; l.scale.setScalar(.7 + .5 * Math.abs(Math.sin(c * 4))); h.scale.setScalar(2 + k * 4); h.material.opacity = .7 * (1 - k); });
    }
  }
  const beaconGeo = new THREE.SphereGeometry(.4, 14, 10), ringLoop = (() => { const s = new THREE.Shape(), h = new THREE.Path(), box = (o, w, d) => { o.moveTo(-w, -d); o.lineTo(w, -d); o.lineTo(w, d); o.lineTo(-w, d); o.lineTo(-w, -d); }; box(s, 4.75, 1.75); box(h, 4.5, 1.5); s.holes.push(h); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); })();

  /* ---------- trucks from the data ---------- */
  function sync(trucks, setup) {
    const need = {}; setupNow = setup;
    for (const t of trucks) if (!t.closed && !t.called) { const z = zoneOf(t); (need[t.parkingId] ??= {})[z] = (need[t.parkingId][z] || 0) + 1; }
    for (const p of setup.parkings) mods[p.id] = Math.max(mods[p.id] || 1, Math.min(6, Math.max(1, ...Object.entries(need[p.id] || {}).map(([z, n]) => Math.ceil(n / CAP[z])))));
    const s = JSON.stringify([setup.parkings, setup.units, setup.gates, mods]), rebuilt = s != sig;
    if (rebuilt) { sig = s; build(setup); }
    const ids = new Set(trucks.map(t => t.id));
    for (const [id, t] of T) if (!ids.has(id)) { drop(t); T.delete(id); }
    const first = firstLoad; firstLoad = false;
    for (const d of trucks) {
      let t = T.get(d.id);
      if (!t) {
        if (d.closed) continue;
        const obj = new THREE.Group(), body = new THREE.Mesh(geos[d.dir], MAT), ring = new THREE.Mesh(ringGeo, see('#fff', .4)), sel = new THREE.Mesh(selGeo, see('#2b5ce6', 1)), beacon = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial()), gps = new THREE.Mesh(gpsGeo, MAT), beam = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, opacity: .6, blending: THREE.AdditiveBlending }));
        const wheels = [3.05, -1.9, -3.15].map(x => { const w = new THREE.Mesh(geos.wheel, MAT); w.position.set(x, .54, 0); obj.add(w); return w; });
        const ok = [1, -1].map(s => { const m = new THREE.Mesh(okGeo, okMat); m.position.set(-3.1, 2.25, s * 1.38); if (s < 0) m.rotation.y = Math.PI; obj.add(m); return m; });
        body.castShadow = body.receiveShadow = true; ring.position.y = .06; sel.position.y = .1; beacon.position.set(2.2, 4.1, 0); gps.position.set(2.9, 3.6, 0); beam.position.set(9.6, .1, 0); beam.visible = !!C.glow; obj.add(body, ring, sel, beacon, gps, beam); obj.visible = false; scene.add(obj); body.userData = { type: 'truck', id: d.id };
        const pin = document.createElement('button'); pin.type = 'button'; pin.className = 'pin'; pin.innerHTML = '<i></i><b></b><span></span>'; pin.onclick = () => onPick({ type: 'truck', id: d.id }); pinBox.append(pin);
        /* only a truck that has just come in drives in from the road */
        t = { id: d.id, d, obj, body, ring, sel, beacon, gps, ok, beam, wheels, pin, legs: [], run: [], fxKey: '', spot: null, v: 0, s: 0, a: 0, x: 0, z: 0, wait: 0, fade: 1, fresh: !first && Date.now() - d.t < 120000 && !d.called }; T.set(d.id, t);
      }
      t.d = d;
    }
    if (rebuilt) for (const t of T.values()) { t.spot = null; t.legs = []; trail(t); if (t.gone) continue; if (!t.fresh) t.obj.visible = false; }
    for (const t of [...T.values()].sort((a, b) => a.d.t - b.d.t)) { if (!t.legs.length) plan(t); look(t); }
    dirty = true; if (firstView) { firstView = false; resize(); intro(); }
  }
  function look(t) {
    const z = zoneOf(t.d), c = ZONES[z].color, w = workOf(t.d), on = selected?.type == 'truck' && selected.id == t.id, move = t.legs.length > 0;
    t.ring.material.color.set(c); t.ring.material.opacity = on ? .75 : .38; t.sel.visible = on; t.beacon.visible = !!t.d.prio; t.beacon.material.color.set(t.d.prio == 2 ? '#ff3b3b' : '#ffb020');
    t.gps.visible = t.d.gps == 'yes'; t.ok.forEach(m => m.visible = t.d.safety == 'ok');
    const k = move ? 'move' : w[0] || z, say = move ? { check: 'Going to bay', qad: 'Going to QAD', hold: 'Going to hold', ready: 'Going to ready line', gate: 'Going to ' + t.d.gate, in: 'Entering' }[z] : w.length ? (w.length > 1 ? w.map(x => TEAMS[x].name).join(' + ') : TEAMS[w[0]].now) : { check: 'Checks', hold: 'On hold', ready: 'Ready to call', gate: 'At ' + t.d.gate, in: 'Completed', qad: 'QAD' }[z];
    const h = k + say + t.d.no + c + on; if (t.pinKey != h) { t.pinKey = h; t.pin.style.setProperty('--c', move || !w.length ? c : TEAM_COLOR[w[0]]); t.pin.className = 'pin' + (on ? ' sel' : '') + (!move && w.length ? ' busy' : ''); t.pin.children[0].innerHTML = icon(k); t.pin.children[1].textContent = t.d.no.replace(/\s/g, '').slice(-4); t.pin.children[2].textContent = say; t.pin.setAttribute('aria-label', `${t.d.no}, ${say}`); }
    crew(t);
  }
  function drop(t) { t.legs = []; trail(t); scene.remove(t.obj); for (const m of [t.ring, t.sel, t.beacon, t.beam]) m.material.dispose(); t.pin.remove(); }

  /* ---------- camera ---------- */
  const sph = (dist, az, pol) => new THREE.Vector3(Math.sin(az) * Math.sin(pol), Math.cos(pol), Math.cos(az) * Math.sin(pol)).multiplyScalar(dist);
  /* the part of the screen that no card covers */
  function safe() { const w = stage.clientWidth || 1, h = stage.clientHeight || 1, sw = Math.max(w * .35, w - inset.l - inset.r), sh = Math.max(h * .3, h - inset.t - inset.b); return { w, h, sw, sh, ox: (inset.l + sw / 2) - w / 2, oy: (inset.t + sh / 2) - h / 2 }; }
  function frame(x0, x1, z0, z1, h = 6, az = null, pol = null) {   /* smallest distance at which the area fits */
    const s = safe(), tall = s.sw / s.sh < 1; az ??= tall ? .16 : -.16; pol ??= tall ? .72 : .84; const tg = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2), c = new THREE.PerspectiveCamera(camera.fov, s.w / s.h, 2, 1400); let lo = 20, hi = 900;
    for (let k = 0; k < 18; k++) {
      const m = (lo + hi) / 2; c.position.copy(tg).add(sph(m, az, pol)); c.lookAt(tg); c.updateMatrixWorld();
      let ok = true; for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, h]) { const v = new THREE.Vector3(x, y, z).project(c); if (Math.abs(v.x) > s.sw / s.w * 1.02 || Math.abs(v.y) > s.sh / s.h * 1.02) ok = false; }
      if (ok) hi = m; else lo = m;
    }
    return { tg, pos: tg.clone().add(sph(Math.min(hi, controls.maxDistance), az, pol)) };
  }
  let view = { type: 'all' };
  function goalOf(v) {
    if (v.type == 'parking' && W.parks[v.id]) { const p = W.parks[v.id]; return frame(p.x0, p.x0 + PARK_W, -2, LOT0 + 40 + (p.mods - 1) * PITCH); }
    if (v.type == 'guard' && W.parks[v.id]) { const p = W.parks[v.id]; return frame(p.x0 - 8, p.x0 + 22, -6, 22, 5); }
    if (v.type == 'unit' && W.units[v.id]) { const u = W.units[v.id]; return frame(u.x0, u.x0 + u.w, FRONT - DEEP, 2, 10); }
    if (v.type == 'gate' && W.gates[v.id]) { const g = W.gates[v.id]; return frame(g.x - 11, g.x + 11, FRONT - 8, 3, 6, -.35, .95); }
    return frame(W.x0, W.x1, W.z0 + 8, W.z1 + 3, 6);
  }
  const jump = f => { camera.position.copy(f.pos); controls.target.copy(f.tg); goal = null; dirty = true; };
  function show(v = { type: 'all' }, now = false) { if (!W) return; view = v; follow = null; const f = goalOf(v); if (now || calm.matches) jump(f); else goal = f; dirty = true; }
  function intro() { const f = goalOf(view || { type: 'all' }); if (calm.matches) return jump(f); jump({ tg: f.tg.clone(), pos: f.tg.clone().add(f.pos.clone().sub(f.tg).applyAxisAngle(new THREE.Vector3(0, 1, 0), .7).multiplyScalar(1.55)) }); goal = f; }
  controls.addEventListener('start', () => { goal = null; follow = null; view = null; tour(false); });
  controls.addEventListener('change', () => dirty = true);
  function zoom(k) { follow = null; view = null; const o = camera.position.clone().sub(controls.target), d = Math.max(controls.minDistance, Math.min(controls.maxDistance, o.length() * k)); goal = { tg: controls.target.clone(), pos: controls.target.clone().add(o.setLength(d)) }; dirty = true; }
  function turn(a) { follow = null; view = null; const from = goal || { tg: controls.target, pos: camera.position }; goal = { tg: from.tg.clone(), pos: from.tg.clone().add(from.pos.clone().sub(from.tg).applyAxisAngle(new THREE.Vector3(0, 1, 0), a)) }; }
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (view && !follow && W) show(view, true); dirty = true; }
  const watch = new ResizeObserver(resize); watch.observe(stage);

  /* tour: full yard, each parking, busy trucks, gates */
  let tourOn = false, tourAt = 0, tourList = [], tourI = 0;
  function tour(on) { if (on == tourOn) return; tourOn = on; tourAt = 0; tourI = 0; tourList = []; onTour(on); }
  function tourStep() {
    if (tourI >= tourList.length) { const L = [...T.values()].filter(t => t.obj.visible), busy = L.filter(t => t.run.length).slice(0, 3), go = L.filter(t => t.legs.length || zoneOf(t.d) == 'gate').slice(0, 3); tourI = 0; tourList = [{ type: 'all' }, ...Object.keys(W.parks).map(id => ({ type: 'parking', id: setupNow.parkings.find(p => String(p.id) == id)?.id })), ...busy.concat(go).map(t => ({ type: 'truck', id: t.id }))]; }
    const s = tourList[tourI++]; if (s.type == 'truck' && T.get(s.id)?.obj.visible) { goal = null; view = null; follow = s.id; } else show(s.type == 'truck' ? { type: 'all' } : s); tourAt = 9;
  }

  /* tap or point at something */
  let down = null, hover = null, hoverAt = 0; const ray = new THREE.Raycaster(), tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; pinBox.append(tip); let tipText = () => '';
  function hit(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); return ray.intersectObjects([...T.values()].filter(t => t.obj.visible).map(t => t.body).concat(W?.picks || []), false)[0]?.object.userData || null; }
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; tip.hidden = true; });
  cv.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7) { const h = hit(e); onPick(h && { type: h.type, id: h.id }); } down = null; });
  cv.addEventListener('pointermove', e => { if (e.pointerType != 'mouse' || down || performance.now() - hoverAt < 50) return; hoverAt = performance.now(); hover = hit(e); const s = hover && hover.type != 'truck' ? tipText(hover) : ''; cv.style.cursor = hover ? 'pointer' : ''; tip.hidden = !s; if (s) { const r = cv.getBoundingClientRect(); tip.textContent = s; tip.style.transform = `translate(${e.clientX - r.left + 14}px,${e.clientY - r.top + 16}px)`; } });
  cv.addEventListener('pointerleave', () => tip.hidden = true);

  /* ---------- every frame ---------- */
  const V = new THREE.Vector3(); let last = 0, slow = 0, frames = 0, idle = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const gapT = (now - last) / 1000 || 0, real = Math.min(.05, gapT); if (!W || paused || document.hidden) { last = now; return; }
    let moving = false; for (const t of T.values()) if (t.legs.length) { moving = true; break; }
    /* a quiet yard needs only half the pictures */
    if (!moving && !goal && follow == null && !dirty && gapT < .03) return; last = now; clock += real;
    /* weak device: draw fewer pixels */
    if (frames < 400) { frames++; if (gapT > .045 && gapT < .5) slow++; if (frames == 90 || frames == 240 || frames == 399) { if (slow > 45 && ratio > .8) { ratio = Math.max(.8, ratio * .72); renderer.setPixelRatio(ratio); resize(); } slow = 0; } }
    const n = Math.ceil(speed), dt = real * speed / n; for (let i = 0; i < n; i++) for (const t of T.values()) if (t.legs.length) drive(t, dt);
    const c = calm.matches ? 1 : clock;
    for (const t of T.values()) { if (t.run.length) for (const f of t.run) f(c); if (t.trail) t.trail.material.map.offset.x = -c * 1.1 % 1; if (t.sel.visible) t.sel.scale.setScalar(1 + Math.sin(c * 4) * .02); if (t.beacon.visible) t.beacon.scale.setScalar(.8 + .3 * Math.abs(Math.sin(c * (t.d.prio == 2 ? 5 : 2.5)))); }
    for (const s of W.smoke) { const p = (s.userData.p + c * .09) % 1; s.position.set(s.userData.x + p * 7, 18.6 + p * 9, s.userData.z - p * 2); s.scale.setScalar(1.6 + p * 6); s.material.opacity = .75 * (1 - p) * Math.min(1, p * 8); }
    for (const b of W.bars) {
      let open = 0; for (const t of T.values()) if (t.legs.length && Math.abs(t.x - b.x) < 3.4 && Math.abs(t.z - b.z) < (b.kind == 'gate' ? 11 : 9) && (b.kind == 'park' || t.spot.k == 'in')) open = 1;
      if (Math.abs(open - b.open) > .004) { b.open += (open - b.open) * Math.min(1, real * 7 * Math.max(1, speed / 2)); b.g.rotation.z = -b.side * b.open * 1.35; b.light.material.color.set(open ? '#22c55e' : '#ef4444'); }
    }
    if (tourOn) { tourAt -= real; if (tourAt <= 0) tourStep(); if (follow == null && !goal) { V.copy(camera.position).sub(controls.target).applyAxisAngle(camera.up, real * .025); camera.position.copy(controls.target).add(V); } }
    if (follow != null) {
      const t = T.get(follow);
      if (t && t.obj.visible) { V.set(t.x, 1.5, t.z).sub(controls.target); V.multiplyScalar(calm.matches ? 1 : Math.min(1, real * 4)); controls.target.add(V); camera.position.add(V); const o = camera.position.clone().sub(controls.target), d = o.length(), wantD = safe().sw < 500 ? 62 : 52; if (Math.abs(d - wantD) > .5 && !t.near) camera.position.copy(controls.target).add(o.setLength(d + (wantD - d) * (calm.matches ? 1 : Math.min(1, real * 2.6)))); }
    } else if (goal) {
      const k = 1 - Math.exp(-real * 3.4); camera.position.lerp(goal.pos, k); controls.target.lerp(goal.tg, k); if (camera.position.distanceTo(goal.pos) < .25) goal = null;
    }
    /* the middle of the free part of the screen is the middle of the picture */
    const s = safe(); off[0] += (s.ox - off[0]) * Math.min(1, real * 5); off[1] += (s.oy - off[1]) * Math.min(1, real * 5); if (firstOff) { off = [s.ox, s.oy]; firstOff = false; } camera.setViewOffset(s.w, s.h, -off[0], -off[1], s.w, s.h);
    { const d = camera.position.distanceTo(controls.target); scene.fog.near = d + 190; scene.fog.far = d + 620; } controls.update(); dirty = false; renderer.render(scene, camera); labels(s);
  }
  let firstOff = true;
  function labels({ w, h }) {
    const scale = h / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(controls.target)), far = scale < 8.5; pinBox.classList.toggle('far', far); pinBox.classList.toggle('tiny', scale < 3.6); pinBox.classList.toggle('mid', !far && scale < 19);   /* less text when trucks are close together */
    const put = (el, p, a, z) => { V.copy(p).project(camera); const vis = V.z < 1 && Math.abs(V.x) < 1.08 && Math.abs(V.y) < 1.08; el.hidden = !vis; if (vis) { el.style.transform = `translate(${((V.x + 1) * w / 2).toFixed(1)}px,${((1 - V.y) * h / 2).toFixed(1)}px) translate(-50%,${a})`; el.style.zIndex = z ?? Math.round((1 - V.z) * 5e4) % 9000 + 10; } };
    for (const t of T.values()) { if (!t.obj.visible || t.fade < .3) { t.pin.hidden = true; continue; } put(t.pin, V2.set(t.x, workOf(t.d).includes('sales') && !far ? 6.4 : 5.2, t.z), '-100%', selected?.type == 'truck' && selected.id == t.id ? 9999 : undefined); }
    for (const m of marks) put(m.el, m.at, '-50%', m.type == 'parking' ? 1 : 2);
  }
  const V2 = new THREE.Vector3(); requestAnimationFrame(tick);

  return {
    sync, show, zoom, turn, tour, get touring() { return tourOn; },
    select(o, go = true) { selected = o; for (const t of T.values()) look(t); marks.forEach(m => m.el.classList.toggle('sel', o?.type == m.type && o.id == m.id)); if (o?.type == 'truck') { if (go && T.get(o.id)?.obj.visible) { goal = null; view = null; follow = o.id; } } else { follow = null; if (o && go) show(o); } dirty = true; },
    /* counts on the signs of parkings and units */
    signs(f) { for (const m of marks) { const s = f(m.type, m.id); if (m.s != s) { m.s = s; m.el.lastChild.textContent = s; } } },
    setTip(f) { tipText = f; }, setInset(i) { inset = i; if (view && W && !firstView) goal = goalOf(view); dirty = true; },
    setTheme(t) { if (t == theme) return; theme = t; C = THEME[t]; if (setupNow) build(setupNow); }, pause(p) { paused = p; dirty = true; },
    settled: id => { const t = T.get(id); return !t || !t.legs.length; }, moving: id => !!T.get(id)?.legs.length, hidden: id => { const t = T.get(id); return !!t && !t.gone && !t.spot; },
    setSpeed(v) { speed = v; }, onSettle(f) { onSettle = f; },
    reset() { for (const t of T.values()) drop(t); T.clear(); sig = ''; mods = {}; firstView = firstLoad = true; view = { type: 'all' }; follow = goal = null; selected = null; },
    debug: () => ({ W, T, camera, controls, ratio, info: renderer.info.render }),
  };
}
