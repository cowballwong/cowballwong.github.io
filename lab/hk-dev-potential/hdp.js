// HK Development Potential · 香港發展潛力 (anzonwong.com Lab). Plain ES module, no bundler. 2026-11-25.
// Click a lot (or draw a site) -> lot, zone, plan, height control, amendments from the Town Planning Board's statutory plan
// services; site class estimated from LandsD road centrelines and neighbouring lots (the user confirms it); B(P)R First
// Schedule (Cap. 123F) + curated OZP limits (ozp_controls.json, two independent readings) + the user's lease figures;
// the lowest plot ratio governs and is labelled. 3D envelope + simple podium/tower massing, DXF / GeoJSON / PDF.
// A free hobby tool. Not legal advice, not a substitute for an Authorized Person; the gazetted plan prevails.

import { compute, bpr } from './calc.js';

const L = window.L, proj4 = window.proj4;
proj4.defs('EPSG:2326', '+proj=tmerc +lat_0=22.31213333333334 +lon_0=114.1785555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,0.067753,-2.243649,-1.158827,-1.094246 +units=m +no_defs');
const toEN = (lat, lon) => proj4('EPSG:4326', 'EPSG:2326', [lon, lat]);
const toLL = (E, N) => { const p = proj4('EPSG:2326', 'EPSG:4326', [E, N]); return [p[1], p[0]]; };

const TPB = 'https://www.ozp.tpb.gov.hk/arcgis2/rest/services/';
const ZONE_URL = TPB + 'SPP3/OZP_PLAN/MapServer/1000/query';
const BHC_URL = TPB + 'SPP3/OZP_PLAN/MapServer/9/query';
const PLAN_URL = TPB + 'SPP3/OZP_PLAN/MapServer/13/query';
const AMEND_URL = TPB + 'SPP3/OZP_PLAN/MapServer/1011/query';
const S12A_URL = TPB + 'SPP3/AMEND/MapServer/1000/query';
const LOT_URL = TPB + 'OTHER/LOT/MapServer/1000/query';
const CSDI_PLAN_URL = TPB + 'DATA/OZP_PLAN_CSDI/FeatureServer/0/query';
const EXPORT_URL = TPB + 'SPP3/OZP_PLAN/MapServer/export';
const CSDI = 'https://portal.csdi.gov.hk/server/rest/services/common/';
const RD_URL = CSDI + 'landsd_rcd_1637310758814_80061/FeatureServer/0/query';
const BLD_URL = CSDI + 'landsd_rcd_1637211194312_35158/FeatureServer/0/query';
const ALS_URL = 'https://www.als.gov.hk/lookup';
const PLACE_URL = 'https://www.map.gov.hk/gs/api/v1.0.0/locationSearch?q=';
const HERE = new URL('./', import.meta.url).href;
const DTM_URL = /(^|\.)anzonwong\.com$/.test(location.hostname) ? new URL('../hk-site-model/dtm/', import.meta.url).href : 'https://anzonwong.com/lab/hk-site-model/dtm/';
const DTM_CELL = 5, DTM_TILE = 201;
const BOUNDS = { E: [801000, 862500], N: [801000, 847000] };
const RD_BUF = 35;                                  // m around the site for roads and neighbouring lots

const $ = (id) => document.getElementById(id);
const isZh = () => document.documentElement.dataset.lang === 'zh' || document.documentElement.lang.startsWith('zh');
const T = (m) => (Array.isArray(m) ? (isZh() ? m[1] : m[0]) : m);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (x) => (x == null || !isFinite(x) ? '-' : (+x).toFixed(1));
const f2 = (x) => (x == null || !isFinite(x) ? '-' : (+x).toFixed(2));
const fint = (x) => (x == null || !isFinite(x) ? '-' : Math.round(x).toLocaleString('en-GB'));
const day = (ms) => (ms ? new Date(ms + 8 * 3600e3).toISOString().slice(0, 10) : null);

const S = {
  mode: 'lot', site: null, lot: null, draft: [], fs: null, ozp: null,
  inputs: { cls: null, use: 'dom', h: null, ndPRcomp: 1, dedArea: 0, concPct: 0, podiumH: 15, ffPod: 5, ffTower: 3.15, lease: {}, ground: null },
  res: null, data: null,
};
window.HDP = S;                                     // test hook: state, plus functions added below

// ---------------------------------------------------------------- geometry helpers (HK1980 metres)
const area = (R) => { let s = 0; for (let i = 0, n = R.length; i < n; i++) { const p = R[i], q = R[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
const absArea = (R) => Math.abs(area(R));
function centroid(R) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, n = R.length; i < n; i++) { const p = R[i], q = R[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; }
  return a ? [x / (3 * a), y / (3 * a)] : R[0];
}
function inPoly(x, y, R) { let ins = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [xi, yi] = R[i], [xj, yj] = R[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); const x = ax + t * dx, y = ay + t * dy; return [Math.hypot(px - x, py - y), x, y]; }
function lineDist(px, py, P) { let best = [Infinity, 0, 0]; for (let i = 0; i < P.length - 1; i++) { const d = segDist(px, py, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); if (d[0] < best[0]) best = d; } return best; }
function ringBox(R) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of R) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; }
function rayHit(ox, oy, dx, dy, R, maxD) {            // first crossing of a ray with ring R's edges
  let best = Infinity;
  for (let i = 0, n = R.length; i < n; i++) {
    const [ax, ay] = R[i], [bx, by] = R[(i + 1) % n], ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - ox) * ey - (ay - oy) * ex) / den, u = ((ax - ox) * dy - (ay - oy) * dx) / den;
    if (t > 0.05 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best <= maxD ? best : Infinity;
}
function segCross(a, b, R) { const dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy); if (L0 < 1e-6) return false; return rayHit(a[0], a[1], dx / L0, dy / L0, R, L0 - 0.05) < Infinity; }
const cleanRing = (c) => { const r = c.slice(); if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop(); return r; };
function geoRings(g) { const ps = !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; return ps.map((p) => cleanRing(p[0])).filter((r) => r.length >= 3); }
function geoLines(g) { return !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []; }
function sampleInside(R, n = 400) {                  // grid points inside the site (for zone / height-control shares)
  const [a, b, c, d] = ringBox(R), s = Math.sqrt(((c - a) * (d - b)) / n) || 1, out = [];
  for (let y = b + s / 2; y < d; y += s) for (let x = a + s / 2; x < c; x += s) if (inPoly(x, y, R)) out.push([x, y]);
  if (!out.length) out.push(centroid(R));
  return out;
}
export function scaleRing(R, k) { const [cx, cy] = centroid(R); return R.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); }

// ---------------------------------------------------------------- network
async function fetchJSON(url, opt, tries = 2) {
  for (let t = 1; ; t++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 40000);
    try {
      const r = await fetch(url, Object.assign({ signal: ctl.signal }, opt || {}));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j && j.error) throw new Error(j.error.message || 'service error');
      return j;
    } catch (e) { if (t >= tries) throw e; await new Promise((r) => setTimeout(r, 800 * t)); } finally { clearTimeout(timer); }
  }
}
function q(base, p) { return base + '?' + new URLSearchParams(Object.assign({ inSR: '2326', outSR: '2326', spatialRel: 'esriSpatialRelIntersects', outFields: '*', f: 'geojson' }, p)); }
const ptGeom = (E, N) => ({ geometry: `${E},${N}`, geometryType: 'esriGeometryPoint' });
const polyGeom = (R) => ({ geometry: JSON.stringify({ rings: [[...R, R[0]]], spatialReference: { wkid: 2326 } }), geometryType: 'esriGeometryPolygon' });
const envGeom = (R, buf) => { const [a, b, c, d] = ringBox(R); return { geometry: `${a - buf},${b - buf},${c + buf},${d + buf}`, geometryType: 'esriGeometryEnvelope' }; };
// A site with many boundary points makes the address too long: TPB answers 404 with no CORS header above about 2,048
// characters (QA r4 R4-1: IL 8949, IL 8893 & Ext). Long queries go by POST, as bhIds() does; short ones stay GET, unchanged.
const GET_MAX = 1800;
async function features(base, p) {
  const url = q(base, p);
  const j = url.length > GET_MAX ? await fetchJSON(base, { method: 'POST', body: new URLSearchParams(url.slice(base.length + 1)) }) : await fetchJSON(url);
  return j.features || [];
}

let dtmIndex = null; const tileCache = new Map();
async function loadTile(key) {
  if (tileCache.has(key)) return tileCache.get(key);
  const p = (async () => {
    if (!dtmIndex.has(key)) return null;
    const r = await fetch(DTM_URL + key + '.bin'); if (!r.ok) throw new Error('DTM ' + r.status);
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
    const flag = new Uint8Array(buf, 0, 1)[0], a = new Int16Array(buf.slice(1)), out = new Float32Array(DTM_TILE * DTM_TILE);
    for (let j = 0; j < DTM_TILE; j++) { let acc = 0; for (let i = 0; i < DTM_TILE; i++) { const k = j * DTM_TILE + i; acc = flag || i === 0 ? a[k] : acc + a[k]; out[k] = acc === -32768 ? 0 : acc / 10; } }
    return out;
  })();
  tileCache.set(key, p); p.catch(() => tileCache.delete(key)); return p;
}
async function loadDEM(xa, ya, xb, yb) {
  xa = Math.floor(xa / DTM_CELL) * DTM_CELL; ya = Math.floor(ya / DTM_CELL) * DTM_CELL; xb = Math.ceil(xb / DTM_CELL) * DTM_CELL; yb = Math.ceil(yb / DTM_CELL) * DTM_CELL;
  if (!dtmIndex) dtmIndex = new Set((await fetchJSON(DTM_URL + 'index.json')).tiles);
  const nx = Math.round((xb - xa) / DTM_CELL) + 1, ny = Math.round((yb - ya) / DTM_CELL) + 1, z = new Float32Array(nx * ny), keys = [];
  for (let ek = Math.floor(xa / 1000); ek * 1000 <= xb; ek++) for (let nk = Math.floor(ya / 1000); nk * 1000 <= yb; nk++) keys.push([ek, nk]);
  const tiles = await Promise.all(keys.map(([ek, nk]) => loadTile(`${ek}_${nk}`)));
  keys.forEach(([ek, nk], t) => {
    const tl = tiles[t]; if (!tl) return; const tx = ek * 1000, ty = nk * 1000;
    const i0 = Math.max(0, Math.round((tx - xa) / DTM_CELL)), i1 = Math.min(nx - 1, Math.round((tx + 1000 - xa) / DTM_CELL));
    const j0 = Math.max(0, Math.round((ty - ya) / DTM_CELL)), j1 = Math.min(ny - 1, Math.round((ty + 1000 - ya) / DTM_CELL));
    for (let j = j0; j <= j1; j++) { const tj = Math.round((ya + j * DTM_CELL - ty) / DTM_CELL); for (let i = i0; i <= i1; i++) z[j * nx + i] = tl[tj * DTM_TILE + Math.round((xa + i * DTM_CELL - tx) / DTM_CELL)]; }
  });
  const h = (E, N) => { let fx = (E - xa) / DTM_CELL, fy = (N - ya) / DTM_CELL; fx = Math.min(nx - 1.0001, Math.max(0, fx)); fy = Math.min(ny - 1.0001, Math.max(0, fy)); const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * nx + i; return (z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + nx] * (1 - u) + z[k + nx + 1] * u) * v; };
  return { xa, ya, nx, ny, z, h };
}

// ---------------------------------------------------------------- reference data (shipped with the tool)
async function loadRef() {
  if (S.fs) return;
  const [fs, oz] = await Promise.all([fetchJSON(HERE + 'data/first_schedule.json'), fetchJSON(HERE + 'data/ozp_controls.json')]);
  S.fs = fs; S.ozp = oz;
}
const normUse = (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
function zoneKey(z) { return z.label === 'OU' && z.use ? `OU(${normUse(z.use)})` : z.label; }

// ---------------------------------------------------------------- map
let map, siteLayer, draftLayer, roadLayer, zoningImg, marker;
function initMap() {
  map = L.map('hdpMap', { zoomControl: true, doubleClickZoom: false }).setView([22.3185, 114.1700], 16);
  L.tileLayer('https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, minZoom: 10, attribution: '© Lands Department' }).addTo(map);
  L.tileLayer(`https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/label/hk/${isZh() ? 'tc' : 'en'}/WGS84/{z}/{x}/{y}.png`, { maxZoom: 20, maxNativeZoom: 19, minZoom: 10 }).addTo(map);
  map.attributionControl.addAttribution('Zoning © Town Planning Board');
  siteLayer = L.layerGroup().addTo(map); draftLayer = L.layerGroup().addTo(map); roadLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => onMapClick(e.latlng));
  map.on('dblclick', () => { if (S.mode === 'draw' && S.draft.length >= 3) finishDraw(); });
  map.on('moveend', refreshZoning);
  $('hdpZoning').addEventListener('change', refreshZoning);
  refreshZoning();
}
function refreshZoning() {
  const on = $('hdpZoning').checked && map.getZoom() >= 15;
  if (zoningImg) { map.removeLayer(zoningImg); zoningImg = null; }
  if (!on) return;
  const b = map.getBounds(), sz = map.getSize();
  const p0 = L.CRS.EPSG3857.project(b.getSouthWest()), p1 = L.CRS.EPSG3857.project(b.getNorthEast());
  const url = EXPORT_URL + '?' + new URLSearchParams({ bbox: `${p0.x},${p0.y},${p1.x},${p1.y}`, bboxSR: '3857', imageSR: '3857', size: `${sz.x},${sz.y}`, format: 'png32', transparent: 'true', layers: 'show:1015,16,1014,9,1013', f: 'image' });
  zoningImg = L.imageOverlay(url, b, { opacity: 0.55, interactive: false }).addTo(map);
}
function onMapClick(ll) {
  if (!ll) return;                                   // Leaflet turns Enter on the focused map into a 'click' with no latlng
  const [E, N] = toEN(ll.lat, ll.lng);
  if (S.mode === 'draw') { S.draft.push([E, N]); drawDraft(); return; }
  pickLot(E, N);
}
function drawDraft() {
  draftLayer.clearLayers();
  const lls = S.draft.map(([E, N]) => toLL(E, N));
  if (lls.length) L.polyline(lls.length > 2 ? [...lls, lls[0]] : lls, { color: '#c2410c', weight: 2, dashArray: '4 4' }).addTo(draftLayer);
  lls.forEach((p) => L.circleMarker(p, { radius: 4, color: '#c2410c', weight: 2, fillOpacity: 1 }).addTo(draftLayer));
  $('hdpFinish').disabled = S.draft.length < 3;
  $('hdpSiteArea').textContent = S.draft.length >= 3 ? `${fint(absArea(S.draft))} m²` : '';
}
function finishDraw() {
  const R = S.draft.slice(); S.draft = []; draftLayer.clearLayers(); $('hdpFinish').disabled = true;
  if (area(R) < 0) R.reverse();
  setURL({ poly: R.map(([E, N]) => `${E.toFixed(1)},${N.toFixed(1)}`).join(';'), e: null, n: null });
  loadSite(R, null);
}
function setMode(m) {
  S.mode = m; S.draft = []; drawDraft();
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('hdpDrawTools').hidden = m !== 'draw';
  $('hdpHint').textContent = T(m === 'draw' ? ['Click the corners of your site on the map, then Finish (or double-click).', '在地圖上逐一點選地盤的角點，然後按「完成」（或連按兩下）。']
    : ['Click a lot on the map. Lot boundaries and numbers come from the Town Planning Board\'s lot layer.', '在地圖上點選地段。地段界線及編號取自城市規劃委員會的地段圖層。']);
}

// ---------------------------------------------------------------- status line
function status(msg, kind = '') { const e = $('hdpStatus'); e.textContent = T(msg); e.className = 'hdp-status' + (kind ? ' ' + kind : ''); }

// ---------------------------------------------------------------- the site
async function pickLot(E, N) {
  // not a map point: ignore quietly. A headless wait such as waitForFunction("window.HDP && window.HDP.pickLot") calls the
  // function it gets back as pickLot(null), and null < 801000 is true, so a fresh page said 「該點不在香港範圍內」 (QA r4, 29 Nov).
  if (typeof E !== 'number' || typeof N !== 'number' || !isFinite(E) || !isFinite(N)) return;
  if (E < BOUNDS.E[0] || E > BOUNDS.E[1] || N < BOUNDS.N[0] || N > BOUNDS.N[1]) { status(['That point is outside Hong Kong.', '該點不在香港範圍內。'], 'err'); return; }
  status(['Looking up the lot…', '正在查詢地段…']);
  try {
    const fs = await features(LOT_URL, ptGeom(E, N));
    const f = fs.find((x) => geoRings(x.geometry).length);
    if (!f) { status(['No lot at this point (it may be a street or Government land). Use "Draw a site" instead.', '此點並無地段（可能是街道或政府土地）。請改用「繪畫地盤」。'], 'warn'); return; }
    const rings = geoRings(f.geometry);
    const R = rings.reduce((a, b) => (absArea(b) > absArea(a) ? b : a));
    if (area(R) < 0) R.reverse();
    const p = f.properties || {};
    setURL({ e: E.toFixed(1), n: N.toFixed(1), poly: null });
    await loadSite(R, { no: p.LOT_ABBR_NAME, en: p.LOT_FULLNAME_ENG, zh: p.LOT_FULLNAME_CHT, parts: rings.length });
  } catch (e) { console.warn(e); clearSite(false); status(['The lot service did not answer. Try again in a minute, or draw the site.', '地段服務未有回應，請稍後再試或自行繪畫地盤。'], 'err'); }
}

// forget the previous lot when a lookup fails (QA r4 R4-1): no stale card, warnings, figures, 3D or exports under the error.
// keepOutline leaves the new site's outline on the map, so the user sees which site could not be read.
function clearSite(keepOutline) {
  S.an = null; S.res = null; S.data = null;
  if (!keepOutline) { S.site = null; S.lot = null; siteLayer.clearLayers(); }
  roadLayer.clearLayers();
  $('hdpCard').innerHTML = `<p class="hdp-small">${T(['Nothing picked yet.', '尚未選取。'])}</p>`;
  $('hdpWarn').innerHTML = ''; $('hdpWarn').hidden = true;
  for (const id of ['hdpStreets', 'hdpFlags', 'hdpCtl', 'hdpBig', 'hdpMassNote', 'hdpClassEst']) { const el = $(id); if (el) el.innerHTML = ''; }
  document.querySelectorAll('.needs-site').forEach((el) => el.classList.add('locked'));
  if (view) view.active(false);
  $('hdp3d').hidden = true;
  setExports(false);
}

async function loadSite(R, lot) {
  S.site = R; S.lot = lot; S.res = null; S.data = null;
  siteLayer.clearLayers(); roadLayer.clearLayers();
  const lls = R.map(([E, N]) => toLL(E, N));
  L.polygon(lls, { color: '#c2410c', weight: 3, fillOpacity: 0.12 }).addTo(siteLayer);
  map.fitBounds(L.latLngBounds(lls).pad(0.9), { maxZoom: 19 });
  status(['Reading the zoning, the height control, amendments, streets and terrain…', '正在讀取用途地帶、高度管制、修訂、街道及地形…']);
  document.body.classList.add('hdp-busy');
  try {
    await loadRef();
    const [cE, cN] = centroid(R);
    const [zones, bhcs, plans, csdi, amends, s12a, roads, lots, dem] = await Promise.all([
      features(ZONE_URL, Object.assign(polyGeom(R), { outFields: 'OZP_PLAN_NO,ZONE_LABEL,ZONE_SPUSE_ENG,ZONE_SPUSE_CHT' })),
      features(BHC_URL, Object.assign(polyGeom(R), { outFields: 'OBJECTID,OZP_PLAN_NO,BHC_TYPE_CODE,BHC_VALUE' })),
      features(PLAN_URL, Object.assign(ptGeom(cE, cN), { returnGeometry: 'false' })),
      features(CSDI_PLAN_URL, Object.assign(ptGeom(cE, cN), { returnGeometry: 'false' })).catch(() => []),
      features(AMEND_URL, Object.assign(polyGeom(R), { returnGeometry: 'false' })).catch((e) => ({ error: e })),
      features(S12A_URL, Object.assign(polyGeom(R), { returnGeometry: 'false' })).catch((e) => ({ error: e })),
      features(RD_URL, Object.assign(envGeom(R, RD_BUF), { outFields: 'OBJECTID,STREETTYPE,ENGLISHSTREETNAME,CHINESESTREETNAME,STREETCODE' })),
      features(LOT_URL, Object.assign(envGeom(R, RD_BUF), { outFields: 'OBJECTID,LOT_ABBR_NAME' })),
      (() => { const [a, b, c, d] = ringBox(R); return loadDEM(a - 60, b - 60, c + 60, d + 60); })(),
    ]);
    const bh = await heightAreas(R, bhcs);
    S.data = { zones, bhcs: bh.keep, bhEdge: bh.edge, bhUnrefined: !!bh.unrefined, plans, csdi, amends, s12a, roads, lots, dem };
    analyseSite();
    document.querySelectorAll('.needs-site').forEach((e) => e.classList.remove('locked'));
    status(['Read. Check the site class and the inputs below; the result updates as you type.', '已讀取。請核對下面的地盤類別及輸入，結果會即時更新。'], 'ok');
  } catch (e) {
    console.warn(e);
    clearSite(true);
    status([`A government service did not answer (${e.message}). Try again in a minute.`, `政府資料服務未有回應（${e.message}），請稍後再試。`], 'err');
  } finally { document.body.classList.remove('hdp-busy'); }
}

// height-control areas that really cover the site (QA r3 N1, 29 Nov). The height layer (9) answers without geometry, so an
// "intersects" query also returns areas on neighbouring land that only touch the lot boundary (IL 7885 S.D: a 4-storey area
// overlapping it by 0 m2). Keep an area only if it covers points at least BH_INSET in from the site boundary; then, unless every
// area left holds the whole inset site ("within"), estimate each one's share from BH_PTS point queries and drop any under
// BH_MIN (5%). Dropped areas are returned as `edge` and named on the card as touching, not covering. A failed query keeps the
// unrefined list (share unknown), as before.
const BH_INSET = 1.5, BH_PTS = 20, BH_MIN = 0.05;
const oidOf = (f) => (f.properties && f.properties.OBJECTID != null ? f.properties.OBJECTID : f.id);
function edgeDist(x, y, R) { let d = Infinity; for (let j = 0; j < R.length; j++) { const a = R[j], b = R[(j + 1) % R.length]; d = Math.min(d, segDist(x, y, a[0], a[1], b[0], b[1])[0]); } return d; }
function hull(P) {
  const p = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
async function bhIds(geometry, geometryType, spatialRel) {
  const body = new URLSearchParams({ geometry: JSON.stringify(geometry), geometryType, inSR: '2326', spatialRel, outFields: 'OBJECTID', returnGeometry: 'false', f: 'json' });
  const j = await fetchJSON(BHC_URL, { method: 'POST', body });
  return new Set((j.features || []).map((f) => f.attributes && f.attributes.OBJECTID));
}
export async function heightAreas(R, feats) {
  if (!feats.length) return { keep: feats, edge: [] };
  try {
    let pts = sampleInside(R, 400).filter(([x, y]) => edgeDist(x, y, R) >= BH_INSET);
    if (!pts.length) pts = [centroid(R)];
    const sr = { wkid: 2326 }, H = hull(pts);
    const [inner, whole] = await Promise.all([
      bhIds({ points: pts, spatialReference: sr }, 'esriGeometryMultipoint', 'esriSpatialRelIntersects'),
      H.length >= 3 ? bhIds({ rings: [[...H, H[0]]], spatialReference: sr }, 'esriGeometryPolygon', 'esriSpatialRelWithin') : Promise.resolve(new Set()),
    ]);
    let keep = feats.filter((f) => inner.has(oidOf(f)));
    const edge = feats.filter((f) => !inner.has(oidOf(f)));
    if (keep.length && keep.every((f) => whole.has(oidOf(f)))) keep.forEach((f) => { f._share = 1; });
    else if (keep.length) {
      const step = Math.max(1, pts.length / BH_PTS), sub = [];
      for (let i = 0; i < pts.length && sub.length < BH_PTS; i += step) sub.push(pts[Math.floor(i)]);
      const hits = await Promise.all(sub.map(([x, y]) => bhIds({ x, y, spatialReference: sr }, 'esriGeometryPoint', 'esriSpatialRelIntersects')));
      for (const f of keep) f._share = hits.filter((s) => s.has(oidOf(f))).length / sub.length;
      edge.push(...keep.filter((f) => f._share < BH_MIN));
      keep = keep.filter((f) => f._share >= BH_MIN);
    }
    return { keep, edge };
  } catch (e) { console.warn(e); return { keep: feats, edge: [], unrefined: true }; }
}

// shares of the site under each feature, from sample points
function shares(R, feats, keyOf) {
  const pts = sampleInside(R), cnt = new Map(), polys = feats.map((f) => ({ f, rings: geoRings(f.geometry) }));
  // the height control layer (9) answers without geometry: its shares come from heightAreas() (f._share; null if unknown)
  if (feats.length && polys.every((p) => !p.rings.length)) {
    const seen = new Map(); for (const f of feats) { const k = keyOf(f); const s = f._share ?? null; if (!seen.has(k)) seen.set(k, { k, f, share: s }); else if (s != null) seen.get(k).share = Math.min(1, (seen.get(k).share || 0) + s); }
    return [...seen.values()].sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
  }
  for (const [x, y] of pts) {
    for (const { f, rings } of polys) if (rings.some((r) => inPoly(x, y, r))) { const k = keyOf(f); cnt.set(k, (cnt.get(k) || { f, n: 0 })); cnt.get(k).n++; break; }
  }
  return [...cnt.entries()].map(([k, v]) => ({ k, f: v.f, share: v.n / pts.length })).sort((a, b) => b.share - a.share);
}

// ---------------------------------------------------------------- streets and site class (estimate; the user confirms)
export function streetsFor(R, roads, lots, dem) {
  const own = R, others = lots.flatMap((f) => geoRings(f.geometry)).filter((r) => { const [x, y] = centroid(r); return !inPoly(x, y, own) || absArea(r) > absArea(own) * 1.5; });
  const lines = []; for (const f of roads) { const p = f.properties || {}; if (p.STREETTYPE === 'Tunnel') continue; for (const l of geoLines(f.geometry)) lines.push({ p, l }); }
  // group by street code (or name)
  const byStreet = new Map();
  for (const x of lines) { const k = x.p.STREETCODE || x.p.ENGLISHSTREETNAME || ('#' + x.p.OBJECTID); if (!byStreet.has(k)) byStreet.set(k, { key: k, p: x.p, lines: [] }); byStreet.get(k).lines.push(x.l); }
  const perim = R.reduce((s, p, i) => s + Math.hypot(R[(i + 1) % R.length][0] - p[0], R[(i + 1) % R.length][1] - p[1]), 0);
  const allRings = [...others];
  // boundary samples every 1 m
  const samples = [];
  for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L0));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, len: L0 / n }); }
  }
  const out = [];
  for (const st of byStreet.values()) {
    // width: perpendicular rays from centreline samples near the site to the first lot boundary on each side
    const widths = [], levels = []; let onLot = 0, nS = 0;
    for (const l of st.lines) for (let i = 0; i < l.length - 1; i++) {
      const [ax, ay] = l[i], [bx, by] = l[i + 1], L0 = Math.hypot(bx - ax, by - ay); if (L0 < 0.5) continue;
      const ux = (bx - ax) / L0, uy = (by - ay) / L0;
      for (let s = 1; s < L0; s += 2) {
        const x = ax + ux * s, y = ay + uy * s;
        const nearSite = R.some((p, j) => segDist(x, y, p[0], p[1], R[(j + 1) % R.length][0], R[(j + 1) % R.length][1])[0] < 25);
        if (!nearSite) continue;
        nS++;
        const carry = allRings.filter((r) => inPoly(x, y, r));          // lots the street runs inside (a private street on lot land)
        if (carry.length) onLot++;
        const hit = (dx, dy) => Math.min(rayHit(x, y, dx, dy, own, 30), ...allRings.filter((r) => !carry.includes(r)).map((r) => rayHit(x, y, dx, dy, r, 30)));
        const dl = hit(-uy, ux), dr = hit(uy, -ux);
        if (dl < Infinity && dr < Infinity) widths.push(dl + dr);
        if (dem) levels.push(dem.h(x, y));
      }
    }
    widths.sort((a, b) => a - b);
    const w = widths.length >= 3 ? widths[Math.floor(widths.length / 2)] : null;
    // frontage: boundary samples whose nearest point on this street is within reach and not behind another lot
    let front = 0; const fpts = [];
    const reach = Math.max(8, w ? w * 0.8 + 1.5 : 12);     // centrelines are often off the middle of the street reserve
    for (const sp of samples) {
      let best = [Infinity, 0, 0];
      for (const l of st.lines) { const d = lineDist(sp.x, sp.y, l); if (d[0] < best[0]) best = d; }
      if (best[0] > reach) continue;
      const blocked = allRings.some((r) => segCross([sp.x, sp.y], [best[1], best[2]], r) && !inPoly(sp.x, sp.y, r) && !inPoly(best[1], best[2], r));
      if (!blocked) { front += sp.len; fpts.push([sp.x, sp.y]); }
    }
    if (front < 1) continue;
    const p = st.p, name = p.ENGLISHSTREETNAME || '', nm = name.toUpperCase();
    const doubtful = p.STREETTYPE === 'Track' || p.STREETTYPE === 'Restricted Road' || /\b(LANE|PATH|STEPS|LADDER STREET)\b/.test(nm) || !name;
    out.push({ key: st.key, en: name || T(['(unnamed road)', '（未命名道路）']), zh: p.CHINESESTREETNAME || '', type: p.STREETTYPE, width: w, nW: widths.length,
      front, fpts, frontPct: 100 * front / perim, level: levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : null, doubtful, onLot: nS > 0 && onLot / nS > 0.3 });
  }
  out.sort((a, b) => b.front - a.front);
  return { streets: out, perim };
}
export function classify(streets) {
  // the estimate counts only streets that look like streets; doubtful ones are listed and flagged, the user decides
  const ok = streets.filter((s) => (s.width == null || s.width >= 4.5) && s.front >= 3 && !s.doubtful);
  const narrow = streets.filter((s) => s.width != null && s.width < 4.5);
  const flags = [];
  if (narrow.length) flags.push('narrow');
  if (streets.some((s) => s.doubtful)) flags.push('app124');
  if (streets.some((s) => s.width == null)) flags.push('width_unknown');
  if (streets.some((s) => s.onLot)) flags.push('on_lot');
  let cls = 'none';
  const pct = (n) => ok.slice(0, n).reduce((a, s) => a + s.frontPct, 0);
  // reg 18A: B and C are CORNER sites. Two counted streets form a corner when their frontages meet (within 6 m);
  // a through-site between two parallel streets is class A. Synthetic test streets carry no points and count as a corner.
  const meet = (a, b) => !a.fpts || !b.fpts || a.fpts.some(([x, y]) => b.fpts.some(([u, v]) => Math.hypot(x - u, y - v) < 6));
  const corner = ok.length >= 2 && ok.some((a, i) => ok.some((b, j) => j > i && meet(a, b)));
  if (ok.length >= 2 && !corner) { flags.push('not_corner'); return { cls: 'A', ok, narrow, flags }; }
  if (!ok.length) { flags.push('no_street'); }
  else if (ok.length === 1) cls = 'A';
  else if (ok.length === 2) { cls = pct(2) >= 40 ? 'B' : 'A'; if (cls === 'A') flags.push('front40'); }
  else { if (pct(ok.length) >= 60) cls = 'C'; else { flags.push('front60'); cls = pct(2) >= 40 ? 'B' : 'A'; if (cls === 'A') flags.push('front40'); } }
  return { cls, ok, narrow, flags };
}

const NOTES_H = /\d+(\.\d+)?\s*(storeys?|mPD|metres above Principal Datum)/i;   // a height figure written in a Notes quote
const H_CHECK = {
  sub_area: ['it differs by sub-area within this zone', '同一地帶內按分區而有所不同'],
  location: ['it depends on where in the zone the site is', '視乎地盤在地帶內的位置而定'],
  range: ['it is a range across the zone', '在地帶內為一個範圍'],
  not_captured: ['the tool does not hold that figure yet', '本工具尚未載入該數字'],
};
// plain-text height control for the card, the PDF and the GeoJSON: the plan's figure(s) and the Notes' figure, never a raw code
function heightText(bhc, vrec) {
  const parts = bhc.codes.map((c) => ({ BHCB: `${c.value} mPD`, BHCS: T([`${c.value} storey${+c.value === 1 ? '' : 's'}`, `${c.value} 層`]), BHCN: T(['in the Notes', '見《註釋》']), NBA: T(['non-building area', '非建築用地']) }[c.code] || `${c.code} ${c.value}`) + T([' (plan)', '（圖則）']) + (bhc.codes.length > 1 && c.share != null ? ` ${Math.round(c.share * 100)}%` : ''));
  const n = bhc.notes;
  if (n && n.relax) parts.push(T([`${n.mpd} mPD in the Notes for a site of ${n.relax} m² or more (replaces the plan figure)`, `《註釋》：地盤面積 ${n.relax} 平方米或以上可達 ${n.mpd} mPD（取代圖則數字）`]));
  else if (n) {
    const cp = n.carports === 'above' ? T([' above carports', '（停車間以上）']) : n.carports === 'incl' ? T([' including carports', '（包括停車間）']) : '';
    const v = [n.storeys != null ? T([`${n.storeys} storeys${cp}`, `${n.storeys} 層${cp}`]) : null, n.mpd != null ? `${n.mpd} mPD` : null].filter(Boolean).join(T([' and ', ' 及 ']));
    parts.push(T([`in the Notes: ${v}${n.existing ? ', or the existing building if taller' : ''}`, `《註釋》：${v}${n.existing ? '，或現有建築物高度（以較高者為準）' : ''}`]));
  }
  if (bhc.small) parts.push(T([`the Notes allow ${bhc.small.mpd} mPD only on sites of ${bhc.small.min} m² or more; this site is smaller`, `《註釋》只准地盤面積 ${bhc.small.min} 平方米或以上達 ${bhc.small.mpd} mPD；此地盤較小`]));
  if (bhc.check) parts.push(T([`set in the Notes, but ${T(H_CHECK[bhc.check])}: check the Notes`, `《註釋》有訂明，但${T(H_CHECK[bhc.check])}：請查閱《註釋》`]));
  if (parts.length) return parts.join(' · ');
  return vrec ? T(['None on the plan or in the Notes', '圖則及《註釋》均無訂明']) : T(['None shown on the plan; the Notes may set one: check them', '圖則上並無顯示；《註釋》或有訂明，請查閱']);
}

function analyseSite() {
  const R = S.site, D = S.data, A = absArea(R);
  const zs = shares(R, D.zones, (f) => { const p = f.properties; return `${p.OZP_PLAN_NO}|${p.ZONE_LABEL}|${normUse(p.ZONE_SPUSE_ENG)}`; });
  const bh = shares(R, D.bhcs, (f) => { const p = f.properties; return `${p.BHC_TYPE_CODE}|${p.BHC_VALUE}`; });
  const st = streetsFor(R, D.roads, D.lots, D.dem);
  const cl = classify(st.streets);
  const [cE, cN] = centroid(R);
  const levs = cl.ok.map((s) => s.level).filter((x) => x != null);
  const streetLevel = levs.length ? Math.min(...levs) : D.dem.h(cE, cN);
  const zone = zs[0] ? { plan: zs[0].f.properties.OZP_PLAN_NO, label: zs[0].f.properties.ZONE_LABEL, use: zs[0].f.properties.ZONE_SPUSE_ENG, useZh: zs[0].f.properties.ZONE_SPUSE_CHT, share: zs[0].share } : null;
  const planRec = D.plans.map((f) => f.properties).find((p) => zone && p.OZP_PLAN_NO === zone.plan) || (D.plans[0] && D.plans[0].properties) || null;
  // height control: lowest mPD over the site; storeys; Notes / non-building area noted
  const bhc = { mpd: null, storeys: null, codes: bh.map((b) => ({ code: b.f.properties.BHC_TYPE_CODE, value: b.f.properties.BHC_VALUE, share: b.share })) };
  const bhLabel = (p) => ({ BHCB: `${p.BHC_VALUE} mPD`, BHCS: T([`${p.BHC_VALUE} storey${+p.BHC_VALUE === 1 ? '' : 's'}`, `${p.BHC_VALUE} 層`]), BHCN: T(['height in the Notes', '《註釋》高度']), NBA: T(['non-building area', '非建築用地']) }[p.BHC_TYPE_CODE] || `${p.BHC_TYPE_CODE} ${p.BHC_VALUE}`);
  const keptKeys = new Set(bhc.codes.map((c) => `${c.code}|${c.value}`));   // the same figure may also cover the site through another polygon
  const edgeProps = (D.bhEdge || []).map((f) => f.properties || {}).filter((p) => !keptKeys.has(`${p.BHC_TYPE_CODE}|${p.BHC_VALUE}`));
  // a non-building area is not a height control and can be on the lot itself (QA r4 R4-3, IL 781 S.C ss.1 RP): listed on its own
  bhc.edge = [...new Set(edgeProps.filter((p) => p.BHC_TYPE_CODE !== 'NBA').map(bhLabel))];
  bhc.nbaEdge = edgeProps.some((p) => p.BHC_TYPE_CODE === 'NBA');
  bhc.unrefined = !!D.bhUnrefined;
  for (const b of bhc.codes) { const v = parseFloat(b.value); if (b.code === 'BHCB' && isFinite(v)) bhc.mpd = bhc.mpd == null ? v : Math.min(bhc.mpd, v); if (b.code === 'BHCS' && isFinite(v)) bhc.storeys = bhc.storeys == null ? v : Math.min(bhc.storeys, v); }
  // curated record and staleness
  const tbl = S.ozp.plans[zone && zone.plan];
  let rec = null, ozpState = 'not_covered';
  if (tbl) {
    const live = planRec ? planRec.GAZ_DATE : null;
    if (live == null || live !== tbl.gaz_ms) ozpState = 'stale';
    else {
      rec = tbl.zones[zoneKey(zone)] || tbl.zones[zone.label] || null;
      ozpState = rec ? rec.status : 'label_missing';
    }
  } else if (zone) {
    // a newer plan number for an area the pilot covers means the table is out of date
    const same = Object.keys(S.ozp.plans).find((k) => k.split('/').slice(0, 2).join('/') === zone.plan.split('/').slice(0, 2).join('/'));
    if (same) ozpState = 'stale';
  }
  // a "no plot ratio in the Notes" result only stands for zones meant for building development; open space, G/IC, green belt,
  // railway, petrol filling station, annotations not in the Notes (URA, MRDJ...) and CDA (needs a Master Layout Plan) do not compute
  const DEV = /^(R\([A-E]\)\d*|C(\(\d+\))?|C\/R(\(\d+\))?|I(\(\d+\))?|OU\((MIXED USE|BUSINESS|COMMERCIAL|HOTEL|RESIDENTIAL)[^)]*\))$/;
  const ozpRec = ozpState === 'stale' ? { status: 'stale' } : (rec ? Object.assign({}, rec, { devZone: !!(zone && DEV.test(zoneKey(zone)) && !/not a zone/i.test(rec.quote || '')) }) : rec);
  // heights written in the Notes (QA r2 M1, 29 Nov): the lower of the Notes and the plan figure is used; a two-tier relaxation
  // (S/H3/34 R(A)6-8: higher mPD for sites of 400 m2 or more) replaces the plan figure; a Notes height the tool cannot apply
  // to the whole label (by sub-area, by location, a range, or a figure the table does not hold) stops the result.
  bhc.plan = { mpd: bhc.mpd, storeys: bhc.storeys }; bhc.notes = null; bhc.check = null; bhc.small = null;
  const vrec = rec && rec.status === 'verified' && ozpState === 'verified' ? rec : null;
  if (vrec) {
    if (vrec.bh_check) bhc.check = vrec.bh_check;
    else if (vrec.bh_mpd_if_site_m2 != null) {
      if (A >= vrec.bh_mpd_if_site_m2 && vrec.bh_mpd != null) { bhc.notes = { mpd: vrec.bh_mpd, relax: vrec.bh_mpd_if_site_m2 }; bhc.mpd = vrec.bh_mpd; }
      else bhc.small = { mpd: vrec.bh_mpd, min: vrec.bh_mpd_if_site_m2 };
    } else if (vrec.bh_mpd != null || vrec.bh_storeys != null) {
      bhc.notes = { mpd: vrec.bh_mpd ?? null, storeys: vrec.bh_storeys ?? null, carports: vrec.bh_carports || null, existing: !!vrec.existing_greater };
      if (vrec.bh_mpd != null) bhc.mpd = bhc.mpd == null ? vrec.bh_mpd : Math.min(bhc.mpd, vrec.bh_mpd);
      if (vrec.bh_storeys != null) bhc.storeys = bhc.storeys == null ? vrec.bh_storeys : Math.min(bhc.storeys, vrec.bh_storeys);
    } else if (NOTES_H.test(vrec.quote || '') || bhc.codes.some((c) => c.code === 'BHCN')) bhc.check = 'not_captured';
  }
  bhc.text = heightText(bhc, vrec);
  const amends = Array.isArray(D.amends) ? D.amends.map((f) => f.properties) : null;
  const s12a = Array.isArray(D.s12a) ? D.s12a.map((f) => f.properties) : null;
  S.an = { A, zs, zone, planRec, tbl, rec: ozpRec, ozpState, bhc, st, cl, streetLevel, amends, s12a };
  // defaults for the inputs
  const I = S.inputs;
  I.cls = cl.cls; I.ground = Math.round(streetLevel * 10) / 10;
  // default use (QA r2 M2): C and I zones and OU Business / Commercial / Hotel / Industrial are non-domestic (their schedules have
  // no Flat use); only OU Mixed Use defaults to composite; OU names that start with "Residential" stay domestic.
  const ouUse = zone && /^OU/.test(zone.label) ? normUse(zone.use) : '';
  I.use = zone && /^(C|I)(\(|$)/.test(zone.label) ? 'nondom' : /^RESIDENTIAL/.test(ouUse) ? 'dom' : /MIXED/.test(ouUse) ? 'comp' : /BUSINESS|COMMERCIAL|HOTEL|INDUSTR/.test(ouUse) ? 'nondom' : 'dom';
  I.h = bhc.mpd != null ? Math.max(3, Math.floor(bhc.mpd - I.ground)) : (bhc.storeys != null ? Math.round(bhc.storeys * 3.15) : 100);
  // QA r4 R4-6 (IL 3092 RP: 185 mPD and a 1-storey area): when both apply, start at the lower one, so the default height is not
  // above the storey cap (which made the tool say "You typed 90 m" before anyone typed). Same storey x tower floor height as hCap.
  if (bhc.mpd != null && bhc.storeys != null) I.h = Math.max(3, Math.min(I.h, Math.round(bhc.storeys * (I.use === 'nondom' ? 4 : 3.15))));
  I.lease = {}; I.dedArea = 0; I.concPct = 0;
  writeInputs(); renderCard(); renderStreets(); recompute();
  drawRoads(st.streets);
}
function drawRoads(streets) {
  roadLayer.clearLayers();
  const keys = new Set(streets.map((s) => s.key));
  for (const f of S.data.roads) { const p = f.properties || {}; const k = p.STREETCODE || p.ENGLISHSTREETNAME || ('#' + p.OBJECTID); if (!keys.has(k)) continue;
    for (const l of geoLines(f.geometry)) L.polyline(l.map(([E, N]) => toLL(E, N)), { color: '#2f6f9f', weight: 2, dashArray: '6 4', interactive: false }).addTo(roadLayer); }
}

// ---------------------------------------------------------------- the lot card
const ZONE_ZH = { 'R(A)': '住宅（甲類）', 'R(B)': '住宅（乙類）', 'R(C)': '住宅（丙類）', 'R(D)': '住宅（丁類）', 'R(E)': '住宅（戊類）', C: '商業', CDA: '綜合發展區', 'G/IC': '政府、機構或社區', O: '休憩用地', OU: '其他指定用途', GB: '綠化地帶', I: '工業', 'C/R': '商業／住宅', V: '鄉村式發展', U: '未決定用途' };
const ZONE_EN = { 'R(A)': 'Residential (Group A)', 'R(B)': 'Residential (Group B)', 'R(C)': 'Residential (Group C)', 'R(D)': 'Residential (Group D)', 'R(E)': 'Residential (Group E)', C: 'Commercial', CDA: 'Comprehensive Development Area', 'G/IC': 'Government, Institution or Community', O: 'Open Space', OU: 'Other Specified Uses', GB: 'Green Belt', I: 'Industrial', 'C/R': 'Commercial/Residential', V: 'Village Type Development', U: 'Undetermined' };
function zoneName(z) {
  if (!z) return '-';
  const base = z.label.replace(/\(\d+\)$|\d+$/, ''), sub = z.label.slice(base.length);
  const nm = T([ZONE_EN[base] || z.label, ZONE_ZH[base] || z.label]) + (sub ? ' ' + sub : '');
  return z.label === 'OU' ? `${nm}「${isZh() ? (z.useZh || z.use) : String(z.use || '').replace(/\s+/g, ' ')}」` : `${nm} "${z.label}"`.replace(/"([^"]+)"$/, isZh() ? '「$1」' : '"$1"');
}
function renderCard() {
  const a = S.an, p = a.planRec, el = $('hdpCard');
  const rows = [];
  const add = (k, v) => rows.push(`<div><dt>${T(k)}</dt><dd>${v}</dd></div>`);
  add(['Lot', '地段'], S.lot ? `${esc(T([S.lot.no, S.lot.zh || S.lot.no]))}${S.lot.parts > 1 ? T([` (largest of ${S.lot.parts} parts)`, `（${S.lot.parts} 部分中最大者）`]) : ''}` : T(['Drawn site (no lot)', '自繪地盤（非地段）']));
  add(['Site area', '地盤面積'], `${fint(a.A)} m² <small>${T(['from the boundary drawn', '按所示界線計算'])}</small>`);
  add(['Plan', '圖則'], p ? `${esc(p.OZP_PLAN_NO)} ${esc(T([p.NAME_ENG, p.NAME_CHT]))} <small>${T(['gazetted', '刊憲'])} ${day(p.GAZ_DATE)}${p.SECT ? `, s.${esc(p.SECT)}` : ''}</small>` : '-');
  add(['Zone', '用途地帶'], a.zone ? `${esc(zoneName(a.zone))}${a.zs.length > 1 ? ` <small>${Math.round(a.zone.share * 100)}%</small>` : ''}` : T(['Not zoned on a statutory plan here', '此處不在法定圖則用途地帶內']));
  add(['Height control', '高度管制'], esc(a.bhc.text));
  const notes = a.tbl ? a.tbl.bundle : (p ? `https://www.ozp.tpb.gov.hk/api/plan/Spatial?planNo=${encodeURIComponent(p.OZP_PLAN_NO)}&type=geo` : null);
  add(['Notes', '《註釋》'], notes ? `<a href="${esc(notes)}" rel="noopener">${T(['Plan bundle with the Notes (zip, TPB)', '附《註釋》的圖則資料包（zip，城規會）'])}</a> · <a href="https://www.ozp.tpb.gov.hk/" rel="noopener">${T(['Statutory Planning Portal', '法定規劃綜合網站'])}</a>` : '-');
  el.innerHTML = `<dl>${rows.join('')}</dl>`;
  // warnings
  const w = [];
  if (a.zs.length > 1) w.push(T([`The site spans ${a.zs.length} zones (${a.zs.map((z) => `${z.f.properties.ZONE_LABEL} ${Math.round(z.share * 100)}%`).join(', ')}). The tool uses the largest; each zone's part is controlled separately.`, `地盤橫跨 ${a.zs.length} 個用途地帶（${a.zs.map((z) => `${z.f.properties.ZONE_LABEL} ${Math.round(z.share * 100)}%`).join('、')}）。本工具採用面積最大者；各地帶部分須分別計算。`]));
  if (a.bhc.check) w.push(T([`The Notes set a building height for this zone, but ${T(H_CHECK[a.bhc.check])}. Not computed, because the B(P)R figures depend on the building height. Check the Notes.`, `《註釋》為此地帶訂明了建築物高度，但${T(H_CHECK[a.bhc.check])}。由於《建築物（規劃）規例》的數字取決於建築物高度，因此不作計算。請查閱《註釋》。`]));
  if (a.bhc.codes.length > 1) {
    const part = a.bhc.codes.some((c) => c.share != null && c.share < 0.95);
    w.push(T([part ? 'More than one height control covers parts of the site (shares shown above, estimated from points inside the site); the tool applies the lowest to the whole site, which understates the part under the higher limit.' : 'More than one height control applies over the site; the tool uses the lowest of each kind.',
      part ? '地盤不同部分受多於一項高度管制（上方所示比例按地盤內的取樣點估計）；本工具以最低者適用於整個地盤，因此會低估較高限制部分的潛力。' : '地盤受多於一項高度管制，本工具採用每類中最低者。']));
  }
  if (a.bhc.edge && a.bhc.edge.length) w.push(T([`A height control on neighbouring land touches the site edge but covers under 5% of it, so it is not applied: ${a.bhc.edge.join(', ')}.`, `鄰近土地的高度管制只觸及地盤邊界，覆蓋少於地盤的 5%，因此不予採用：${a.bhc.edge.join('、')}。`]));
  if (a.bhc.nbaEdge) w.push(T(['A non-building area on the plan reaches the site at its edge (under 5% of the site by the tool\'s estimate from sample points). Part of it may be on the lot itself, and no building is allowed on it: check the Plan.', '圖則上的非建築用地伸延至地盤邊緣（按本工具的取樣點估計少於地盤的 5%）。其中部分可能位於地段之內，而該部分不得興建建築物：請查閱圖則。']));
  if (a.bhc.unrefined && a.bhc.codes.length) w.push(T(['Height areas not confirmed: the check of which height-control areas really cover the site did not finish, so an area that only touches the edge may be listed above. Try again in a minute, or check the Plan.', '高度管制範圍未經確認：未能完成核查哪些高度管制範圍真正覆蓋地盤，上方所列或包括只觸及邊界的範圍。請稍後再試，或查閱圖則。']));
  if (a.amends && a.amends.length) w.push(T([`Draft amendment on this site: item ${a.amends.map((x) => `${x.AMEND_ITEM_NO} (${x.OLD_ZONE} to ${x.NEW_ZONE}, ${x.OZP_PLAN_NO})`).join('; ')}. The plan is changing: check the amendment plan and its Notes.`, `此地盤有圖則修訂項目：${a.amends.map((x) => `${x.AMEND_ITEM_NO}（${x.OLD_ZONE} 改為 ${x.NEW_ZONE}，${x.OZP_PLAN_NO}）`).join('；')}。圖則正在修訂，請查閱修訂圖則及其《註釋》。`]));
  if (p && (p.REPN_START_DATE || p.FRPN_START_DATE) && (p.REPN_END_DATE == null || p.REPN_END_DATE > Date.now() - 365 * 864e5)) w.push(T([`This plan was exhibited for representations from ${day(p.REPN_START_DATE || p.FRPN_START_DATE)}. Draft changes may not yet be in force.`, `此圖則由 ${day(p.REPN_START_DATE || p.FRPN_START_DATE)} 起展示以供提出申述，草擬修訂未必已經生效。`]));
  if (p && String(p.SECT || '').trim() === '5') w.push(T(['This is a draft plan (exhibited under section 5 of the Town Planning Ordinance).', '此為草圖（根據《城市規劃條例》第 5 條展示）。']));
  if (a.s12a && a.s12a.length) w.push(T([`Rezoning request(s) under s.12A touch this site: ${a.s12a.slice(0, 4).map((x) => `${x.APP_CASE_NO} (received ${day(x.RECV_DATE)})`).join(', ')}. Check their decisions on the TPB website.`, `有第 12A 條改劃申請涉及此地盤：${a.s12a.slice(0, 4).map((x) => `${x.APP_CASE_NO}（${day(x.RECV_DATE)} 收到）`).join('、')}。請到城規會網站查閱其決定。`]));
  if (a.amends == null || a.s12a == null) w.push(T(['The amendment check could not be completed (service did not answer).', '未能完成修訂查核（服務未有回應）。']));
  $('hdpWarn').innerHTML = w.map((x) => `<li>${esc(x)}</li>`).join('');
  $('hdpWarn').hidden = !w.length;
}

function renderStreets() {
  const { st, cl } = S.an;
  const rows = st.streets.map((s) => `<tr${s.width != null && s.width < 4.5 ? ' class="bad"' : ''}><td>${esc(isZh() && s.zh ? s.zh : s.en)}${s.doubtful ? ' <sup>*</sup>' : ''}${s.onLot ? ` <small>${T(['(on lot land)', '（位於地段土地）'])}</small>` : ''}</td><td>${s.width != null ? f1(s.width) + ' m' : '?'}</td><td>${f1(s.front)} m · ${Math.round(s.frontPct)}%</td></tr>`).join('');
  $('hdpStreets').innerHTML = st.streets.length ? `<table><thead><tr><th>${T(['Street', '街道'])}</th><th>${T(['Width (est.)', '闊度（估計）'])}</th><th>${T(['Frontage', '臨街長度'])}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p>${T(['No street found next to the site.', '地盤旁找不到街道。'])}</p>`;
  const FL = {
    narrow: ['A street under 4.5 m wide does not count for the site class (reg 18A); a new building must keep 2.25 m from its centre line (reg 26).', '闊度少於 4.5 米的街道不計入地盤類別（第 18A 條）；新建築物須與其中線保持 2.25 米距離（第 26 條）。'],
    on_lot: ['A street here runs on lot land (a private street). It counts for the site class only if it is a "specified street" under reg 18A(3), e.g. one the lease requires to be surrendered or with a right of way: check the lease. A street inside the lot is left out of the site area (reg 23(2)(a)), but the area shown here is the whole lot polygon, so the GFA may be too high.', '此處有街道位於地段土地上（私家街）。只有屬第 18A(3) 條的「指明街道」（例如地契規定須交還，或享有通行權）方可計入地盤類別，請查閱地契。地段內的街道不計入地盤面積（第 23(2)(a) 條），但此處顯示的面積為整個地段多邊形，總樓面面積或因此偏高。'],
    app124: ['* May not count as a street, so left out of the estimate: lanes, paths, tracks, restricted roads and unnamed roads need checking against reg 18A(3) and APP-124 (a "specified street"); a service lane is left out of the site area (reg 23(2)(a)).', '* 未必可作街道計算，因此估計時不計：里、徑、小路、限制道路及未命名道路須按第 18A(3) 條及 APP-124 核實是否「指明街道」；後巷不計入地盤面積（第 23(2)(a) 條）。'],
    width_unknown: ['"?" = the width could not be estimated from the lot boundaries; it was counted as 4.5 m or more. Check it.', '「?」= 未能由地段界線估計闊度，暫作 4.5 米或以上計算，請核實。'],
    not_corner: ['The site fronts more than one street but the frontages do not meet at a corner (a through-site): class A, since B and C are corner sites (reg 18A(1)).', '地盤臨多於一條街，但臨街部分並不在角位相交（即前後臨街地盤）：屬甲類，因乙類及丙類均為角位地盤（第 18A(1) 條）。'],
    front40: ['Two streets, but less than 40% of the boundary fronts them: a corner site is then class A, not B (reg 18A(2)(a)).', '臨兩條街，但臨街部分少於界線的 40%：角位地盤因此屬甲類而非乙類（第 18A(2)(a) 條）。'],
    front60: ['Three streets, but less than 60% of the boundary fronts them: not class C (reg 18A(2)(b)).', '臨三條街，但臨街部分少於界線的 60%：不屬丙類（第 18A(2)(b) 條）。'],
    no_street: ['No street of 4.5 m or more found: not a class A, B or C site. The Building Authority decides the height, site coverage and plot ratio (reg 19(3)).', '找不到 4.5 米或以上的街道：不屬甲、乙或丙類地盤，高度、上蓋面積及地積比率由建築事務監督決定（第 19(3) 條）。'],
  };
  $('hdpFlags').innerHTML = cl.flags.map((f) => `<li>${esc(T(FL[f]))}</li>`).join('');
  $('hdpClassEst').textContent = cl.cls === 'none' ? T(['Estimate: none of A, B or C', '估計：非甲、乙、丙類']) : T([`Estimate: class ${cl.cls}`, `估計：${{ A: '甲', B: '乙', C: '丙' }[cl.cls]}類`]);
}

// ---------------------------------------------------------------- inputs
const num = (id) => { const v = $(id).value.trim(); return v === '' ? null : +v; };
function writeInputs() {
  const I = S.inputs;
  $('hdpCls').value = I.cls; $('hdpUse').value = I.use; $('hdpH').value = I.h; $('hdpGround').value = I.ground;
  $('hdpNdPR').value = I.ndPRcomp; $('hdpDed').value = I.dedArea || ''; $('hdpConc').value = I.concPct; $('hdpConcOut').textContent = I.concPct + '%';
  $('hdpPodH').value = I.podiumH; $('hdpFfPod').value = I.ffPod; $('hdpFfTower').value = I.use === 'nondom' ? 4 : 3.15; I.ffTower = +$('hdpFfTower').value;
  for (const k of ['pr', 'gfa', 'sc', 'mpd']) $('hdpLease_' + k).value = '';
  syncUse();
}
function readInputs() {
  const I = S.inputs;
  I.cls = $('hdpCls').value; I.use = $('hdpUse').value; I.h = num('hdpH') ?? I.h; I.ground = num('hdpGround') ?? I.ground;
  I.ndPRcomp = num('hdpNdPR') ?? 0; I.dedArea = num('hdpDed') ?? 0; I.concPct = +$('hdpConc').value; $('hdpConcOut').textContent = I.concPct + '%';
  I.podiumH = num('hdpPodH') ?? 0; I.ffPod = num('hdpFfPod') || 5; I.ffTower = num('hdpFfTower') || 3.15;
  I.lease = { pr: num('hdpLease_pr'), gfa: num('hdpLease_gfa'), sc: num('hdpLease_sc'), mpd: num('hdpLease_mpd') };
}
function syncUse() { const u = $('hdpUse').value; document.querySelectorAll('.hdp-comp').forEach((e) => { e.hidden = u !== 'comp'; }); document.querySelectorAll('.hdp-pod').forEach((e) => { e.hidden = u === 'dom'; }); }

// ---------------------------------------------------------------- compute + results
function recompute() {
  if (!S.an) return;
  readInputs();
  const I = S.inputs, a = S.an;
  // the height limit in metres above the (estimated) street level: plan / Notes mPD, the lease mPD typed in, storeys x floor height (QA r3 N5)
  const caps = [a.bhc.mpd != null ? a.bhc.mpd - I.ground : null, I.lease.mpd != null ? I.lease.mpd - I.ground : null, a.bhc.storeys != null ? Math.round(a.bhc.storeys * (I.ffTower || 3.15)) : null].filter((x) => x != null);
  const hCap = caps.length ? Math.min(...caps) : null;
  const res = compute({ hCap, fs: S.fs, cls: I.cls, use: I.use, siteArea: a.A, h: I.h, ndPRcomp: I.ndPRcomp, dedArea: I.dedArea, ozp: a.rec, lease: I.lease,
    groundMPD: I.ground, bhMPD: a.bhc.mpd, bhStoreys: a.bhc.storeys, bhUnsettled: !!a.bhc.check, concPct: I.concPct, podiumH: I.podiumH, ffPod: I.ffPod, ffTower: I.ffTower });
  S.res = res;
  renderResult();
  if (view) view.update(S);
}
const OZP_MSG = {
  none: ['No curated figure: this plan is not in the pilot table yet. Check the Notes.', '未有整理數字：此圖則尚未納入試行表。請查閱《註釋》。'],
  not_covered: ['No curated figure: this plan is not in the pilot table yet. Check the Notes.', '未有整理數字：此圖則尚未納入試行表。請查閱《註釋》。'],
  stale: ['Stale: the plan in force is newer than the curated table. Not computed. Check the Notes.', '資料過時：現行圖則較整理表為新，不作計算。請查閱《註釋》。'],
  unverified: ['Unverified: the two readings of the Notes differ. Check the Notes.', '未核實：《註釋》的兩次獨立閱讀結果不一致。請查閱《註釋》。'],
  label_missing: ['This zone label is not in the curated table. Check the Notes.', '整理表內沒有此用途地帶。請查閱《註釋》。'],
  sub_area: ['The Notes set different figures for sub-areas inside this zone. Check the Notes for the sub-area of this site.', '《註釋》為此地帶內的分區訂明不同數字。請按此地盤所屬分區查閱《註釋》。'],
  on_plan: ['Limit shown on the Plan, not in the Notes. Check the Plan.', '限制顯示於圖則上，而非《註釋》內。請查閱圖則。'],
  no_limit: ['No plot ratio limit in the Notes for this zone (the B(P)R then governs on plot ratio; any height control still applies).', '《註釋》並無為此地帶訂明地積比率限制（地積比率因此以《建築物（規劃）規例》為準；如有高度管制仍然適用）。'],
  no_limit_other: ['No plot ratio in the Notes, but this zone is not mainly for building development (or is not a zone in the Notes, or needs a Master Layout Plan). Not computed: check the Notes, any scheme plan, and whether the use is permitted.', '《註釋》未有訂明地積比率，但此地帶並非主要作建築發展（或並非《註釋》內的用途地帶，或須提交總綱發展藍圖），不作計算。請查閱《註釋》、相關計劃圖，以及有關用途是否准許。'],
  gfa: ['A GFA cap, not a plot ratio, in the Notes (often for a whole zone). Check the Notes.', '《註釋》訂明的是總樓面面積上限而非地積比率（通常適用於整個地帶）。請查閱《註釋》。'],
  not_for_use: ['The Notes give no limit for this kind of building in this zone. Check the Notes.', '《註釋》並無為此地帶內此類建築物訂明限制。請查閱《註釋》。'],
};
function renderResult() {
  const r = S.res, a = S.an, I = S.inputs;
  const name = { bpr: ['B(P)R First Schedule', '《建築物（規劃）規例》附表一'], ozp: ['Outline Zoning Plan (Notes)', '分區計劃大綱圖（《註釋》）'], lease: ['Lease (your figures)', '地契（你輸入的數字）'] };
  const rows = r.rows.map((x) => {
    let v, note = '';
    if (x.key === 'bpr') {
      if (x.status === 'ba') { v = '-'; note = T(['Not a class A/B/C site: the Building Authority decides (reg 19(3)).', '非甲、乙、丙類地盤：由建築事務監督決定（第 19(3) 條）。']); }
      else { v = f2(x.pr); const bd = x.band.max_m == null ? T(['over 61 m', '61 米以上']) : T([`height band to ${x.band.max_m} m`, `高度級別至 ${x.band.max_m} 米`]); note = `${T([`Class ${I.cls}`, `${{ A: '甲', B: '乙', C: '丙' }[I.cls] || I.cls}類`])}${T([', ', '，'])}${bd}${I.use === 'comp' && r.composite ? T([`; reg 21(2): non-domestic ${f2(r.composite.nd)} + domestic ${f2(r.composite.dom)}`, `；第 21(2) 條：非住用 ${f2(r.composite.nd)} + 住用 ${f2(r.composite.dom)}`]) : ''}${x.ded ? T([`; + ${f2(x.ded)} for dedication (reg 22)`, `；另加 ${f2(x.ded)}（第 22 條撥出土地）`]) : ''}${x.sc != null ? T([`; site coverage ${f1(x.sc)}%`, `；上蓋面積 ${f1(x.sc)}%`]) : ''}`; }
    } else if (x.key === 'ozp') {
      if (x.pr != null) { v = f2(x.pr); note = `${esc(a.zone ? (a.zone.label === 'OU' ? (isZh() ? `OU「${a.zone.useZh || a.zone.use || ''}」` : zoneKey(a.zone)) : a.zone.label) : '')} ${T(['Notes', '《註釋》'])} ${esc((x.para || []).map((t) => (isZh() ? t.replace(/^Remarks\s*/, '備註 ') : t)).join(T([', ', '、'])))}${a.rec && a.rec.existing_greater ? T(['; or the existing building\'s figure if greater', '；或現有建築物的數字（以較大者為準）']) : ''}`; }
      else { v = '-'; note = T(OZP_MSG[x.status] || OZP_MSG.none); }
    } else {
      v = x.pr != null ? f2(x.pr) : '-'; note = x.user ? T(['As typed in. Lease terms can be stricter than the plan and the Regulations.', '按你輸入的數字。地契條款可較圖則及規例更嚴格。']) : T(['Unknown: check the lease. Type its figures in below if you have them.', '未知：請查閱地契。如有資料可在下面輸入。']);
    }
    return `<tr class="${x.governs ? 'gov' : ''}"><th scope="row">${T(name[x.key])}${x.governs ? ` <b>${T(['governs', '最低者'])}</b>` : ''}</th><td class="n">${v}</td><td>${note}</td></tr>`;
  }).join('');
  $('hdpCtl').innerHTML = `<table><thead><tr><th>${T(['Control', '管制'])}</th><th class="n">${T(['Max PR', '最高地積比率'])}</th><th>${T(['Basis', '依據'])}</th></tr></thead><tbody>${rows}</tbody></table>`;
  const box = $('hdpBig');
  if (!r.ok) {
    box.innerHTML = `<p class="hdp-none">${r.warn.includes('bh_unsettled') ? T(['Not computed. The Notes set a building height the tool cannot apply here (see the lot card above), and the B(P)R figures depend on the height.', '未作計算。《註釋》訂明的建築物高度本工具未能在此應用（見上方地段資料），而《建築物（規劃）規例》的數字取決於建築物高度。']) : T(['Not computed. One of the controls above could not be settled from the data: see its note.', '未作計算。上表其中一項管制未能由資料確定，請參閱其說明。'])}</p>`;
    $('hdpMassNote').textContent = ''; setExports(false); return;
  }
  const gov = { bpr: T(['the B(P)R', '《建築物（規劃）規例》']), ozp: T(['the OZP', '分區計劃大綱圖']), lease: T(['your lease figure', '你輸入的地契數字']) }[r.gov];
  const m = r.mass;
  box.innerHTML = `<div class="hdp-kpi"><div><b>${f2(r.pr)}</b><span>${T(['plot ratio', '地積比率'])}</span></div><div><b>${fint(r.gfa)}</b><span>${T(['m² GFA', '平方米總樓面面積'])}</span></div><div><b>${r.sc != null ? f1(r.sc) + '%' : '-'}</b><span>${T(['site coverage', '上蓋面積'])}</span></div><div><b>${f1(m.height)} m</b><span>${T(['massing height', '體量高度'])} · ${f1(m.topMPD)} mPD</span></div></div>
    <p class="hdp-gov">${T([`Governed by ${gov}: the lowest of the controls shown.`, `以${gov}為準：即上表各項管制中最低者。`])}</p>
    <p class="hdp-gov hdp-ind">${T(['Indicative only. The use must also be permitted under the Notes (some need planning permission), the lease can be stricter, and the Building Authority decides.', '只供參考。有關用途亦須為《註釋》所准許（部分須申請規劃許可），地契可能更嚴格，最終由建築事務監督決定。'])}</p>`;
  const w = [];
  if (r.warn.includes('h_capped')) w.push(T([`The building height set below (${I.h} m) is above the height limit here (about ${f1(r.hUsed)} m above the street, from the plan, the Notes or the lease). The First Schedule row is read at the limit, not at ${I.h} m. A taller building would first need the Town Planning Board's permission for a minor relaxation.`, `下面設定的建築物高度（${I.h} 米）高於此處的高度限制（按圖則、《註釋》或地契，約為街道以上 ${f1(r.hUsed)} 米）。附表一按該限制讀取，而非按 ${I.h} 米。如要建得更高，須先向城市規劃委員會申請略為放寬限制。`]));
  const fit = m.fitGFA != null ? T([` About ${fint(m.fitGFA)} m² (plot ratio ${f2(m.fitPR)}) fits within the limit at this site coverage and floor height; the figure above may not be achievable.`, `以此上蓋面積及層高計，約 ${fint(m.fitGFA)} 平方米（地積比率 ${f2(m.fitPR)}）可容納於限制之內；上述數字未必能夠達到。`]) : '';
  if (r.warn.includes('over_height')) w.push(T([`The massing reaches ${f1(m.topMPD)} mPD, above the ${f1(m.capMPD)} mPD limit. At this site coverage the GFA does not fit under the height limit${I.concPct ? ', and the assumed disregarded GFA makes it taller' : ''}.`, `體量高至 ${f1(m.topMPD)} mPD，超出 ${f1(m.capMPD)} mPD 的限制。以此上蓋面積計，總樓面面積未能容納於高度限制之內${I.concPct ? '，而假設的不計樓面面積令建築物更高' : ''}。`]) + (r.warn.includes('over_storeys') ? '' : fit));
  if (r.warn.includes('over_storeys')) w.push(T([`The massing has ${(m.pod ? m.pod.floors : 0) + m.tower.floors} storeys, more than the ${a.bhc.storeys}-storey limit (plan or Notes). At this site coverage the GFA does not fit in that many storeys.`, `體量共 ${(m.pod ? m.pod.floors : 0) + m.tower.floors} 層，超出 ${a.bhc.storeys} 層的限制（圖則或《註釋》）。以此上蓋面積計，總樓面面積未能容納於該層數之內。`]) + fit);
  // QA r3 N3: only the Business schedules were checked to have no Flat use (S/K5/41, S/K9/30); OU(Hotel) lists Flat in Column 2
  const zk = a.zone ? zoneKey(a.zone) : '';
  if (I.use !== 'nondom' && /^OU\(BUSINESS/.test(zk)) w.push(T(["Flats are not among the uses in this zone's schedule in the Notes: a domestic or composite result here is only a what-if.", '此地帶的《註釋》用途表並無「分層住宅」：此處的住用或綜合用途結果只屬假設。']));
  else if (I.use !== 'nondom' && /^OU\((COMMERCIAL|HOTEL)/.test(zk)) w.push(T(["Flats are not always permitted in this zone: in some plans they are a Column 2 use that needs planning permission, in others they are not listed. A domestic or composite result here is only a what-if: check the schedule of uses in the Notes.", '此地帶未必准許「分層住宅」：部分圖則列為須申請規劃許可的第二欄用途，部分則沒有列出。此處的住用或綜合用途結果只屬假設，請查閱《註釋》的用途表。']));
  if (r.warn.includes('height_mismatch')) w.push(T([`The First Schedule row was read for a ${f1(r.hUsed)} m building, but the massing is ${f1(m.height)} m tall, which falls in another row of the Schedule. Set the building height to about ${Math.round(m.height)} m for a consistent result.`, `附表一按 ${f1(r.hUsed)} 米高的建築物讀取，但體量高 ${f1(m.height)} 米，屬附表另一級別。請把建築物高度調至約 ${Math.round(m.height)} 米，以取得一致結果。`]));
  $('hdpMassNote').innerHTML = (`<p>${T([`Massing: ${m.pod ? `podium ${m.pod.floors} floors of ${I.ffPod} m (${fint(m.pod.area)} m²), ` : ''}tower ${m.tower.floors} floors of ${I.ffTower} m on a ${fint(m.tower.plate)} m² plate (${r.sc != null ? f1(r.sc) : 40}% of the site); built floor area ${fint(r.built)} m²${I.concPct ? ` including ${I.concPct}% assumed disregarded GFA` : ''}. Ground (mean street level, estimated) ${f1(I.ground)} mPD.`,
    `體量：${m.pod ? `平台 ${m.pod.floors} 層，每層 ${I.ffPod} 米（${fint(m.pod.area)} 平方米），` : ''}塔樓 ${m.tower.floors} 層，每層 ${I.ffTower} 米，樓板 ${fint(m.tower.plate)} 平方米（地盤的 ${r.sc != null ? f1(r.sc) : 40}%）；建築樓面面積共 ${fint(r.built)} 平方米${I.concPct ? `，包括假設的 ${I.concPct}% 不計總樓面面積` : ''}。地面（街道平均水平，估計）${f1(I.ground)} mPD。`])}</p>` + w.map((x) => `<p class="hdp-w">${esc(x)}</p>`).join(''));
  setExports(true);
}
function setExports(on) { document.querySelectorAll('.hdp-exp').forEach((b) => { b.disabled = !on; }); }

// ---------------------------------------------------------------- 3D
let view = null, v3 = null;
async function show3D() {
  if (!S.res || !S.res.ok) return;
  $('hdp3d').hidden = false;
  status(['Loading the 3D model (buildings and terrain)…', '正在載入立體模型（建築物及地形）…']);
  try {
    if (!v3) v3 = await import('./view3d.js');
    if (!S.city) S.city = await loadCity();
    if (!view) view = v3.createView($('hdp3dCanvas'));
    view.setSite(S); view.resize(); view.update(S); view.active(true);
    status(['3D: drag to orbit, scroll or pinch to zoom.', '立體：拖動以旋轉，捲動或雙指以縮放。'], 'ok');
  } catch (e) { console.warn(e); status(['The 3D model could not load here.', '未能在此載入立體模型。'], 'err'); }
}
async function loadCity() {
  const [cE, cN] = centroid(S.site), h = 200, out = [], n = 2000;
  for (let off = 0; off < 20000; off += n) {
    const j = await fetchJSON(q(BLD_URL, { where: '1=1', geometry: `${cE - h},${cN - h},${cE + h},${cN + h}`, geometryType: 'esriGeometryEnvelope', outFields: 'OBJECTID,Status,BaseHeight,TopHeight', resultOffset: String(off), resultRecordCount: String(n), orderByFields: 'OBJECTID' }));
    const fs = j.features || []; out.push(...fs);
    if (fs.length < n && !(j.properties && j.properties.exceededTransferLimit)) break;
  }
  const dem = await loadDEM(cE - h - 10, cN - h - 10, cE + h + 10, cN + h + 10);
  const blds = [];
  for (const f of out) {
    const p = f.properties || {}; if (p.TopHeight == null) continue;
    for (const R of geoRings(f.geometry)) {
      const [x, y] = centroid(R); if (inPoly(x, y, S.site)) continue;      // the site itself is taken as cleared
      const top = +p.TopHeight, base = p.BaseHeight != null ? Math.min(+p.BaseHeight, dem.h(x, y)) : dem.h(x, y);
      if (top > base + 1) blds.push({ ring: R.map(([E, N]) => [E - cE, N - cN]), base, top });
    }
  }
  return { E0: cE, N0: cN, dem, blds, half: h };
}

// ---------------------------------------------------------------- exports
async function doExport(kind) {
  if (!S.res || !S.res.ok) return;
  const ex = await import('./exports.js');
  const ctx = { S, toLL, centroid, scaleRing, T, isZh, day, img3d: view ? view.snapshot() : null };
  const { blob, name } = await ex[kind](ctx);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  S.lastExport = { kind, name, size: blob.size, blob };
}

// ---------------------------------------------------------------- search
async function runSearch(qs) {
  const ul = $('hdpSugg'); ul.hidden = false; ul.innerHTML = `<li>${T(['Searching…', '搜尋中…'])}</li>`;
  const items = [];
  try { const arr = await fetchJSON(PLACE_URL + encodeURIComponent(qs), null, 1).catch(() => []); for (const r of (arr || []).slice(0, 6)) items.push({ t: isZh() ? (r.nameZH || r.nameEN) : (r.nameEN || r.nameZH), s: isZh() ? (r.addressZH || '') : (r.addressEN || ''), E: +r.x, N: +r.y }); } catch (e) { /* ignore */ }
  try {
    const d = await fetchJSON(`${ALS_URL}?q=${encodeURIComponent(qs)}&n=4`, { headers: { Accept: 'application/json' } }, 1);
    for (const s of (d.SuggestedAddress || []).slice(0, 4)) { const pa = s.Address.PremisesAddress, e = pa.EngPremisesAddress || {}, g = (pa.GeospatialInformation || {}); const [E, N] = toEN(+g.Latitude, +g.Longitude); items.push({ t: e.BuildingName || (e.EngStreet && `${e.EngStreet.BuildingNoFrom || ''} ${e.EngStreet.StreetName}`) || 'Address', s: (e.EngDistrict && e.EngDistrict.DcDistrict) || '', E, N }); }
  } catch (e) { /* ignore */ }
  ul.innerHTML = '';
  const ok = items.filter((x) => isFinite(x.E) && isFinite(x.N));
  if (!ok.length) { ul.innerHTML = `<li>${T(['Nothing found. Try another name, or click the map.', '找不到，請試另一名稱或直接點選地圖。'])}</li>`; return; }
  for (const it of ok) {
    const li = document.createElement('li'); li.tabIndex = 0; li.innerHTML = `${esc(it.t)}<small>${esc(it.s)}</small>`;
    const go = () => { ul.hidden = true; const ll = toLL(it.E, it.N); map.setView(ll, 19); setMode('lot'); pickLot(it.E, it.N); };
    li.addEventListener('click', go); li.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    ul.appendChild(li);
  }
}

// ---------------------------------------------------------------- URL state
function setURL(o) { try { const u = new URL(location.href); for (const [k, v] of Object.entries(o)) { if (v == null) u.searchParams.delete(k); else u.searchParams.set(k, v); } history.replaceState(null, '', u); } catch (e) { /* file:// */ } }
function fromURL() {
  const u = new URL(location.href), e = +u.searchParams.get('e'), n = +u.searchParams.get('n'), poly = u.searchParams.get('poly');
  if (poly) { const R = poly.split(';').map((s) => s.split(',').map(Number)).filter((p) => p.length === 2 && p.every(isFinite)); if (R.length >= 3) { map.setView(toLL(...centroid(R)), 18); loadSite(R, null); return true; } }
  if (e && n) { map.setView(toLL(e, n), 19); pickLot(e, n); return true; }
  return false;
}

// ---------------------------------------------------------------- wiring
function relabel() {                                 // option labels are written "English · 中文" in the page source
  document.querySelectorAll('#hdpInputs option, #hdpCls option').forEach((o) => { const t = o.textContent.split(' · '); if (t.length === 2) o.textContent = isZh() ? t[1] : t[0]; });
  const q = $('hdpQ'); if (q) { const t = q.placeholder.split(' · '); if (t.length === 2) q.placeholder = isZh() ? t[1] : t[0]; }
}
function init() {
  relabel(); initMap(); setMode('lot');
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('hdpFinish').addEventListener('click', finishDraw);
  $('hdpUndo').addEventListener('click', () => { S.draft.pop(); drawDraft(); });
  $('hdpSearch').addEventListener('submit', (e) => { e.preventDefault(); const v = $('hdpQ').value.trim(); if (v) runSearch(v); });
  document.querySelectorAll('#hdpInputs input, #hdpInputs select').forEach((el) => el.addEventListener('input', () => { if (el.id === 'hdpUse') { syncUse(); $('hdpFfTower').value = el.value === 'nondom' ? 4 : 3.15; } recompute(); }));
  $('hdpBtn3d').addEventListener('click', show3D);
  document.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', () => doExport(b.dataset.export).catch((e) => { console.warn(e); status(['The export failed.', '匯出失敗。'], 'err'); })));
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => { const [E, N] = b.dataset.demo.split(',').map(Number); setMode('lot'); map.setView(toLL(E, N), 19); pickLot(E, N); }));
  setExports(false);
  fromURL();
  Object.assign(window.HDP, { pickLot, loadSite, setMode, recompute, doExport, show3D, streetsFor, classify, map });
  Object.defineProperty(window.HDP, 'view', { get: () => view });
}
init();
