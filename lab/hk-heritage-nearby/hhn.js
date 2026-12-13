// HK Heritage Nearby · 地盤周邊文物 (Lab tool, 2026-12-06). Pick a point in Hong Kong and list the declared monuments,
// graded historic buildings and sites of archaeological interest within 100 m and 300 m, from a dated snapshot of the
// Antiquities and Monuments Office layers on CSDI (data/heritage.json, made by tools/make_snapshot.py; CSDI's WFS sends no
// CORS header, so the page cannot read it live). Distances are planar, in the HK 1980 Grid, from the picked point to the
// nearest edge of each boundary (0 m = the point is inside it). Archaeological sites are published as points only.
/* global L, proj4 */
proj4.defs('EPSG:2326', '+proj=tmerc +lat_0=22.31213333333334 +lon_0=114.1785555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,0.067753,-2.243649,-1.158827,-1.094246 +units=m +no_defs');
const toEN = (lat, lon) => proj4('EPSG:4326', 'EPSG:2326', [lon, lat]);
const toLL = (E, N) => { const [lon, lat] = proj4('EPSG:2326', 'EPSG:4326', [E, N]); return [lat, lon]; };
const ALS_URL = 'https://www.als.gov.hk/lookup';
const PLACE_URL = 'https://www.map.gov.hk/gs/api/v1.0.0/locationSearch?q=';
const BANDS = [100, 300];
const HK = { s: 22.13, n: 22.58, w: 113.82, e: 114.45 };

const $ = (id) => document.getElementById(id);
const isZh = () => document.documentElement.dataset.lang === 'zh' || document.documentElement.lang.startsWith('zh');
const T = (m) => (Array.isArray(m) ? (isZh() ? m[1] : m[0]) : m);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { data: null, items: [], site: null, res: null };
window.HHN = { S };

const KIND = {
  dm: { col: '#b3261e', en: 'Declared monument', zh: '法定古蹟', short: ['Monument', '古蹟'] },
  g1: { col: '#c75a00', en: 'Grade I historic building', zh: '一級歷史建築', short: ['Grade I', '一級'] },
  g2: { col: '#b98900', en: 'Grade II historic building', zh: '二級歷史建築', short: ['Grade II', '二級'] },
  g3: { col: '#6f7f3a', en: 'Grade III historic building', zh: '三級歷史建築', short: ['Grade III', '三級'] },
  sai: { col: '#5b3f8c', en: 'Site of archaeological interest', zh: '具考古研究價值的地點', short: ['Archaeology', '考古'] },
};
const kindOf = (it) => (it.k === 'hbg' ? 'g' + it.g : it.k);
const ORDER = { dm: 0, g1: 1, g2: 2, g3: 3, sai: 4 };

function status(m, cls) { const p = $('hhnStatus'); p.className = 'hdp-status' + (cls ? ' ' + cls : ''); p.textContent = T(m); }

// ---------------------------------------------------------------- data
async function loadData() {
  const r = await fetch('../../../lab/hk-heritage-nearby/data/heritage.json');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  S.data = await r.json();
  for (const it of S.data.items) {
    const o = { it, kind: kindOf(it) };
    if (it.poly) {
      o.rings = it.poly.map((poly) => poly.map((ring) => ring.map(([x, y]) => toEN(y, x))));
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      for (const poly of o.rings) for (const ring of poly) for (const [E, N] of ring) { a = Math.min(a, E); b = Math.min(b, N); c = Math.max(c, E); d = Math.max(d, N); }
      o.bb = [a, b, c, d];
    } else { const [E, N] = toEN(it.pt[1], it.pt[0]); o.pt = [E, N]; o.bb = [E, N, E, N]; }
    S.items.push(o);
  }
  const m = S.data.meta.layers;
  $('hhnData').textContent = T([
    `Data snapshot ${S.data.meta.built}: ${m.dm.count} declared monuments (layer ${m.dm.layer_date}), ${m.hbg.count} graded historic buildings (layer ${m.hbg.layer_date}), ${m.sai.count} sites of archaeological interest (layer ${m.sai.layer_date}). Antiquities and Monuments Office, via CSDI.`,
    `資料快照 ${S.data.meta.built}：法定古蹟 ${m.dm.count} 項（圖層 ${m.dm.layer_date}）、已評級歷史建築 ${m.hbg.count} 項（圖層 ${m.hbg.layer_date}）、具考古研究價值的地點 ${m.sai.count} 個（圖層 ${m.sai.layer_date}）。資料來自古物古蹟辦事處，經空間數據共享平台取得。`]);
}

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
  if (o.pt) return Math.hypot(o.pt[0] - E, o.pt[1] - N);
  let best = Infinity;
  for (const poly of o.rings) {
    let inside = inRing(E, N, poly[0]);
    for (let h = 1; h < poly.length && inside; h++) if (inRing(E, N, poly[h])) inside = false;
    if (inside) return 0;
    for (const ring of poly) for (let i = 1; i < ring.length; i++) best = Math.min(best, segDist(E, N, ring[i - 1][0], ring[i - 1][1], ring[i][0], ring[i][1]));
  }
  return best;
}
function query(E, N) {
  const R = BANDS[BANDS.length - 1], out = [];
  let nearest = null;
  for (const o of S.items) {
    const [a, b, c, d] = o.bb;
    const boxD = Math.hypot(Math.max(a - E, 0, E - c), Math.max(b - N, 0, N - d));
    if (boxD > R && nearest && boxD > nearest.d) continue;
    const dd = distTo(o, E, N);
    if (dd <= R) out.push({ o, d: dd });
    else if (!nearest || dd < nearest.d) nearest = { o, d: dd };
  }
  out.sort((x, y) => x.d - y.d || ORDER[x.o.kind] - ORDER[y.o.kind]);
  return { list: out, nearest: out.length ? null : nearest };
}

// ---------------------------------------------------------------- map
let map, siteLayer, hitLayer, allLayer;
function initMap() {
  map = L.map('hhnMap', { zoomControl: true, minZoom: 10, maxBounds: [[21.9, 113.6], [22.8, 114.7]] }).setView([22.302, 114.17], 12);
  L.tileLayer('https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, minZoom: 10, attribution: '© Lands Department' }).addTo(map);
  L.tileLayer(`https://mapapi.geodata.gov.hk/gs/api/v1.0.0/xyz/label/hk/${isZh() ? 'tc' : 'en'}/WGS84/{z}/{x}/{y}.png`, { maxZoom: 20, maxNativeZoom: 19, minZoom: 10 }).addTo(map);
  map.attributionControl.addAttribution('Heritage data © Antiquities and Monuments Office');
  allLayer = L.layerGroup().addTo(map); hitLayer = L.layerGroup().addTo(map); siteLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => pick(e.latlng.lat, e.latlng.lng, null));
  map.on('zoomend', drawAll);
}
function nameOf(it) { return isZh() ? (it.zh || it.en) : (it.en || it.zh); }
function shapeFor(o, style) {
  const it = o.it;
  if (it.pt) return L.circleMarker([it.pt[1], it.pt[0]], Object.assign({ radius: 6, weight: 2, color: KIND[o.kind].col, fillOpacity: 0.35 }, style || {}));
  return L.polygon(it.poly.map((poly) => poly.map((ring) => ring.map(([x, y]) => [y, x]))), Object.assign({ weight: 1.5, color: KIND[o.kind].col, fillOpacity: 0.3 }, style || {}));
}
function drawAll() {                                   // faint context layer: every heritage item in view when zoomed in
  allLayer.clearLayers();
  if (map.getZoom() < 15 || !S.items.length) return;
  const b = map.getBounds().pad(0.2);
  for (const o of S.items) {
    const ll1 = toLL(o.bb[0], o.bb[1]), ll2 = toLL(o.bb[2], o.bb[3]);
    if (!b.intersects(L.latLngBounds(ll1, ll2))) continue;
    if (S.res && S.res.list.some((h) => h.o === o)) continue;
    shapeFor(o, { opacity: 0.55, fillOpacity: 0.12, weight: 1 }).bindTooltip(esc(nameOf(o.it))).addTo(allLayer);
  }
}

// ---------------------------------------------------------------- pick + results
function pick(lat, lon, label) {
  if (!(lat > HK.s && lat < HK.n && lon > HK.w && lon < HK.e)) { status(['That point is outside Hong Kong.', '該點不在香港範圍內。'], 'err'); return; }
  if (!S.items.length) { status(['The heritage data is still loading.', '文物資料仍在載入。'], 'warn'); return; }
  const [E, N] = toEN(lat, lon);
  S.site = { lat, lon, E, N, label };
  S.res = query(E, N);
  siteLayer.clearLayers(); hitLayer.clearLayers();
  for (const r of BANDS) L.circle([lat, lon], { radius: r, color: '#06070a', weight: 1.2, dashArray: r === 100 ? null : '6 5', fill: false, interactive: false }).addTo(siteLayer);
  L.circleMarker([lat, lon], { radius: 6, color: '#06070a', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(siteLayer);
  for (const [i, h] of S.res.list.entries()) {
    const sh = shapeFor(h.o, { weight: 2.2, fillOpacity: 0.45 }).addTo(hitLayer);
    sh.bindTooltip(`${i + 1}. ${esc(nameOf(h.o.it))}`);
    sh.on('click', (e) => { L.DomEvent.stopPropagation(e); focusRow(i); });
    const c = h.o.pt ? toLL(...h.o.pt) : toLL((h.o.bb[0] + h.o.bb[2]) / 2, (h.o.bb[1] + h.o.bb[3]) / 2);
    L.marker(c, { icon: L.divIcon({ className: 'hhn-num', html: `<span style="background:${KIND[h.o.kind].col}">${i + 1}</span>`, iconSize: [22, 22] }), interactive: false }).addTo(hitLayer);
  }
  const z = map.getZoom() < 16 ? 16 : map.getZoom();
  map.setView([lat, lon], z);
  drawAll(); render(); setURL(lat, lon);
  const n = S.res.list.length;
  status(n ? [`${n} heritage item${n === 1 ? '' : 's'} within 300 m.`, `300 米內有 ${n} 項文物。`] : ['Nothing within 300 m.', '300 米內沒有已列出的文物。'], n ? 'ok' : '');
  $('hhnCsv').disabled = false; $('hhnCopy').disabled = false;
}
function band(d) { return d === 0 ? 0 : d <= BANDS[0] ? 1 : 2; }
function fmtD(d) { return d === 0 ? T(['on it', '位於其內']) : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' m'; }
function render() {
  const { list, nearest } = S.res, st = S.site;
  const cnt = (b, k) => list.filter((h) => (b == null || (b === 1 ? band(h.d) <= 1 : true)) && (k == null || h.o.kind === k)).length;
  const cells = ['dm', 'g1', 'g2', 'g3', 'sai'].map((k) => `<tr><th><i class="hhn-sw" style="background:${KIND[k].col}"></i>${T([KIND[k].en, KIND[k].zh])}</th><td>${cnt(1, k)}</td><td>${cnt(null, k)}</td></tr>`).join('');
  $('hhnSum').innerHTML = `<p class="hhn-where">${esc(st.label || '')}${st.label ? '<br>' : ''}<small>${st.lat.toFixed(5)}, ${st.lon.toFixed(5)} · HK1980 ${Math.round(st.E)} E, ${Math.round(st.N)} N</small></p>
    <table class="hhn-sumt"><thead><tr><th></th><th>≤ 100 m</th><th>≤ 300 m</th></tr></thead><tbody>${cells}</tbody></table>`;
  const flags = [];
  const has = (k, b) => list.some((h) => h.o.kind === k && band(h.d) <= b);
  if (list.some((h) => h.d === 0)) flags.push(['The point is inside a listed boundary. Works there need the owner and the Antiquities and Monuments Office involved from the start.', '所選位置位於已列出的範圍之內。在該處進行工程，須由一開始便與業權人及古物古蹟辦事處商討。']);
  if (has('dm', 1)) flags.push(['A declared monument is within 100 m. Works in a declared monument need a permit under the Antiquities and Monuments Ordinance (Cap. 53). For works next to one, ask AMO early: vibration, settlement and monitoring may be raised.', '100 米內有法定古蹟。在法定古蹟範圍內施工須按《古物及古蹟條例》（第 53 章）領取許可證。在其鄰近施工，宜及早徵詢古物古蹟辦事處，或會涉及震動、沉降及監測要求。']);
  if (has('g1', 1) || has('g2', 1) || has('g3', 1)) flags.push(['A graded historic building is within 100 m. Grading is administrative, not statutory, but the Buildings Department, Lands Department and Planning Department alert AMO to works that may affect graded buildings.', '100 米內有已評級歷史建築。評級屬行政性質，並無法定保護，但屋宇署、地政總署及規劃署會就可能影響已評級建築物的工程通知古物古蹟辦事處。']);
  if (has('sai', 2)) flags.push(['A site of archaeological interest is within 300 m. Only its point is published, not its extent: ask AMO before excavation.', '300 米內有具考古研究價值的地點。資料只公佈其位置點，並無範圍：進行挖掘前宜徵詢古物古蹟辦事處。']);
  $('hhnFlags').innerHTML = flags.map((f) => `<li>${esc(T(f))}</li>`).join('');
  $('hhnFlags').hidden = !flags.length;
  if (!list.length) {
    $('hhnList').innerHTML = nearest ? `<p class="hdp-small">${T(['Nearest listed item:', '最近的已列出項目：'])} <b>${esc(nameOf(nearest.o.it))}</b> (${T([KIND[nearest.o.kind].en, KIND[nearest.o.kind].zh])}), ${Math.round(nearest.d)} m.</p>` : '';
    return;
  }
  $('hhnList').innerHTML = list.map((h, i) => {
    const it = h.o.it, k = KIND[h.o.kind];
    const url = isZh() ? (it.uz || it.u) : (it.u || it.uz);
    const links = [url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${T(['AMO page', '古蹟辦網頁'])}</a>` : '', it.img ? `<a href="${esc(it.img)}" target="_blank" rel="noopener">${T(['Photos', '相片'])}</a>` : ''].filter(Boolean).join(' · ');
    const yr = it.y ? (it.k === 'dm' ? T([`declared ${it.y}`, `${it.y} 年列為古蹟`]) : T([`graded ${it.y}`, `${it.y} 年評級`])) : '';
    return `<li id="hhnRow${i}" class="b${band(h.d)}"><span class="hhn-n" style="background:${k.col}">${i + 1}</span>
      <div><b>${esc(nameOf(it))}</b> <small class="hhn-alt">${esc(isZh() ? it.en : it.zh)}</small><br>
      <span class="hhn-chip" style="border-color:${k.col};color:${k.col}">${T([k.en, k.zh])}</span> <small>${esc(isZh() ? (it.az || it.ae) : (it.ae || it.az))}${yr ? ' · ' + yr : ''}${it.ref ? ' · ' + esc(it.ref) : ''}</small>${links ? `<br><small>${links}</small>` : ''}${it.pt ? `<br><small>${T(['Point only: extent not published.', '只有位置點：未有公佈範圍。'])}</small>` : ''}</div>
      <span class="hhn-d">${fmtD(h.d)}</span></li>`;
  }).join('');
}
function focusRow(i) { const r = $('hhnRow' + i); if (!r) return; r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); r.classList.add('hl'); setTimeout(() => r.classList.remove('hl'), 1600); }

// ---------------------------------------------------------------- exports
function rows() {
  return S.res.list.map((h, i) => { const it = h.o.it; return [i + 1, KIND[h.o.kind].en, it.en, it.zh, it.ae, it.az, it.ref || '', it.y || '', Math.round(h.d * 10) / 10, it.u || '']; });
}
function csv() {
  const head = ['No', 'Type', 'Name', 'Name (zh)', 'Address', 'Address (zh)', 'AMO file ref', 'Year declared/graded', 'Distance m (0 = inside)', 'AMO page'];
  const st = S.site, meta = S.data.meta;
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [[`Site ${st.lat.toFixed(6)}, ${st.lon.toFixed(6)} (HK1980 ${Math.round(st.E)} E ${Math.round(st.N)} N)`], [`Data: AMO layers via CSDI, snapshot ${meta.built}; indicative only, check with AMO`], head, ...rows()];
  const blob = new Blob(['﻿' + lines.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `heritage-nearby_${Math.round(st.E)}_${Math.round(st.N)}.csv`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  S.lastExport = { name: a.download, size: blob.size };
}
async function copyList() {
  const st = S.site;
  const txt = [T([`Heritage within 300 m of ${st.lat.toFixed(5)}, ${st.lon.toFixed(5)}:`, `${st.lat.toFixed(5)}, ${st.lon.toFixed(5)} 300 米內的文物：`]),
    ...S.res.list.map((h, i) => `${i + 1}. ${nameOf(h.o.it)} (${T([KIND[h.o.kind].en, KIND[h.o.kind].zh])}) ${fmtD(h.d)}`),
    T([`Source: AMO via CSDI, snapshot ${S.data.meta.built}. Indicative only.`, `資料：古物古蹟辦事處（空間數據共享平台），快照 ${S.data.meta.built}。只供參考。`])].join('\n');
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
  const c = coordsIn(qs); if (c) { $('hhnSugg').hidden = true; pick(c[0], c[1], qs); return; }
  const ul = $('hhnSugg'); ul.hidden = false; ul.innerHTML = `<li>${T(['Searching…', '搜尋中…'])}</li>`;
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
  const q = $('hhnQ'); { const t = q.placeholder.split(' · '); if (t.length === 2) q.placeholder = isZh() ? t[1] : t[0]; }
  initMap();
  $('hhnSearch').addEventListener('submit', (e) => { e.preventDefault(); const v = q.value.trim(); if (v) runSearch(v); });
  document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => { const [a, c] = b.dataset.demo.split(',').map(Number); pick(a, c, b.textContent.trim()); }));
  $('hhnCsv').addEventListener('click', csv); $('hhnCopy').addEventListener('click', copyList);
  status(['Loading the heritage data…', '正在載入文物資料…']);
  try { await loadData(); } catch (e) { console.warn(e); status(['The heritage data could not be loaded.', '未能載入文物資料。'], 'err'); return; }
  status(['Click the map, search an address, or try an example.', '點選地圖、搜尋地址，或試用示例。']);
  Object.assign(window.HHN, { pick, query, map, csv, copyList, ready: true });
  fromURL();
}
init();
