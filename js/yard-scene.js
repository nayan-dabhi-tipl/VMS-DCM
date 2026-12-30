/* The 3D yard: draws parkings, units and gates from the setup, and drives each truck to the place its status gives.
   Everything is drawn in code, no model files. x = along the road, z = depth (minus is north, the units). */
import * as THREE from 'three';
import { MapControls } from './../vendor/three/MapControls.js';
import { mergeGeometries } from './../vendor/three/BufferGeometryUtils.js';
import { zoneOf, ZONES, parkLabel } from './yard-data.js';

/* sizes in metres (about) */
const BAY = 4.6, BAYS = 8, PARK_W = BAY * BAYS + 17, NORTH = 16.5, AISLE = 26, SOUTH = 35.5, PITCH = 31, LOT0 = 9, LANE = 2.3;
const FRONT = -23, GATE_GAP = 11, SLOT_Z = [-18.2, -9.6];
const LAYOUT = [['qad', 0, 2], ['hold', 2, 2], ['ready', 4, 4]];   /* north row; the south row is all "check" */
const CAP = { check: BAYS, qad: 2, hold: 2, ready: 4 };

/* ---------- drawing helpers: many boxes become one mesh ---------- */
class Batch {
  constructor() { this.g = []; }
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0) {
    if (geo.index) geo = geo.toNonIndexed();
    geo.deleteAttribute('uv'); geo.rotateX(rx); geo.rotateZ(rz); geo.rotateY(ry); geo.translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(geo); return this;
  }
  box(w, h, d, color, x, y, z, ry, rz, rx) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry, rz, rx); }
  cyl(r, h, color, x, y, z, seg = 14, r2 = r, rx = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, x, y, z, 0, rz, rx); }
  geo() { const g = mergeGeometries(this.g); this.g.forEach(x => x.dispose()); return g; }
}
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

function truckGeo(dir) {
  const b = new Batch(), cab = dir == 'out' ? '#1f4068' : '#d98324', dark = '#262c35';
  b.box(8.2, .35, 1.5, dark, 0, .85, 0);
  b.box(1.9, 1.75, 2.5, cab, 3.15, 1.85, 0).box(1.5, .55, 2.3, cab, 2.95, 2.95, 0);
  b.box(.08, .85, 2.1, '#a9cbe0', 4.12, 2.2, 0).box(.9, .7, 2.54, '#8fb4cb', 3.35, 2.25, 0);
  b.box(.25, .45, 2.5, dark, 4.15, .95, 0);
  b.box(.1, .22, .4, '#fff6d0', 4.3, 1.02, .9).box(.1, .22, .4, '#fff6d0', 4.3, 1.02, -.9);
  b.box(6, .22, 2.6, '#59626e', -1.1, 1.15, 0);
  if (dir == 'out') {   /* comes empty to pick up: open body */
    const s = '#c4ccd6'; b.box(6, 1.25, .12, s, -1.1, 1.85, 1.24).box(6, 1.25, .12, s, -1.1, 1.85, -1.24).box(.12, 1.7, 2.6, s, 1.85, 2.05, 0).box(.12, 1.25, 2.6, s, -4.05, 1.85, 0);
    for (let i = 0; i < 5; i++) b.box(.14, 1.3, 2.72, '#8d98a6', -3.7 + i * 1.3, 1.83, 0);
    b.box(5.8, .1, 2.4, '#7d6a53', -1.1, 1.3, 0);
  } else {              /* comes loaded to deliver: covered load */
    b.box(6, 1.5, 2.6, '#8a5a26', -1.1, 1.95, 0).box(5.9, .7, 2.3, '#e9e2d2', -1.1, 3, 0).box(5.7, .4, 1.5, '#f4efe3', -1.1, 3.5, 0);
    for (let i = 0; i < 4; i++) b.box(.1, .75, 2.36, '#b8ad95', -3.3 + i * 1.5, 3, 0);
  }
  b.box(.08, .25, .35, '#c23b30', -4.2, 1.15, 1).box(.08, .25, .35, '#c23b30', -4.2, 1.15, -1);
  for (const x of [3, -1.9, -3.1]) for (const z of [1.12, -1.12]) b.cyl(.52, .42, '#14181e', x, .52, z, 14, .52, Math.PI / 2).cyl(.24, .46, '#aeb7c2', x, .52, z, 10, .24, Math.PI / 2);
  return b.geo();
}

function textPlane(str, h, { color = '#fff', bg = '', weight = 700, pad = 0, max = 0 } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), px = 96, f = `${weight} ${px}px Inter, system-ui, sans-serif`;
  x.font = f; c.width = Math.ceil(x.measureText(str).width + px * (.3 + pad)); c.height = Math.ceil(px * 1.3);
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.font = f; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(str, c.width / 2, c.height / 2 + px * .05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  let w = h * c.width / c.height; if (max && w > max) { h *= max / w; w = max; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.renderOrder = 2; return m;
}

/* ---------- a route: straight lines with round corners ---------- */
function route(points, rev = false) {
  const P = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > .05), out = [];
  const line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / .6)); for (let i = 1; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  let cur = P[0]; out.push(cur);
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1], d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(4.8, d1 / 2, d2 / 2);
    const s = [b[0] + (a[0] - b[0]) * r / d1, b[1] + (a[1] - b[1]) * r / d1], e = [b[0] + (c[0] - b[0]) * r / d2, b[1] + (c[1] - b[1]) * r / d2];
    line(cur, s); for (let k = 1; k <= 10; k++) { const t = k / 10, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * b[0] + t * t * e[0], u * u * s[1] + 2 * u * t * b[1] + t * t * e[1]]); }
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

export function createYard(stage, pinBox, { onSelect }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 600;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', '3D view of the parkings, units and trucks. The list beside it has the same information.');
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#d5e0e6'); scene.fog = new THREE.Fog('#d5e0e6', 320, 700);
  const camera = new THREE.PerspectiveCamera(30, 1, 2, 1200);
  const controls = new MapControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: .12, minPolarAngle: .15, maxPolarAngle: 1.25, minDistance: 28, maxDistance: 520, zoomSpeed: 1.1 });
  scene.add(new THREE.HemisphereLight('#ffffff', '#a9b39f', 1.9));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);

  const geos = { out: truckGeo('out'), in: truckGeo('in') };
  const ringGeo = new THREE.PlaneGeometry(9.4, 3.9).rotateX(-Math.PI / 2), beaconGeo = new THREE.SphereGeometry(.42, 12, 8);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  let world = null, W = null, sig = '', mods = {}, dirty = true, speed = 1, follow = null, goal = null, selected = null, firstView = true, firstLoad = true;
  const T = new Map();   /* id -> truck on screen */

  /* ---------- build the place from the setup ---------- */
  function build(setup) {
    if (world) { scene.remove(world); world.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== MAT) { o.material.map?.dispose(); o.material.dispose(); } } }); }
    world = new THREE.Group(); scene.add(world);
    const b = new Batch(), flat = new Batch(), R = { parks: {}, gates: {}, units: {}, bars: [] };
    const gatesOf = u => setup.gates.filter(g => g.unit == u.id), uw = u => Math.max(1, gatesOf(u).length) * GATE_GAP + 13;
    const text = (s, h, x, y, z, o = {}, stand = false) => { const m = textPlane(s, h, o); m.position.set(x, y, z); if (!stand) m.rotation.x = -Math.PI / 2; world.add(m); return m; };
    const ground = (w, d, c, x, z, y) => flat.box(w, .1, d, c, x, y - .05, z);
    const tree = (x, z, s = 1) => { b.cyl(.28 * s, 2 * s, '#7a5c40', x, s, z, 6).add(new THREE.IcosahedronGeometry(1.9 * s, 1), '#5d8f57', x, 3.4 * s, z).add(new THREE.IcosahedronGeometry(1.3 * s, 1), '#74a566', x + .5 * s, 4.7 * s, z + .2 * s); };
    const man = (x, z, c) => b.cyl(.26, .85, '#2d3947', x, .5, z, 8).cyl(.34, .8, c, x, 1.25, z, 8, .28).add(new THREE.SphereGeometry(.25, 8, 6), '#c69472', x, 1.85, z).add(new THREE.SphereGeometry(.29, 8, 4, 0, 7, 0, 1.6), '#f5c518', x, 1.9, z);
    const barrier = (x, z, len, side, kind) => {   /* arm across the lane, opens for a moving truck */
      b.box(.7, 1.3, .7, '#33404f', x + side * len / 2, .65, z);
      const g = new THREE.Group(), a = new Batch(), n = 6; for (let i = 0; i < n; i++) a.box(len / n, .2, .2, i % 2 ? '#ffffff' : '#c63a2f', -side * (i + .5) * len / n, 0, 0);
      const m = new THREE.Mesh(a.geo(), MAT); m.castShadow = true; g.add(m); g.position.set(x + side * len / 2, 1.25, z); world.add(g); R.bars.push({ g, x, z, side, open: 0, kind });
    };

    /* each parking stands in front of its own units */
    const groups = setup.parkings.map(p => ({ p, units: setup.units.filter(u => u.parking == p.id) })), loose = setup.units.filter(u => !setup.parkings.some(p => p.id == u.parking));
    if (loose.length) groups.push({ p: null, units: loose });
    let x = 0; const gap = 9;
    for (const g of groups) {
      const uSum = g.units.reduce((s, u) => s + uw(u), 0) + gap * Math.max(0, g.units.length - 1), w = Math.max(g.p ? PARK_W : 0, uSum), mid = x + w / 2;
      if (g.p) R.parks[g.p.id] = { x0: mid - PARK_W / 2, mods: mods[g.p.id] || 1, name: parkLabel(g.p.name) };
      let ux = mid - uSum / 2; for (const u of g.units) { R.units[u.id] = { x0: ux, w: uw(u), name: u.name, u }; ux += uw(u) + gap; }
      x += w + 14;
    }
    const X1 = Math.max(60, x - 14), deep = Math.max(1, ...Object.values(R.parks).map(p => p.mods)), Z1 = LOT0 + 34 + (deep - 1) * PITCH, Z0 = FRONT - 34;
    Object.assign(R, { x0: 0, x1: X1, z0: Z0, z1: Z1, start: -52 });

    /* land and road */
    ground(X1 + 700, 700, '#b9cba6', X1 / 2, 0, -.12);
    ground(X1 + 700, 13, '#c9c3b2', X1 / 2, 0, -.05);
    ground(X1 + 700, 10.4, '#5b626c', X1 / 2, 0, 0);
    for (let i = -50; i < X1 + 60; i += 7) ground(3, .22, '#f3f1e6', i, 0, .03);
    ground(X1 + 700, .16, '#f3f1e6', X1 / 2, -4.8, .03); ground(X1 + 700, .16, '#f3f1e6', X1 / 2, 4.8, .03);
    const lamp = (lx, lz, s) => b.cyl(.12, 7, '#8a95a3', lx, 3.5, lz, 6).box(.14, .14, 2.2, '#8a95a3', lx, 7, lz + s).box(.5, .16, .9, '#fdf6df', lx, 6.92, lz + 2 * s);

    /* parkings */
    for (const [pid, p] of Object.entries(R.parks)) {
      const cx = p.x0 + PARK_W / 2, d = 34 + (p.mods - 1) * PITCH, L = p.x0 + 4, E = p.x0 + PARK_W - 4, z2 = LOT0 + d; Object.assign(p, { L, E, cx });
      ground(PARK_W, d, '#878f99', cx, LOT0 + d / 2, .02);
      for (const lx of [L, E]) ground(6.4, 6, '#737b86', lx, 6.6, .04);
      const fence = (w, dd, fx, fz) => b.box(w, 1.1, dd, '#eef0ec', fx, .55, fz).box(w + .1, .18, dd + .1, '#1f4068', fx, 1.15, fz);
      fence(.35, d, p.x0, LOT0 + d / 2); fence(.35, d, p.x0 + PARK_W, LOT0 + d / 2); fence(PARK_W, .35, cx, z2); fence(PARK_W - 16, .35, cx, LOT0);
      for (let m = 0; m < p.mods; m++) {
        const o = m * PITCH, bx = i => p.x0 + 8.5 + BAY * (i + .5), rows = LAYOUT.map(([z, s, n]) => [z, s, n, NORTH, 1]).concat([['check', 0, BAYS, SOUTH, -1]]);
        for (const [z, s, n, rz, sg] of rows) {
          const w = n * BAY, mx = bx(s) - BAY / 2 + w / 2; ground(w - .25, 9.4, new THREE.Color(ZONES[z].color).lerp(new THREE.Color('#c3c9d0'), .5).getStyle(), mx, rz + o, .05);
          for (let i = 0; i <= n; i++) ground(.16, 9.4, '#ffffff', mx - w / 2 + i * BAY, rz + o, .08);
          text(ZONES[z].label.toUpperCase(), 1.9, mx, .12, rz + o + sg * 6, { max: w - .4 });
        }
        for (const k of [.3, .55, .8]) text('➜', 2.2, p.x0 + PARK_W * k, .09, AISLE + o, { color: 'rgba(255,255,255,.55)' });
      }
      text(p.name, 4.6, cx, .1, z2 + 4.4, { color: '#1f4068', max: PARK_W });
      /* guard cabin at the way in */
      b.box(3, 2.6, 2.6, '#f4f5f2', L + 5.6, 1.3, LOT0 + .2).box(3.6, .3, 3.2, '#1f4068', L + 5.6, 2.75, LOT0 + .2).box(2.2, 1, .1, '#7fa8c0', L + 5.6, 1.6, LOT0 + 1.52).box(.1, 1, 1.6, '#7fa8c0', L + 4.06, 1.6, LOT0 + .2);
      man(L + 3.4, LOT0 + 2.6, '#2c6e9e'); barrier(L, LOT0, 6, 1, 'park'); barrier(E, LOT0, 6, -1, 'park');
      text('IN', 1.8, L, .1, LOT0 + 4); text('OUT', 1.8, E, .1, LOT0 + 4);
      man(p.x0 + 8.5 + BAY * 2, 22.4, '#7a4fa3'); man(p.x0 + 8.5 + BAY * 5, 30.2, '#e08a1e'); man(p.x0 + 8.5 + BAY * 2.9, 30, '#e08a1e');
      for (const [i, k] of [-2, 5, 47, 56].entries()) tree(p.x0 + k, z2 + 6 + (i % 2) * 3, 1 + (i % 3) * .18);
      tree(p.x0 - 4, LOT0 + 8, 1.1); tree(p.x0 - 5, LOT0 + 22, .9); tree(p.x0 + PARK_W + 4, LOT0 + 16, 1.15);
      lamp(p.x0 - .8, 20, 1); lamp(p.x0 + PARK_W + .8, 34, -1);
    }

    /* units: wall, gates, plant */
    Object.values(R.units).forEach((U, n) => {
      const cx = U.x0 + U.w / 2, gs = gatesOf(U.u), dz = 31, zc = FRONT - dz / 2, tone = ['#e3e6e4', '#dfe5ea', '#ebe5da', '#e0e6df', '#e7e2e6'][n % 5];
      ground(U.w, dz, '#a4abb1', cx, zc, .02);
      const wall = (w, d, wx, wz) => b.box(w, 1.9, d, '#e8e4da', wx, .95, wz).box(w + .14, .22, d + .14, '#1f4068', wx, 1.98, wz);
      wall(.4, dz, U.x0, zc); wall(.4, dz, U.x0 + U.w, zc); wall(U.w, .4, cx, FRONT - dz);
      const xs = gs.map((g, i) => cx + (i - (gs.length - 1) / 2) * GATE_GAP); let from = U.x0;
      for (const [i, gx] of xs.entries()) {
        const a = gx - 3.4; if (a - from > .5) wall(a - from, .4, (a + from) / 2, FRONT); from = gx + 3.4;
        ground(7.6, FRONT * -1 - 5.2, '#6f7782', gx + .6, (FRONT - 5.2) / 2, .01); ground(6.4, 11, '#6f7782', gx, FRONT - 5, .04);
        b.box(.8, 4.9, .8, '#1f4068', gx - 3.5, 2.45, FRONT).box(.8, 4.9, .8, '#1f4068', gx + 3.5, 2.45, FRONT).box(7.8, 1.3, .7, '#1f4068', gx, 5.2, FRONT);
        text(gs[i].name, 1.15, gx, 5.2, FRONT + .4, { max: 7.2 }, true); barrier(gx, FRONT + .9, 5.8, 1, 'gate');
        R.gates[gs[i].id] = { x: gx, unit: U.u.id };
      }
      if (U.x0 + U.w - from > .5) wall(U.x0 + U.w - from, .4, (U.x0 + U.w + from) / 2, FRONT);
      /* plant building, tanks and chimney */
      const bw = U.w - 9, bh = 7 + (n % 3) * 1.2, bz = FRONT - 21.5, bx = U.x0 + 1.8 + bw / 2;
      b.box(bw, bh, 12, tone, bx, bh / 2, bz).box(bw + .5, .5, 12.5, '#1f4068', bx, bh + .2, bz);
      for (let i = 0; i < Math.floor(bw / 5); i++) b.box(3.4, 1.3, 7.5, '#c6ced4', bx - bw / 2 + 3 + i * 5, bh + 1, bz - 1).box(3.4, .9, .1, '#8fb4cb', bx - bw / 2 + 3 + i * 5, bh + 1, bz + 2.8);
      for (const gx of xs) b.box(4.2, 4, .2, '#7f8b98', gx, 2, bz + 6.05).box(4.6, .3, 1.6, '#1f4068', gx, 4.3, bz + 6.6);
      text(U.name, 2.3, bx, bh - 1.35, bz + 6.12, { color: '#1f4068', max: bw - 1 }, true);
      const tx = U.x0 + U.w - 3.9; b.cyl(2.3, 7.5, '#f0f2f2', tx, 3.75, bz - 3, 20).cyl(2.3, 1, '#d3d9dc', tx, 8, bz - 3, 20, .5).cyl(2.1, 5.6, '#f0f2f2', tx, 2.8, bz + 3, 20).cyl(2.1, .9, '#d3d9dc', tx, 6.05, bz + 3, 20, .5).box(.35, .35, 7, '#d98324', tx - 2.4, 4.6, bz);
      if (n % 2 == 0) { b.cyl(1.15, 17, '#e6e1d6', U.x0 + 5, 8.5, bz - 8, 16, .8); for (const h of [13.6, 15.6]) b.cyl(1, .9, '#c4493d', U.x0 + 5, h, bz - 8, 16, .97); }
      man(xs[0] + 4.6 || cx, FRONT + 2, '#2c6e9e'); tree(U.x0 + 1.5, FRONT + 6, .8); tree(U.x0 + U.w + 4.2, FRONT - 6, 1.05); tree(U.x0 + U.w + 4.6, FRONT - 18, 1.25);
    });
    for (let i = -46; i < X1 + 55; i += 24) { lamp(i, 5.9, -1); tree(i + 11, -56 - 12 + (i % 5), 1.3); tree(i + 3, -56 - 6, 1.1); }
    for (let i = 0; i < 9; i++) { tree(-20 - (i * 37 % 30), 14 + i * 5, 1 + (i % 3) * .2); tree(X1 + 16 + (i * 29 % 30), -48 + i * 11 + (Math.abs(-48 + i * 11) < 9 ? 14 : 0), 1 + (i % 4) * .15); }
    const solid = new THREE.Mesh(b.geo(), MAT), f = new THREE.Mesh(flat.geo(), MAT); solid.castShadow = solid.receiveShadow = f.receiveShadow = true; world.add(solid, f);

    const cx = X1 / 2, cz = (Z0 + Z1) / 2, half = Math.max(X1, Z1 - Z0) / 2 + 25;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx - 70, 120, cz + 75); Object.assign(sun.shadow.camera, { left: -half, right: half, top: half * .8, bottom: -half * .8, near: 10, far: 420 }); sun.shadow.camera.updateProjectionMatrix();
    W = R; dirty = true;
  }

  /* ---------- places ---------- */
  const bayPos = s => { const p = W.parks[s.park]; return [p.x0 + 8.5 + BAY * (s.i + .5), (s.north ? NORTH : SOUTH) + s.m * PITCH]; };
  const gatePos = s => [W.gates[s.gate].x + (s.n > 1 ? 3.7 : 0), SLOT_Z[s.n % 2]];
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
  function backOut(s, dir) { const [bx, bz] = bayPos(s); return route([[bx, bz], [bx, lane(s.m)], [bx - dir * 6.4, lane(s.m)]], true); }
  function legs(a, b, t) {
    if (!a) return b.k == 'bay' ? [route(wayIn(W.parks[b.park], b))] : [];
    if (a.k == 'bay' && b.k == 'bay') {
      const [ax] = bayPos(a), [bx, bz] = bayPos(b), za = lane(a.m), zb = lane(b.m), p = W.parks[b.park];
      if (a.park != b.park) return [];
      const dir = a.m != b.m || bx >= ax ? 1 : -1, s = [ax - dir * 6.4, za];
      return [backOut(a, dir), route(a.m == b.m ? [s, [bx, za], [bx, bz]] : [s, [p.E, za], [p.E, zb], [bx, zb], [bx, bz]])];
    }
    if (a.k == 'bay') {   /* out of the parking, over the road, to the gate */
      const [ax] = bayPos(a), p = W.parks[a.park], za = lane(a.m), g = W.gates[b.gate ?? t.d.gateId]; if (!g) return [];
      const [gx, gz] = b.k == 'gate' ? gatePos(b) : [g.x, SLOT_Z[0]], rz = gx > p.E ? -LANE : LANE;
      const r = [backOut(a, 1), route([[ax - 6.4, za], [p.E, za], [p.E, rz], [gx, rz], [gx, gz]])];
      if (b.k == 'in') r.push(route([[gx, gz], [gx, FRONT - 10.5]])); return r;
    }
    const [x, z] = posOf(a);
    if (b.k == 'gate') { const [nx, nz] = gatePos(b); return a.gate == b.gate ? [route(nx == x ? [[x, z], [nx, nz]] : [[x, z], [nx, Math.min(z, nz) + 1], [nx, nz]])] : []; }
    if (b.k == 'in') { const gx = W.gates[a.gate].x; return [route(gx == x ? [[x, z], [gx, FRONT - 10.5]] : [[x, z], [gx, FRONT + 1], [gx, FRONT - 10.5]])]; }
    return [];
  }
  function place(t, s) {   /* without driving: first load, or a status that goes back */
    t.spot = s; t.legs = []; t.v = 0; t.fade = 1;
    if (!s || s.k == 'in') { t.gone = !!s; t.obj.visible = false; return; }
    const [x, z] = posOf(s); t.x = x; t.z = z; t.a = s.k == 'gate' || s.north ? Math.PI / 2 : -Math.PI / 2; t.obj.visible = true; pose(t);
  }
  const pose = t => { t.obj.position.set(t.x, .06, t.z); t.obj.rotation.y = t.a; t.obj.scale.setScalar(t.fade); };
  function plan(t) {
    const s = wanted(t); if (!s) { if (t.spot || t.obj.visible) place(t, null); return; }
    if (same(s, t.spot)) { t.spot = s; return; }
    if (t.gone) return;
    const l = legs(t.spot, s, t);
    if (!l.length || calm.matches || (!t.fresh && !t.spot)) { place(t, s); return; }
    if (!t.spot) { t.obj.visible = true; }
    t.legs = l; t.s = 0; t.v = 0; t.wait = 0; t.spot = s; t.fresh = false; dirty = true;
  }
  function drive(t, dt) {
    const r = t.legs[0], left = r.len - t.s, H = [Math.cos(t.a), -Math.sin(t.a)];
    let top = r.rev ? 4.5 : Math.abs(t.z) < 6 ? 17 : t.z > 0 ? 9 : 8;
    if (t.legs.length > 1 || left < 14) top = Math.min(top, Math.sqrt(2 * 5 * left) + .7);
    /* keep a distance to a truck in front that goes the same way */
    if (!r.rev && t.wait < 5) for (const o of T.values()) if (o != t && o.legs?.length && !o.legs[0].rev) {
      const dx = o.x - t.x, dz = o.z - t.z, f = dx * H[0] + dz * H[1], sd = Math.abs(dx * H[1] - dz * H[0]);
      if (f > 0 && f < 14 && sd < 2 && Math.cos(o.a - t.a) > .4) { top = Math.min(top, Math.max(0, (f - 9.6) * 2.2)); if (top < .2) t.wait += dt; }
    }
    if (t.v > .5) t.wait = Math.max(0, t.wait - dt * .3);
    t.v += Math.max(-14 * dt, Math.min(6 * dt, top - t.v)); t.s = Math.min(r.len, t.s + Math.max(0, t.v) * dt);
    const p = at(r, t.s), a = at(r, t.s - 2.6), b = at(r, t.s + 2.6), k = r.rev ? -1 : 1;
    t.x = p[0]; t.z = p[1]; t.a = Math.atan2(-(b[1] - a[1]) * k, (b[0] - a[0]) * k);
    if (t.spot.k == 'in' && t.legs.length == 1) t.fade = Math.max(.02, Math.min(1, (r.len - t.s) / 3));
    if (r.len - t.s < .02) { t.legs.shift(); t.s = 0; t.v = 0; if (!t.legs.length) { if (t.spot.k == 'in') { t.gone = true; t.obj.visible = false; } plan(t); onSettle(); } }
    pose(t);
  }
  let onSettle = () => { };

  /* ---------- trucks from the data ---------- */
  function sync(trucks, setup) {
    const day = new Date().setHours(0, 0, 0, 0), need = {};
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
        const obj = new THREE.Group(), body = new THREE.Mesh(geos[d.dir], MAT), ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false })), beacon = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial());
        body.castShadow = true; ring.position.y = .1; beacon.position.set(2.9, 3.6, 0); obj.add(body, ring, beacon); obj.visible = false; scene.add(obj); body.userData.id = d.id;
        const pin = document.createElement('button'); pin.type = 'button'; pin.className = 'pin'; pin.innerHTML = '<b></b><span></span>'; pin.onclick = () => onSelect(d.id); pinBox.append(pin);
        /* only a truck that has just come in drives in from the road */
        t = { id: d.id, d, obj, body, ring, beacon, pin, legs: [], spot: null, v: 0, s: 0, a: 0, x: 0, z: 0, wait: 0, fade: 1, fresh: !first && Date.now() - d.t < 120000 && !d.called }; T.set(d.id, t);
      }
      t.d = d;
    }
    if (rebuilt) for (const t of T.values()) { t.spot = null; t.legs = []; if (t.gone) continue; if (!t.fresh) t.obj.visible = false; }
    for (const t of [...T.values()].sort((a, b) => a.d.t - b.d.t)) { if (!t.legs.length) plan(t); look(t); }
    dirty = true; if (firstView) { firstView = false; resize(); }
  }
  function look(t) {
    const z = zoneOf(t.d), c = ZONES[z].color, dot = v => `<i class="${v == 'yes' || v == 'ok' ? 'd' : v == 'no' ? 'x' : ''}"></i>`;
    t.ring.material.color.set(c); t.ring.material.opacity = selected == t.id ? .95 : .5; t.ring.scale.setScalar(selected == t.id ? 1.12 : 1);
    t.beacon.visible = !!t.d.prio; t.beacon.material.color.set(t.d.prio == 2 ? '#e0382b' : '#f2a71b');
    t.pin.style.setProperty('--c', c); t.pin.classList.toggle('sel', selected == t.id); t.pin.firstChild.textContent = t.d.no.replace(/\s/g, '').slice(-4);
    t.pin.lastChild.innerHTML = (t.d.dir == 'out' ? dot(t.d.gps) : '') + dot(t.d.safety) + (t.d.dir == 'out' ? dot(t.d.sales) : '');
    t.pin.setAttribute('aria-label', `${t.d.no}, ${ZONES[z].label}`);
  }
  function drop(t) { scene.remove(t.obj); t.ring.material.dispose(); t.beacon.material.dispose(); t.pin.remove(); }

  /* ---------- camera ---------- */
  const sph = (dist, az, pol) => new THREE.Vector3(Math.sin(az) * Math.sin(pol), Math.cos(pol), Math.cos(az) * Math.sin(pol)).multiplyScalar(dist);
  function frame(x0, x1, z0, z1, h = 6) {   /* smallest distance at which the area fits */
    const tall = camera.aspect < 1, az = tall ? .1 : -.1, pol = tall ? .72 : .78, tg = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2), c = camera.clone(); let lo = 20, hi = 900;
    for (let k = 0; k < 18; k++) {
      const m = (lo + hi) / 2; c.position.copy(tg).add(sph(m, az, pol)); c.lookAt(tg); c.updateMatrixWorld();
      let ok = true; for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, h]) { const v = new THREE.Vector3(x, y, z).project(c); if (Math.abs(v.x) > .96 || Math.abs(v.y) > .93) ok = false; }
      if (ok) hi = m; else lo = m;
    }
    return { tg, pos: tg.clone().add(sph(Math.min(hi, controls.maxDistance), az, pol)) };
  }
  let view = 'all';
  function show(v, jump = false) {
    if (!W) return; view = v; follow = null; let f;
    if (v[0] == 'p' && W.parks[v.slice(2)]) { const p = W.parks[v.slice(2)]; f = frame(p.x0, p.x0 + PARK_W, -4, LOT0 + 40 + (p.mods - 1) * PITCH); }
    else if (v[0] == 'u' && W.units[v.slice(2)]) { const u = W.units[v.slice(2)]; f = frame(u.x0, u.x0 + u.w, FRONT - 32, 4, 9); }
    else { view = 'all'; f = frame(W.x0, W.x1, W.z0, W.z1 + 4, 8); }
    goal = f; if (jump || calm.matches) { camera.position.copy(f.pos); controls.target.copy(f.tg); goal = null; } dirty = true;
  }
  controls.addEventListener('start', () => { goal = null; follow = null; view = 'free'; });
  controls.addEventListener('change', () => dirty = true);
  function zoom(k) { follow = null; const o = camera.position.clone().sub(controls.target), d = Math.max(controls.minDistance, Math.min(controls.maxDistance, o.length() * k)); goal = { tg: controls.target.clone(), pos: controls.target.clone().add(o.setLength(d)) }; dirty = true; }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (view != 'free' && !follow) show(view, true); dirty = true;
  }
  const watch = new ResizeObserver(resize); watch.observe(stage);

  /* tap on a truck */
  let down = null; const ray = new THREE.Raycaster();
  renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    const h = ray.intersectObjects([...T.values()].filter(t => t.obj.visible).map(t => t.body), false)[0]; onSelect(h ? h.object.userData.id : null);
  });

  /* ---------- every frame ---------- */
  const V = new THREE.Vector3(); let last = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const real = Math.min(.05, (now - last) / 1000 || 0); last = now; if (!W) return;
    let moving = false; const n = Math.ceil(speed), dt = real * speed / n;
    for (let i = 0; i < n; i++) for (const t of T.values()) if (t.legs.length) { drive(t, dt); moving = true; }
    for (const b of W.bars) {
      let open = 0; for (const t of T.values()) if (t.legs.length && Math.abs(t.x - b.x) < 3 && Math.abs(t.z - b.z) < (b.kind == 'gate' ? 11 : 9) && (b.kind == 'park' || t.spot.k == 'in')) open = 1;
      if (Math.abs(open - b.open) > .004) { b.open += (open - b.open) * Math.min(1, real * 7 * Math.max(1, speed / 2)); b.g.rotation.z = -b.side * b.open * 1.35; moving = true; }
    }
    if (follow != null) {
      const t = T.get(follow);
      if (t && t.obj.visible) { V.set(t.x, 0, t.z).sub(controls.target); if (V.length() > .05) { V.multiplyScalar(calm.matches ? 1 : Math.min(1, real * 5)); controls.target.add(V); camera.position.add(V); moving = true; }
        const o = camera.position.clone().sub(controls.target), d = o.length(), wantD = camera.aspect < 1 ? 78 : 66; if (d > wantD + 1) { camera.position.copy(controls.target).add(o.setLength(d + (wantD - d) * Math.min(1, real * 4))); moving = true; } }
    } else if (goal) {
      const k = 1 - Math.exp(-real * 5.5); camera.position.lerp(goal.pos, k); controls.target.lerp(goal.tg, k); moving = true;
      if (camera.position.distanceTo(goal.pos) < .3) goal = null;
    }
    controls.update();
    if (!moving && !dirty) return; dirty = false;
    renderer.render(scene, camera);
    const w = stage.clientWidth, h = stage.clientHeight, scale = h / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(controls.target)) , far = scale < 9;
    pinBox.classList.toggle('far', far); pinBox.classList.toggle('mid', !far && scale < 17);   /* less text when trucks are close together */
    for (const t of T.values()) {
      const on = t.obj.visible && t.fade > .3; if (on) V.set(t.x, 4.7, t.z).project(camera);
      const vis = on && V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05; t.pin.hidden = !vis;
      if (vis) { t.pin.style.transform = `translate(${((V.x + 1) * w / 2).toFixed(1)}px,${((1 - V.y) * h / 2).toFixed(1)}px) translate(-50%,-100%)`; t.pin.style.zIndex = selected == t.id ? 9999 : Math.round((1 - V.z) * 5e4) % 9000; }
    }
  }
  requestAnimationFrame(tick);

  return {
    sync, show, zoom,
    select(id, go = true) { selected = id; for (const t of T.values()) look(t); if (id != null && go) { goal = null; follow = id; } else if (id == null) follow = null; dirty = true; },
    settled: id => { const t = T.get(id); return !t || (!t.legs.length); },
    moving: id => !!T.get(id)?.legs.length,
    hidden: id => { const t = T.get(id); return !!t && !t.gone && !t.spot; },
    setSpeed(v) { speed = v; }, onSettle(f) { onSettle = f; },
    reset() { for (const t of T.values()) drop(t); T.clear(); sig = ''; mods = {}; firstView = firstLoad = true; view = 'all'; follow = goal = null; },
    debug: () => ({ W, T, camera, info: renderer.info.render }),
  };
}
