/* Dastaan Merch Studio — interactive 3D viewer.
   Garments are generated procedurally (inflated front/back panels); the artwork is traced from the supplied mockups. */
(function () {
'use strict';
const ART = window.ART, TAU = Math.PI * 2;
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const easeOutBack = t => { const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const FONT = 'Inter, "Segoe UI", Helvetica, Arial, sans-serif';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* ------------------------------------------------------------------ logo art */
const LG = ART.logo;
const LB = (() => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  LG.logo.forEach(p => p.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }));
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; })();
function polyPath(ctx, polys) { ctx.beginPath(); polys.forEach(p => { ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }); }
function logoSVGPath() { return LG.logo.map(p => 'M' + p.map(q => (q[0] - LB.x0).toFixed(1) + ' ' + (q[1] - LB.y0).toFixed(1)).join('L') + 'Z').join(''); }
$('#brandPath').setAttribute('d', logoSVGPath()); $('#loadPath').setAttribute('d', logoSVGPath());
$('#brandMark').setAttribute('viewBox', `0 0 ${LB.w.toFixed(0)} ${LB.h.toFixed(0)}`); document.querySelector('#loader svg').setAttribute('viewBox', `0 0 ${LB.w.toFixed(0)} ${LB.h.toFixed(0)}`);

/* w = logo width in canvas px */
function drawLogo(ctx, cx, cy, w, o = {}) {
  const s = w / LB.w; ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-LB.cx, -LB.cy);
  if (o.splash) drawSplash(ctx, o.splash === 'flat' ? '#9a9a9a' : null);
  ctx.fillStyle = o.color || '#f3f3f6'; polyPath(ctx, LG.logo); ctx.fill('evenodd');
  if (o.word) { ctx.font = `800 100px ${FONT}`; const tw = ctx.measureText('DASTAAN').width, fs = 100 * (LB.w * .94) / tw;
    ctx.font = `800 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DASTAAN', LB.cx, LB.y1 + LB.w * .135); }
  ctx.restore();
}

/* ------------------------------------------------------------------ woven name tag (shared by both garments) */
const TAG_W = 1024, TAG_H = 488, tagCanvas = mk(TAG_W, TAG_H);
let tagName = 'NAME';
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function paintTag() {
  const c = tagCanvas.getContext('2d'), W = TAG_W, H = TAG_H; c.clearRect(0, 0, W, H);
  rr(c, 4, 4, W - 8, H - 8, 16); c.fillStyle = '#0a0a0c'; c.fill();
  c.save(); c.clip(); c.globalAlpha = .07; c.fillStyle = '#fff'; for (let y = 0; y < H; y += 5) c.fillRect(0, y, W, 1.4); c.restore();
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.28)'; rr(c, 4, 4, W - 8, H - 8, 16); c.stroke();
  c.setLineDash([16, 12]); c.lineWidth = 4; c.strokeStyle = 'rgba(245,245,248,.85)'; rr(c, 22, 22, W - 44, H - 44, 8); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#d6212e'; c.fillRect(46, 46, 30, H - 92);
  const x0 = 130, bw = W - x0 - 70, cxm = x0 + bw / 2, name = (tagName || ' ').toUpperCase();
  let fs = H * .42; c.font = `800 ${fs}px ${FONT}`; const w1 = c.measureText(name).width; if (w1 > bw) { fs *= bw / w1; c.font = `800 ${fs}px ${FONT}`; }
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(name, cxm, H * .56);
  c.font = `500 ${H * .1}px ${FONT}`; const sub = 'A DASTAAN TALE'; const chars = sub.split(''); const base = chars.reduce((a, ch) => a + c.measureText(ch).width, 0);
  const sp = (bw - base) / (chars.length - 1); let x = x0; c.textAlign = 'left'; c.fillStyle = '#e4e4ea';
  chars.forEach(ch => { c.fillText(ch, x, H * .79); x += c.measureText(ch).width + sp; });
}

/* ------------------------------------------------------------------ deterministic noise (natural, repeatable cloth variation) */
const hash2 = (x, y, s) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, y, s = 0) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), u), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), u), v) * 2 - 1; }
function fbm(x, y, s = 0, o = 4) { let a = .5, f = 1, t = 0; for (let i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i * 17.3); f *= 2.03; a *= .5; } return t; }
const ridge = s => Math.pow((s + 1) / 2, 1.7) * 2 - 1;            // rounded crests, tighter valleys, like real cloth folds
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ------------------------------------------------------------------ geometry helpers */
function smoothRun(p, seg = 8) {
  if (p.length < 3) return p.map(a => a.slice()); const o = [], n = p.length;
  for (let i = 0; i < n - 1; i++) { const p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(i + 2, n - 1)];
    for (let s = 0; s < seg; s++) { const t = s / seg, t2 = t * t, t3 = t2 * t, f = k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3); o.push([f(0), f(1)]); } }
  o.push(p[n - 1].slice()); return o;
}
const mirror = p => p.map(a => [-a[0], a[1]]);
function loopFor(def, face) {
  const runs = def.right.map(r => ({ pts: r.pts, tag: r.tag }));
  for (let i = def.right.length - 1; i >= 0; i--) runs.push({ pts: mirror(def.right[i].pts).reverse(), tag: def.right[i].tag });
  runs.push({ pts: face === 'front' ? def.neckF : def.neckB, tag: 'neck' });
  const pts = [], tags = [];
  runs.forEach(r => { const sm = smoothRun(r.pts); for (let i = 0; i < sm.length - 1; i++) { pts.push(sm[i]); tags.push(r.tag); } });
  return { pts, tags };
}
function pip(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

/* cloth folds: soft drape + armpit fan + sleeve crumples + hem gather. Returned in world units (added to the surface height). */
function makeFold(def, seed) {
  const F = def.fold;
  return (x, y) => {
    const ax = Math.abs(x); let f = F.drape * fbm(x * 1.35 + seed * 3.1, y * 1.35 - seed, seed, 4);
    F.arm.forEach(a => { const dx = ax - a[0], dy = y - a[1], r = Math.hypot(dx, dy); if (r < .004) return; const th = Math.atan2(dy, dx);
      const win = Math.exp(-Math.pow(wrap(th - Math.PI * a[2]) / .8, 2)), env = Math.exp(-r / .3) * sstep(.015, .1, r);
      f += F.fan * win * env * ridge(Math.sin(th * 13 + 2.6 * vnoise(r * 6, th * 1.5, seed) + seed)); });
    if (F.sleeve) { const S = F.sleeve, s = (ax - S.o[0]) * S.u[0] + (y - S.o[1]) * S.u[1];
      f += S.amp * sstep(S.x0, S.x1, ax) * (.35 + .65 * sstep(0, S.len, s)) * ridge(Math.sin(s * TAU / S.lam + 1.7 * fbm(ax * 2.6, y * 2.6, seed + 5, 2) + seed)); }
    if (F.hem) { const H = F.hem; f += H.amp * Math.exp(-Math.max(0, y - H.y) / H.fall) * sstep(H.floor, H.floor + .06, y) * ridge(Math.sin(x * TAU / H.lam + 2.2 * fbm(x * 2, y * 2, seed + 9, 2) + seed * 2)); }
    return f; };
}
function makeField(def, face) {
  const L = loopFor(def, face), n = L.pts.length, segs = [];
  for (let i = 0; i < n; i++) { const a = L.pts[i], b = L.pts[(i + 1) % n]; segs.push([a[0], a[1], b[0], b[1], L.tags[i] === 'neck' ? 1 : 0]); }
  function near(x, y) { let dO = 1e9, dN = 1e9, qx = 0, qy = 0, bd = 1e9;
    for (let i = 0; i < segs.length; i++) { const s = segs[i], vx = s[2] - s[0], vy = s[3] - s[1], l2 = vx * vx + vy * vy;
      let t = l2 ? ((x - s[0]) * vx + (y - s[1]) * vy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = s[0] + vx * t, py = s[1] + vy * t, d = Math.hypot(x - px, y - py);
      if (s[4]) { if (d < dN) dN = d; } else if (d < dO) dO = d;
      if (d < bd) { bd = d; qx = px; qy = py; } }
    return { dO, dN, qx, qy }; }
  const fold = makeFold(def, face === 'front' ? 1.7 : 4.9), pk = face === 'front' ? def.pocket : null;
  function pocket(x, y) { if (!pk) return 0; const ax = Math.abs(x), P = pk.poly; if (!pip(ax, y, P)) return 0; let d = 1e9;
    for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], vx = c[0] - a[0], vy = c[1] - a[1], t = clamp(((ax - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy), 0, 1); d = Math.min(d, Math.hypot(ax - a[0] - vx * t, y - a[1] - vy * t)); }
    return pk.h * sstep(0, .08, d); }
  /* surface height: a crisp seam edge, a broad chest/back bulge, then folds on top. Sleeves stay slim, the torso fills out. */
  function z(x, y) { const r = near(x, y), d = r.dO;
    const E = Math.sqrt(1 - Math.pow(1 - Math.min(d / def.Re, 1), 2)) * def.Te, Bu = def.Tb * sstep(0, def.Rb, d);
    return Math.max(0, E + Bu + fold(x, y) * sstep(.015, .09, d) + pocket(x, y)) * sstep(0, def.Dn, r.dN); }
  return { pts: L.pts, segs, near, z, fold };
}
function boundsOf(def) { let xm = 0, y0 = 1e9, y1 = -1e9;
  ['front', 'back'].forEach(f => loopFor(def, f).pts.forEach(p => { xm = Math.max(xm, Math.abs(p[0])); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }));
  return { x0: -xm - .015, x1: xm + .015, y0: y0 - .015, y1: y1 + .015 }; }

function buildPanel(def, face, field, b) {
  const step = def.step, nx = Math.ceil((b.x1 - b.x0) / step) + 1, ny = Math.ceil((b.y1 - b.y0) / step) + 1, N = nx * ny;
  const ins = new Uint8Array(N), idx = new Int32Array(N).fill(-1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ins[j * nx + i] = pip(b.x0 + i * step, b.y0 + j * step, field.pts) ? 1 : 0;
  const tris = []; let cnt = 0; const nodes = [];
  const use = k => { if (idx[k] < 0) { idx[k] = cnt++; nodes.push(k); } return idx[k]; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, bb = a + 1, c = a + nx + 1, d = a + nx;
    if (ins[a] || ins[bb] || ins[c] || ins[d]) { const A = use(a), B = use(bb), C = use(c), D = use(d); if (face === 'front') tris.push(A, B, C, A, C, D); else tris.push(A, C, B, A, D, C); } }
  const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), W = b.x1 - b.x0, H = b.y1 - b.y0;
  nodes.forEach((k, n) => { const i = k % nx, j = (k / nx) | 0; let x = b.x0 + i * step, y = b.y0 + j * step, z = 0;
    if (ins[k]) z = field.z(x, y); else { const r = field.near(x, y); x = r.qx; y = r.qy; }
    pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = face === 'front' ? z : -z;
    uv[n * 2] = face === 'front' ? (x - b.x0) / W : (b.x1 - x) / W; uv[n * 2 + 1] = (y - b.y0) / H; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(tris); g.computeVertexNormals(); return g;
}

/* ------------------------------------------------------------------ paint splash (brush swoosh + flicked droplets, like the mock-ups) */
function drawSplash(ctx, flat) {
  const R = rng(21), P0 = [18, 148], P1 = [98, 180], P2 = [186, 50], P3 = [286, 62];
  const bez = t => { const a = 1 - t; return [a * a * a * P0[0] + 3 * a * a * t * P1[0] + 3 * a * t * t * P2[0] + t * t * t * P3[0], a * a * a * P0[1] + 3 * a * a * t * P1[1] + 3 * a * t * t * P2[1] + t * t * t * P3[1]]; };
  const N = 80, top = [], bot = [], frame = [];
  for (let i = 0; i <= N; i++) { const t = i / N, p = bez(t), q = bez(Math.min(1, t + .01)), r = bez(Math.max(0, t - .01)); let tx = q[0] - r[0], ty = q[1] - r[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = -ty, ny = tx, prof = Math.pow(sstep(0, .09, t) * sstep(1, .91, t), .5), h = (26 + 9 * Math.sin(t * 5.3 + .9)) * (.3 + .7 * prof);
    const a = h + 3.4 * fbm(t * 15, 0, 3, 3), c = h + 3.4 * fbm(t * 15, 9, 5, 3); frame.push({ p, tx, ty, nx, ny, h });
    top.push([p[0] + nx * a, p[1] + ny * a]); bot.push([p[0] - nx * c, p[1] - ny * c]); }
  const col = flat || (() => { const g = ctx.createLinearGradient(18, 150, 286, 55); g.addColorStop(0, '#d12633'); g.addColorStop(.5, '#b01f2b'); g.addColorStop(1, '#951623'); return g; })();
  ctx.save(); ctx.fillStyle = col;
  const body = () => { ctx.beginPath(); top.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); for (let i = N; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]); ctx.closePath(); };
  body(); ctx.fill();
  if (!flat) { ctx.save(); body(); ctx.clip(); ctx.lineCap = 'round';                    // dry-brush streaks following the stroke
    for (let k = 0; k < 46; k++) { const off = (R() * 2 - 1) * .95, t0 = R() * .7, t1 = Math.min(1, t0 + .12 + R() * .3), dark = R() > .45; ctx.strokeStyle = dark ? 'rgba(70,4,14,.22)' : 'rgba(255,110,110,.09)'; ctx.lineWidth = .6 + R() * 1.6; ctx.beginPath();
      for (let i = Math.floor(t0 * N); i <= Math.floor(t1 * N); i++) { const f = frame[i]; const x = f.p[0] + f.nx * off * f.h, y = f.p[1] + f.ny * off * f.h; i === Math.floor(t0 * N) ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
    ctx.restore(); }
  /* ragged bristle ends */
  [[0, -1], [N, 1]].forEach(([i0, dir]) => { const f = frame[i0]; for (let k = 0; k < 13; k++) { const off = (R() * 2 - 1) * (f.h + 3), len = 8 + R() * 30, w0 = 1.4 + R() * 3.4;
    const bx = f.p[0] + f.nx * off, by = f.p[1] + f.ny * off, ex = bx + f.tx * dir * len, ey = by + f.ty * dir * len + (R() - .5) * 4;
    ctx.beginPath(); ctx.moveTo(bx - f.nx * w0, by - f.ny * w0); ctx.lineTo(ex, ey); ctx.lineTo(bx + f.nx * w0, by + f.ny * w0); ctx.closePath(); ctx.fill(); } });
  const drop = (x, y, rx, ry, a) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0, TAU); ctx.fill(); };
  /* splash fingers thrown off the upper-right of the stroke, each ending in a bead */
  for (let k = 0; k < 11; k++) { const i = Math.floor((.62 + R() * .36) * N), f = frame[i], base = top[i], ang = -(.25 + R() * 1.25), len = 14 + R() * 40, w0 = 3 + R() * 5.5, dx = Math.cos(ang), dy = Math.sin(ang), ex = base[0] + dx * len, ey = base[1] + dy * len;
    ctx.beginPath(); ctx.moveTo(base[0] - dy * w0, base[1] + dx * w0); ctx.quadraticCurveTo(base[0] + dx * len * .5, base[1] + dy * len * .5 + (R() - .5) * 5, ex, ey); ctx.quadraticCurveTo(base[0] + dx * len * .5, base[1] + dy * len * .5 + (R() - .5) * 5, base[0] + dy * w0, base[1] - dx * w0); ctx.closePath(); ctx.fill();
    drop(ex + dx * 3, ey + dy * 3, 2.2 + R() * 2.6, 2 + R() * 2.2, ang); }
  /* spray of droplets */
  const E = bez(.93); for (let k = 0; k < 40; k++) { const a = -(R() * 1.75 - .1), d = 20 + Math.pow(R(), 1.7) * 96, r = Math.max(.9, (4.6 - d / 34) * (.55 + R())); drop(E[0] + Math.cos(a) * d, E[1] + Math.sin(a) * d, r * (1 + R() * .8), r, a); }
  const S0 = bez(.06); for (let k = 0; k < 16; k++) { const a = Math.PI * (.65 + R() * .75), d = 14 + Math.pow(R(), 1.5) * 44, r = .9 + R() * 2.4; drop(S0[0] + Math.cos(a) * d, S0[1] + Math.sin(a) * d, r, r * (.7 + R() * .5), a); }
  for (let k = 0; k < 30; k++) { const i = Math.floor(R() * N), f = frame[i], s = R() > .5 ? 1 : -1, d = f.h + 5 + R() * 14, r = .7 + R() * 1.5; drop(f.p[0] + f.nx * d * s, f.p[1] + f.ny * d * s, r, r, 0); }
  ctx.restore();
}

/* ------------------------------------------------------------------ texture painting */
let SPECK = null;
function speck() { if (SPECK) return SPECK; SPECK = mk(256, 256); const g = SPECK.getContext('2d'), id = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) { const v = Math.random(); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = v * v * 5; } g.putImageData(id, 0, 0); return SPECK; }
const BUMP_UP = '#bcbcbc', BUMP_DN = '#585858';
function Painter(b, W, ew) {
  const H = Math.round(W * (b.y1 - b.y0) / (b.x1 - b.x0)), eh = Math.round(ew * H / W);
  const c = mk(W, H), e = mk(ew, eh), u = mk(W, H), cx = c.getContext('2d'), ex = e.getContext('2d'), bx = u.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, ew, eh); ex.scale(ew / W, eh / H); bx.fillStyle = '#808080'; bx.fillRect(0, 0, W, H);
  const X = x => (x - b.x0) / (b.x1 - b.x0) * W, Y = y => (b.y1 - y) / (b.y1 - b.y0) * H, S = s => s / (b.x1 - b.x0) * W;
  const trace = (g, pts) => { g.beginPath(); pts.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); };
  const P = { c, e, u, cx, ex, bx, W, H, X, Y, S,
    base(color) { cx.fillStyle = color; cx.fillRect(0, 0, W, H); cx.fillStyle = cx.createPattern(speck(), 'repeat'); cx.fillRect(0, 0, W, H); },
    /* a coloured line, optionally glowing in reflective mode (ecolor) and optionally raised/dented in the relief map (bv) */
    line(pts, w, color, ecolor, glow = 1, bv) {
      [cx, ex].forEach((g, i) => { if (i && !ecolor) return; g.save(); g.lineJoin = g.lineCap = 'round'; g.lineWidth = S(w); g.strokeStyle = i ? ecolor : color;
        if (i && glow) { g.shadowColor = ecolor; g.shadowBlur = S(w) * 2.2 * (ew / W) * glow; } else if (i === 0) { g.shadowBlur = 0; }
        trace(g, pts); g.stroke(); g.restore(); });
      if (bv) { bx.save(); bx.lineJoin = bx.lineCap = 'round'; bx.lineWidth = S(w); bx.strokeStyle = bv; trace(bx, pts); bx.stroke(); bx.restore(); } },
    smooth(pts, w, color, ecolor, glow, bv) { P.line(smoothRun(pts, 10), w, color, ecolor, glow, bv); },
    both(pts, w, color, ecolor, glow, bv) { P.smooth(pts, w, color, ecolor, glow, bv); P.smooth(mirror(pts), w, color, ecolor, glow, bv); },
    /* tone-on-tone stitching: faint thread in the colour map, tiny dents in the relief map */
    stitch(pts, o = {}) { const sp = smoothRun(pts, 10), dash = [S(o.len || .0105), S(o.gap || .0075)];
      [[cx, o.color || 'rgba(74,74,88,.85)', o.w || .0036], [bx, BUMP_DN, (o.w || .0036) * 1.3]].forEach(([g, col, w]) => { g.save(); g.lineCap = 'round'; g.lineWidth = S(w); g.strokeStyle = col; g.setLineDash(dash); trace(g, sp); g.stroke(); g.restore(); }); },
    stitchB(pts, o) { P.stitch(pts, o); P.stitch(mirror(pts), o); },
    /* a sewn seam: shallow groove with a raised lip */
    seam(pts, w = .007) { const sp = smoothRun(pts, 10); bx.save(); bx.lineCap = 'round'; bx.lineJoin = 'round'; bx.lineWidth = S(w * 1.9); bx.strokeStyle = '#6a6a6a'; trace(bx, sp); bx.stroke(); bx.lineWidth = S(w * .8); bx.strokeStyle = '#a4a4a4'; trace(bx, sp); bx.stroke(); bx.restore(); },
    seamB(pts, w) { P.seam(pts, w); P.seam(mirror(pts), w); },
    /* knitted rib: parallel raised wales inside a polygon, running along dir */
    ribs(poly, dir, step) { let mx = 0, my = 0; poly.forEach(p => { mx += p[0]; my += p[1]; }); mx /= poly.length; my /= poly.length; const nx = -dir[1], ny = dir[0], Rr = 1.5;
      [[cx, 'rgba(255,255,255,.028)', .5], [bx, '#a6a6a6', .55]].forEach(([g, col, k]) => { g.save(); g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.clip(); g.strokeStyle = col; g.lineWidth = S(step * k); g.lineCap = 'butt';
        for (let t = -Rr; t <= Rr; t += step) { g.beginPath(); g.moveTo(X(mx + nx * t - dir[0] * Rr), Y(my + ny * t - dir[1] * Rr)); g.lineTo(X(mx + nx * t + dir[0] * Rr), Y(my + ny * t + dir[1] * Rr)); g.stroke(); } g.restore(); }); },
    /* screen-printed artwork sits on top of the cloth: slightly raised, so its edge catches the light */
    logo(x, y, w, o = {}) { drawLogo(cx, X(x), Y(y), S(w), o); drawLogo(bx, X(x), Y(y), S(w), { color: '#b2b2b2', word: o.word, splash: o.splash ? 'flat' : false }); },
    tag(x, y, w) { const h = w * .56; cx.save(); rr(cx, X(x) - S(w) / 2, Y(y) - S(h) / 2, S(w), S(h), S(w) * .08); cx.fillStyle = '#060607'; cx.fill(); cx.lineWidth = S(w) * .035; cx.strokeStyle = 'rgba(255,255,255,.8)'; cx.setLineDash([S(w) * .1, S(w) * .07]);
      rr(cx, X(x) - S(w) / 2 + S(w) * .08, Y(y) - S(h) / 2 + S(w) * .08, S(w) * .84, S(h) - S(w) * .16, S(w) * .04); cx.stroke(); cx.restore(); drawLogo(cx, X(x), Y(y), S(w) * .42, {});
      bx.save(); rr(bx, X(x) - S(w) / 2, Y(y) - S(h) / 2, S(w), S(h), S(w) * .08); bx.fillStyle = '#989898'; bx.fill(); bx.restore(); },
    tex(c2, enc) { const t = new THREE.CanvasTexture(c2); if (enc) t.encoding = THREE.sRGBEncoding; t.anisotropy = MAXANI; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; } };
  return P;
}
let djImg = null, djBump = null;

/* ------------------------------------------------------------------ tileable micro-structure (sampled in the shader, so it stays crisp up close) */
const TILES = {};
function tileTex(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
function makeTile(kind) {
  const N = 128, c = mk(N, N), g = c.getContext('2d'), id = g.createImageData(N, N), R = rng(kind === 'knit' ? 5 : kind === 'rib' ? 7 : 9);
  if (kind === 'fleece') { g.fillStyle = '#808080'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let k = 0; k < 900; k++) { const x = R() * N, y = R() * N, a = R() * TAU, l = 3 + R() * 8; g.strokeStyle = R() > .5 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.22)'; g.lineWidth = .8 + R() * 1;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * .5 + R() * 2, y + oy + Math.sin(a) * l * .5 + R() * 2, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
    const d = g.getImageData(0, 0, N, N); for (let i = 0; i < N * N; i++) { const n = (R() - .5) * 34; d.data[i * 4] += n; d.data[i * 4 + 1] += n; d.data[i * 4 + 2] += n; } g.putImageData(d, 0, 0); return tileTex(c); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h;
    if (kind === 'knit') { const u = (x / N * 8) % 1, v = (y / N * 8) % 1, d = Math.min(Math.abs(u - (.5 - .5 * v)), Math.abs(u - (.5 + .5 * v)));   // stockinette: a column of Vs
      h = Math.pow(Math.max(0, 1 - d / .25), 1.15) * .82 + .12 + (R() - .5) * .14; }
    else { const r = .5 + .5 * Math.cos(x / N * TAU * 8); h = Math.pow(r, 1.3) * .8 + .1 + (R() - .5) * .1 - ((y % 16) < 2 ? .06 : 0); }
    const v8 = clamp(h, 0, 1) * 255, i = (y * N + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = v8; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); return tileTex(c);
}
const tile = k => TILES[k] || (TILES[k] = makeTile(k));
let FLAT1 = null, FLATB = null;
function flatTex(col) { const c = mk(2, 2), g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 2, 2); return new THREE.CanvasTexture(c); }
/* injects the knit/fleece micro-relief + a touch of yarn-level shading into a standard material */
function patchFabric(m, kind, rep, amt, lum) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: tile(kind) }; sh.uniforms.uRep = { value: new THREE.Vector2(rep[0], rep[1]) }; sh.uniforms.uAmt = { value: amt }; sh.uniforms.uLum = { value: lum };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;uniform vec2 uRep;uniform float uAmt;uniform float uLum;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec2 dUv=vUv*uRep;float dH=texture2D(uDetail,dUv).r;diffuseColor.rgb*=1.0-uLum+uLum*2.0*dH;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec2 dx=dFdx(dUv),dy=dFdy(dUv);float hx=texture2D(uDetail,dUv+dx).r,hy=texture2D(uDetail,dUv+dy).r;normal=perturbNormalArb(-vViewPosition,normal,vec2(hx-dH,hy-dH)*uAmt,faceDirection);}'); };
  m.customProgramCacheKey = () => 'dastaan-fabric'; return m;
}

/* ------------------------------------------------------------------ garment definitions */
const WHITE = '#dcdce2', WGLOW = '#ffffff', RED = '#d6212e', RGLOW = '#ff3347';
const DEFS = {
  tee: {
    key: 'tee', idx: '01', label: 'T-Shirt', title: 'Signature Tee', desc: 'Black heavyweight tee with the Dastaan emblem, DJ line-art and a red paint-splash back print.',
    right: [
      { tag: 'edge', pts: [[.24, .88], [.45, .85], [.72, .75], [.96, .52], [1.15, .27]] },
      { tag: 'cuff', pts: [[1.15, .27], [1.01, -.04]] },
      { tag: 'edge', pts: [[1.01, -.04], [.745, .12]] },
      { tag: 'edge', pts: [[.745, .12], [.735, -.3], [.75, -.9]] },
      { tag: 'hem', pts: [[.75, -.9], [.38, -.915], [0, -.92]] }],
    neckF: [[-.24, .88], [-.2, .79], [-.11, .735], [0, .72], [.11, .735], [.2, .79], [.24, .88]],
    neckB: [[-.24, .88], [-.13, .905], [0, .91], [.13, .905], [.24, .88]],
    Te: .075, Re: .09, Tb: .15, Rb: .5, Dn: .13, step: .013, dist: 5.3, center: [0, -.02],
    fold: { drape: .026, fan: .011, arm: [[.745, .12, 1]], sleeve: { o: [.7, .6], u: [.91, -.41], x0: .74, x1: .9, amp: .010, lam: .125, len: .35 }, hem: { y: -.55, amp: .011, lam: .27, fall: .3, floor: -2 } },
    collar: { c: .016, A: .034, B: .02, ribs: 0 } },
  hoodie: {
    key: 'hoodie', idx: '02', label: 'Zip Hoodie', title: 'Signature Zip Hoodie', desc: 'Full-zip hoodie with red hood lining, contrast piping and the same back-print story.',
    right: [
      { tag: 'edge', pts: [[.34, .80], [.58, .79], [.80, .68], [1.02, .15], [1.17, -.38], [1.25, -.70]] },
      { tag: 'cuff', pts: [[1.25, -.70], [.99, -.79]] },
      { tag: 'edge', pts: [[.99, -.79], [.89, -.28], [.78, .06]] },
      { tag: 'edge', pts: [[.78, .06], [.765, -.4], [.78, -.95]] },
      { tag: 'hem', pts: [[.78, -.95], [.4, -.965], [0, -.97]] }],
    neckF: [[-.34, .8], [-.3, .7], [-.17, .61], [0, .585], [.17, .61], [.3, .7], [.34, .8]],
    neckB: [[-.34, .8], [-.2, .855], [0, .87], [.2, .855], [.34, .8]],
    Te: .085, Re: .1, Tb: .19, Rb: .55, Dn: .13, step: .013, dist: 7.0, center: [0, .3],
    fold: { drape: .028, fan: .013, arm: [[.78, .06, 1]], sleeve: { o: [.9, .45], u: [.17, -.985], x0: .8, x1: .96, amp: .012, lam: .13, len: .5 }, hem: { y: -.62, amp: .01, lam: .3, fall: .22, floor: -.84 } },
    pocket: { h: .02, poly: [[.13, -.46], [.32, -.36], [.56, -.27], [.59, -.83], [.125, -.83]] },
    collar: { c: .008, A: .022, B: .014 },
    hood: { c: [0, .97, -.1], ax: .47, ay: .44, az: .4, lean: .22, fold: .045 } }
};

function seamLines(P, def, face) {
  if (def.key === 'tee') {
    P.smooth([[1.1, .2], [1.0, -.075]], .012, WHITE, WGLOW, 1, BUMP_UP);            // cuff piping (right)
    P.smooth([[-1.1, .2], [-1, -.075]], .012, WHITE, WGLOW, 1, BUMP_UP);
    P.smooth([[-.72, -.855], [-.38, -.87], [0, -.875], [.38, -.87], [.72, -.855]], .012, WHITE, WGLOW, 1, BUMP_UP); // hem piping
    P.stitch([[-.72, -.822], [-.38, -.837], [0, -.842], [.38, -.837], [.72, -.822]]);                 // hem topstitch
    P.stitchB([[1.065, .3], [.95, .015]]);                                                              // sleeve hem stitch
    P.seamB([[.715, .74], [.73, .45], [.742, .14]], .006); P.stitchB([[.7, .72], [.714, .45], [.726, .15]], { w: .003 });   // armhole seam
  } else {
    P.both([[.38, .79], [.6, .77], [.78, .66], [.84, .38], [.79, .06]], .011, WHITE, WGLOW, 1, BUMP_UP);   // shoulder / armhole seam
    P.smooth([[-.76, -.83], [-.4, -.842], [0, -.846], [.4, -.842], [.76, -.83]], .011, WHITE, WGLOW, 1, BUMP_UP);
    P.smooth([[-.77, -.935], [-.4, -.948], [0, -.952], [.4, -.948], [.77, -.935]], .011, WHITE, WGLOW, 1, BUMP_UP);
    [[[1.23, -.6], [.985, -.69]], [[1.235, -.655], [.985, -.745]]].forEach(l => { P.line(l, .011, WHITE, WGLOW, 1, BUMP_UP); P.line(mirror(l), .011, WHITE, WGLOW, 1, BUMP_UP); });
    P.stitchB([[.355, .765], [.58, .745], [.755, .645], [.815, .38], [.765, .08]], { w: .003 });        // armhole topstitch
    /* knitted ribbing: bottom band + both cuffs */
    P.ribs([[-.775, -.846], [.775, -.846], [.78, -.968], [-.78, -.968]], [0, 1], .019);
    const cuff = [[1.25, -.705], [.99, -.795], [.985, -.69], [1.23, -.6]]; P.ribs(cuff, [-.18, .984], .019); P.ribs(mirror(cuff), [.18, .984], .019);
  }
}

function paintFace(def, face, b) {
  const P = Painter(b, 2048, 1024), neckPts = face === 'front' ? def.neckF : def.neckB;
  P.base(def.key === 'tee' ? '#17171b' : '#141418');
  if (def.key === 'tee') {
    P.smooth(neckPts, .14, '#c11d2b'); P.smooth(neckPts, .112, '#17171b');           // thin red tape just outside the rib collar
    seamLines(P, def, face);
    if (face === 'front') {
      P.logo(.44, .5, .24, { word: true });
      const dw = P.S(1.08), dh = P.S(1.16); P.cx.drawImage(djImg, P.X(.22) - dw / 2, P.Y(-.25) - dh / 2, dw, dh); P.bx.drawImage(djBump, P.X(.22) - dw / 2, P.Y(-.25) - dh / 2, dw, dh);
      P.tag(.6, -.84, .1);
    } else {
      P.logo(0, .2, .76, { word: true, splash: true });
    }
  } else {
    P.smooth(neckPts, .05, '#3a0910');
    seamLines(P, def, face);
    if (face === 'front') {
      P.smooth([[0, .585], [0, -.83]], .04, '#0b0b0d', null, 0, '#909090');             // zip tape
      P.line([[0, .585], [0, -.83]], .014, RED, RGLOW, 1, '#a0a0a0');
      for (let y = .56; y > -.82; y -= .021) P.line([[-.0085, y], [.0085, y]], .0045, '#a6a8b2', null, 0, '#d4d4d4');   // zip teeth
      const pk = [[.56, -.27], [.32, -.36], [.13, -.46], [.125, -.83]];                  // kangaroo pocket piping
      P.smooth(pk, .012, RED, RGLOW, 1, BUMP_UP); P.smooth(mirror(pk), .012, RED, RGLOW, 1, BUMP_UP);
      P.line([[.56, -.27], [.585, -.55], [.59, -.83]], .012, RED, RGLOW, 1, BUMP_UP); P.line([[-.56, -.27], [-.585, -.55], [-.59, -.83]], .012, RED, RGLOW, 1, BUMP_UP);
      const pk2 = [[.545, -.29], [.325, -.378], [.148, -.475], [.14, -.82]]; P.stitchB(pk2, { w: .003 });
      P.logo(.45, .3, .24, { word: true });
      P.logo(1.1, -.5, .1, {});
      P.tag(-.32, -.9, .1);
    } else {
      P.logo(0, -.04, .74, { word: true, splash: true });
      P.logo(-1.1, -.52, .1, {});
    }
  }
  return P;
}

/* ------------------------------------------------------------------ build a garment */
let MAXANI = 4, ENV = null;
function fabricMat(P, kind, rep, amt, extra) {
  const m = new THREE.MeshPhysicalMaterial(Object.assign({ map: P.tex(P.c, 1), roughness: 1, metalness: 0, sheen: .5, sheenColor: new THREE.Color(0x2a2a34), sheenRoughness: .65,
    bumpMap: P.tex(P.u, 0), bumpScale: .04, emissive: 0xffffff, emissiveMap: P.tex(P.e, 1), emissiveIntensity: .12, side: THREE.DoubleSide, envMap: ENV, envMapIntensity: .16 }, extra || {}));
  m.userData.envBase = .16; return patchFabric(m, kind, rep, amt, kind === 'fleece' ? .32 : .42);
}
const GLOW = [], ENVM = [];   // materials animated by reflective mode
function glowMat(color, base) { const m = new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: 0xffffff, emissiveIntensity: .1, envMap: ENV }); m.userData.base = base || .1; GLOW.push(m); return m; }
/* ribbed collar / binding material (stripes run across the band) */
function ribMat(color, extra) {
  FLAT1 = FLAT1 || flatTex('#fff'); FLATB = FLATB || flatTex('#808080');
  const m = new THREE.MeshPhysicalMaterial(Object.assign({ color, map: FLAT1, bumpMap: FLATB, bumpScale: 0, roughness: 1, sheen: .5, sheenColor: new THREE.Color(0x2a2a34), sheenRoughness: .65, envMap: ENV, envMapIntensity: .16, side: THREE.DoubleSide }, extra || {}));
  m.userData.envBase = .16; ENVM.push(m); return patchFabric(m, 'rib', [1, 1], .0038, .5);
}
/* a flat knitted rib band that follows the neckline and sits on the fabric */
function collarBand(def, ff, fb, color) {
  const o = def.collar, f = smoothRun(def.neckF, 12), bk = smoothRun(def.neckB, 12).slice().reverse(), loop0 = f.concat(bk.slice(1, -1)), n = loop0.length, frontN = f.length, K = 14;
  let loop = loop0.map(p => p.slice());                       // soften the sharp corner at each shoulder point so the band doesn't kink
  for (let it = 0; it < 16; it++) loop = loop.map((p, i) => { const a = loop[(i + n - 1) % n], c = loop[(i + 1) % n]; return [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4]; });
  let cx = 0, cy = 0; loop.forEach(p => { cx += p[0]; cy += p[1]; }); cx /= n; cy /= n;
  const acc = [0]; let len = 0; for (let i = 1; i <= n; i++) { const a = loop[i - 1], c2 = loop[i % n]; len += Math.hypot(c2[0] - a[0], c2[1] - a[1]); acc.push(len); }
  const ribsAlong = len / .0125 / 8, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) { const ii = i % n, p = loop[ii], a = loop[(ii + n - 2) % n], c2 = loop[(ii + 2) % n]; let tx = c2[0] - a[0], ty = c2[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    let nx = ty, ny = -tx; if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; } const isF = ii < frontN;
    for (let k = 0; k <= K; k++) { const ang = k / K * TAU, off = o.c + o.A * Math.cos(ang), x = p[0] + nx * off, y = p[1] + ny * off, zl = (isF ? 1 : -1) * (isF ? ff : fb).z(x, y) * .5;
      pos.push(x, y, zl + o.B * Math.sin(ang)); uv.push(acc[i] / len * ribsAlong, k / K * 3); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + 1, c2 = a + K + 1, d = c2 + 1; idx.push(a, b, d, a, d, c2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, ribMat(color)); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

/* the hood: a real cup-shaped shell (black outside, red knit lining inside) that slumps behind the neck */
function hoodSurface(H) {
  const NT = 46, NP = 128, pos = [], uv = [], idx = [], TH = Math.PI / 2;
  const pt = (th, ph) => { const st = Math.sin(th), ct = Math.cos(th), lx = H.ax * st * Math.cos(ph), ly = H.ay * st * Math.sin(ph);
    const r = 1 + H.fold * fbm(2.2 * st * Math.cos(ph) + 3, 2.2 * st * Math.sin(ph) + 1.3, 6, 3) + .018 * ridge(Math.sin(ph * 5 + 2.5 * vnoise(th * 3, ph, 4))) * st * st;
    let x = lx * r, y = ly * r, z = -H.az * ct * r; const t = Math.max(0, y) / H.ay; z -= H.lean * t * t;
    return { p: [x + H.c[0], y + H.c[1], z + H.c[2]], u: .5 + lx / (2 * H.ax), v: .5 + ly / (2 * H.ay) }; };
  const P0 = pt(0, 0); pos.push(...P0.p); uv.push(P0.u, P0.v);
  for (let i = 1; i <= NT; i++) for (let j = 0; j <= NP; j++) { const q = pt(i / NT * TH, j / NP * TAU); pos.push(...q.p); uv.push(q.u, q.v); }
  const R = (i, j) => 1 + (i - 1) * (NP + 1) + j;
  for (let j = 0; j < NP; j++) idx.push(0, R(1, j + 1), R(1, j));
  for (let i = 1; i < NT; i++) for (let j = 0; j < NP; j++) { const a = R(i, j), b = R(i, j + 1), c = R(i + 1, j + 1), d = R(i + 1, j); idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, pt };
}

function build(def) {
  const G = new THREE.Group(), b = boundsOf(def), ff = makeField(def, 'front'), fb = makeField(def, 'back'), feats = [];
  const W = b.x1 - b.x0, Hh = b.y1 - b.y0, kind = def.key === 'tee' ? 'knit' : 'fleece', pitch = def.key === 'tee' ? .092 : .11, amt = def.key === 'tee' ? .0026 : .0032;
  ['front', 'back'].forEach(face => {
    const P = paintFace(def, face, b), geo = buildPanel(def, face, face === 'front' ? ff : fb, b), mat = fabricMat(P, kind, [W / pitch, Hh / pitch], amt); ENVM.push(mat); GLOW.push(mat); mat.userData.base = .12;
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; G.add(m); });
  const zF = (x, y) => ff.z(x, y), zB = (x, y) => fb.z(x, y);

  /* collar / neck rib */
  G.add(collarBand(def, ff, fb, def.key === 'tee' ? 0x0d0d10 : 0x120a0c));

  /* woven back tag */
  paintTag(); const tagTex = new THREE.CanvasTexture(tagCanvas); tagTex.encoding = THREE.sRGBEncoding; tagTex.anisotropy = MAXANI; def._tagTex = tagTex;
  const tw = def.key === 'tee' ? .42 : .4, th = tw * TAG_H / TAG_W, ty = def.key === 'tee' ? .62 : .5;
  const tg = new THREE.PlaneGeometry(tw, th, 28, 10), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setZ(i, zB(-tp.getX(i), ty + tp.getY(i)) + .006);   // plane is flipped below, so sample the cloth at the mirrored x
  tg.translate(0, ty, 0); tg.rotateY(Math.PI); tg.computeVertexNormals();
  const tagMat = new THREE.MeshStandardMaterial({ map: tagTex, roughness: .8, envMap: ENV, envMapIntensity: .3, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); ENVM.push(tagMat);
  const tagMesh = new THREE.Mesh(tg, tagMat); tagMesh.receiveShadow = true; G.add(tagMesh);
  const tagZ = -(zB(0, ty) + .006);

  if (def.key === 'tee') {
    feats.push({ t: 'Chest mark', d: 'The Dastaan emblem sits on the wearer\u2019s left chest, with the wordmark underneath.', at: [.44, .48, zF(.44, .48) + .02], n: 1, f: 1, view: { yaw: -.12, pitch: .03, zoom: 2.7 } });
    feats.push({ t: 'DJ line-art', d: 'Hand-drawn DJ in white line-work with red turntable detail \u2014 the music behind the story.', at: [.22, -.25, zF(.22, -.25) + .02], n: 2, f: 1, view: { yaw: .22, pitch: .04, zoom: 1.75 } });
    feats.push({ t: 'Back statement print', d: 'Oversized emblem over a red paint splash \u2014 the piece people see walking away.', at: [0, .2, -(zB(0, .2) + .02)], n: 3, f: -1, view: { yaw: Math.PI, pitch: .0, zoom: 1.5 } });
    feats.push({ t: 'Personal name tag', d: 'A woven \u201cNAME \u00b7 A DASTAAN TALE\u201d label. Type your own name on the right and watch it change.', at: [0, ty, tagZ], hs: [tw / 2 - .02, ty - th / 2 - .0, tagZ - .005], n: 4, f: -1, view: { yaw: Math.PI + .1, pitch: -.04, zoom: 3.4 } });
    feats.push({ t: 'Reflective piping', d: 'White piping on cuffs and hem lights up under flash. Reflective mode is switched on for you.', at: [1.06, .1, zF(1.06, .1) * 0], n: 5, f: 1, night: true, view: { yaw: -.5, pitch: .04, zoom: 2.1 } });
  } else {
    /* hood */
    const H = def.hood, hs = hoodSurface(H), hb = { x0: -H.ax, x1: H.ax, y0: -H.ay, y1: H.ay }, hRep = [2 * H.ax / .13, 2 * H.ay / .13];
    const rp = Painter(hb, 1024, 256); rp.base('#97101e');                                                       // red knit lining, darker deep inside
    const gr = rp.cx.createRadialGradient(rp.X(0), rp.Y(-.02), 4, rp.X(0), rp.Y(-.02), rp.S(H.ax * 1.02)); gr.addColorStop(0, 'rgba(10,0,2,.82)'); gr.addColorStop(.55, 'rgba(20,0,4,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    rp.cx.fillStyle = gr; rp.cx.fillRect(0, 0, rp.W, rp.H);
    const bp = Painter(hb, 1024, 256); bp.base('#141418'); bp.logo(0, .2, .22, {});
    const mIn = fabricMat(rp, 'knit', hRep, .0026, { side: THREE.BackSide, sheenColor: new THREE.Color(0xb04050), emissiveIntensity: 0 }); mIn.userData.noGlow = true;
    const mOut = fabricMat(bp, 'fleece', hRep, .0032, { side: THREE.FrontSide }); ENVM.push(mIn, mOut); GLOW.push(mOut); mOut.userData.base = .12;
    [mOut, mIn].forEach(mm => { const hm = new THREE.Mesh(hs.geo, mm); hm.castShadow = hm.receiveShadow = true; G.add(hm); });
    /* hood rim (thick turned edge) + piping, following the opening */
    const rimPts = [], pipePts = [], a0 = -.62; for (let k = 0; k <= 90; k++) { const ph = a0 + k / 90 * (Math.PI - 2 * a0), q = hs.pt(Math.PI / 2, ph).p, q2 = hs.pt(Math.PI / 2 - .075, ph).p; rimPts.push(new THREE.Vector3(...q)); pipePts.push(new THREE.Vector3(q2[0], q2[1], q2[2] - .006)); }
    const rimMat = ribMat(0x101013); rimMat.userData.noGlow = true;
    const rimMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts), 160, .03, 12, false), rimMat); rimMesh.castShadow = rimMesh.receiveShadow = true; G.add(rimMesh);
    const pipeMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipePts), 160, .0095, 6, false), glowMat(0xdcdce2, .1)); G.add(pipeMesh);
    /* woven label on the inside back neck */
    const lc = mk(1024, 110), lg = lc.getContext('2d'); lg.fillStyle = '#08080a'; lg.fillRect(0, 0, 1024, 110); lg.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < 110; y += 4) lg.fillRect(0, y, 1024, 1);
    lg.fillStyle = '#f2f2f5'; lg.textAlign = 'center'; lg.textBaseline = 'middle'; lg.font = `800 52px ${FONT}`; lg.fillText('DESIGN IT. OWN IT. WEAR IT.', 512, 57);
    const lt = new THREE.CanvasTexture(lc); lt.encoding = THREE.sRGBEncoding; lt.anisotropy = MAXANI;
    const lw = .4, lh = lw * 110 / 1024, ly = .79, lgeo = new THREE.PlaneGeometry(lw, lh, 20, 2), lp = lgeo.attributes.position;
    for (let i = 0; i < lp.count; i++) lp.setZ(i, -zB(lp.getX(i), ly + lp.getY(i)) + .005); lgeo.translate(0, ly, 0);
    G.add(new THREE.Mesh(lgeo, new THREE.MeshStandardMaterial({ map: lt, roughness: .8, envMap: ENV, envMapIntensity: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    /* metal: zip slider + pull tab, drawcord eyelets */
    const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: .95, roughness: .3, envMap: ENV }); ENVM.push(metal); metal.userData.envBase = .9;
    const zy = .565, zz = zF(0, zy) + .014;
    const slider = new THREE.Mesh(new THREE.BoxGeometry(.04, .05, .016), metal); slider.position.set(0, zy, zz); G.add(slider);
    const ts = new THREE.Shape(); const tW = .026, tH = .08, tr = .012; ts.moveTo(-tW / 2 + tr, 0); ts.lineTo(tW / 2 - tr, 0); ts.quadraticCurveTo(tW / 2, 0, tW / 2, -tr); ts.lineTo(tW / 2, -tH + tr); ts.quadraticCurveTo(tW / 2, -tH, tW / 2 - tr, -tH); ts.lineTo(-tW / 2 + tr, -tH); ts.quadraticCurveTo(-tW / 2, -tH, -tW / 2, -tH + tr); ts.lineTo(-tW / 2, -tr); ts.quadraticCurveTo(-tW / 2, 0, -tW / 2 + tr, 0);
    const hole = new THREE.Path(); hole.absellipse(0, -tH * .68, .0065, .016, 0, TAU, false); ts.holes.push(hole);
    const tab = new THREE.Mesh(new THREE.ExtrudeGeometry(ts, { depth: .006, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 2 }), metal), ty0 = zy - .02, slope = (zF(0, ty0 - .09) - zF(0, ty0)) / .09;
    tab.position.set(0, ty0, zF(0, ty0) + .013); tab.rotation.x = -Math.atan(slope) - .05; G.add(tab);
    const cordMat = ribMat(0x111114), tipMat = new THREE.MeshStandardMaterial({ color: 0xd6212e, roughness: .5, envMap: ENV }); ENVM.push(tipMat); cordMat.userData.noGlow = true;
    [-1, 1].forEach(s => { const ex0 = s * .205, ey0 = .572, eyelet = new THREE.Mesh(new THREE.TorusGeometry(.016, .0055, 10, 22), metal); eyelet.position.set(ex0, ey0, zF(ex0, ey0) + .01); G.add(eyelet);
      const cp = []; for (let y = ey0 - .01; y >= .06 - s * .02; y -= .035) { const k = (ey0 - y), x = s * (.205 + k * .06) + .012 * Math.sin(k * 7 + s) + s * .02 * Math.sin(k * 3.1); cp.push(new THREE.Vector3(x, y, zF(x, y) + .017)); }
      const cc = new THREE.CatmullRomCurve3(cp); const cm = new THREE.Mesh(new THREE.TubeGeometry(cc, 60, .0115, 8, false), cordMat); cm.castShadow = true; G.add(cm);
      const e = cp[cp.length - 1], tip = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .08, 12), tipMat); tip.position.set(e.x, e.y - .03, e.z); G.add(tip);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.0155, .0155, .018, 12), metal); cap.position.set(e.x, e.y + .012, e.z); G.add(cap); });
    const hlin = hs.pt(.95, Math.PI / 2).p;
    feats.push({ t: 'Chest mark & contrast pockets', d: 'Emblem on the left chest, red-piped kangaroo pockets and a red-tipped drawcord set.', at: [.45, .3, zF(.45, .3) + .02], n: 1, f: 1, view: { yaw: -.15, pitch: .03, zoom: 2.3 } });
    feats.push({ t: 'Red zip line', d: 'A full-length zip with red tape runs the whole front, with a metal pull at the collar.', at: [0, .2, zF(0, .2) + .02], n: 2, f: 1, view: { yaw: .15, pitch: .05, zoom: 1.9 } });
    feats.push({ t: 'Red hood lining', d: 'Open the hood and the inside is solid red, with a woven \u201cDESIGN IT. OWN IT. WEAR IT.\u201d label.', at: [0, hlin[1] - .06, hlin[2] + .03], n: 3, f: 1, view: { yaw: .1, pitch: -.1, zoom: 1.9 } });
    feats.push({ t: 'Back statement print', d: 'The same oversized emblem and red splash, plus a second emblem on the hood.', at: [0, -.04, -(zB(0, -.04) + .02)], n: 4, f: -1, view: { yaw: Math.PI, pitch: .02, zoom: 1.45 } });
    feats.push({ t: 'Personal name tag', d: 'The woven \u201cNAME \u00b7 A DASTAAN TALE\u201d label \u2014 type your name on the right to personalise it.', at: [0, ty, tagZ], hs: [tw / 2 - .02, ty - th / 2, tagZ - .005], n: 5, f: -1, view: { yaw: Math.PI + .1, pitch: -.05, zoom: 3.2 } });
    feats.push({ t: 'Reflective piping', d: 'Seam and cuff piping glows when light hits it. Reflective mode is switched on for you.', at: [.8, .3, 0], n: 6, f: 1, night: true, view: { yaw: .8, pitch: .06, zoom: 1.7 } });
  }
  feats.forEach(f => { if (f.t === 'Reflective piping') { const x = f.at[0], y = f.at[1]; f.at[2] = zF(x, y) + .02; } });
  G.position.y = -def.center[1];
  return { def, group: G, feats, focus: new THREE.Vector3(def.center[0], def.center[1], 0) };
}

/* ------------------------------------------------------------------ scene */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
MAXANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
(function envInit() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x0a0a10);
  const panel = (w, h, pos, col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m); };
  panel(10, 4, [0, 7, 2], 0xffffff, 7); panel(3, 7, [-7, 1, 4], 0xffffff, 3.5); panel(3, 7, [7, 1, 4], 0xdde6ff, 2.4);
  panel(4, 8, [-6, 1, -6], 0xff2a3a, 5); panel(4, 8, [6, 1, -6], 0xff4455, 3.4); panel(8, 3, [0, -4, 5], 0xffffff, 1.2); panel(8, 4, [0, 2, -8], 0xffffff, 1.6);
  const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(s, .03).texture; scene.environment = ENV; pm.dispose();
})();
const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2.5, 3, 5);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 4;
Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 14 });
const rim = new THREE.DirectionalLight(0xff2d3d, 1.5); rim.position.set(-4, 1.5, -3.5);
const rim2 = new THREE.DirectionalLight(0x9fb3ff, 1.1); rim2.position.set(4, 2, -4);
const fill = new THREE.DirectionalLight(0xffffff, .5); fill.position.set(0, -1.5, 4);
scene.add(key, rim, rim2, fill);
const rig = new THREE.Group(); scene.add(rig);

/* ------------------------------------------------------------------ state & controls */
const S = { yaw: .5, pitch: .06, zoom: 1, yawGoal: null, pitchGoal: .06, zoomGoal: 1, vYaw: 0, drag: false, spin: true, last: 0, night: 0, nightGoal: 0, cur: 'tee', active: -1, focusGoal: null };
const GS = {}; let trans = null, tour = null;
const info = $('#info');

function setFocus(v) { S.focusGoal = v; }
function overview(g) { return g.focus.clone().set(g.def.center[0], g.def.center[1], 0); }
function goTo(v, f) { S.yawGoal = v.yaw === undefined ? S.yaw : S.yaw + wrap(v.yaw - S.yaw); S.pitchGoal = v.pitch ?? 0; S.zoomGoal = v.zoom ?? 1; S.focusGoal = f ? new THREE.Vector3(...f) : overview(GS[S.cur]); S.vYaw = 0; S.last = performance.now(); }
const VIEWS = { front: { yaw: 0, pitch: .02 }, angle: { yaw: .62, pitch: .07 }, side: { yaw: Math.PI / 2, pitch: .03 }, back: { yaw: Math.PI, pitch: .02 } };
function setActive(i) { S.active = i; document.querySelectorAll('.feats button').forEach((b, k) => b.classList.toggle('on', k === i)); document.querySelectorAll('.hs').forEach((h, k) => h.classList.toggle('on', k === i)); document.querySelectorAll('.dock .vw').forEach(b => b.classList.remove('on')); }
function gotoFeature(i, fromTour) { const g = GS[S.cur], f = g.feats[i]; if (!f) return; setActive(i); S.spin = S.spin && !!fromTour; goTo(f.view, f.at); if (!fromTour) { setNight(!!f.night); syncToggles(); } }
function resetView() { setActive(-1); S.spin = true; goTo({ yaw: S.yaw + 0.0, pitch: .06, zoom: 1 }); syncToggles(); }

let pts = new Map(), pinch = 0;
const touch = () => { S.last = performance.now(); S.yawGoal = null; S.focusGoal = S.focusGoal; };
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); S.drag = true; canvas.classList.add('drag'); touch(); S.vYaw = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
canvas.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; touch();
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); S.zoomGoal = clamp(S.zoomGoal * d / pinch, .7, 3.6); pinch = d; return; }
  S.yaw += dx * .0085; S.pitchGoal = clamp(S.pitchGoal + dy * .005, -.6, .6); S.pitch = S.pitchGoal; S.vYaw = dx * .0085 * 60 * .6 + S.vYaw * .4; });
const up = e => { pts.delete(e.pointerId); if (!pts.size) { S.drag = false; canvas.classList.remove('drag'); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); S.zoomGoal = clamp(S.zoomGoal * Math.exp(-e.deltaY * .0013), .7, 3.6); touch(); }, { passive: false });
canvas.addEventListener('dblclick', () => resetView());
window.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.key;
  if (k === 'ArrowLeft') { S.yaw -= .15; touch(); } else if (k === 'ArrowRight') { S.yaw += .15; touch(); } else if (k === '+' || k === '=') S.zoomGoal = clamp(S.zoomGoal * 1.15, .7, 3.6); else if (k === '-') S.zoomGoal = clamp(S.zoomGoal / 1.15, .7, 3.6); else if (k === 'Escape') stopTour(); });

/* ------------------------------------------------------------------ UI */
const hsBox = $('#hotspots'); let hsEls = [];
function renderUI() {
  const g = GS[S.cur], d = g.def;
  info.innerHTML = `<div class="eyebrow">${d.idx} \u2014 ${d.label}</div><h1>${d.title}</h1><p class="d">${d.desc}</p><ul class="feats">${g.feats.map((f, i) => `<li><button data-i="${i}"><i>${i + 1}</i><span><strong>${f.t}</strong><small>${f.d}</small></span></button></li>`).join('')}</ul>`;
  hsBox.innerHTML = ''; hsEls = g.feats.map((f, i) => { const b = document.createElement('button'); b.className = 'hs'; b.dataset.i = i; b.innerHTML = `${i + 1}<span>${f.t}</span>`; b.setAttribute('aria-label', f.t); hsBox.appendChild(b); return b; });
  $('#bTee').setAttribute('aria-pressed', S.cur === 'tee'); $('#bHood').setAttribute('aria-pressed', S.cur === 'hoodie'); setActive(S.active);
}
info.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) { stopTour(true); gotoFeature(+b.dataset.i); } });
hsBox.addEventListener('click', e => { const b = e.target.closest('.hs'); if (b) { stopTour(true); gotoFeature(+b.dataset.i); } });
document.querySelectorAll('.dock .vw').forEach(b => b.addEventListener('click', () => { stopTour(true); const v = VIEWS[b.dataset.v]; setActive(-1); S.spin = false; goTo({ yaw: v.yaw, pitch: v.pitch, zoom: 1 }); syncToggles(); b.classList.add('on'); }));
function syncToggles() { $('#tgNight').setAttribute('aria-pressed', S.nightGoal > .5); $('#tgSpin').setAttribute('aria-pressed', S.spin); }
function setNight(on) { S.nightGoal = on ? 1 : 0; document.body.classList.toggle('night', !!on); syncToggles(); }
$('#tgNight').addEventListener('click', () => setNight(S.nightGoal < .5));
$('#tgSpin').addEventListener('click', () => { S.spin = !S.spin; if (S.spin) { S.yawGoal = null; S.last = 0; } syncToggles(); });
$('#bTee').addEventListener('click', () => { stopTour(true); switchTo('tee'); });
$('#bHood').addEventListener('click', () => { stopTour(true); switchTo('hoodie'); });
$('#nameIn').addEventListener('input', e => { tagName = e.target.value.replace(/[^\p{L}\p{N} .'-]/gu, ''); paintTag(); Object.values(GS).forEach(g => g.def._tagTex && (g.def._tagTex.needsUpdate = true)); });
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }

function ensure(key) { if (!GS[key]) { GS[key] = build(DEFS[key]); } return GS[key]; }
function switchTo(key) { return new Promise(res => { if (key === S.cur && !trans) return res(); ensure(key); trans = { phase: 'out', t: 0, key, res }; }); }

/* ------------------------------------------------------------------ guided tour */
const cap = $('#cap'); let tourTimer = 0, tourStart = 0, paused = false; const DUR = 5200;
function tourSteps() { return [['tee', 0], ['tee', 1], ['tee', 2], ['tee', 3], ['tee', 4], ['hoodie', 0], ['hoodie', 1], ['hoodie', 2], ['hoodie', 3], ['hoodie', 4], ['hoodie', 5]]; }
async function runStep(i) {
  const steps = tourSteps(); if (i < 0) i = 0; if (i >= steps.length) return stopTour();
  tour = { i }; clearTimeout(tourTimer); const [k, fi] = steps[i];
  if (k !== S.cur) await switchTo(k); if (!tour) return;
  S.spin = false; const f = GS[k].feats[fi]; gotoFeatureTour(fi); setNight(!!f.night);
  $('#capStep').textContent = `Tour \u00b7 ${i + 1} / ${steps.length} \u00b7 ${GS[k].def.label}`; $('#capTitle').textContent = f.t; $('#capText').textContent = f.d; cap.classList.add('show');
  tourStart = performance.now(); paused = false; $('#capPause').textContent = '\u275a\u275a';
}
function gotoFeatureTour(fi) { const f = GS[S.cur].feats[fi]; setActive(fi); goTo(f.view, f.at); }
function startTour() { document.querySelectorAll('.dock .vw').forEach(b => b.classList.remove('on')); runStep(0); $('#tourBtn span').textContent = 'Tour running'; }
function stopTour(quiet) { if (!tour) return; tour = null; clearTimeout(tourTimer); cap.classList.remove('show'); $('#tourBtn span').textContent = 'Guided tour'; if (!quiet) { resetView(); setNight(false); } }
$('#tourBtn').addEventListener('click', () => tour ? stopTour() : startTour());
$('#capNext').addEventListener('click', () => tour && runStep(tour.i + 1)); $('#capPrev').addEventListener('click', () => tour && runStep(tour.i - 1)); $('#capStop').addEventListener('click', () => stopTour());
$('#capPause').addEventListener('click', () => { paused = !paused; $('#capPause').textContent = paused ? '\u25b6' : '\u275a\u275a'; if (!paused) tourStart = performance.now() - (tour.prog || 0) * DUR; });

/* ------------------------------------------------------------------ render loop */
const v3 = new THREE.Vector3(), nrm = new THREE.Vector3(), cdir = new THREE.Vector3();
let lastT = performance.now(), swapScale = 1;
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now; const g = GS[S.cur]; if (!g) return;
  /* garment swap animation */
  if (trans) { trans.t += dt;
    if (trans.phase === 'out') { swapScale = 1 - sstep(0, .25, trans.t); if (trans.t >= .25) { rig.remove(GS[S.cur].group); S.cur = trans.key; rig.add(GS[S.cur].group); S.active = -1; S.yaw = -.9; S.yawGoal = .5; S.pitchGoal = .06; S.zoom = S.zoomGoal = 1; S.focusGoal = null; GS[S.cur].focus.copy(overview(GS[S.cur])); S.focusCur = GS[S.cur].focus.clone(); renderUI(); trans.phase = 'in'; trans.t = 0; } }
    else { const p = clamp(trans.t / .6, 0, 1); swapScale = easeOutBack(p); if (p >= 1) { swapScale = 1; const r = trans.res; trans = null; r(); } } }
  rig.scale.setScalar(Math.max(.001, swapScale));
  /* camera-orbit controls */
  const g2 = GS[S.cur]; if (!S.focusCur) S.focusCur = overview(g2);
  const k = 1 - Math.exp(-dt * 5), kz = 1 - Math.exp(-dt * 8);
  if (!S.drag) {
    if (S.yawGoal !== null) { S.yaw += (S.yawGoal - S.yaw) * k; if (Math.abs(S.yawGoal - S.yaw) < .002) { S.yaw = S.yawGoal; } }
    else { S.yaw += S.vYaw * dt; S.vYaw *= Math.exp(-dt * 3.2);
      if (S.spin && !tour && performance.now() - S.last > 2600 && Math.abs(S.vYaw) < .05) S.yaw += dt * .38 * sstep(0, 1.2, (performance.now() - S.last - 2600) / 1000); }
    S.pitch += (S.pitchGoal - S.pitch) * k; }
  S.zoom += (S.zoomGoal - S.zoom) * kz;
  const fg = S.focusGoal || overview(g2); S.focusCur.lerp(fg, 1 - Math.exp(-dt * 4.5));
  S.night += (S.nightGoal - S.night) * (1 - Math.exp(-dt * 4));
  const fit = Math.max(1, .95 / camera.aspect), dist = g2.def.dist * fit / S.zoom;
  camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0);
  rig.rotation.set(S.pitch, S.yaw, 0, 'YXZ'); g2.group.position.set(-S.focusCur.x, -S.focusCur.y, -S.focusCur.z);
  rig.position.y = Math.sin(now * .0009) * .02 * (S.zoom < 1.4 ? 1 : 0);
  /* reflective mode */
  const n = S.night;
  key.intensity = lerp(1.2, .2, n); fill.intensity = lerp(.5, .05, n); rim.intensity = lerp(1.5, 1.3, n); rim2.intensity = lerp(1.1, .3, n); renderer.toneMappingExposure = lerp(1.0, 1.0, n);
  ENVM.forEach(m => m.envMapIntensity = lerp(m.userData.envBase ?? .4, .08, n));
  GLOW.forEach(m => { if (m.userData.noGlow) return; m.emissiveIntensity = lerp(m.userData.base ?? .1, 1.9, n); });
  /* tour timer */
  if (tour && !paused) { tour.prog = (performance.now() - tourStart) / DUR; $('#capBar').style.width = Math.min(100, tour.prog * 100) + '%'; if (tour.prog >= 1) { paused = true; runStep(tour.i + 1); } }
  renderer.render(scene, camera);
  /* hotspots */
  rig.updateMatrixWorld(true); const w = innerWidth, h = innerHeight;
  hsEls.forEach((el, i) => { const f = g2.feats[i]; v3.set(...(f.hs || f.at)).applyMatrix4(g2.group.matrixWorld); nrm.set(0, 0, f.f).transformDirection(g2.group.matrixWorld); cdir.copy(camera.position).sub(v3).normalize();
    const vis = nrm.dot(cdir) > .28 && !trans && (!tour || i === S.active) && S.zoom < 2.9; v3.project(camera);
    el.classList.toggle('vis', vis); if (vis) el.style.transform = `translate(${(v3.x * .5 + .5) * w}px,${(-v3.y * .5 + .5) * h}px)`; });
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  try { await Promise.race([document.fonts.load('800 40px Inter'), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
  djImg = new Image(); djImg.src = ART.dj; await djImg.decode();
  djBump = mk(djImg.naturalWidth, djImg.naturalHeight); { const g = djBump.getContext('2d'); g.drawImage(djImg, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, djBump.width, djBump.height); }
  await new Promise(r => setTimeout(r, 30));
  const t = ensure('tee'); rig.add(t.group); S.cur = 'tee'; S.focusCur = overview(t); renderUI(); syncToggles();
  requestAnimationFrame(frame);
  setTimeout(() => $('#loader').classList.add('done'), 150);
  toast('Drag to spin \u00b7 scroll to zoom \u00b7 press \u201cGuided tour\u201d for a walkthrough');
  setTimeout(() => ensure('hoodie'), 900);
}
window.__dastaan = { S, GS, goTo, switchTo, setNight, gotoFeature, startTour, VIEWS, ensure };
boot().catch(e => { console.error(e); $('#loader div').textContent = 'Could not start WebGL: ' + e.message; });
})();
