// HK Development Potential: exports. GeoJSON (RFC 7946, WGS84 lon/lat, figures as properties), DXF R12 (HK1980 Grid,
// metres, Z = mPD; 3DFACE solids on layers), and a one-page A4 PDF summary (drawn on a canvas so Chinese text works,
// placed in jsPDF 2.5.1). Every file carries the sources, dates, the TPB attribution and the disclaimer.

const TPB_ATTR_EN = 'Planning data: Town Planning Board, HKSAR (Statutory Planning Portal, www.ozp.tpb.gov.hk). The Board owns the intellectual property rights in the Data. The original gazetted plans, Notes and Explanatory Statements prevail over this summary.';
const TPB_ATTR_ZH = '規劃資料：香港特別行政區城市規劃委員會（法定規劃綜合網站 www.ozp.tpb.gov.hk）。資料的知識產權屬城市規劃委員會所有。如有歧異，以刊憲的原圖則、《註釋》及《說明書》為準。';
const OTHER_EN = 'Lots: Town Planning Board lot layer. Road centrelines, buildings and the 5 m terrain model: Lands Department, HKSAR, via CSDI Portal / DATA.GOV.HK. Intellectual property rights in the data belong to the Government of the HKSAR. Regulations: Building (Planning) Regulations (Cap. 123F), e-Legislation verified copy.';
const OTHER_ZH = '地段：城市規劃委員會地段圖層。道路中線、建築物及 5 米數碼地形模型：香港特別行政區政府地政總署，經空間數據共享平台／資料一線通。資料的知識產權屬香港特別行政區政府所有。規例：《建築物（規劃）規例》（第 123F 章），電子版香港法例核實版本。';
const DISC_EN = 'A free hobby tool by Anzon Wong. Not legal advice and not a substitute for an Authorized Person. Indicative only: the gazetted plan prevails, the lease can be stricter, and the Building Authority decides. Site class, street widths and ground levels are estimates.';
const DISC_ZH = 'Anzon Wong 的免費興趣工具，並非法律意見，亦不能取代認可人士。只供參考：以刊憲圖則為準，地契可能更嚴格，並由建築事務監督決定。地盤類別、街道闊度及地面水平均為估計。';

function tag(S) { return (S.lot && S.lot.no ? S.lot.no : 'site').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function summary(ctx) {
  const { S, day } = ctx, a = S.an, r = S.res, I = S.inputs, p = a.planRec || {};
  return {
    lot: S.lot ? S.lot.no : null, site_area_m2: +a.A.toFixed(1), plan: p.OZP_PLAN_NO || null, plan_gazetted: day(p.GAZ_DATE),
    zone: a.zone ? (a.zone.label === 'OU' ? `OU(${(a.zone.use || '').replace(/\s+/g, ' ')})` : a.zone.label) : null,
    height_control: a.bhc.codes.map((c) => `${c.code} ${c.value}`).join('; ') || null, height_text: a.bhc.text || null, notes_height: a.bhc.notes || null, site_class: I.cls, use: I.use,
    building_height_m: r.hUsed ?? I.h, building_height_typed_m: I.h, ground_mPD: I.ground, dedicated_area_m2: I.dedArea || 0, assumed_disregarded_gfa_pct: I.concPct,
    ozp_record: a.rec ? a.rec.status : a.ozpState, governing: r.gov, max_pr: +r.pr.toFixed(3), max_gfa_m2: Math.round(r.gfa),
    site_coverage_pct: r.sc, massing_top_mPD: +r.mass.topMPD.toFixed(1), height_limit_mPD: r.mass.capMPD ?? null,
    controls: r.rows.map((x) => ({ control: x.key, pr: x.pr != null ? +x.pr.toFixed(3) : null, status: x.status || null, governs: !!x.governs })),
    lease: 'Unknown: check the lease. Figures here only if typed in by the user.', made: new Date().toISOString().slice(0, 10),
    sources: TPB_ATTR_EN + ' ' + OTHER_EN, disclaimer: DISC_EN,
  };
}

export async function geojson(ctx) {
  const { S, toLL, scaleRing } = ctx, r = S.res, I = S.inputs, m = r.mass;
  const ll = (R) => [[...R, R[0]].map(([E, N]) => { const [lat, lon] = toLL(E, N); return [+lon.toFixed(7), +lat.toFixed(7)]; })];
  const A = S.an.A, k = Math.sqrt(Math.min(1, m.tower.plate / A));
  const feats = [{ type: 'Feature', properties: Object.assign({ name: 'site' }, summary(ctx)), geometry: { type: 'Polygon', coordinates: ll(S.site) } }];
  if (m.pod && m.pod.floors) feats.push({ type: 'Feature', properties: { name: 'podium', base_mPD: I.ground, top_mPD: +(I.ground + m.pod.h).toFixed(2), floors: m.pod.floors }, geometry: { type: 'Polygon', coordinates: ll(S.site) } });
  if (m.tower.floors) feats.push({ type: 'Feature', properties: { name: 'tower', base_mPD: +(I.ground + (m.pod ? m.pod.h : 0)).toFixed(2), top_mPD: +m.topMPD.toFixed(2), floors: m.tower.floors, plate_m2: Math.round(m.tower.plate) }, geometry: { type: 'Polygon', coordinates: ll(scaleRing(S.site, k)) } });
  if (m.capMPD != null) feats.push({ type: 'Feature', properties: { name: 'envelope', base_mPD: I.ground, top_mPD: m.capMPD }, geometry: { type: 'Polygon', coordinates: ll(S.site) } });
  const fc = { type: 'FeatureCollection', name: 'hk-development-potential', features: feats };
  return { blob: new Blob([JSON.stringify(fc, null, 1)], { type: 'application/geo+json' }), name: `hk-dev-potential_${tag(S)}.geojson` };
}

export async function dxf(ctx) {
  const { S, scaleRing } = ctx, r = S.res, I = S.inputs, m = r.mass, out = [];
  const w = (c, v) => out.push(String(c), String(v));
  const layers = [['HDP_SITE', 1], ['HDP_ENVELOPE', 5], ['HDP_PODIUM', 30], ['HDP_TOWER', 1], ['HDP_NOTES', 7]];
  w(0, 'SECTION'); w(2, 'HEADER'); w(9, '$ACADVER'); w(1, 'AC1009'); w(9, '$INSUNITS'); w(70, 6); w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'TABLES'); w(0, 'TABLE'); w(2, 'LAYER'); w(70, layers.length);
  for (const [n, c] of layers) { w(0, 'LAYER'); w(2, n); w(70, 0); w(62, c); w(6, 'CONTINUOUS'); }
  w(0, 'ENDTAB'); w(0, 'ENDSEC');
  w(0, 'SECTION'); w(2, 'ENTITIES');
  const f3 = (x) => (+x).toFixed(3);
  const face = (lay, p) => { w(0, '3DFACE'); w(8, lay); for (let i = 0; i < 4; i++) { const q = p[Math.min(i, p.length - 1)]; w(10 + i, f3(q[0])); w(20 + i, f3(q[1])); w(30 + i, f3(q[2])); } };
  const prism = (lay, R, z0, z1) => {
    for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; face(lay, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]); }
    const c = R.reduce((s, p) => [s[0] + p[0] / R.length, s[1] + p[1] / R.length], [0, 0]);
    for (const z of [z0, z1]) for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; face(lay, [[c[0], c[1], z], [a[0], a[1], z], [b[0], b[1], z]]); }
  };
  // site boundary: closed 3D polyline at ground level
  w(0, 'POLYLINE'); w(8, 'HDP_SITE'); w(66, 1); w(70, 9); w(10, 0); w(20, 0); w(30, 0);
  for (const [E, N] of S.site) { w(0, 'VERTEX'); w(8, 'HDP_SITE'); w(10, f3(E)); w(20, f3(N)); w(30, f3(I.ground)); w(70, 32); }
  w(0, 'SEQEND'); w(8, 'HDP_SITE');
  const g = I.ground;
  if (m.capMPD != null) prism('HDP_ENVELOPE', S.site, g, m.capMPD);
  let z = g;
  if (m.pod && m.pod.floors) { prism('HDP_PODIUM', S.site, z, z + m.pod.h); z += m.pod.h; }
  if (m.tower.floors) prism('HDP_TOWER', scaleRing(S.site, Math.sqrt(Math.min(1, m.tower.plate / S.an.A))), z, m.topMPD);
  const [cx, cy] = S.site.reduce((s, p) => [s[0] + p[0] / S.site.length, s[1] + p[1] / S.site.length], [0, 0]);
  const notes = [`HK Development Potential (anzonwong.com Lab) ${new Date().toISOString().slice(0, 10)}`,
    `Lot ${S.lot ? S.lot.no : 'drawn site'}; site ${S.an.A.toFixed(1)} m2; plan ${(S.an.planRec || {}).OZP_PLAN_NO || '-'}; zone ${S.an.zone ? S.an.zone.label : '-'}`,
    `Max PR ${r.pr.toFixed(2)} (${r.gov}); GFA ${Math.round(r.gfa)} m2; class ${I.cls}; massing top ${m.topMPD.toFixed(1)} mPD`,
    'HK1980 Grid (EPSG:2326), metres, Z = mPD. ' + TPB_ATTR_EN, OTHER_EN, DISC_EN];
  notes.forEach((t, i) => { w(0, 'TEXT'); w(8, 'HDP_NOTES'); w(10, f3(cx)); w(20, f3(cy - 25 - i * 4)); w(30, f3(g)); w(40, 2.5); w(1, t.replace(/[^\x20-\x7e]/g, ' ')); });
  w(0, 'ENDSEC'); w(0, 'EOF');
  return { blob: new Blob([out.join('\r\n') + '\r\n'], { type: 'application/dxf' }), name: `hk-dev-potential_${tag(S)}.dxf` };
}

function wrap(c, text, x, y, maxW, lh) {
  const zh = /[㐀-鿿]/.test(text), parts = zh ? [...text] : text.split(/(\s+)/);
  let line = '';
  for (const p of parts) { const t = line + p; if (c.measureText(t).width > maxW && line.trim()) { c.fillText(line.trim(), x, y); y += lh; line = p.trimStart(); } else line = t; }
  if (line.trim()) { c.fillText(line.trim(), x, y); y += lh; }
  return y;
}
export async function pdf(ctx) {
  const { S, T, isZh, day, img3d } = ctx, r = S.res, a = S.an, I = S.inputs, m = r.mass;
  const W = 1240, H = 1754, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), F = "Arial, 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif", M = 70;
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d1a16';
  c.font = `bold 40px ${F}`; c.fillText(T(['HK Development Potential', '香港發展潛力']), M, 100);
  c.font = `20px ${F}`; c.fillStyle = '#555c64'; c.fillText(T([`Indicative summary · ${new Date().toISOString().slice(0, 10)} · anzonwong.com/lab/hk-dev-potential/`, `參考摘要 · ${new Date().toISOString().slice(0, 10)} · anzonwong.com/lab/hk-dev-potential/`]), M, 136);
  c.fillStyle = '#1d1a16';
  const p = a.planRec || {};
  const facts = [
    [T(['Lot', '地段']), S.lot ? T([S.lot.no, S.lot.zh || S.lot.no]) : T(['Drawn site', '自繪地盤'])],
    [T(['Site area', '地盤面積']), `${Math.round(a.A).toLocaleString('en-GB')} m²`],
    [T(['Plan', '圖則']), `${p.OZP_PLAN_NO || '-'} ${T([p.NAME_ENG || '', p.NAME_CHT || ''])}, ${T(['gazetted', '刊憲'])} ${day(p.GAZ_DATE) || '-'}`],
    [T(['Zone', '用途地帶']), a.zone ? (a.zone.label === 'OU' ? `OU (${T([(a.zone.use || '').replace(/\s+/g, ' '), a.zone.useZh || a.zone.use])})` : a.zone.label) : '-'],
    [T(['Height control', '高度管制']), a.bhc.text || T(['none shown', '未有顯示'])],
    [T(['Site class (confirmed by user)', '地盤類別（用戶確認）']), I.cls],
    [T(['Building', '建築物']), T([{ dom: 'domestic', nondom: 'non-domestic', comp: 'composite' }[I.use], { dom: '住用', nondom: '非住用', comp: '綜合用途' }[I.use]]) + T([`, ${S.res.hUsed ?? I.h} m above the mean street level (${I.ground} mPD, estimated)`, `，高於街道平均水平 ${S.res.hUsed ?? I.h} 米（${I.ground} mPD，估計）`])],
  ];
  let y = 200; c.font = `22px ${F}`;
  for (const [k, v] of facts) { c.fillStyle = '#555c64'; c.fillText(k, M, y); c.fillStyle = '#1d1a16'; y = wrap(c, String(v), M + 330, y, W - 2 * M - 330, 30); y += 6; }
  y += 14; c.font = `bold 24px ${F}`; c.fillText(T(['Controls (lowest plot ratio governs)', '各項管制（以最低地積比率為準）']), M, y); y += 36;
  c.font = `21px ${F}`;
  const nm = { bpr: T(['B(P)R First Schedule', '《建築物（規劃）規例》附表一']), ozp: T(['OZP Notes', '分區計劃大綱圖《註釋》']), lease: T(['Lease (user figures)', '地契（用戶輸入）']) };
  for (const x of r.rows) {
    c.fillStyle = x.governs ? '#c2410c' : '#1d1a16';
    c.fillText(`${nm[x.key]}${x.governs ? T(['  (governs)', '  （最低者）']) : ''}`, M, y);
    c.fillText(x.pr != null ? x.pr.toFixed(2) : (x.key === 'lease' ? T(['unknown: check the lease', '未知：請查閱地契']) : '-'), M + 560, y); y += 32;
  }
  c.fillStyle = '#1d1a16'; y += 10; c.font = `bold 30px ${F}`;
  c.fillText(T([`Max plot ratio ${r.pr.toFixed(2)} · GFA ${Math.round(r.gfa).toLocaleString('en-GB')} m² · site coverage ${r.sc != null ? r.sc.toFixed(1) + '%' : '-'}`, `最高地積比率 ${r.pr.toFixed(2)} · 總樓面面積 ${Math.round(r.gfa).toLocaleString('en-GB')} 平方米 · 上蓋面積 ${r.sc != null ? r.sc.toFixed(1) + '%' : '-'}`]), M, y); y += 44;
  c.font = `21px ${F}`;
  y = wrap(c, T([`Massing: ${m.pod && m.pod.floors ? `podium ${m.pod.floors} floors, ` : ''}tower ${m.tower.floors} floors on ${Math.round(m.tower.plate)} m², top ${m.topMPD.toFixed(1)} mPD${m.capMPD != null ? ` (limit ${m.capMPD} mPD)` : ''}. Assumed disregarded GFA ${I.concPct}% (APP-151 caps most green and amenity features at 10%).`,
    `體量：${m.pod && m.pod.floors ? `平台 ${m.pod.floors} 層，` : ''}塔樓 ${m.tower.floors} 層，樓板 ${Math.round(m.tower.plate)} 平方米，頂部 ${m.topMPD.toFixed(1)} mPD${m.capMPD != null ? `（限制 ${m.capMPD} mPD）` : ''}。假設不計總樓面面積 ${I.concPct}%（APP-151 把大部分環保及康樂設施上限定為 10%）。`]), M, y, W - 2 * M, 30);
  if (img3d) { const im = new Image(); await new Promise((ok) => { im.onload = ok; im.onerror = ok; im.src = img3d; }); if (im.width) { const iw = W - 2 * M, ih = Math.min(520, iw * im.height / im.width); c.drawImage(im, M, y + 10, iw, ih); y += ih + 26; } }
  y = Math.max(y + 10, H - 470);
  c.font = `bold 20px ${F}`; c.fillText(T(['Assumptions and sources', '假設及資料來源']), M, y); y += 30; c.font = `18px ${F}`; c.fillStyle = '#2a2f35';
  const rec = a.rec;
  const lines = [
    T([`OZP figure: ${rec && rec.status === 'verified' ? `curated from the Notes (${(rec.paras || []).join(', ')}), checked by two independent readings` : 'not used'}; curated table built 25 Nov 2026 against the plan gazetted ${day(p.GAZ_DATE) || '-'}.`, `分區計劃大綱圖數字：${rec && rec.status === 'verified' ? `整理自《註釋》（${(rec.paras || []).join('、')}），經兩次獨立閱讀核對` : '未採用'}；整理表於 2026 年 11 月 25 日按 ${day(p.GAZ_DATE) || '-'} 刊憲的圖則編製。`]),
    T(['B(P)R First Schedule: 144 figures checked twice against the e-Legislation verified copy. Composite buildings by reg 21(2); dedication bonus by reg 22(1), never above the OZP figure here.', '《建築物（規劃）規例》附表一：144 個數字已按電子版香港法例核實版本核對兩次。綜合用途建築物按第 21(2) 條計算；撥出土地的額外地積比率按第 22(1) 條計算，本工具不會使其超出分區計劃大綱圖的數字。']),
    T([TPB_ATTR_EN, TPB_ATTR_ZH]), T([OTHER_EN, OTHER_ZH]), T([DISC_EN, DISC_ZH]),
  ];
  for (const t of lines) y = wrap(c, t, M, y, W - 2 * M, 25) + 6;
  if (!window.jspdf) throw new Error('jsPDF not loaded');
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  doc.setProperties({ title: 'HK Development Potential', subject: summary(ctx).plan || '', creator: 'anzonwong.com Lab' });
  doc.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 595.28, 841.89);
  return { blob: doc.output('blob'), name: `hk-dev-potential_${tag(S)}.pdf` };
}
