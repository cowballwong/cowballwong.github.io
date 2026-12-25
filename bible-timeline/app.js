// 聖經時間軸 — local draft v2 ("glowing threads"). Plain ES module, no build step, no third-party code.
// Years in data: historical (negative = BC, no year 0). Axis math uses astronomical years (ax).

const TEXT_SOURCES = {                       // swap / add 新標點 here only if licensed
  cuv1919: { label: '和合本（1919）', path: 'data/text/cuv1919/', note: '公有領域；電子文本取自維基文庫' },
};
const TEXT = TEXT_SOURCES.cuv1919;
const GEN_YEARS = 30;
// book groups = thread bundles (warm palette, one accent each)
const GROUPS = [
  { id: 'law', name: '律法書', from: 0, to: 4, col: [255, 207, 122] },
  { id: 'hist', name: '歷史書', from: 5, to: 16, col: [242, 166, 90] },
  { id: 'wis', name: '詩歌智慧書', from: 17, to: 21, col: [236, 214, 170] },
  { id: 'proph', name: '先知書', from: 22, to: 38, col: [240, 150, 120] },
  { id: 'gosp', name: '福音書', from: 39, to: 42, col: [255, 236, 170] },
  { id: 'acts', name: '使徒行傳', from: 43, to: 43, col: [255, 184, 90] },
  { id: 'epis', name: '書信與啟示錄', from: 44, to: 65, col: [232, 176, 150] },
];

const $ = s => document.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d');
const ax = y => (y < 0 ? y + 1 : y);
const yLabel = y => (y == null || Number.isNaN(y) ? "年代不詳" : y < 0 ? `主前${-y}年` : `主後${y}年`);   // never render "null"
const axLabel = a => yLabel(a <= 0 ? a - 1 : a);
const CERT = { 1: ['c1', '有經文年數可據（亮；Jones 推算）'], 2: ['c2', '估算（淡）'], 3: ['c3', '按家譜次序排列（最淡）'], null: ['cn', '年代不詳'] };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const RM = matchMedia('(prefers-reduced-motion: reduce)'); let REDUCED = RM.matches;
RM.addEventListener?.('change', e => { REDUCED = e.matches; initParticles(); kick(); });

const S = {
  view: 'timeline', ppy: 0.1, left: -4100, tppy: 0.1, tleft: -4100, vx: 0, dragging: false,
  scrollY: { books: 0, families: 0, sync: 0 }, tScrollY: { books: 0, families: 0, sync: 0 }, syncOrder: 'start', syncYear: null, syncAuto: true,
  sel: null, person: null, focusX: null, tfocusX: null, conv: 0, tconv: 0,
  items: [], byId: new Map(), dated: [], books: [], bookIx: new Map(), bookGroup: [], eras: [],
  people: null, pById: null, famRows: null, famBase: null, famLoading: null,
  textCache: new Map(), t: 0,
};

// ---------- data
async function getJSON(p) { const r = await fetch(p); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); }

async function init() {
  const [tl, books] = await Promise.all([getJSON('data/timeline.json'), getJSON('data/books.json')]);
  S.books = books; books.forEach(b => { b.sx0 = ax(b.sp.y0); b.sx1 = ax(b.sp.y1) + 1; }); books.forEach((b, i) => { S.bookIx.set(b.osis, i); S.bookGroup[i] = GROUPS.findIndex(g => i >= g.from && i <= g.to); });
  S.nameStat = tl.meta && tl.meta.names; S.items = tl.items; S.items.forEach(it => { S.byId.set(it.id, it); it.g = S.bookGroup[S.bookIx.get(it.b)]; });
  const groups = new Map();
  for (const it of S.items) { if (it.y0 == null) continue; const a = ax(it.y0); if (!groups.has(a)) groups.set(a, []); groups.get(a).push(it); }
  for (const [a, g] of groups) {
    // within a year: one reading order (sq) made at build time: events by narrative chain, passages slotted in by chapter; no month positions
    g.sort((p, q) => (p.sq || 0) - (q.sq || 0) || (S.bookIx.get(p.b) - S.bookIx.get(q.b)) || refKey(p) - refKey(q));
    g.forEach((it, k) => {
      const f = (k + 0.5) / g.length;
      it.x = a + f; it.xe = it.y1 != null && it.y1 !== it.y0 ? ax(it.y1) + f : null;
    });
  }
  S.dated = S.items.filter(i => i.y0 != null).sort((p, q) => p.x - q.x);
  S.dated.forEach((it, i) => (it.ord = i));
  S.eras = tl.eras.map(e => ({ ...e }));
  for (const e of S.eras) {
    if (e.start_year == null) { const xs = S.dated.filter(i => i.era === e.id && i.k === 'e').map(i => i.x); e.a = Math.floor(Math.min(...xs)); e.z = Math.ceil(Math.max(...xs)); }
    else { e.a = ax(e.start_year); e.z = ax(e.end_year) + (e.end_inclusive ? 1 : 0); }
  }
  const asc = S.byId.get('e305'), je = S.eras.find(e => e.id === 'jesus'), ch = S.eras.find(e => e.id === 'church');
  if (asc && je && ch) { je.z = asc.x; ch.a = asc.x; }
  makeSprites(); initParticles();
  bindUI(); resize(); $('#legend').innerHTML = LEGEND.timeline;
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('s') && !h.get('p') && !h.get('v')) {          // open on a passage, like a page already in progress
    const it = S.byId.get('e125'); S.tppy = S.ppy = W() / (W() < 600 ? 90 : 220); setSel(it); snapCamera(it.x);
    renderCaption(true);
  } else readHash();
  loop();
}
function refKey(it) { const r = it.r[0]; const [c, v] = r[1].split(':').map(Number); return c * 1000 + v; }

async function loadPeople() {
  if (S.people) return;
  if (!S.famLoading) S.famLoading = getJSON('data/people.json').then(d => {
    S.people = d.people; S.pById = new Map(S.people.map(p => [p.id, p]));
    for (const p of S.people) p.kids = [];
    for (const p of S.people) for (const pid of [...(p.f || []), ...(p.m || [])]) { const q = S.pById.get(pid); if (q) q.kids.push(p.id); }
    buildFamRows();
  });
  return S.famLoading;
}
function buildFamRows() {
  const placed = S.people.filter(p => p.b != null);
  const isPlaced = id => { const p = S.pById.get(id); return p && p.b != null; };
  const roots = placed.filter(p => ![...(p.f || []), ...(p.m || [])].some(isPlaced)).sort((a, b) => a.b - b.b);
  const rows = [], seen = new Set();
  const visit = p => {
    if (seen.has(p.id)) return; seen.add(p.id); p.row = rows.length; rows.push(p);
    p.kids.map(id => S.pById.get(id)).filter(k => k && k.b != null).sort((a, b) => a.b - b.b).forEach(visit);
  };
  roots.forEach(visit); placed.filter(p => !seen.has(p.id)).forEach(visit);
  S.famRows = rows; S.famBase = rows.slice();
}
async function bookText(osis) {
  if (!S.textCache.has(osis)) S.textCache.set(osis, getJSON(TEXT.path + osis + '.json'));
  return S.textCache.get(osis);
}

// ---------- camera (eased, with momentum)
const W = () => cv.clientWidth, H = () => cv.clientHeight;
const X = a => (a - S.left) * S.ppy;
const A = px => S.left + px / S.ppy;
const MIN_A = -4080, MAX_A = 110;
function minPpy() { return (W() - 24) / (MAX_A - MIN_A); }
function clampT() {
  S.tppy = Math.min(Math.max(S.tppy, minPpy()), 5000);
  const span = W() / S.tppy, pad = (S.view === 'sync' ? W() / 2 : 40) / S.tppy;   // 同期: the beam (screen centre) must reach both ends
  S.tleft = Math.min(Math.max(S.tleft, MIN_A - pad), MAX_A + pad - span);
}
function snapCamera(centerA) { if (centerA != null) S.tleft = centerA - W() / 2 / S.tppy; clampT(); S.left = S.tleft; S.ppy = S.tppy; kick(); }
function fit() { S.tppy = minPpy(); S.tleft = MIN_A - 12 / S.tppy; clampT(); kick(); }
function zoomAt(px, f) { const a = S.tleft + px / S.tppy; S.tppy *= f; clampT(); S.tleft = a - px / S.tppy; clampT(); kick(); }
function centerOn(a, minP) { if (minP && S.tppy < minP) S.tppy = minP; clampT(); S.tleft = a - W() / 2 / S.tppy; clampT(); kick(); }
function stepCamera(dt) {
  let moving = false;
  if (!S.dragging && Math.abs(S.vx) > 0.02) {               // momentum after a fling (px/ms)
    S.tleft -= (S.vx * dt) / S.tppy; S.vx *= Math.pow(0.03, dt / 1000); clampT(); moving = true;
  } else S.vx = 0;
  const k = REDUCED ? 1 : 1 - Math.exp(-dt / 110);
  const lp = Math.log(S.ppy), tp = Math.log(S.tppy);
  if (Math.abs(tp - lp) > 1e-4 || Math.abs(S.tleft - S.left) * S.ppy > 0.3) {
    const cA = S.left + W() / 2 / S.ppy, tcA = S.tleft + W() / 2 / S.tppy;   // ease the centre and the scale, not the edge
    const nppy = Math.exp(lp + (tp - lp) * k), ncA = cA + (tcA - cA) * k;
    S.ppy = nppy; S.left = ncA - W() / 2 / nppy; moving = true;
  } else { S.ppy = S.tppy; S.left = S.tleft; }
  for (const v of ['books', 'families', 'sync']) {
    const d = S.tScrollY[v] - S.scrollY[v]; if (Math.abs(d) > 0.5) { S.scrollY[v] += d * k; moving = true; } else S.scrollY[v] = S.tScrollY[v];
  }
  if (S.tfocusX != null) {
    if (S.focusX == null || REDUCED) S.focusX = S.tfocusX;
    const d = S.tfocusX - S.focusX; if (Math.abs(d) * S.ppy > 0.3) { S.focusX += d * (1 - Math.exp(-dt / 140)); moving = true; } else S.focusX = S.tfocusX;
  }
  const dc = S.tconv - S.conv; if (Math.abs(dc) > 0.002) { S.conv += dc * (REDUCED ? 1 : 1 - Math.exp(-dt / 160)); moving = true; } else S.conv = S.tconv;
  return moving;
}
let lastT = 0, dirty = true, lastIdle = 0, lastInput = performance.now();
function kick() { dirty = true; }
function loop(now = performance.now()) {
  const dt = Math.min(50, now - (lastT || now)); lastT = now; S.t = now;
  const moving = stepCamera(dt) || S.dragging;
  const ambient = !REDUCED && !document.hidden && S.view !== 'undated' && (S.view === 'sync' || now - lastInput < 20000);   // 同期 keeps moving; nothing runs in a hidden tab
  if (moving || dirty || (ambient && now - lastIdle > 33)) { render(); dirty = false; lastIdle = now; }
  requestAnimationFrame(loop);
}
let lastW = 0;
const BL = document.createElement('canvas'), BL2 = document.createElement('canvas'), blx = BL.getContext('2d'), bl2x = BL2.getContext('2d');
function bloom(strength = 0.75) {      // cheap bloom: downsample the canvas twice, add it back blurred
  if (!BL.width) return;
  blx.globalCompositeOperation = 'copy'; blx.drawImage(cv, 0, 0, BL.width, BL.height);
  bl2x.globalCompositeOperation = 'copy'; bl2x.drawImage(BL, 0, 0, BL2.width, BL2.height);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = strength * 0.55; ctx.drawImage(BL, 0, 0, cv.width, cv.height);
  ctx.globalAlpha = strength * 0.8; ctx.drawImage(BL2, 0, 0, cv.width, cv.height);
  ctx.restore();
}
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(W() * dpr); cv.height = Math.round(H() * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  BL.width = Math.max(1, Math.round(cv.width / 4)); BL.height = Math.max(1, Math.round(cv.height / 4));
  BL2.width = Math.max(1, Math.round(cv.width / 12)); BL2.height = Math.max(1, Math.round(cv.height / 12));
  if (lastW && lastW !== W()) {               // panel opened/closed: keep the focus in view, ease there
    const c = S.sel && S.sel.x != null && S.view !== 'families' ? S.sel.x : S.tleft + lastW / 2 / S.tppy;
    S.tleft = c - W() / 2 / S.tppy; clampT();
  } else { clampT(); S.left = S.tleft; S.ppy = S.tppy; }
  lastW = W(); positionCaption(); kick();
}

// ---------- sprites & particles
let HALO, STAR, FLARE;
function makeSprites() {
  const mk = (r, stops) => { const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'); const gr = g.createRadialGradient(r, r, 0, r, r, r); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return c; };
  HALO = mk(32, [[0, 'rgba(255,246,220,1)'], [0.12, 'rgba(255,220,150,.85)'], [0.35, 'rgba(255,180,90,.25)'], [1, 'rgba(255,160,60,0)']]);
  FLARE = document.createElement('canvas'); FLARE.width = 520; FLARE.height = 280; { const g = FLARE.getContext('2d');
    for (const [dx, len, wd] of [[1, 260, 2], [0, 140, 2]]) { const gr = dx ? g.createLinearGradient(0, 0, 520, 0) : g.createLinearGradient(0, 0, 0, 280);
      gr.addColorStop(0, 'rgba(255,200,120,0)'); gr.addColorStop(0.5, 'rgba(255,244,220,.9)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr;
      dx ? g.fillRect(0, 139, 520, wd) : g.fillRect(259, 0, wd, 280); } }
  STAR = mk(128, [[0, 'rgba(255,255,245,1)'], [0.05, 'rgba(255,236,190,.95)'], [0.18, 'rgba(255,196,110,.45)'], [0.5, 'rgba(255,160,70,.12)'], [1, 'rgba(255,140,50,0)']]);
}
let PARTS = [];
function initParticles() {
  PARTS = Array.from({ length: REDUCED ? 0 : 46 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.3, a: Math.random() * 0.35 + 0.08, s: Math.random() * 0.6 + 0.2, ph: Math.random() * 6.28 }));
}
function drawParticles(w, h) {
  const t = S.t / 1000;
  ctx.globalCompositeOperation = 'lighter';
  for (const p of PARTS) {
    const x = ((p.x + t * 0.004 * p.s - S.left * S.ppy * 0.00002) % 1 + 1) % 1 * w;
    const y = ((p.y - t * 0.002 * p.s) % 1 + 1) % 1 * h;
    ctx.fillStyle = `rgba(255,220,160,${p.a * (0.6 + 0.4 * Math.sin(t * 0.8 + p.ph))})`;
    ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}
function glow(x, y, r, a) { if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(HALO, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
function star(x, y, scale = 1) {
  const p = REDUCED ? 1 : 1 + 0.07 * Math.sin(S.t / 420);
  const r = 70 * scale * p;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(STAR, x - r, y - r, r * 2, r * 2);
  ctx.drawImage(FLARE, x - 130 * scale * p, y - 70 * scale * p, 260 * scale * p, 140 * scale * p);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#fffdf4'; ctx.beginPath(); ctx.arc(x, y, 2.6 * scale, 0, 6.283); ctx.fill();
}

// ---------- layout
const isWide = () => W() >= 900;
let POST = null;   // drawn after the bloom pass (crisp text)
function geo() {
  const h = H();
  return { top: 14, bottom: Math.round(h * (isWide() ? 0.56 : 0.54)), ruler: h - (isWide() ? 58 : 62) };
}
function positionCaption() {
  const g = geo(), cap = $('#caption');
  cap.style.top = (g.bottom + 6) + 'px';
}

// ---------- rendering
function render() {
  S.frame = (S.frame || 0) + 1;
  const w = W(), h = H(); ctx.clearRect(0, 0, w, h);
  drawParticles(w, h);
  if (S.view === 'timeline') renderTimeline(w, h);
  else if (S.view === 'books') renderBooks(w, h);
  else if (S.view === 'families') renderFamilies(w, h);
  else if (S.view === 'sync') renderSync(w, h);
  if (POST) { POST(); POST = null; }
}
function selGroups() { const s = new Set(); if (S.sel) for (const r of S.sel.r) s.add(S.bookGroup[S.bookIx.get(r[0])]); return s; }
function laneBase(gi, g) { const n = GROUPS.length; return g.top + 22 + (g.bottom - g.top - 40) * (gi + 0.5) / n; }
function makeLaneFn(g) {
  const fy = (g.top + 22 + g.bottom - 18) / 2, sg = selGroups(), fx = S.focusX != null ? X(S.focusX) : -1e9;
  const sigma = Math.min(Math.max(W() * 0.17, 60), 230), gap = (g.bottom - g.top - 40) / GROUPS.length;
  return (gi, x, strand = -1, ns = 1) => {
    const base = laneBase(gi, g);
    const wgt = S.conv * Math.exp(-(((x - fx) / sigma) ** 2)) * (sg.has(gi) ? 1 : 0.16);
    const u = x + S.left * S.ppy * 0.35, t = S.t / 1000;
    const wave = Math.sin(u * 0.009 + gi * 1.3 + (REDUCED ? 0 : t * 0.25)) * gap * 0.12;
    let off = 0;
    if (strand >= 0) {
      const spread = gap * 0.34 * (0.7 + 0.3 * Math.sin(u * 0.004 + strand * 1.9 + gi));
      const cross = sg.has(gi) && S.conv > 0 ? (1 - S.conv) + S.conv * Math.tanh((x - fx) / (sigma * 0.55)) : 1;   // strands swap order through the star
      off = spread * ((strand / (ns - 1)) - 0.5) * 2 * (Math.abs(cross) < 0.06 ? 0.06 * Math.sign(cross || 1) : cross)
        + Math.sin(u * 0.017 + strand * 2.7 + gi * 0.7 + (REDUCED ? 0 : t * 0.4)) * gap * 0.06;
    }
    return (base + wave) * (1 - wgt) + fy * wgt + off * (1 - wgt * 0.85);
  };
}
function renderTimeline(w, h) {
  const g = geo(), lane = makeLaneFn(g);
  const visA0 = A(-20), visA1 = A(w + 20);
  // lane intensity from how many passages are in view
  const cnt = GROUPS.map(() => 0);
  for (const it of S.dated) if (it.x >= visA0 && it.x <= visA1) cnt[it.g]++;
  const sg = selGroups();
  ctx.globalCompositeOperation = 'lighter';
  const NS = 7, step = 7, fy = (g.top + 22 + g.bottom - 18) / 2;
  // the main thread: a bright braided trunk through the selected moment
  const t = S.t / 1000;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    for (let x = -12; x <= w + 12; x += step) {
      const u = x + S.left * S.ppy * 0.35;
      const y = fy + Math.sin(u * 0.006 + k * 2.1 + (REDUCED ? 0 : t * 0.3)) * 3.5 * (k + 1) * (0.4 + 0.6 * (1 - S.conv * Math.exp(-(((x - X(S.focusX ?? 0)) / 120) ** 2))));
      x === -12 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,196,110,.10)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = k === 0 ? 'rgba(255,246,225,.75)' : 'rgba(255,214,150,.45)'; ctx.lineWidth = k === 0 ? 1.3 : 0.8; ctx.stroke();
  }
  GROUPS.forEach((G, gi) => {
    const inten = 0.35 + 0.65 * Math.min(1, cnt[gi] / 12) + (sg.has(gi) ? 0.35 : 0);
    for (let s = 0; s < NS; s++) {
      const near = 0.45 + 0.55 * (((s * 37 + gi * 11) % 7) / 6);       // near / far strands
      ctx.beginPath();
      for (let x = -12; x <= w + 12; x += step) { const y = lane(gi, x, s, NS); x === -12 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.strokeStyle = rgba(G.col, 0.06 * inten * near); ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = rgba(G.col, 0.34 * inten * near); ctx.lineWidth = 0.5 + 0.7 * near; ctx.stroke();
    }
  });
  // passage lights: one per lane per 3px, brightest certainty wins
  const buck = new Map();
  for (const it of S.dated) {
    if (it.x < visA0 || it.x > visA1) continue;
    const x = X(it.x), key = it.g * 100000 + Math.round(x / 3);
    const o = buck.get(key);
    if (!o || it.c < o.c || (it.c === o.c && (it.nv || 0) > (o.nv || 0))) buck.set(key, it);
  }
  for (const it of buck.values()) {
    const x = X(it.x), y = lane(it.g, x);
    const r = it.c === 1 ? 9 + Math.min(5, Math.log10(1 + (it.nv || 1)) * 2.5) : 6;
    glow(x, y, r, it.c === 1 ? 0.95 : 0.42);
    it._sx = x; it._sy = y; it._f = S.frame;
  }
  ctx.globalCompositeOperation = 'source-over';
  bloom(1);
  if (S.sel && S.focusX != null) { const x = X(S.focusX); if (x > -80 && x < w + 80) star(x, fy, isWide() ? 1.15 : 0.9); }
  // lane labels at the left: lane colour lifted toward cream, on a soft dark halo
  ctx.font = `500 ${isWide() ? 15 : 13}px ${getVar('--serif')}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  GROUPS.forEach((G, gi) => {
    const y = laneBase(gi, g) - 12, c = G.col.map(v => Math.round(v * 0.7 + 255 * 0.3));
    ctx.fillStyle = 'rgba(5,6,8,.55)'; ctx.fillRect(10, y - 9, ctx.measureText(G.name).width + 8, 18);
    ctx.fillStyle = rgba(c, cnt[gi] ? 0.95 : 0.5); ctx.fillText(G.name, 14, y);
  });
  drawRuler(g.ruler, w);
}
function drawRuler(y, w) {
  ctx.fillStyle = 'rgba(255,236,200,.22)'; ctx.fillRect(12, y, w - 24, 1);
  const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]; const st = steps.find(s => s * S.ppy >= 90) || 1000;
  const a0 = A(0), a1 = A(w);
  const h0 = Math.floor((a0 <= 0 ? a0 - 1 : a0) / st) * st, h1 = (a1 <= 0 ? a1 - 1 : a1) + st;
  ctx.font = `13px ${getVar('--sans')}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const minor = st / 5;
  for (let hy = Math.floor(h0 / minor) * minor; hy <= h1; hy += minor) {
    if (hy === 0) continue; const x = X(ax(hy)); if (x < 12 || x > w - 12) continue;
    const major = Math.round(hy / st) * st === hy;
    ctx.fillStyle = major ? 'rgba(255,236,200,.55)' : 'rgba(255,236,200,.22)'; ctx.fillRect(Math.round(x), y - (major ? 6 : 3), 1, major ? 12 : 6);
    if (major && x > 28 && x < w - 28) { ctx.fillStyle = 'rgba(242,234,216,.72)'; ctx.fillText(hy < 0 ? `前${-hy}` : `後${hy}`, x, y + 10); }
  }
  // the silent centuries between the Testaments: a marked stretch with a label, no lights
  const gap = S.eras.find(e => e.id === 'intertestament');
  if (gap) {
    const gx0 = Math.max(12, X(gap.a)), gx1 = Math.min(w - 12, X(gap.z));
    if (gx1 - gx0 > 140) {
      ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(255,236,200,.35)';
      ctx.beginPath(); ctx.moveTo(gx0, y - 16); ctx.lineTo(gx1, y - 16); ctx.stroke(); ctx.restore();
      ctx.fillStyle = 'rgba(242,234,216,.6)'; ctx.textBaseline = 'bottom';
      ctx.fillText('兩約之間　·　約四百年，聖經沒有記載', (gx0 + gx1) / 2, y - 20); ctx.textBaseline = 'top';
    }
  }
  // dots on the ruler
  ctx.globalCompositeOperation = 'lighter';
  const seen = new Set();
  for (const it of S.dated) {
    const x = X(it.x); if (x < 12 || x > w - 12) continue; const k = Math.round(x / 2); if (seen.has(k)) continue; seen.add(k);
    glow(x, y, it.c === 1 ? 5 : 3.5, it.c === 1 ? 0.8 : 0.35);
  }
  if (S.view === 'sync') { glow(W() / 2, y, 22, 0.85); }                  // 同期: the ruler marks the beam, not the last selection
  else if (S.sel && S.focusX != null) {
    const x = X(S.focusX);
    glow(x, y, 26, 0.9);
    const g = ctx.createLinearGradient(0, y - 26, 0, y + 26); g.addColorStop(0, 'rgba(255,220,160,0)'); g.addColorStop(.5, 'rgba(255,240,210,.9)'); g.addColorStop(1, 'rgba(255,220,160,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 0.75, y - 26, 1.5, 52);
  }
  ctx.globalCompositeOperation = 'source-over';
}
const varCache = {};
function getVar(n) { return varCache[n] || (varCache[n] = getComputedStyle(document.documentElement).getPropertyValue(n).trim()); }

const BOOK_RH = 30, BOOK_TOP = 16;
function renderBooks(w, h) {
  const top = BOOK_TOP, base = geo().bottom - 4, gutter = isWide() ? 96 : 70, sy = S.scrollY.books, tt = S.t / 1000;
  const wy = (x, i) => Math.sin((x + S.left * S.ppy * 0.35) * 0.012 + i * 0.9 + (REDUCED ? 0 : tt * 0.3)) * 2.2;
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, base - top); ctx.clip();
  const ext = new Map();
  for (const it of S.dated) { const e = ext.get(it.b) || [1e9, -1e9]; e[0] = Math.min(e[0], it.x); e[1] = Math.max(e[1], it.xe ?? it.x); ext.set(it.b, e); }
  ctx.globalCompositeOperation = 'lighter';
  S.books.forEach((b, i) => {
    const y = top + i * BOOK_RH - sy + BOOK_RH / 2; if (y < top - 20 || y > base + 20) return;
    const col = GROUPS[S.bookGroup[i]].col, e = ext.get(b.osis);
    if (e) {
      const x0 = Math.max(gutter, X(e[0]) - 30), x1 = Math.min(w, X(e[1]) + 30);
      if (x1 > x0) {
        const gr = ctx.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.1, rgba(col, 0.35)); gr.addColorStop(0.9, rgba(col, 0.35)); gr.addColorStop(1, rgba(col, 0));
        ctx.strokeStyle = gr; ctx.beginPath();
        for (let x = x0; x <= x1; x += 8) { const yy = y + wy(x, i); x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
        ctx.lineWidth = 4; ctx.globalAlpha = 0.3; ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.stroke();
      }
    }
  });
  const seen = new Set();
  for (const it of S.dated) {
    const i = S.bookIx.get(it.b), y = top + i * BOOK_RH - sy + BOOK_RH / 2; if (y < top - 10 || y > base + 10) continue;
    const x = X(it.x); if (x < gutter || x > w + 4) continue;
    const k = i * 100000 + Math.round(x / 3); if (seen.has(k) && it !== S.sel) continue; seen.add(k);
    const yy = y + wy(x, i); glow(x, yy, it.c === 1 ? 8 : 5.5, it.c === 1 ? 0.9 : 0.4); it._sx = x; it._sy = yy; it._f = S.frame;
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore(); bloom(0.9); ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, base - top); ctx.clip();
  if (S.sel && S.sel.x != null) { const i = S.bookIx.get(S.sel.b), y = top + i * BOOK_RH - sy + BOOK_RH / 2, x = X(S.sel.x); if (x > gutter && y > top && y < base) star(x, y + wy(x, i), 0.45); }
  const gr = ctx.createLinearGradient(0, 0, gutter + 30, 0); gr.addColorStop(0, 'rgba(5,6,8,.5)'); gr.addColorStop(0.6, 'rgba(5,6,8,.25)'); gr.addColorStop(1, 'rgba(5,6,8,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, top, gutter + 30, base - top);
  ctx.font = `500 ${isWide() ? 15 : 13.5}px ${getVar('--serif')}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  S.books.forEach((b, i) => {
    const y = top + i * BOOK_RH - sy + BOOK_RH / 2; if (y < top || y > base) return;
    const col = GROUPS[S.bookGroup[i]].col.map(v => Math.round(v * 0.75 + 64)); ctx.fillStyle = S.sel && S.sel.b === b.osis ? '#fff6e0' : rgba(col, ext.has(b.osis) ? 0.9 : 0.35);
    ctx.fillText(isWide() ? b.name_zh : b.abbr_zh, 14, y);
  });
  ctx.restore();
  drawRuler(geo().ruler, w);
}

// ---------- 同期：ONE thread for the whole Bible. Zoom in and it frays into one strand per book running at that time
//            (semantic zoom); zoom out and the strands rejoin. The beam in the middle is the year asked about.
const SYNC_TOP = 14;
const syncBraidH = () => 0;
const syncRH = () => 0;
function syncRows() {                                                        // strand order when split (top to bottom)
  const ix = S.books.map((b, i) => i);
  return S.syncOrder === 'canon' ? ix : ix.sort((p, q) => S.books[p].sx0 - S.books[q].sx0 || S.books[p].sx1 - S.books[q].sx1 || p - q);
}
const syncCursor = () => S.left + W() / 2 / S.ppy;                         // axis value under the beam
const syncYearOf = a => { const f = Math.floor(a); return f <= 0 ? f - 1 : f; };
function syncActive(a) { return S.books.filter(b => b.sx0 <= a && a < b.sx1); }
const syncSplit = () => { const t = (Math.log(S.ppy) - Math.log(0.3)) / (Math.log(3.2) - Math.log(0.3)); const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
function renderSync(w, h) {
  const top = SYNC_TOP + 30, base = geo().bottom - 8, yc = (top + base) / 2, cx = W() / 2, cA = syncCursor();
  const tt = REDUCED ? 0 : S.t / 1000, sp = syncSplit(), step = isWide() ? 4 : 3, ns = Math.ceil(w / step) + 1;
  const rows = S.syncRows || (S.syncRows = syncRows()), rank = new Map(rows.map((bi, r) => [S.books[bi], r]));
  const act = []; let maxN = 1;
  for (let i = 0; i < ns; i++) { const a = A(i * step); const L = S.books.filter(b => b.sx0 <= a && a < b.sx1).sort((p, q) => rank.get(p) - rank.get(q)); act.push(L); if (L.length > maxN) maxN = L.length; }
  const cpre = [0]; act.forEach(L => cpre.push(cpre[cpre.length - 1] + L.length));
  const nAt = i => { const lo = Math.max(0, i - 14), hi = Math.min(ns - 1, i + 14); return (cpre[hi + 1] - cpre[lo]) / (hi - lo + 1); };
  const gap = Math.min(isWide() ? 26 : 22, (base - top - 16) / Math.max(1, maxN - 1));
  const unit = gap * sp;                                                     // lane spacing when split
  // twist: tight rope zoomed out, loosening to a soft wave when split; calm at the beam so the strands there never touch
  const lam = 30 + 230 * sp, kf = 6.2832 / lam, drift = tt * 0.12, world = S.left * S.ppy;
  const resid = Math.min(unit * 0.22, 6);
  const SM = isWide() ? 12 : 14, RAMP = isWide() ? 34 : 40, strands = [];
  const ease = t => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
  const box = (arr, r) => { const pre = [0]; arr.forEach(v => pre.push(pre[pre.length - 1] + v)); return arr.map((_, j) => { const a = Math.max(0, j - r), z = Math.min(arr.length - 1, j + r); return (pre[z + 1] - pre[a]) / (z - a + 1); }); };
  for (const b of S.books) {
    const e0 = X(b.sx0) / step, e1 = X(b.sx1) / step;
    let k0 = Math.max(0, Math.ceil(e0)), k1 = Math.min(ns - 1, Math.floor(e1));
    if (k1 < k0) { const m = Math.round((e0 + e1) / 2); if (m < 0 || m >= ns) continue; k0 = k1 = m; }
    const r = rank.get(b), ph = r * 2.39996, raw = [], env = [], exact = [];
    for (let i = k0; i <= k1; i++) {
      const L = act[i], k = L.indexOf(b), n = L.length, slot = k < 0 ? 0 : k - (n - 1) / 2;
      const rp = Math.max(3, Math.min(RAMP, (e1 - e0) * 0.3));                // a short book peels out over a shorter stretch
      const atBeam = sp * Math.exp(-(((i * step - cx) / 60) ** 2));            // at the beam a split strand always keeps its own lane
      const e = Math.max(atBeam, ease(Math.min((i - e0) / rp, (e1 - i) / rp) * 1.4 + 0.08));   // peel out of the rope / wind back in
      raw.push(slot * e); env.push(e); exact.push(slot);
    }
    const lane = box(box(raw, SM), SM), envs = box(env, SM), ys = [], zs = [];
    // living motion: each strand's phase, swing and wavelength drift on slow layered sines (periods about 8-19 s); static when motion is reduced
    const T = 6.2832, wph = ph + 1.3 * Math.sin(tt * T / 13 + r * 1.7) + 0.7 * Math.sin(tt * T / 8.3 + r * 0.9) + drift;
    const wam = 1 + 0.35 * Math.sin(tt * T / 17 + r * 2.3) + 0.2 * Math.sin(tt * T / 9.7 + r * 1.1);
    const wkf = kf * (1 + 0.14 * Math.sin(tt * T / 19 + r * 0.7));
    const bj = Math.round(cx / step) - k0, bSlot = bj >= 0 && bj < exact.length ? exact[bj] : null;
    for (let j = 0; j < lane.length; j++) {
      const i = k0 + j, x = i * step, th = (x + world) * wkf + wph;
      if (bSlot != null) { const pin = sp * Math.exp(-(((x - cx) / 50) ** 2)); lane[j] += (bSlot - lane[j]) * pin; }   // at the beam a split strand sits exactly on the lane it holds there
      const calm = 1 - 0.85 * sp * Math.exp(-(((x - cx) / 70) ** 2));
      const tight = (0.5 + Math.max(0, nAt(i) - 1) * 0.95) * envs[j];          // a lone strand is a quiet thread; more books = a fatter rope
      const amp = (tight * (1 - sp) + resid * sp) * calm * wam;
      ys.push(yc + lane[j] * unit + amp * Math.sin(th)); zs.push(Math.cos(th));
    }
    strands.push({ b, k0, ys, zs, r, lit: b.sx0 <= cA && cA < b.sx1 });
  }
  // body of the rope: thick and bright where many books run, fading as it frays
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < ns; i++) {
    if (!act[i].length) continue; const n = Math.max(1, nAt(i)), th = (2.5 + n * 1.6) * (1 - 0.75 * sp) + 1;
    const g = ctx.createLinearGradient(0, yc - th * 3, 0, yc + th * 3); g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(0.5, `rgba(255,214,150,${Math.min(0.5, 0.1 + n * 0.045) * (1 - 0.65 * sp)})`); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.fillRect(i * step, yc - th * 3, step, th * 6);
  }
  ctx.restore();
  // strands in two layers: the far half of each turn first (dim), then the near half on top (bright, with a dark cut under it)
  const colOf = st => GROUPS[S.bookGroup[S.bookIx.get(st.b.osis)]].col;
  const path = (st, front) => {
    ctx.beginPath(); let pen = false;
    if (st.ys.length === 1) { if ((st.zs[0] >= 0) === front) { const x = st.k0 * step; ctx.moveTo(x - 3, st.ys[0]); ctx.lineTo(x + 3, st.ys[0]); } return; }
    for (let j = 0; j < st.ys.length; j++) {
      const f = st.zs[j] >= -0.05 && (j === 0 || st.zs[j - 1] >= -0.05) || sp > 0.85;   // when split every strand is "near"
      const on = front ? f : !f, x = (st.k0 + j) * step;
      if (on) { if (!pen) { ctx.moveTo(j ? x - step : x, st.ys[Math.max(0, j - 1)]); pen = true; } ctx.lineTo(x, st.ys[j]); } else pen = false;
    }
  };
  ctx.save(); ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const st of strands) {                                                // far layer
    const c = colOf(st), a = (st.lit ? 0.55 : st.b.sp.c !== 1 ? 0.25 : 0.4) * (1 - sp * 0.3);
    path(st, false); ctx.strokeStyle = rgba(c.map(v => Math.round(v * 0.7)), a); ctx.lineWidth = 1; ctx.stroke();
  }
  for (const st of strands) {                                                // near layer
    const c = colOf(st), a = st.lit ? 1 : st.b.sp.c !== 1 ? 0.55 : 0.85;
    path(st, true);
    if (sp < 0.85) { ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = 'rgba(4,5,7,0.55)'; ctx.lineWidth = 3.2; ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; }
    ctx.strokeStyle = rgba(c, a * 0.25); ctx.lineWidth = (st.lit ? 5 : 3.6) * (0.55 + sp * 0.45); ctx.stroke();
    ctx.strokeStyle = rgba(c, a); ctx.lineWidth = st.lit ? 1.6 : 1.15; ctx.stroke();
  }
  // shimmer: a few lights travelling slowly along each strand
  S._beamStrands = 0; S._beamYs = []; const beamI = Math.round(cx / step);
  for (const st of strands) {
    const n = st.ys.length, c = st.b.sp.c !== 1 ? 0.35 : 0.6;
    if (n > 6) for (let q = 0; q < Math.max(1, Math.floor(n * step / 260)); q++) {
      const j = Math.floor(((q * 260 / step + st.r * 37 + tt * 18) % n + n) % n);
      if (st.zs[j] >= 0 || sp > 0.85) glow((st.k0 + j) * step, st.ys[j], 4.5, c * (st.lit ? 1.3 : 1));
    } else glow(st.k0 * step, st.ys[0], 5, c);
    const j = beamI - st.k0; st.yb = j >= 0 && j < n ? st.ys[j] : null;
    if (st.lit) { S._beamStrands++; if (st.yb != null) { S._beamYs.push(st.yb); if (sp > 0.25) glow(cx, st.yb, 8, 0.8 * sp); } }
  }
  ctx.restore();
  S._strands = strands; S._split = sp; S._step = step;
  bloom(0.9);
  // the beam
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0); g.addColorStop(0, 'rgba(255,220,160,0)'); g.addColorStop(0.5, 'rgba(255,236,200,0.14)'); g.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - 14, top - 20, 28, base - top + 28);
  const g2 = ctx.createLinearGradient(0, top - 20, 0, base + 8); g2.addColorStop(0, 'rgba(255,246,222,0)'); g2.addColorStop(0.5, 'rgba(255,246,222,0.85)'); g2.addColorStop(1, 'rgba(255,246,222,0)');
  ctx.fillStyle = g2; ctx.fillRect(cx - 0.75, top - 20, 1.5, base - top + 28);
  ctx.restore();
  if (sp < 0.35) star(cx, yc, 0.55 * (1 - sp));
  // book names on calm stretches of their strands, once there is room
  if (sp > 0.55 && unit >= 12) {
    ctx.save(); ctx.font = `500 ${isWide() ? 13 : 11.5}px ${getVar('--serif')}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.globalAlpha = Math.min(1, (sp - 0.55) / 0.25);
    const placed = [];
    for (const st of [...strands].sort((p, q) => q.lit - p.lit)) {
      const name = isWide() || unit >= 16 ? st.b.name_zh : st.b.abbr_zh, tw = ctx.measureText(name).width;
      const free = (x, y) => !placed.some(q => Math.abs(q.y - y) < 12 && x < q.x + q.w + 4 && q.x < x + tw + 4);
      let x = null, y;
      if (st.yb != null) { x = cx + 8; y = st.yb; if (!free(x, y)) x = null; }
      if (x == null) {
        const n = st.ys.length, xs = st.k0 * step;
        for (let px = Math.max(4, xs + 10); px <= Math.min(w - tw - 6, xs + (n - 1) * step - tw); px += 24) {
          const j = Math.round(px / step) - st.k0, j2 = Math.min(n - 1, j + Math.round(tw / step));
          if (j < 0 || j2 >= n || Math.abs(st.ys[j2] - st.ys[j]) > 5) continue;   // calm stretch only
          const py = Math.min(st.ys[j], st.ys[j2]) - 9;
          if (free(px, py)) { x = px; y = py; break; }
        }
        if (x == null) continue;
      }
      placed.push({ x, y, w: tw });
      ctx.fillStyle = 'rgba(5,6,8,.55)'; ctx.fillRect(x - 3, y - 7, tw + 6, 14);
      const col = colOf(st).map(v => Math.round(v * 0.6 + 100));
      ctx.fillStyle = st.lit ? '#fff3d6' : rgba(col, st.b.sp.c === 1 ? 0.95 : 0.75); ctx.fillText(name, x, y);
    }
    ctx.restore();
  }
  const yr = syncYearOf(cA);
  if (yr !== S.syncYear || (sp < 0.3) !== S.syncJoined) { S.syncYear = yr; S.syncJoined = sp < 0.3; renderCaption(false); }
  drawRuler(geo().ruler, w);
}
function syncHit(px, py) {
  if (py > geo().bottom - 4) return null;
  if (S._split > 0.3 && S._strands) {                                        // the strand drawn under the finger
    const j = Math.round(px / S._step); let best = null, bd = 12;
    for (const st of S._strands) { const k = j - st.k0; if (k < 0 || k >= st.ys.length) continue; const d = Math.abs(st.ys[k] - py); if (d < bd) { bd = d; best = st.b; } }
    if (best) return { book: best };
  }
  return { year: A(px) };
}
function jumpBook(b) {                                                       // open that book's events in 按書卷, at the year under the beam
  const cA = syncCursor();
  const own = S.dated.filter(it => it.b === b.osis);
  const it = own.length ? own.reduce((p, q) => (Math.abs(q.x - cA) < Math.abs(p.x - cA) ? q : p)) : S.byId.get(b.sp.s);
  setView('books'); if (it) selectItem(it, { center: true });
}
function syncStep(d) {                                                       // to the previous / next year where a book starts or ends
  const cA = syncCursor(), pts = [...new Set(S.books.flatMap(b => [b.sx0, b.sx1]))].sort((p, q) => p - q);
  const nx = d > 0 ? pts.find(p => p > cA + 0.6) : [...pts].reverse().find(p => p < cA - 0.4);
  if (nx != null) { if (S.tppy < W() / 600) S.tppy = W() / 600; centerOn(nx + 0.5); }
}
function syncModal() {
  const cA = syncCursor(), on = new Set(syncActive(cA)), yr = syncYearOf(cA);
  const row = b => `<tr${on.has(b) ? ' class="on"' : ''}><td>${esc(b.name_zh)}</td><td>${esc(b.sp.k)}</td><td>${esc(yLabel(b.sp.y0))}${b.sp.y1 !== b.sp.y0 ? ' 至 ' + esc(yLabel(b.sp.y1).replace('主', '')) : ''}</td><td>${b.sp.c === 1 ? '亮' : '淡'}</td><td>${esc(b.sp.bs)}</td></tr>`;
  const list = [...S.books].sort((p, q) => (on.has(q) - on.has(p)) || p.sx0 - q.sx0);
  modal(`<h3>同一時間，有哪幾卷書？</h3><p>${esc(yLabel(yr))}：同時有 ${on.size} 卷書（標亮的幾行）。每卷書的年間都取自本站的事件或經段年份：敘事書是書中記載的年間，先知書是說預言的年間，書信是寫作年份；詩歌智慧書大多沒有年份根據，只供參考。年份依傳統年表（Jones／Atwood，部分依 Ussher），可差數年。</p>
  <div class="sync-tab"><table><thead><tr><th>書卷</th><th>類別</th><th>年間</th><th>確定程度</th><th>依據</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>`);
}

const FAM_RH = 28, FAM_TOP = 26;
function famColor(p) {
  const f = S.person; if (!f) return null;
  if (p === f) return [255, 246, 222];
  const par = new Set([...(f.f || []), ...(f.m || [])]);
  if ((f.m || []).includes(p.id) || (f.sp || []).includes(p.id)) return [246, 170, 128];
  if ((f.f || []).includes(p.id)) return [255, 200, 110];
  if (f.kids.includes(p.id)) return [255, 226, 160];
  if ([...(p.f || []), ...(p.m || [])].some(x => par.has(x))) return [232, 196, 150];
  return null;
}
function renderFamilies(w, h) {
  const top = FAM_TOP, base = geo().bottom - 4;
  if (!S.famRows) { ctx.fillStyle = '#a59d8c'; ctx.textAlign = 'center'; ctx.font = `14px ${getVar('--sans')}`; ctx.fillText('載入家譜…', w / 2, h / 3); drawRuler(geo().ruler, w); return; }
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, base - top); ctx.clip();
  const sy = S.scrollY.families, rows = S.famRows;
  const r0 = Math.max(0, Math.floor((sy - 60) / FAM_RH)), r1 = Math.min(rows.length - 1, Math.ceil((sy + base) / FAM_RH));
  const rowY = p => top + p.row * FAM_RH - sy + FAM_RH / 2;
  const GOLD = [255, 207, 122];
  ctx.globalCompositeOperation = 'lighter';
  // branches: from the parent's thread, a smooth step down into the child's thread
  for (let r = r0; r <= r1; r++) {
    const p = rows[r];
    for (const pid of [...(p.f || []), ...(p.m || [])]) {
      const q = S.pById.get(pid); if (!q || q.row == null) continue;
      const xc = X(ax(p.b)); if (xc < -40 || xc > w + 40) continue;
      const yP = rowY(q), yC = rowY(p), inferred = p.c === 3 || q.c === 3;
      const col = (S.person && (S.person === p || S.person === q)) ? [255, 236, 190] : GOLD;
      const bend = Math.min(70, Math.max(34, S.ppy * 12));
      ctx.beginPath(); ctx.moveTo(xc - bend, yP); ctx.bezierCurveTo(xc - bend * 0.25, yP, xc - bend * 0.75, yC, xc, yC);
      ctx.setLineDash(inferred ? [2, 4] : []);
      ctx.strokeStyle = rgba(col, inferred ? 0.05 : 0.1); ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = rgba(col, inferred ? 0.28 : 0.6); ctx.lineWidth = 1; ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (let r = r0; r <= r1; r++) {
    const p = rows[r], y = rowY(p), x0 = X(ax(p.b));
    const hasD = p.d != null, x1 = X(hasD ? ax(p.d) : ax(p.b) + 70);
    if (x1 < 0 || x0 > w + 10) continue;
    const col = famColor(p) || GOLD, a = p.c === 1 ? 1 : 0.38;
    const gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, rgba(col, 0.95 * a)); gr.addColorStop(hasD ? 0.85 : 0.35, rgba(col, 0.55 * a)); gr.addColorStop(1, rgba(col, hasD ? 0.35 * a : 0));
    if (p.c === 3) ctx.setLineDash([5, 4]);
    ctx.strokeStyle = gr; ctx.globalAlpha = 0.25; ctx.lineWidth = p === S.person ? 7 : 4; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(Math.max(x1, x0 + 2), y); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = p === S.person ? 1.8 : 1; ctx.stroke(); ctx.setLineDash([]);
    glow(x0, y, p === S.person ? 12 : 6, a);
  }
  ctx.globalCompositeOperation = 'source-over';
  // names: serif, just after the birth point, above the thread
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (let r = r0; r <= r1; r++) {
    const p = rows[r], y = rowY(p), x0 = X(ax(p.b)), x1 = X(p.d != null ? ax(p.d) : ax(p.b) + 70);
    if (x1 < 0 || x0 > w + 10) continue;
    const big = p === S.person, col = famColor(p);
    ctx.font = `500 ${big ? 17 : 13}px ${getVar('--serif')}`;
    const nm = (p.zh || p.en) + (p.chk ? '*' : '');
    let lx = x0 + 7; if (lx < 6) lx = 6;
    ctx.fillStyle = col ? rgba(col, 1) : (p.c === 1 ? 'rgba(255,226,170,.95)' : 'rgba(242,226,196,.6)');
    if (big) { ctx.shadowColor = 'rgba(255,200,120,.7)'; ctx.shadowBlur = 12; }
    ctx.fillText(nm, lx, y - 5); ctx.shadowBlur = 0;
  }
  ctx.restore(); bloom(0.85);
  if (S.person && S.person.row != null) { const x = X(ax(S.person.b)), y = rowY(S.person); if (x > -60 && x < w + 60 && y > top && y < base) star(x, y, 0.42); }
  // ruler with the focused life marked
  drawRuler(geo().ruler, w);
  if (S.person && S.person.b != null) {
    const y = geo().ruler, x0 = X(ax(S.person.b)), x1 = X(S.person.d != null ? ax(S.person.d) : ax(S.person.b));
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,220,150,.85)'; ctx.fillRect(Math.min(x0, x1), y - 1, Math.max(2, Math.abs(x1 - x0)), 3); glow(x0, y, 10, 0.9); ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------- hit testing
function hit(px, py) {
  if (S.view === 'timeline') {
    const g = geo();
    if (py > g.bottom + 10 && Math.abs(py - g.ruler) > 24) return null;
    const onRuler = Math.abs(py - g.ruler) <= 24;
    let best = null, bd = 22, cand = [];
    for (const it of S.dated) {
      if (it._f !== S.frame) continue; const x = X(it.x);
      const d = onRuler ? Math.abs(x - px) : Math.hypot(x - px, (it._sy ?? 0) - py);
      if (d < 22) cand.push(it);
      if (d < bd) { bd = d; best = it; }
    }
    return best && { item: best, cand };
  }
  if (S.view === 'sync') return syncHit(px, py);
  if (S.view === 'books') {
    if (py > geo().bottom - 4) return null;
    const i = Math.floor((py - BOOK_TOP + S.scrollY.books) / BOOK_RH); const b = S.books[i]; if (!b) return null;
    let best = null, bd = 16; const cand = [];
    for (const it of S.dated) { if (it.b !== b.osis) continue; const d = Math.abs(X(it.x) - px); if (d < 16) cand.push(it); if (d < bd) { bd = d; best = it; } }
    return best && { item: best, cand };
  }
  if (S.view === 'families' && S.famRows) {
    if (py > geo().bottom - 4) return null;
    const r = Math.floor((py - FAM_TOP + S.scrollY.families) / FAM_RH); const p = S.famRows[r]; if (!p) return null;
    const x0 = X(ax(p.b)), x1 = X(p.d != null ? ax(p.d) : ax(p.b) + 70);
    if (px >= x0 - 14 && px <= Math.max(x1, x0 + 90) + 10) return { person: p };
  }
  return null;
}

// ---------- selection, caption
function setSel(it) {
  S.sel = it; S.person = null;
  if (it && it.x != null) { S.tfocusX = it.x; if (S.focusX == null) S.focusX = it.x; S.conv = Math.min(S.conv, 0.35); S.tconv = 1; }
  kick();
}
function renderCaption(swap) {
  const cap = $('#caption'), it = S.sel, show = S.view !== 'undated';
  cap.hidden = !show; cap.classList.toggle('compact', S.view === 'books');
  if (!show) return;
  if (S.view === 'sync') {
    const cA = syncCursor(), on = syncActive(cA), yr = syncYearOf(cA), ref = on.filter(b => b.sp.k === '詩歌');
    $('#cap-era').innerHTML = `<b>${esc(yLabel(yr))}</b>　同一時間，有哪幾卷書？　<button id="sync-order" class="linkish">${S.syncOrder === 'start' ? '改按聖經次序' : '改按開始年份'}</button>`;
    $('#cap-title').innerHTML = on.length ? `同時有 ${on.length} 卷書` : '這一年沒有書卷';
    $('#cap-sub').textContent = ref.length ? `其中 ${ref.map(b => b.name_zh).join('、')}的年份只供參考` : '';
    $('#cap-refs').innerHTML = on.map(b => { const c = GROUPS[S.bookGroup[S.bookIx.get(b.osis)]].col; return `<button data-osis="${b.osis}" style="--c:${rgba(c, 1)}">${esc(b.name_zh)}</button>`; }).join('<i>・</i>');
    $('#cap-refs').querySelectorAll('button').forEach(bt => bt.onclick = () => jumpBook(S.books[S.bookIx.get(bt.dataset.osis)]));
    $('#sync-order').onclick = () => { S.syncOrder = S.syncOrder === 'start' ? 'canon' : 'start'; S.syncRows = syncRows(); S.syncAuto = true; S.syncYear = null; renderCaption(false); kick(); };
    $('#cap-hint').textContent = (S._split ?? 0) < 0.3 ? '放大看分支（＋ 或兩指張開）　·　拖動時間線，看中間光柱那一年' : '點一條光線看該書事件　·　點「同時有…」看依據';
    if (swap && !REDUCED) { cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap'); }
    $('#cap-hint').hidden = false; return;
  }
  if (S.view === 'families') {
    const p = S.person;

    $('#cap-title').innerHTML = p ? esc(p.zh || p.en) + (p.chk ? ' <span class="chk">譯名待核</span>' : '') : '';
    const par = p ? [...(p.f || []), ...(p.m || [])].map(id => S.pById.get(id)).filter(Boolean) : [];
    const kid = p ? p.kids.map(id => S.pById.get(id)).filter(Boolean) : [];
    $('#cap-sub').textContent = p ? [par.length ? `父母：${par.map(q => q.zh || q.en).join('、')}` : '', kid.length ? `子女：${kid.slice(0, 3).map(q => q.zh || q.en).join('、')}${kid.length > 3 ? `等 ${kid.length} 人` : ''}` : ''].filter(Boolean).join('　·　') : '';
    $('#cap-refs').innerHTML = '';
    $('#cap-hint').textContent = '拖動跟着線走　·　點名字看他的家族';
    const yr = p && p.b != null ? (p.c === 1 || p.c === 2 ? `${yLabel(p.b)}${p.d != null ? ' 至 ' + yLabel(p.d).replace('主', '') : ''}` : '按家譜次序排列') : '';
    $('#cap-era').innerHTML = p ? `<b>${esc(yr)}</b>　家譜` : '家譜　·　點一個名字';
  } else {
    const era = it && S.eras.find(e => e.id === it.era);
    const yr = it ? (it.y1 != null && it.y1 !== it.y0 ? `${yLabel(it.y0)} 至 ${yLabel(it.y1).replace('主', '')}` : yLabel(it.y0)) : '';
    $('#cap-era').innerHTML = it ? `<b>${esc(yr)}</b>${era ? '　' + esc(era.name_zh) : ''}` : '';
    $('#cap-title').textContent = it ? it.t : '選一個光點';
    $('#cap-sub').textContent = '';
    $('#cap-refs').innerHTML = it ? it.r.map((r, i) => { const c = GROUPS[S.bookGroup[S.bookIx.get(r[0])]].col; return `<button data-ref="${i}" style="--c:${rgba(c, 1)}">${esc(r[3])}</button>`; }).join('<i>・</i>') : '';
    $('#cap-refs').querySelectorAll('button').forEach(b => b.onclick = () => openReader(+b.dataset.ref));
    $('#cap-hint').textContent = '拖動移動　·　點光點選經文　·　再點一下閱讀';

  }
  if (swap && !REDUCED) { cap.classList.remove('swap'); void cap.offsetWidth; cap.classList.add('swap'); }
  $('#cap-hint').hidden = S.view === 'books';
}

// ---------- panel
const panel = $('#panel'), pbody = $('#panel-body');
function openPanel() { panel.classList.remove('closing'); panel.hidden = false; panel.scrollTop = 0; document.body.classList.add('panel-open'); }
function closePanel() {
  if (panel.hidden) return;
  const done = () => { panel.classList.remove('closing'); panel.hidden = true; document.body.classList.remove('panel-open'); };
  if (REDUCED) return done();
  panel.classList.add('closing'); setTimeout(done, 280);
}

async function selectItem(it, { center = true, open = false } = {}) {
  setSel(it);
  if (center && it.x != null) {
    const x = X(it.x), visible = x > 40 && x < W() - 40;
    if (!visible || S.tppy < 0.5) centerOn(it.x, S.tppy < 0.5 ? 3 : null);
    else if (S.view === 'timeline') centerOn(it.x);
    if (S.view === 'books') { const i = S.bookIx.get(it.b), y = i * BOOK_RH, vh = geo().bottom - 40; if (y < S.tScrollY.books || y > S.tScrollY.books + vh) S.tScrollY.books = Math.max(0, y - vh / 2); }
  }
  renderCaption(true); setHash();
  if (open || !panel.hidden) { renderItemPanel(it, 0); openPanel(); }
}
function openReader(refIdx = 0) { if (!S.sel) return; renderItemPanel(S.sel, refIdx); openPanel(); }
function rangeVerses(bookJson, start, end) {
  const [c1, v1] = start.split(':').map(Number), [c2, v2] = end.split(':').map(Number);
  const lo = c1 * 1000 + v1, hi = c2 * 1000 + v2, out = [];
  for (const [k, t] of Object.entries(bookJson.v)) { const [c, v] = k.split(':').map(Number); const n = c * 1000 + v; if (n >= lo && n <= hi) out.push([c, v, t]); }
  return out;
}
async function renderItemPanel(it, refIdx, showAll = false) {
  const [cls, ctext] = CERT[it.c] || CERT.null;
  const yr = it.y0 == null ? '年代不詳' : (it.y1 != null && it.y1 !== it.y0 ? `${yLabel(it.y0)} 至 ${yLabel(it.y1)}` : yLabel(it.y0)) + (it.d ? `（${+it.d.slice(5, 7)}月${+it.d.slice(8, 10)}日）` : '');
  const ref = it.r[refIdx], ppl = it.pe || [];
  pbody.innerHTML = `
    <div class="kicker">經　文</div>
    <h2>${esc(it.t)}</h2>
    <div class="pref">${esc(S.books[S.bookIx.get(ref[0])].name_zh)} ${esc(ref[1])}${ref[2] !== ref[1] ? '–' + esc(ref[2]) : ''}</div>
    ${it.r.length > 1 ? `<div class="refs">${it.r.map((r, i) => `<button data-ref="${i}" class="${i === refIdx ? 'on' : ''}">${esc(r[3])}</button>`).join('')}</div>` : ''}
    <div class="text" id="ptext"><div class="loading">載入經文…</div></div>
    <div class="srcline">${esc(TEXT.label)}・${esc(TEXT.note)}</div>
    ${it.y0 != null ? `<div class="pnav"><button data-step="-1">‹ 上一段</button><button data-step="1">下一段 ›</button></div>` : ''}
    <div class="yearline">${esc(yr)}</div>
    <div class="cert"><i class="${cls}"></i>${ctext}</div>
    <div class="basis">${esc(it.bs)}</div>
    ${ppl.length ? `<div class="sec">相關人物</div><div class="plist" id="ppl"></div>` : ''}
    ${it.y0 != null ? `<div class="sec">同時期</div><div class="near">${nearby(it).map(n => `<button data-id="${n.id}"><span class="yr">${esc(yLabel(n.y0))}</span><span>${esc(n.t)} <small>${esc(n.r[0][3])}</small></span></button>`).join('')}</div>` : ''}`;
  pbody.querySelectorAll('.refs button').forEach(b => b.onclick = () => renderItemPanel(it, +b.dataset.ref));
  pbody.querySelectorAll('.near button').forEach(b => b.onclick = () => selectItem(S.byId.get(b.dataset.id), { open: true }));
  pbody.querySelectorAll('.pnav button').forEach(b => b.onclick = () => step(+b.dataset.step));
  if (ppl.length) loadPeople().then(() => {
    const box = $('#ppl'); if (!box) return;
    box.innerHTML = ppl.map(id => S.pById.get(id)).filter(Boolean).map(p => `<button data-pid="${p.id}">${esc(p.zh || p.en)}${p.chk ? '<span class="chk">譯名待核</span>' : ''}</button>`).join('');
    box.querySelectorAll('button').forEach(b => b.onclick = () => showPerson(S.pById.get(b.dataset.pid), true));
  });
  try {
    const bj = await bookText(ref[0]);
    if (S.sel !== it) return;
    const vs = rangeVerses(bj, ref[1], ref[2]);
    const LIMIT = 80, shown = showAll ? vs : vs.slice(0, LIMIT);
    let html = '', carry = null, lastC = null;
    const multi = ref[1].split(':')[0] !== ref[2].split(':')[0];
    for (const [c, v, t] of shown) {
      if (!t && (bj.o || []).includes(`${c}:${v}`)) { html += `<sup>${v}</sup><span class="omit">此節 1919 年版以小字附註／未列入正文${bj.n && bj.n[`${c}:${v}`] ? `。1919 年版附註：有古卷在此有「${esc([].concat(bj.n[`${c}:${v}`]).join('；'))}」` : ''}</span>`; continue; }
      if (!t) { carry = carry || [c, v]; continue; }   // 1919 prints this verse together with the next one
      const num = carry ? (carry[0] !== c ? `${carry[0]}:${carry[1]}–${c}:${v}` : `${carry[1]}–${v}`) : `${v}`; carry = null;
      const chap = c !== lastC && multi ? `<b class="ch">第${c}${ref[0] === 'Ps' ? '篇' : '章'}　</b>` : '';
      lastC = c; html += `${chap}<sup>${num}</sup>${esc(t)}`;
    }
    $('#ptext').innerHTML = html || '<span class="loading">（此段沒有經文）</span>';
    if (vs.length > shown.length) { const m = document.createElement('button'); m.className = 'more'; m.textContent = `顯示全部 ${vs.length} 節`; m.onclick = () => renderItemPanel(it, refIdx, true); $('#ptext').after(m); }
  } catch (e) { $('#ptext').innerHTML = '<span class="loading">經文載入失敗</span>'; console.error(e); }
}
function nearby(it, n = 8) {
  const i = it.ord, out = []; let a = i - 1, b = i + 1;
  while (out.length < n && (a >= 0 || b < S.dated.length)) {
    const da = a >= 0 ? Math.abs(S.dated[a].x - it.x) : 1e9, db = b < S.dated.length ? Math.abs(S.dated[b].x - it.x) : 1e9;
    if (da <= db) { if (S.dated[a].b !== it.b || S.dated[a].k === 'e') out.push(S.dated[a]); a--; }
    else { if (S.dated[b].b !== it.b || S.dated[b].k === 'e') out.push(S.dated[b]); b++; }
  }
  return out.sort((p, q) => p.x - q.x);
}

// ---------- families
function clusterAround(p) {
  const placed = id => { const q = S.pById.get(id); return q && q.b != null ? q : null; };
  const par = [...(p.f || []), ...(p.m || [])].map(placed).filter(Boolean);
  const sibs = [...new Set(par.flatMap(q => q.kids))].map(placed).filter(Boolean); if (!sibs.includes(p)) sibs.push(p);
  const kids = p.kids.map(placed).filter(Boolean);
  const cluster = [...new Set([...par.sort((a, b) => a.b - b.b), ...sibs.sort((a, b) => a.b - b.b), ...kids.sort((a, b) => a.b - b.b)])];
  const cs = new Set(cluster), base = S.famBase.filter(q => !cs.has(q));
  const anchor = par[0] || p, ai = S.famBase.indexOf(anchor);
  const at = Math.max(0, ai - S.famBase.slice(0, ai).filter(q => cs.has(q)).length);
  S.famRows = [...base.slice(0, at), ...cluster, ...base.slice(at)];
  S.famRows.forEach((q, i) => (q.row = i));
}
async function showPerson(p, switchView, { open = true } = {}) {
  await loadPeople();
  if (switchView && S.view !== 'families') setView('families');
  S.person = p; S.sel = null;
  if (p.row != null) {
    clusterAround(p);
    centerOn(ax(p.b) + 25, S.tppy < 0.8 ? 1.6 : null);
    S.tScrollY.families = Math.max(0, p.row * FAM_RH - (geo().bottom - FAM_TOP) * 0.3);
  }
  renderCaption(true); setHash(); kick();
  if (!open && panel.hidden) return;
  const link = id => { const q = S.pById.get(id); return q ? `<button data-pid="${q.id}">${esc(q.zh || q.en)}${q.chk ? '<span class="chk">待核</span>' : ''}</button>` : ''; };
  const par = [...(p.f || []), ...(p.m || [])];
  const sibs = [...new Set(par.flatMap(id => (S.pById.get(id)?.kids) || []))].filter(id => id !== p.id);
  const dates = p.c === 1 || p.c === 2 ? `${yLabel(p.b)} 出生${p.d != null ? `，${yLabel(p.d)} 去世` : '（未載死亡年份）'}` : p.c === 3 ? `按家譜次序排列（圖上約在${yLabel(p.b)}）` : '無法放上時間軸';
  const basis = (p.c === 1 || p.c === 2) && p.nb ? esc(p.nb) :
    p.c === 3 ? `僅按家譜次序：與 ${esc(S.pById.get(p.pa[0])?.zh || p.pa[0])} 相距 ${Math.abs(p.pa[1])} 代，每代以 ${GEN_YEARS} 年畫出；不是經文年份` : '來源沒有年份，亦未能經家譜連到有年份的人';
  const evs = S.items.filter(i => i.pe && i.pe.includes(p.id));
  pbody.innerHTML = `
    <div class="kicker">人　物</div>
    <h2>${esc(p.zh || p.en)}${p.chk ? ' <span class="chk" style="font-size:12px">譯名待核</span>' : ''}</h2>
    <div class="pref">${p.z19 ? `1919 寫法：${esc(p.z19)}` : ''}${p.al ? `・又作：${esc(p.al.join('、'))}` : ''}${p.lb ? '・（描述，不是人名）' : ''}<span class="en-tag">English: ${esc(p.en)}</span></div>
    <div class="pnav"><button data-gen="-1">‹ 上一代</button><button data-gen="1">下一代 ›</button></div>
    <div class="yearline">${esc(dates)}</div>
    <div class="cert"><i class="${(CERT[p.c] || CERT.null)[0]}"></i>${(CERT[p.c] || CERT.null)[1]}</div>
    <div class="basis">${basis}</div>
    ${p.nt ? `<div class="basis">${esc(p.nt)}</div>` : ''}
    ${par.length ? `<div class="sec">父　母</div><div class="plist">${par.map(link).join('')}</div>` : ''}
    ${(p.sp || []).length ? `<div class="sec">配　偶</div><div class="plist">${p.sp.map(link).join('')}</div>` : ''}
    ${sibs.length ? `<div class="sec">兄弟姊妹</div><div class="plist">${sibs.slice(0, 30).map(link).join('')}</div>` : ''}
    ${p.kids.length ? `<div class="sec">子　女</div><div class="plist">${p.kids.map(link).join('')}</div>` : ''}
    ${evs.length ? `<div class="sec">相關事件</div><div class="near">${evs.map(n => `<button data-id="${n.id}"><span class="yr">${n.y0 != null ? esc(yLabel(n.y0)) : ''}</span><span>${esc(n.t)}</span></button>`).join('')}</div>` : ''}`;
  pbody.querySelectorAll('.plist button').forEach(b => b.onclick = () => showPerson(S.pById.get(b.dataset.pid), true));
  pbody.querySelectorAll('.pnav button').forEach(b => b.onclick = () => genStep(+b.dataset.gen));
  pbody.querySelectorAll('.near button').forEach(b => b.onclick = () => { setView('timeline'); selectItem(S.byId.get(b.dataset.id), { open: true }); });
  openPanel();
}
const genPath = [];
function descendants(id, depth = 0) { const p = S.pById.get(id); if (!p || depth > 6) return 0; return p.kids.reduce((n, k) => n + 1 + descendants(k, depth + 1), 0); }
function genStep(d) {
  let p = S.person;
  if (!p && S.famRows) { const r = Math.round((S.scrollY.families + (geo().bottom - 40) / 2) / FAM_RH); p = S.famRows[Math.min(Math.max(r, 0), S.famRows.length - 1)]; if (p) return showPerson(p, false, { open: false }); }
  if (!p) return;
  let next = null;
  if (d < 0) { next = S.pById.get((p.f || [])[0] || (p.m || [])[0]); if (next) genPath.push(p.id); }
  else {
    const back = genPath.length && p.kids.includes(genPath[genPath.length - 1]) ? genPath.pop() : null;
    if (back) next = S.pById.get(back);
    else { genPath.length = 0; next = p.kids.map(k => S.pById.get(k)).filter(Boolean).sort((a, b) => ((b.c === 1) - (a.c === 1)) || (descendants(b.id) - descendants(a.id)) || ((a.b ?? 1e9) - (b.b ?? 1e9)))[0]; }
  }
  if (next) showPerson(next, false, { open: !panel.hidden }); else toast(d < 0 ? '經文沒有記載更早一代' : '經文沒有記載下一代');
}

// ---------- views
const LEGEND = {
  timeline: '<span><i class="dot"></i>亮：有經文年數可據（Jones 推算）</span><span><i class="dot d2"></i>淡：估算</span><span class="lg-chron">傳統年表（Ussher／Jones）</span>',
  books: '<span><i class="dot"></i>亮：有經文年數可據（Jones 推算）</span><span><i class="dot d2"></i>淡：估算</span>',
  sync: '<span><i class="dot"></i>亮：兩端都有經文年數可據（Jones 推算）</span><span><i class="dot d2"></i>淡：估算或只供參考</span><span>光線越粗越亮＝同時的書卷越多</span>',
  families: '<span><i class="dot"></i>實線：有生年</span><span><i class="dot d3"></i>虛線：按家譜次序（每代30年）</span><span>線尾漸淡：未載死亡</span><span>名字後的 *：譯名待核</span>',
};
function setView(v) {
  S.view = v;
  document.querySelectorAll('.tabs button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#undated').hidden = v !== 'undated';
  $('#legend').hidden = v === 'undated'; $('#legend').innerHTML = LEGEND[v] || '';
  $('#btn-read').hidden = v !== 'timeline' && v !== 'books';
  if (v === 'sync') { S.syncRows = syncRows(); S.syncYear = null; fit(); }
  if (v === 'undated') renderUndated();
  $('#btn-prev').textContent = v === 'families' ? '‹ 上一代' : v === 'sync' ? '‹ 上一個轉變' : '‹ 上一段';
  $('#btn-next').textContent = v === 'families' ? '下一代 ›' : v === 'sync' ? '下一個轉變 ›' : '下一段 ›';
  if (v === 'families') loadPeople().then(() => {
    if (!S.person && S.famRows) {        // open on a well-known person near the year in view, not on an empty stretch of the tree
      const c = S.tleft + W() / 2 / S.tppy;
      const near = S.famRows.filter(q => (q.v || 0) >= 20).sort((a, b) => Math.abs(ax(a.b) - c) - Math.abs(ax(b.b) - c))[0];
      if (near) { showPerson(near, false, { open: false }); return; }
    }
    renderCaption(true); kick();
  });
  renderCaption(true); setHash(); kick();
}
function renderUndated() {
  const und = $('#undated'); if (und.dataset.done) return;
  const list = S.items.filter(i => i.y0 == null), by = new Map();
  for (const it of list) { if (!by.has(it.b)) by.set(it.b, []); by.get(it.b).push(it); }
  und.innerHTML = `<p class="note">以下 ${list.length} 段經文，資料來源沒有給出年份（大多是詩篇），所以不放在時間軸上。點選即可閱讀。</p>` +
    [...by].map(([b, its]) => `<h3>${esc(S.books[S.bookIx.get(b)].name_zh)}（${its.length}）</h3>` + its.map(i => `<button data-id="${i.id}">${esc(i.r.map(r => r[3]).join('、'))}</button>`).join('')).join('');
  und.querySelectorAll('button').forEach(b => b.onclick = () => { setSel(S.byId.get(b.dataset.id)); renderItemPanel(S.sel, 0); openPanel(); });
  und.dataset.done = 1;
}
function step(d) {
  if (S.view === 'families') return genStep(d);
  if (S.view === 'sync') return syncStep(d);
  const cur = S.sel && S.sel.ord != null ? S.sel.ord : (() => { const c = A(W() / 2); const i = S.dated.findIndex(x => x.x >= c); return i < 0 ? S.dated.length - 1 : i - (d > 0 ? 1 : 0); })();
  const nx = S.dated[Math.min(Math.max(cur + d, 0), S.dated.length - 1)];
  if (S.view === 'undated') setView('timeline');
  selectItem(nx);
}

// ---------- search
let aliases = null;
function bookAliases() {
  const m = new Map();
  for (const b of S.books) [b.osis, b.name_zh, b.abbr_zh, b.name_en, b.name_en.replace(/\s/g, '')].forEach(k => m.set(k.toLowerCase(), b.osis));
  [['約一', '1John'], ['約二', '2John'], ['約三', '3John'], ['約翰壹書', '1John'], ['約翰貳書', '2John'], ['約翰參書', '3John'], ['啓', 'Rev'], ['啓示錄', 'Rev'], ['詩篇', 'Ps'], ['可', 'Mark']].forEach(([k, v]) => m.set(k, v));
  return m;
}
function parseRef(q) {
  aliases = aliases || bookAliases();
  const m = q.trim().match(/^(.+?)\s*(\d+)(?:\s*[:：]\s*(\d+))?(?:\s*[-–—~至]\s*\d+(?:\s*[:：]\s*\d+)?)?\s*$/); if (!m) return null;
  const osis = aliases.get(m[1].trim().toLowerCase()); if (!osis) return null;
  return { osis, c: +m[2], v: m[3] ? +m[3] : null };
}
function itemsCovering(osis, c, v) {
  const n = c * 1000 + (v || 0), n2 = c * 1000 + (v || 999);
  return S.items.filter(it => it.r.some(r => { if (r[0] !== osis) return false; const [a1, b1] = r[1].split(':').map(Number), [a2, b2] = r[2].split(':').map(Number); return a1 * 1000 + b1 <= n2 && a2 * 1000 + b2 >= n; }));
}
async function doSearch(q) {
  const box = $('#results'); q = q.trim();
  if (!q) { box.innerHTML = `<div class="empty">可以搜尋：<br>・經文出處，例如「創 12」「出埃及記 14」「太 5:3」「Acts 2」<br>・人名，例如「亞伯拉罕」「大衛」「Ruth」<br>・事件，例如「洪水」「五旬節」</div>`; return; }
  let html = '';
  const ref = parseRef(q);
  if (ref) { const its = itemsCovering(ref.osis, ref.c, ref.v); html += `<h4>經文</h4>` + (its.length ? its.slice(0, 20).map(row).join('') : `<div class="empty">找不到這段經文。</div>`); }
  const ql = q.toLowerCase();
  const its = S.items.filter(it => (it.t && it.t.includes(q)) || (it.en && it.en.toLowerCase().includes(ql))).slice(0, 30);
  if (its.length) html += `<h4>事件</h4>` + its.map(row).join('');
  if (!S.people) { box.innerHTML = html + '<div class="empty">載入人物…</div>'; bindRes(); await loadPeople(); if ($('#q').value.trim() !== q) return; }
  const ps = S.people.filter(p => (p.zh && p.zh.includes(q)) || (p.z19 && p.z19.includes(q)) || (p.al && p.al.some(a => a.includes(q))) || p.en.toLowerCase() === ql || (ql.length > 2 && p.en.toLowerCase().includes(ql))).sort((a, b) => (b.v || 0) - (a.v || 0)).slice(0, 30);
  if (ps.length) html += `<h4>人物</h4>` + ps.map(p => `<button data-pid="${p.id}">${esc(p.zh || p.en)}${p.chk ? '<span class="chk">譯名待核</span>' : ''}<small>${p.al ? '又作' + esc(p.al.join('、')) + '・' : ''}${p.c === 1 || p.c === 2 ? yLabel(p.b) + ' 出生' : p.c === 3 ? '按家譜次序排列' : '無年份'}・提及 ${p.v || 0} 節</small></button>`).join('');
  box.innerHTML = html || `<div class="empty">找不到「${esc(q)}」。</div>`;
  bindRes();
  function bindRes() {
    box.querySelectorAll('button[data-id]').forEach(b => b.onclick = () => {
      closeSearch(); const it = S.byId.get(b.dataset.id);
      if (it.y0 == null) { setSel(it); renderItemPanel(it, 0); openPanel(); return; }
      if (S.view !== 'books') setView('timeline'); selectItem(it, { open: true });
    });
    box.querySelectorAll('button[data-pid]').forEach(b => b.onclick = () => { closeSearch(); showPerson(S.pById.get(b.dataset.pid), true); });
  }
  function row(it) { return `<button data-id="${it.id}">${esc(it.t)}<small>${esc(it.r.map(r => r[3]).join('、'))}・${it.y0 != null ? esc(yLabel(it.y0)) : '年代不詳'}</small></button>`; }
}
function openSearch() { $('#search').hidden = false; $('#q').focus(); doSearch($('#q').value); }
function closeSearch() { $('#search').hidden = true; }

// ---------- modal / toast
const ASSUME = `<h3>初稿假設</h3><ul>
<li>年份用<b>傳統年表（Ussher／Jones）</b>：事件依 Floyd Nolen Jones（舊約與福音書）及 Todd Atwood（使徒行傳）；其餘經段依 Ussher（Torrey TSK 旁註）。創造定為主前4004年，出埃及為主前1491年。這不是學術主流年表。</li>
<li>只能按家譜次序排列的人物：<b>每代 30 年</b>，以最淡的虛線畫出，不代表經文年份。</li>
<li>人名：每個人物的中文名都拿該人所在經節的 1919 年經文核對。__NAMEASSUME__</li>
<li>月日：福音書事件的月日依 Jones，以<b>格里曆</b>表示。主後一世紀的格里曆日期比儒略曆早兩日：Jones 把受難那年的尼散月十四日定為格里曆 4月4日（即儒略曆 4月6日），並以<b>週四</b>為釘十字架之日（傳統作週五）。使徒行傳只標年份。</li>
<li>以斯帖記：Jones 以亞哈隨魯為大利烏一世，所以以斯帖記的事件在<b>主前519–509年</b>（一般學者以亞哈隨魯為薛西一世，約主前483–473年）。</li>
<li>尼希米記：本年表的尼希米事件依 Jones 在<b>主前455–454年</b>（主流學者作主前445年）。事件「以斯拉宣讀律法」（尼希米記 8–10 章），來源放在主前536年左右（回歸初期），與尼希米本人的年代不同，屬來源的編排。</li>
<li>經段層（Ussher）與事件層（Jones）可相差幾年，例如釘十字架：經段層作主後33年，事件層依 Jones 作主後30年，<b>相差三年</b>。列王在位年數亦偶有一年之差（共同攝政計法不同）。補上的事件凡 Jones 附錄F 有年份的都用 Jones；Jones 沒有的才用 Ussher，並在說明中寫明。</li>
<li>主前4年的次序：耶穌受割禮（路 2:21，第八天）與被抱到聖殿（路 2:22，四十日）排在博士來訪與逃往埃及之前，是常見的福音合參次序。</li>
<li>經文：<b>和合本（1919）</b>，取自維基文庫，保留 1919 年用字（爲、衆、喫，以「他」代「她」）。日後如取得授權，可換成新標點和合本。</li>
</ul><p>這是初稿，內容或有錯漏，歡迎指正：請電郵 <a href="mailto:anzon@anzonwong.com">anzon@anzonwong.com</a>。</p>`;
const CREDITS = `<h3>資料來源</h3>
<p>• 事件年表與人物家譜：Theographic Bible Metadata（Robert Rouse, viz.bible），CC BY-SA 4.0。年表依 Floyd Nolen Jones《The Chronology of the Old Testament》；使徒行傳年表：Todd Atwood；經段年份依 Torrey《Treasury of Scripture Knowledge》（Ussher）。<br><a href="https://github.com/robertrouse/theographic-bible-metadata" target="_blank" rel="noopener">github.com/robertrouse/theographic-bible-metadata</a></p>
<p>• 人名索引：STEPBible.org TIPNR（based on work at Tyndale House Cambridge），CC BY 4.0。<br><a href="https://STEPBible.github.io/STEPBible-Data" target="_blank" rel="noopener">STEPBible.github.io/STEPBible-Data</a></p>
<p>• 經文：《聖經》官話和合譯本（1919），公有領域；電子文本取自維基文庫，CC BY-SA 4.0。<br><a href="https://zh.wikisource.org/wiki/聖經_(和合本)" target="_blank" rel="noopener">zh.wikisource.org/wiki/聖經_(和合本)</a></p>
<p>• 中文事件標題、譯名核對及確定程度分級：AW Design 整理（譯名：__NAMESTAT__）。人名、年份及經文轉錄錯字都經修改（自動推導中文譯名並人手更正），更改說明見<a href="licence.html">授權與署名</a>頁。</p>
<p>• 字體：Noto Serif TC（SIL Open Font License 1.1），本站自行存放的子集，不經第三方載入。</p>
<p>本頁年表資料以 <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant" target="_blank" rel="noopener">CC BY-SA 4.0</a> 授權分享（因含上述 CC BY-SA 資料的衍生內容）。詳見<a href="licence.html">授權與署名</a>。</p><p>這是初稿，可能有錯。發現錯處，請電郵 <a href="mailto:anzon@anzonwong.com">anzon@anzonwong.com</a>。</p>`;
function modal(html) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; }
let toastT; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2200); }

// ---------- hash state
function setHash() {
  const h = new URLSearchParams({ v: S.view }); if (S.sel) h.set('s', S.sel.id); if (S.person) h.set('p', S.person.id);
  history.replaceState(null, '', '#' + h.toString());
}
async function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const v = h.get('v'); if (v && v !== 'timeline') setView(v);
  if (h.get('s') && S.byId.get(h.get('s'))) { const it = S.byId.get(h.get('s')); S.tppy = Math.max(S.tppy, W() / 120); setSel(it); snapCamera(it.x); renderCaption(true); }
  else if (h.get('p')) { await loadPeople(); const p = S.pById.get(h.get('p')); if (p) showPerson(p, false, { open: false }); }
  else { fit(); renderCaption(); }
}

// ---------- input
function bindUI() {
  document.querySelectorAll('.tabs button[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
  const zc = () => (S.sel && X(S.sel.x) > 0 && X(S.sel.x) < W() ? X(S.sel.x) : W() / 2);
  $('#btn-in').onclick = () => zoomAt(zc(), 1.8);
  $('#btn-out').onclick = () => zoomAt(zc(), 1 / 1.8);
  $('#btn-fit').onclick = () => fit();
  $('#btn-prev').onclick = () => step(-1); $('#btn-next').onclick = () => step(1);
  $('#btn-read').onclick = () => openReader(0);
  $('#cap-title').onclick = () => { if (S.view === 'sync') return syncModal(); if (S.view !== 'families') openReader(0); else if (S.person) showPerson(S.person, false, { open: true }); };
  $('#btn-search').onclick = openSearch; $('#search-close').onclick = closeSearch;
  let tmr; $('#q').oninput = e => { clearTimeout(tmr); tmr = setTimeout(() => doSearch(e.target.value), 150); };
  $('#panel-close').onclick = closePanel;
  $('#btn-assume').onclick = () => modal(ASSUME.replace('__NAMEASSUME__', S.nameStat ? `已核實 ${S.nameStat.verified} 個（其中 ${S.nameStat.family} 個藉家譜句式核實、${S.nameStat.verse_rule || 0} 個按「在該人經節中是完整的一個名字」規則核實、${S.nameStat.manual} 個經人手逐個核對或更正並註明經節）；<b>${S.nameStat.to_check} 個未能核實</b>，標「譯名待核」，並顯示該人經節中最可能的寫法；另有 ${S.nameStat.labels} 項是描述（如「法老的女兒」），不是人名。` : '')); $('#btn-credits').onclick = () => modal(CREDITS.replace('__NAMESTAT__', S.nameStat ? `${S.nameStat.named} 個人名中 ${S.nameStat.verified} 個已在 1919 年經文中核實，${S.nameStat.to_check} 個標「譯名待核」` : '見授權與署名頁'));
  $('#modal-close').onclick = () => ($('#modal').hidden = true);
  $('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').hidden = true; };
  document.addEventListener('keydown', e => {
    if (!$('#search').hidden) { if (e.key === 'Escape') closeSearch(); return; }
    if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
    else if (e.key === '+' || e.key === '=') $('#btn-in').click(); else if (e.key === '-') $('#btn-out').click();
    else if (e.key === 'Enter' && S.sel) openReader(0);
    else if (e.key === 'Escape') { closePanel(); $('#modal').hidden = true; }
    else if (e.key === '/') { e.preventDefault(); openSearch(); }
  });
  document.addEventListener('visibilitychange', kick);
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true });
  document.fonts?.ready.then(kick);
  new ResizeObserver(resize).observe(cv);

  const pts = new Map(); let start = null, pinch = null, lastMove = null;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    S.vx = 0;
    if (pts.size === 1) { start = { x: e.offsetX, y: e.offsetY, t: performance.now(), left: S.tleft, sy: S.tScrollY[S.view] || 0, moved: false }; lastMove = { x: e.offsetX, t: performance.now() }; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, ppy: S.tppy, amid: S.tleft + ((a.x + b.x) / 2) / S.tppy }; if (start) start.moved = true; }
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mid = (a.x + b.x) / 2;
      S.tppy = pinch.ppy * d / pinch.d; clampT(); S.tleft = pinch.amid - mid / S.tppy; clampT(); S.ppy = S.tppy; S.left = S.tleft; kick(); return;
    }
    if (start && pts.size === 1) {
      const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) { start.moved = true; S.dragging = true; }
      if (start.moved) {
        S.tleft = start.left - dx / S.tppy; clampT(); S.left = S.tleft;          // follow the finger exactly
        if (S.view === 'books' || S.view === 'families' || S.view === 'sync') { S.tScrollY[S.view] = clampY(start.sy - dy); S.scrollY[S.view] = S.tScrollY[S.view]; if (S.view === 'sync' && Math.abs(dy) > 12) S.syncAuto = false; }
        const now = performance.now(); if (now - lastMove.t > 0) { S.vx = 0.8 * S.vx + 0.2 * ((e.offsetX - lastMove.x) / (now - lastMove.t)); } lastMove = { x: e.offsetX, t: now };
        kick();
      }
    }
  });
  const end = e => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 0 && start) {
      S.dragging = false;
      if (performance.now() - (lastMove?.t || 0) > 80) S.vx = 0;          // no fling if the finger rested
      if (!start.moved && performance.now() - start.t < 600) { S.vx = 0; onTap(start.x, start.y); }
      start = null;
    }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey) { zoomAt(e.offsetX, Math.exp(-e.deltaY * 0.01)); return; }
    if (S.view === 'timeline') { S.tleft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / S.tppy; clampT(); kick(); return; }
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { S.tleft += (e.deltaX || e.deltaY) / S.tppy; clampT(); }
    else { S.tScrollY[S.view] = clampY((S.tScrollY[S.view] || 0) + e.deltaY); if (S.view === 'sync') S.syncAuto = false; }
    kick();
  }, { passive: false });
}
function onTap(x, y) {
  const r = hit(x, y);
  if (r?.book) return jumpBook(r.book);
  if (r?.year != null) { S.syncAuto = true; return centerOn(r.year); }
  if (r?.item) {
    if (r.item === S.sel) return openReader(0);                       // second tap on the selected light reads it
    if (r.cand && r.cand.length > 6) {                                 // too dense: zoom once so lights separate
      const xs = r.cand.map(i => i.x).sort((p, q) => p - q); let g = Infinity;
      for (let k = 1; k < xs.length; k++) if (xs[k] - xs[k - 1] > 1e-6) g = Math.min(g, xs[k] - xs[k - 1]);
      const f = Math.min(Math.max(6 / (g * S.tppy), 2), 5000 / S.tppy);
      if (f > 1.5) { zoomAt(x, f); toast('這裏經文太密，已放大；再點一下'); return; }
    }
    selectItem(r.item, { center: true });
  } else if (r?.person) {
    if (r.person === S.person) showPerson(r.person, false, { open: true }); else showPerson(r.person, false, { open: !panel.hidden });
  }
}
function clampY(y) {
  const rows = S.view === 'books' ? S.books.length * BOOK_RH : S.view === 'sync' ? S.books.length * syncRH() : (S.famRows ? S.famRows.length * FAM_RH : 0);
  const vis = geo().bottom - 16 - (S.view === 'sync' ? syncBraidH() + 10 : 0);
  return Math.max(0, Math.min(y, Math.max(0, rows - vis + 20)));
}

init().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<p style="color:#f88;padding:20px;position:fixed;top:0;z-index:99">載入失敗：${esc(e.message)}</p>`); });
