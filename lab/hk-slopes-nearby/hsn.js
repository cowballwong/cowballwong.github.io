// HK Slopes Nearby · 地盤附近登記斜坡 (Lab tool, 2026-12-27; built the same way as HK Heritage Nearby). Pick a point in
// Hong Kong and list the registered man-made slopes and retaining walls in the Catalogue of Slopes within 50 m and 100 m,
// from a dated snapshot of the Geotechnical Engineering Office layer on CSDI (data/meta.json + data/t/<tile>.json, made by
// tools/make_snapshot.py; CSDI's WFS sends no CORS header, so the page cannot read it live). Distances are planar, in the
// HK 1980 Grid, from the picked point to the nearest edge of each feature outline (0 m = the point is on the feature).
// Desk-top screening only: the GEO and a Registered Geotechnical Engineer decide what a feature means for a site.
/* global L, proj4 */
proj4.defs('EPSG:2326', '+proj=tmerc +lat_0=22.31213333333334 +lon_0=114.1785555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,0.067753,-2.243649,-1.158827,-1.094246 +units=m +no_defs');
const toEN = (lat, lon) => proj4('EPSG:4326', 'EPSG:2326', [lon, lat]);
const toLL = (E, N) => { const [lon, lat] = proj4('EPSG:2326', 'EPSG:4326', [E, N]); return [lat, lon]; };
const ALS_URL = 'https://www.als.gov.hk/lookup';
const PLACE_URL = 'https://www.map.gov.hk/gs/api/v1.0.0/locationSearch?q=';
const SMRIS_URL = 'https://www.slope.landsd.gov.hk/smris/';
const DATA = '../../../lab/hk-slopes-nearby/data/';
const BANDS = [50, 100];
const HK = { s: 22.13, n: 22.58, w: 113.82, e: 114.45 };

const $ = (id) => document.getElementById(id);
const isZh = () => document.documentElement.dataset.lang === 'zh' || document.documentElement.lang.startsWith('zh');
const T = (m) => (Array.isArray(m) ? (isZh() ? m[1] : m[0]) : m);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { meta: null, tiles: new Map(), site: null, res: null };
window.HSN = { S };

// Feature type from the letters in the feature number (e.g. 11SW-A/CR123): C cut slope, F fill slope, R retaining wall.
const KIND = {
  C: { col: '#b5651d', en: 'Cut slope', zh: '削土坡' },
  F: { col: '#2f7d4f', en: 'Fill slope', zh: '填土坡' },
  R: { col: '#3c5a99', en: 'Retaining wall', zh: '擋土牆' },
  CR: { col: '#8c3d72', en: 'Cut slope with retaining wall', zh: '削土坡連擋土牆' },
  FR: { col: '#1f7a7a', en: 'Fill slope with retaining wall', zh: '填土坡連擋土牆' },
  X: { col: '#6b6b6b', en: 'Other registered feature', zh: '其他已登記構築物' },   // codes ND / NS: meaning not given in the GEO data dictionary, so no claim
};
const kindOf = (f) => (KIND[f.t] && f.t !== 'X' ? f.t : 'X');
const CAT = { 1: ['Category 1', '第 1 類'], 2: ['Category 2', '第 2 類'], 3: ['Category 3', '第 3 類'] };

function status(m, cls) { const p = $('hsnStatus'); p.className = 'hdp-status' + (cls ? ' ' + cls : ''); p.textContent = T(m); }

// ---------------------------------------------------------------- data (meta + tiles of 0.02 deg, loaded on demand)
async function loadMeta() {
  const r = await fetch(DATA + 'meta.json');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  S.meta = await r.json();
  S.have = new Set(S.meta.tiles);
  const m = S.meta;
  $('hsnData').textContent = T([
    `Data snapshot ${m.built}: ${m.count.toLocaleString('en')} registered features in the Catalogue of Slopes ("Registered Man-made Slopes", Geotechnical Engineering Office, CEDD, via CSDI; the layer is updated monthly). Outlines simplified to ${m.simplify_m} m.`,
    `資料快照 ${m.built}：《斜坡記錄冊》內 ${m.count.toLocaleString('en')} 個已登記構築物（土木工程拓展署土力工程處「已登記的人造斜坡」，經空間數據共享平台取得；該圖層每月更新）。輪廓已簡化至 ${m.simplify_m} 米。`]);
}
function decode(tile) {
  const [ox, oy] = tile.o;
  return tile.f.map((f) => {
    const polys = f.g.map((poly) => poly.map((flat) => {
      const ring = []; let x = Math.round(ox * 1e6), y = Math.round(oy * 1e6);
      for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; ring.push([x / 1e6, y / 1e6]); }
      return ring;
    }));
    const it = Object.assign({}, f, { loc: tile.s[f.l], mp: tile.s[f.m], crest: tile.s[f.cf], toe: tile.s[f.tf], poly: polys });
    const o = { it, kind: kindOf(f) };
    o.rings = polys.map((poly) => poly.map((ring) => ring.map(([lon, lat]) => toEN(lat, lon))));
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const poly of o.rings) for (const ring of poly) for (const [E, N] of ring) { a = Math.min(a, E); b = Math.min(b, N); c = Math.max(c, E); d = Math.max(d, N); }
    o.bb = [a, b, c, d];
    return o;
  });
}
function tileKey(lat, lon) { const [x0, y0] = S.meta.origin, t = S.meta.tile_deg; return [Math.floor((lon - x0) / t), Math.floor((lat - y0) / t)]; }
async function tilesAround(lat, lon) {
  const [ix, iy] = tileKey(lat, lon), keys = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = `${ix + dx}_${iy + dy}`; if (S.have.has(k)) keys.push(k); }
  await Promise.all(keys.filter((k) => !S.tiles.has(k)).map(async (k) => {
    const r = await fetch(`${DATA}t/${k}.json`); if (!r.ok) throw new Error('HTTP ' + r.status);
    S.tiles.set(k, decode(await r.json()));
  }));
  return keys.flatMap((k) => S.tiles.get(k));
}
const loadedItems = () => [...S.tiles.values()].flat();

// ---------------------------------------------------------------- geometry (HK 1980 Grid, metres)
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function inRing(px, py, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function distTo(o, E, N) {
  let best = Infinity;
  for (const poly of o.rings) {
    let inside = inRing(E, N, poly[0]);
    for (let h = 1; h < poly.length && inside; h++) if (inRing(E, N, poly[h])) inside = false;
    if (inside) return 0;
    for (const ring of poly) for (let i = 1; i < ring.length; i++) best = Math.min(best, segDist(E, N, ring[i - 1][0], ring[i - 1][1], ring[i][0], ring[i][1]));
  }
  return best;
}
function query(items, E, N) {
  const R = BANDS[BANDS.length - 1], out = [];
  let nearest = null;
  for (const o of items) {
    const [a, b, c, d] = o.bb;
    const boxD = Math.hypot(Math.max(a - E, 0, E - c), Math.max(b - N, 0, N - d));
    if (boxD > R && nearest && boxD > nearest.d) continue;
    const dd = distTo(o, E, N);
    if (dd <= R) out.push({ o, d: dd });
    else if (!nearest || dd < nearest.d) nearest = { o, d: dd };
  }
  out.sort((x, y) => x.d - y.d || (+x.o.it.c || 9) - (+y.o.it.c || 9));
  return { list: out, nearest: out.length ? null : nearest };
}

// ---------------------------------------------------------------- map
let map, siteLayer, hitLayer, allLayer;
function initMap() {
  map = L.map('hsnMap', { zoomControl: true, minZoom: 10, preferCanvas: true, maxBounds: [[21.9, 113.6], [22.8, 114.7]] }).setView([22.302, 114.17], 12);
  const base = L.tileLayer('https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, minZoom: 10, attribution: '© Lands Department' }).addTo(map);
  const label = L.tileLayer(`https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/label/hk/${isZh() ? 'tc' : 'en'}/WGS84/{z}/{x}/{y}.png`, { maxZoom: 20, maxNativeZoom: 19, minZoom: 10 }).addTo(map);
  // If the Lands Department map service is down (seen 27 Dec 2026: 504s), fall back to OpenStreetMap so the page still has a map.
  let ok = 0, bad = 0, swapped = false;
  base.on('tileload', () => { ok++; });
  base.on('tileerror', () => {
    bad++; if (swapped || bad < 4 || bad <= ok) return;      // mostly failing (or failing from the start): swap
    swapped = true; map.removeLayer(base); map.removeLayer(label);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, minZoom: 10, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors (Lands Department map unavailable)' }).addTo(map).bringToBack();
  });
  map.attributionControl.addAttribution('Slope data © CEDD (GEO), HKSAR Government');
  allLayer = L.layerGroup().addTo(map); hitLayer = L.layerGroup().addTo(map); siteLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => pick(e.latlng.lat, e.latlng.lng, null));
  map.on('zoomend moveend', drawAll);
}
function shapeFor(o, style) {
  return L.polygon(o.it.poly.map((poly) => poly.map((ring) => ring.map(([x, y]) => [y, x]))), Object.assign({ weight: 1.5, color: KIND[o.kind].col, fillOpacity: 0.3 }, style || {}));
}
function drawAll() {                                   // faint context layer: every loaded feature in view when zoomed in
  allLayer.clearLayers();
  if (!map || map.getZoom() < 16) return;
  const b = map.getBounds().pad(0.2), hits = new Set(S.res ? S.res.list.map((h) => h.o) : []);
  for (const o of loadedItems()) {
    if (hits.has(o)) continue;
    if (!b.intersects(L.latLngBounds(toLL(o.bb[0], o.bb[1]), toLL(o.bb[2], o.bb[3])))) continue;
    shapeFor(o, { opacity: 0.5, fillOpacity: 0.1, weight: 1 }).bindTooltip(esc(o.it.n)).addTo(allLayer);
  }
}

// ---------------------------------------------------------------- pick + results
async function pick(lat, lon, label) {
  if (!(lat > HK.s && lat < HK.n && lon > HK.w && lon < HK.e)) { status(['That point is outside Hong Kong.', '該點不在香港範圍內。'], 'err'); return; }
  if (!S.meta) { status(['The slope data is still loading.', '斜坡資料仍在載入。'], 'warn'); return; }
  status(['Reading the slope records round this point…', '正在讀取此點附近的斜坡紀錄…']);
  let items;
  try { items = await tilesAround(lat, lon); } catch (e) { console.warn(e); status(['The slope data for this area could not be loaded.', '未能載入此範圍的斜坡資料。'], 'err'); return; }
  const [E, N] = toEN(lat, lon);
  S.site = { lat, lon, E, N, label };
  S.res = query(items, E, N);
  siteLayer.clearLayers(); hitLayer.clearLayers();
  for (const r of BANDS) L.circle([lat, lon], { radius: r, color: '#06070a', weight: 1.2, dashArray: r === BANDS[0] ? null : '6 5', fill: false, interactive: false }).addTo(siteLayer);
  L.circleMarker([lat, lon], { radius: 6, color: '#06070a', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(siteLayer);
  for (const [i, h] of S.res.list.entries()) {
    const sh = shapeFor(h.o, { weight: 2.2, fillOpacity: 0.45 }).addTo(hitLayer);
    sh.bindTooltip(`${i + 1}. ${esc(h.o.it.n)}`);
    sh.on('click', (e) => { L.DomEvent.stopPropagation(e); focusRow(i); });
    const c = toLL((h.o.bb[0] + h.o.bb[2]) / 2, (h.o.bb[1] + h.o.bb[3]) / 2);
    L.marker(c, { icon: L.divIcon({ className: 'hhn-num', html: `<span style="background:${KIND[h.o.kind].col}">${i + 1}</span>`, iconSize: [22, 22] }), interactive: false }).addTo(hitLayer);
  }
  const z = map.getZoom() < 17 ? 17 : map.getZoom();
  map.setView([lat, lon], z);
  drawAll(); render(); setURL(lat, lon);
  const n = S.res.list.length, n50 = S.res.list.filter((h) => h.d <= BANDS[0]).length;
  status(n ? [`${n} registered feature${n === 1 ? '' : 's'} within 100 m (${n50} within 50 m).`, `100 米內有 ${n} 個已登記構築物（50 米內 ${n50} 個）。`] : ['No registered feature within 100 m.', '100 米內沒有已登記構築物。'], n ? 'ok' : '');
  $('hsnCsv').disabled = false; $('hsnCopy').disabled = false;
}
function band(d) { return d === 0 ? 0 : d <= BANDS[0] ? 1 : 2; }
function fmtD(d) { return d === 0 ? T(['on it', '位於其上']) : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m'; }
const fmtM = (v) => (v == null ? '' : `${v} m`);
function render() {
  const { list, nearest } = S.res, st = S.site;
  const cnt = (near, k) => list.filter((h) => (!near || band(h.d) <= 1) && (k == null || h.o.kind === k)).length;
  const cells = Object.keys(KIND).filter((k) => k !== 'X' || cnt(false, 'X')).map((k) => `<tr><th><i class="hhn-sw" style="background:${KIND[k].col}"></i>${T([KIND[k].en, KIND[k].zh])}</th><td>${cnt(true, k)}</td><td>${cnt(false, k)}</td></tr>`).join('');
  const c1 = list.filter((h) => h.o.it.c === '1').length;
  $('hsnSum').innerHTML = `<p class="hhn-where">${esc(st.label || '')}${st.label ? '<br>' : ''}<small>${st.lat.toFixed(5)}, ${st.lon.toFixed(5)} · HK1980 ${Math.round(st.E)} E, ${Math.round(st.N)} N</small></p>
    <table class="hhn-sumt"><thead><tr><th></th><th>≤ 50 m</th><th>≤ 100 m</th></tr></thead><tbody>${cells}
    <tr><th>${T(['Consequence-to-life Category 1', '後果類別第 1 類'])}</th><td>${list.filter((h) => h.o.it.c === '1' && band(h.d) <= 1).length}</td><td>${c1}</td></tr></tbody></table>`;
  const flags = [];
  if (list.some((h) => h.d === 0)) flags.push(['The point is on a registered feature. Anything built or dug there touches that slope or wall: start with its maintenance party and a Registered Geotechnical Engineer.', '所選位置位於已登記構築物之上。在該處興建或挖掘均會觸及該斜坡或擋土牆：應先找出其維修責任人，並諮詢註冊岩土工程師。']);
  if (list.some((h) => band(h.d) <= 1)) flags.push(['A registered feature is within 50 m. Excavation, foundations, site formation or drainage works near it are normally looked at by a Registered Geotechnical Engineer, and the Buildings Department may consult the GEO on such submissions.', '50 米內有已登記構築物。在其附近進行挖掘、地基、地盤平整或渠務工程，一般會由註冊岩土工程師研究，屋宇署亦可能就有關呈交諮詢土力工程處。']);
  if (list.some((h) => h.o.it.c === '1')) flags.push(['A Consequence-to-life Category 1 feature is within 100 m: the GEO rates a failure of it as having the highest consequence to life.', '100 米內有後果類別第 1 類的構築物：土力工程處評定其一旦崩塌，對生命的後果屬最高類別。']);
  if (list.some((h) => (h.o.it.h || 0) >= 10)) flags.push(['A feature 10 m or more in overall height is within 100 m.', '100 米內有整體高度達 10 米或以上的構築物。']);
  $('hsnFlags').innerHTML = flags.map((f) => `<li>${esc(T(f))}</li>`).join('');
  $('hsnFlags').hidden = !flags.length;
  if (!list.length) {
    $('hsnList').innerHTML = nearest ? `<p class="hdp-small">${T(['Nearest registered feature:', '最近的已登記構築物：'])} <b>${esc(nearest.o.it.n)}</b> (${T([KIND[nearest.o.kind].en, KIND[nearest.o.kind].zh])}), ${Math.round(nearest.d)} m.</p>` : '';
    return;
  }
  const sis = isZh() ? S.meta.sis_zh : S.meta.sis;
  $('hsnList').innerHTML = list.map((h, i) => {
    const it = h.o.it, k = KIND[h.o.kind];
    const dims = [it.h != null ? T([`height ${fmtM(it.h)}`, `高 ${fmtM(it.h)}`]) : '', it.a != null ? T([`angle ${it.a}°`, `角度 ${it.a}°`]) : ''].filter(Boolean).join(', ');
    const cat = CAT[it.c] ? T(CAT[it.c]) : '';
    const tf = [it.crest ? T([`crest: ${it.crest}`, `坡頂：${it.crest}`]) : '', it.toe ? T([`toe: ${it.toe}`, `坡腳：${it.toe}`]) : ''].filter(Boolean).join(' · ');
    return `<li id="hsnRow${i}" class="b${band(h.d)}"><span class="hhn-n" style="background:${k.col}">${i + 1}</span>
      <div><b>${esc(it.n)}</b> <span class="hhn-chip" style="border-color:${k.col};color:${k.col}">${T([k.en, k.zh])}${h.o.kind === 'X' ? ` (${esc(it.t)})` : ''}</span><br>
      <small>${esc(it.loc)}${dims ? ' · ' + dims : ''}${cat ? ' · ' + T(['consequence-to-life ', '後果類別 ']) + cat.replace(/^Category /, 'Cat. ') : ''}</small>
      ${tf ? `<br><small class="hhn-alt">${esc(tf)}</small>` : ''}${it.mp ? `<br><small class="hhn-alt">${T(['Maintenance party (as recorded): ', '維修責任方（按紀錄）：'])}${esc(it.mp)}</small>` : ''}
      <br><small><a href="${esc(sis)}" target="_blank" rel="noopener">${T(['Look it up in the Slope Information System', '在斜坡資訊系統查閱'])}</a> · <a href="${SMRIS_URL}" target="_blank" rel="noopener">${T(['Maintenance responsibility (SMRIS)', '斜坡維修責任（SMRIS）'])}</a></small></div>
      <span class="hhn-d">${fmtD(h.d)}</span></li>`;
  }).join('');
}
function focusRow(i) { const r = $('hsnRow' + i); if (!r) return; r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); r.classList.add('hl'); setTimeout(() => r.classList.remove('hl'), 1600); }

// ---------------------------------------------------------------- exports
function rows() {
  return S.res.list.map((h, i) => { const it = h.o.it; return [i + 1, it.n, KIND[h.o.kind].en, it.loc, it.d, it.c, it.h ?? '', it.a ?? '', it.crest, it.toe, it.mp, Math.round(h.d * 10) / 10]; });
}
function csv() {
  const head = ['No', 'Feature no.', 'Type', 'Location', 'District', 'Consequence-to-life category', 'Overall height m', 'Overall angle deg', 'Crest facility', 'Toe facility', 'Maintenance party (as recorded)', 'Distance m (0 = on it)'];
  const st = S.site, meta = S.meta;
  const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const lines = [[`Site ${st.lat.toFixed(6)}, ${st.lon.toFixed(6)} (HK1980 ${Math.round(st.E)} E ${Math.round(st.N)} N)`], [`Data: Registered Man-made Slopes, GEO CEDD via CSDI, snapshot ${meta.built}; desk-top screening only, GEO / a Registered Geotechnical Engineer decide`], head, ...rows()];
  const blob = new Blob(['﻿' + lines.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `slopes-nearby_${Math.round(st.E)}_${Math.round(st.N)}.csv`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  S.lastExport = { name: a.download, size: blob.size };
}
async function copyList() {
  const st = S.site;
  const txt = [T([`Registered slopes and walls within 100 m of ${st.lat.toFixed(5)}, ${st.lon.toFixed(5)}:`, `${st.lat.toFixed(5)}, ${st.lon.toFixed(5)} 100 米內的已登記斜坡及擋土牆：`]),
    ...S.res.list.map((h, i) => `${i + 1}. ${h.o.it.n} (${T([KIND[h.o.kind].en, KIND[h.o.kind].zh])}) ${fmtD(h.d)}`),
    T([`Source: Catalogue of Slopes, GEO CEDD via CSDI, snapshot ${S.meta.built}. Desk-top screening only.`, `資料：土力工程處《斜坡記錄冊》（空間數據共享平台），快照 ${S.meta.built}。只屬案頭初步篩查。`])].join('\n');
  try { await navigator.clipboard.writeText(txt); status(['List copied.', '已複製清單。'], 'ok'); } catch (e) { status(['Copy failed: your browser blocked the clipboard.', '複製失敗：瀏覽器不允許使用剪貼簿。'], 'warn'); }
  S.lastCopy = txt;
}

// ---------------------------------------------------------------- search
async function fetchJSON(url, opt) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal }, opt || {})); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(timer); }
}
function coordsIn(qs) {
  const m = qs.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const a = +m[1], b = +m[2];
  if (a > 22 && a < 23 && b > 113 && b < 115) return [a, b];
  if (a > 800000 && a < 870000 && b > 800000 && b < 850000) return toLL(a, b);
  return null;
}
async function runSearch(qs) {
  const c = coordsIn(qs); if (c) { $('hsnSugg').hidden = true; pick(c[0], c[1], qs); return; }
  const ul = $('hsnSugg'); ul.hidden = false; ul.innerHTML = `<li>${T(['Searching…', '搜尋中…'])}</li>`;
  const items = [];
  try { const arr = await fetchJSON(PLACE_URL + encodeURIComponent(qs)); for (const r of (arr || []).slice(0, 6)) { const [lat, lon] = toLL(+r.x, +r.y); items.push({ t: isZh() ? (r.nameZH || r.nameEN) : (r.nameEN || r.nameZH), s: isZh() ? (r.addressZH || '') : (r.addressEN || ''), lat, lon }); } } catch (e) { /* ignore */ }
  try {
    const d = await fetchJSON(`${ALS_URL}?q=${encodeURIComponent(qs)}&n=4`, { headers: { Accept: 'application/json' } });
    for (const s of (d.SuggestedAddress || []).slice(0, 4)) {
      const pa = s.Address.PremisesAddress, e = pa.EngPremisesAddress || {}, z = pa.ChiPremisesAddress || {}, g = (pa.GeospatialInformation || {});
      const en = e.BuildingName || (e.EngStreet && `${e.EngStreet.BuildingNoFrom || ''} ${e.EngStreet.StreetName}`.trim()) || 'Address';
      const zh = z.BuildingName || (z.ChiStreet && `${z.ChiStreet.StreetName || ''}${z.ChiStreet.BuildingNoFrom || ''}號`) || en;
      items.push({ t: isZh() ? zh : en, s: (e.EngDistrict && e.EngDistrict.DcDistrict) || '', lat: +g.Latitude, lon: +g.Longitude });
    }
  } catch (e) { /* ignore */ }
  ul.innerHTML = '';
  const ok = items.filter((x) => isFinite(x.lat) && isFinite(x.lon));
  if (!ok.length) { ul.innerHTML = `<li>${T(['Nothing found. Try another name, type lat, lon, or click the map.', '找不到，請試另一名稱、輸入經緯度，或直接點選地圖。'])}</li>`; return; }
  for (const it of ok) {
    const li = document.createElement('li'); li.tabIndex = 0; li.innerHTML = `${esc(it.t)}<small>${esc(it.s)}</small>`;
    const go = () => { ul.hidden = true; pick(it.lat, it.lon, it.t); };
    li.addEventListener('click', go); li.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    ul.appendChild(li);
  }
}

// ---------------------------------------------------------------- URL + wiring
function setURL(lat, lon) { try { const u = new URL(location.href); u.searchParams.set('ll', `${lat.toFixed(6)},${lon.toFixed(6)}`); history.replaceState(null, '', u); } catch (e) { /* file:// */ } }
function fromURL() { const v = new URL(location.href).searchParams.get('ll'); if (!v) return; const [a, b] = v.split(',').map(Number); if (isFinite(a) && isFinite(b)) pick(a, b, null); }
async function init() {
  const q = $('hsnQ'); { const t = q.placeholder.split(' · '); if (t.length === 2) q.placeholder = isZh() ? t[1] : t[0]; }
  initMap();
  $('hsnSearch').addEventListener('submit', (e) => { e.preventDefault(); const v = q.value.trim(); if (v) runSearch(v); });
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => { const [a, c] = b.dataset.demo.split(',').map(Number); pick(a, c, b.textContent.trim()); }));
  $('hsnCsv').addEventListener('click', csv); $('hsnCopy').addEventListener('click', copyList);
  status(['Loading the slope data…', '正在載入斜坡資料…']);
  try { await loadMeta(); } catch (e) { console.warn(e); status(['The slope data could not be loaded.', '未能載入斜坡資料。'], 'err'); return; }
  status(['Click the map, search an address, or try an example.', '點選地圖、搜尋地址，或試用示例。']);
  Object.assign(window.HSN, { pick, query, tilesAround, map, csv, copyList, ready: true });
  fromURL();
}
init();
