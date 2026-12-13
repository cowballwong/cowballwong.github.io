// HK BFA Check: to-scale SVG drawings (1 unit = 1 mm). draw(item, state, marks, zh, px) -> svg string. No DOM.
// 13 Dec 2026, after the critic round: every label goes through one placer (no two labels overlap, none leaves the frame), each
// drawing is fitted on both width and height so extreme figures never clip, and a figure of 0 is labelled "not drawn".
import { rampGeom, WC } from './rules.js';
const ok = (v) => typeof v === 'number' && Number.isFinite(v);
export const COL = { pass: '#2f6b3a', fail: '#c0261c', below: '#a35f00', check: '#4a5560', none: '#4a5560' };
const SYM = { pass: '✓', fail: '✕', below: '△', check: '?', none: '' };
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const WALL = '#2a2f35', SOFT = '#8b939b', FLOOR = '#f4f5f6';
const num = (v, d) => (ok(v) && v > 0 ? v : d);
const NOT = (zh) => (zh ? '0 沒有繪出' : '0, not drawn');
// text width in px at 12 px: full-width characters 12, the rest about 7.3 (Archivo 600 figures, rounded up)
const tw = (t) => [...String(t)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 12.2 : 7.3), 0);
const wide = (zh, v) => tw(v === 0 ? NOT(zh) : `${ok(v) ? v : '?'} ✕`);

function kit(u, marks, zh, fx) { // u = mm per px, so text and line weights stay the same size on any screen; fx = [left, right] frame
  const w = (n) => (n * u).toFixed(2), dash = (d) => (d ? ` stroke-dasharray="${d.split(' ').map((q) => q * u).join(' ')}"` : '');
  const put = [], hard = [], soft = [];
  const k = { u, w, y0: Infinity, y1: -Infinity,
    line: (x1, y1, x2, y2, c = '#06070a', n = 1, d = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w(n)}"${dash(d)}/>`,
    rect: (x, y, W, H, fill = 'none', c = '#06070a', n = 1, d = '') => `<rect x="${x}" y="${y}" width="${Math.max(0, W)}" height="${Math.max(0, H)}" fill="${fill}" stroke="${c}" stroke-width="${w(n)}"${dash(d)}/>`,
    path: (d, fill = 'none', c = '#06070a', n = 1, da = '') => `<path d="${d}" fill="${fill}" stroke="${c}" stroke-width="${w(n)}"${dash(da)}/>`,
    mark: (dim) => marks[dim] || 'none',
  };
  k.val = (dim, v) => (v === 0 ? NOT(zh) : `${ok(v) ? v : '?'} ${SYM[k.mark(dim)]}`.replace('? ?', '?').trim());
  // figures (hard) are always shown, moved in 14 px steps until clear; names (soft) are dropped when they do not fit
  k.lab = (x, y, t, o = {}) => { hard.push({ x, y, t, ...o }); };
  k.name = (x, y, t, room = Infinity, high = Infinity) => { if (tw(t) * u < room && 15 * u < high) soft.push({ x, y, t, c: SOFT, soft: 1 }); };
  k.flush = () => {
    let out = '';
    for (const l of [...hard, ...soft]) {
      const W = tw(l.t) * u, [a, b] = l.lim || fx, d = l.dir || 1;
      let left = l.a === 'end' ? l.x - W : l.a === 'start' ? l.x : l.x - W / 2;
      left = Math.max(a + 2 * u, Math.min(left, b - 2 * u - W));
      const clash = (y) => put.some((p) => left < p[2] + 3 * u && left + W > p[0] - 3 * u && y - 11 * u < p[3] + u && y + 3 * u > p[1] - u);
      let y = l.y, n = 0;
      while (clash(y) && !l.soft && n < 12) { y += d * 14 * u; n++; }
      if (l.soft && clash(y)) continue;
      put.push([left, y - 11 * u, left + W, y + 3 * u]);
      k.y0 = Math.min(k.y0, y - 13 * u); k.y1 = Math.max(k.y1, y + 6 * u);
      if (n) out += k.line(l.x, l.y + (d > 0 ? -10 : 3) * u, l.x, y + (d > 0 ? -11 : 4) * u, l.c || SOFT, 0.7, '2 2');
      out += `<text transform="translate(${left + W / 2} ${y}) scale(${u})" font-size="12" fill="${l.c || '#06070a'}" text-anchor="middle"${l.soft ? '' : ' font-weight="600"'} stroke="#fff" stroke-width="3" paint-order="stroke">${esc(l.t)}</text>`;
    }
    return out;
  };
  // a dimension: horizontal (y fixed) or vertical (x fixed); dim = key into marks; v = the typed figure
  k.hd = (x1, x2, y, dim, v, up = true, text) => { const s = k.mark(dim), c = COL[s], q = 4 * u;
    k.lab((x1 + x2) / 2, up ? y - 5 * u : y + 14 * u, text || k.val(dim, v), { c, dir: up ? -1 : 1 });
    return k.line(x1, y, x2, y, c, s === 'none' ? 1 : 1.8) + k.line(x1, y - q, x1, y + q, c, 1.6) + k.line(x2, y - q, x2, y + q, c, 1.6); };
  k.vd = (y1, y2, x, dim, v, left = true) => { const s = k.mark(dim), c = COL[s], q = 4 * u;
    k.lab(left ? x - 6 * u : x + 6 * u, (y1 + y2) / 2 + 4 * u, k.val(dim, v), { c, a: left ? 'end' : 'start' });
    return k.line(x, y1, x, y2, c, s === 'none' ? 1 : 1.8) + k.line(x - q, y1, x + q, y1, c, 1.6) + k.line(x - q, y2, x + q, y2, c, 1.6); };
  return k;
}
const svg = (k, x, y, W, y2, body, label, style = '') => {
  const t = k.flush(), a = Math.min(y, k.y0), b = Math.max(y2, k.y1);
  return `<svg${style} viewBox="${x} ${a} ${W} ${b - a}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" font-family="'Archivo','Noto Sans TC',system-ui,sans-serif">${body}${t}</svg>`;
};
const fig = (cap, s) => `<figure>${s}<figcaption>${cap}</figcaption></figure>`;
// scale for a drawing W x H mm with side margins (px) in a frame px wide: fitted on width, and on height to at most `tall` px
const fit = (W, H, px, mL, mR, tall) => {
  const u = Math.max(W / Math.max(80, px - mL - mR), H / tall, 1), spare = px * u - (mL + mR) * u - W;
  return { u, x0: -(mL * u) - spare / 2, VW: px * u };
};
const gap = (zh, vals) => (vals.some((v) => !ok(v) || v === 0) ? (zh ? ' 數字為 0 或未輸入時，圖中以一般尺寸代替。' : ' Where a figure is 0 or missing, a typical size is drawn in its place.') : '');

function door(s, marks, zh, px) {
  const cor = num(s.cor, 1200), dw = num(s.door, 850), hs = num(s.hs, 330), pair = s.leaf === 'pair';
  const fr = 50, wt = 150, leaf = dw + 40, L = 900, R = pair ? L : Math.max(hs, 100) + fr; // left jamb at x = 0, opening 0..dw
  const x0 = -L, x1 = dw + Math.max(R, 900) + 300, roomD = Math.max(leaf + 350, 1300), W0 = x1 - x0;
  const g = fit(W0, roomD + cor + 2 * wt, px, 6, 6, px * 1.5), u = g.u, vx = x0 + g.x0, k = kit(u, marks, zh, [vx, vx + g.VW]);
  let b = k.rect(x0, 0, W0, cor, FLOOR, 'none', 0);                                  // corridor
  b += k.rect(x0, -wt, W0, wt, WALL, 'none', 0) + k.rect(x0, cor, W0, wt, WALL, 'none', 0);  // walls
  b += k.rect(-fr, -wt, dw + 2 * fr, wt, '#fff', 'none', 0);
  b += k.rect(-fr, -wt, fr, wt, '#c9ced3', WALL, 0.8) + k.rect(dw, -wt, fr, wt, '#c9ced3', WALL, 0.8);
  b += k.rect(0, -wt, dw, wt, '#e4e7ea', SOFT, 0.6);                                        // threshold zone
  b += k.rect(-40, -wt - leaf, 40, leaf, '#fff', '#06070a', 1.2);                            // leaf open 90 degrees, hinged left, clear of the opening
  b += k.path(`M 0 ${-wt - leaf} A ${leaf} ${leaf} 0 0 1 ${leaf - 40} ${-wt}`, 'none', SOFT, 0.9, '5 4');
  b += k.rect(0, -wt - leaf + Math.min(60, leaf * 0.1), 55, Math.min(130, leaf * 0.3), 'none', '#06070a', 0.9); // handle
  if (pair) k.name(dw / 2, -wt - leaf * 0.45, zh ? '一對門的其中一扇' : 'one leaf of a pair');
  else {
    const ox = dw + fr + hs, hd = Math.min(600, roomD - 260);
    b += k.rect(ox, -wt - roomD + 200, 120, roomD - 200, WALL, 'none', 0);                   // side wall or other obstruction
    b += k.rect(dw + fr, -wt - hd, hs, hd, '#e9f0d2', SOFT, 0.7, '4 3');
    b += k.hd(dw + fr, ox, -wt - hd - 12 * u, 'hs', s.hs);
  }
  const dc = COL[k.mark('door')], dy = -wt / 2, q4 = 4 * u;                                 // its figure stands clear of the wall, in the corridor
  b += k.line(0, dy, dw, dy, dc, 1.8) + k.line(0, dy - q4, 0, dy + q4, dc, 1.6) + k.line(dw, dy - q4, dw, dy + q4, dc, 1.6);
  k.lab(dw / 2, 18 * u, k.val('door', s.door), { c: dc });
  b += k.vd(0, cor, x0 + 16 * u, 'cor', s.cor, false);
  k.name(x0 + W0 * 0.62, cor - 12 * u, zh ? '走廊' : 'Corridor', W0 * 0.5, cor - 30 * u);
  k.name(-L * 0.55, -wt - roomD * 0.45, zh ? '房間' : 'Room', L * 0.9);
  const plan = svg(k, vx, -wt - roomD - 18 * u, g.VW, cor + wt + 6 * u, b, zh ? '門及走廊平面圖' : 'Plan of the door and corridor');
  // elevation of the door with the handle height, and the threshold ten times larger
  const DH = 2100, hh = num(s.hh, 1000), th = ok(s.th) && s.th >= 0 ? s.th : 15, cut = th > 120, t10 = Math.min(th, 120) * 10, tW = 900;
  const top = Math.max(DH + fr, hh + 40, t10), mh = 20 + wide(zh, s.hh), mt = 30 + tw(`${ok(s.th) ? s.th : '?'} ✕`);
  let u2 = 3000 / px, ex = 0, tx = 0, EW = 0;
  for (let i = 0; i < 14; i++) { ex = 190 + mh * u2; tx = ex + dw + fr + Math.max(250, mt * u2); EW = tx + tW + 50 * u2; u2 = Math.max(EW / px, top / (px * 1.1)); }
  const off = (px * u2 - EW) / 2, q = kit(u2, marks, zh, [-off, px * u2 - off]);
  let e = q.line(0, 0, EW, 0, '#06070a', 1.4) + q.rect(ex - fr, -DH - fr, dw + 2 * fr, DH + fr, 'none', WALL, 1.2) + q.rect(ex, -DH, dw, DH, FLOOR, SOFT, 0.8);
  const hx = ex + Math.max(0, dw - 150);
  e += q.rect(hx, -hh, 110, 28, '#06070a', 'none', 0) + q.line(hx + 110, -hh, ex - 190, -hh, COL[q.mark('hh')], 0.8, '4 3') + q.vd(-hh, 0, ex - 190, 'hh', s.hh);
  const bev = Math.min(t10 * 2, tW * 0.4), tc = COL[q.mark('th')];
  if (t10 > 0) e += q.path(`M ${tx} 0 L ${tx + bev} ${-t10} L ${tx + tW - bev} ${-t10} L ${tx + tW} 0 Z`, '#c9ced3', '#06070a', 1);
  e += q.line(tx - 8 * u2, -t10, tx - 8 * u2, 0, tc, 1.8);
  q.lab(tx - 14 * u2, -t10 / 2 + 4 * u2, `${ok(s.th) ? s.th : '?'} ${SYM[q.mark('th')]}`.replace('? ?', '?').trim(), { c: tc, a: 'end', dir: -1 });
  q.lab(tx + tW / 2, -t10 - 26 * u2, zh ? '門檻（放大 10 倍）' : 'Threshold, 10 × larger', { c: SOFT, dir: -1 });
  const elev = svg(q, -off, -top - 8 * u2, px * u2, 16 * u2, e, zh ? '門立面及門檻' : 'Door elevation and threshold');
  return fig((zh ? '平面圖（按比例）。淺綠色 = 門把手旁的無阻地方，在門打開的一面。' : 'Plan, to scale. Pale green = the clear space beside the handle, on the face the door opens towards.') + gap(zh, pair ? [s.cor, s.door] : [s.cor, s.door, s.hs]), plan)
    + fig((zh ? '立面圖（按比例）及門檻詳圖。門高只作示意。' : 'Elevation, to scale, and the threshold detail. Door height is indicative.') + (cut ? (zh ? ' 門檻只畫至 120 高。' : ' The threshold is drawn only up to 120 high.') : '') + gap(zh, [s.hh]), elev);
}

function ramp(s, marks, zh, px) {
  const g = rampGeom(s), w = num(s.w, 1200), foot = num(s.foot, 1500), head = num(s.head, 1500), lw = num(s.lw, 1500), n = Math.min(g.n, 12);
  const rise = g.good ? s.rise : 500, run = g.good ? s.run : 6000, ml = num(s.ml, 1200), fl = run / (n + 1), fr = rise / (n + 1);
  const W = foot + run + n * ml + head;
  const F = fit(W, Math.max(lw, w, rise), px, 22 + wide(zh, s.lw), 6, px * 0.9), u = F.u, vx = F.x0, VW = F.VW, k = kit(u, marks, zh, [vx, vx + VW]);
  const top = -(lw - w) / 2; let b = k.rect(0, top, foot, lw, FLOOR, WALL, 1), x = foot;
  for (let i = 0; i <= n; i++) {
    b += k.rect(x, 0, fl, w, '#fff', WALL, 1);
    const a0 = x + fl * (n > 2 ? 0.15 : 0.32), a1 = x + fl * 0.85;
    if (a1 - a0 > 12 * u && w > 10 * u) b += k.line(a0, w / 2, a1, w / 2, SOFT, 1) + k.path(`M ${a1} ${w / 2} l ${-7 * u} ${-4 * u} v ${8 * u} Z`, SOFT, 'none', 0);
    x += fl;
    if (i < n) { b += k.rect(x, 0, ml, w, FLOOR, WALL, 1); x += ml; }
  }
  b += k.rect(x, top, head, lw, FLOOR, WALL, 1);
  const y1 = Math.max(top + lw, w) + 10 * u, yT = Math.min(top, 0) - 10 * u, rx = foot + fl * 0.1, c = COL[k.mark('rw')];
  b += k.hd(0, foot, yT, 'foot', s.foot) + k.hd(x, x + head, yT, 'head', s.head);
  b += k.hd(foot, foot + fl, yT, 'flight', 1, true, `${g.good ? Math.round(s.run / (g.n + 1)) : '?'} ${SYM[k.mark('flight')]}`.replace('? ?', '?').trim());
  if (n) b += k.hd(foot + fl, foot + fl + ml, y1, 'ml', s.ml, false);
  if (w > 22 * u && fl * 0.9 > (14 + wide(zh, s.w)) * u) b += k.vd(0, w, rx, 'rw', s.w, false);
  else { // too thin on this screen to hold its figure: the figure goes below, on a leader
    b += k.line(rx, 0, rx, w, c, 1.8) + k.line(rx, w, rx, y1 + 2 * u, c, 0.7, '2 2');
    k.lab(rx, y1 + 14 * u, `${zh ? '闊 ' : 'width '}${k.val('rw', s.w)}`, { c, a: 'start' });
  }
  b += k.vd(top, top + lw, -10 * u, 'lw', s.lw);
  k.name(foot / 2, w / 2 + 4 * u, zh ? '底' : 'Foot', foot, lw); k.name(x + head / 2, w / 2 + 4 * u, zh ? '頂' : 'Head', head, lw);
  const plan = svg(k, vx, yT - 6 * u, VW, y1 + 6 * u, b, zh ? '斜道平面圖' : 'Plan of the ramp');
  const q = kit(u, marks, zh, [vx, vx + VW]);
  let X = foot, Y = 0, d = `M 0 0 H ${foot}`;
  for (let i = 0; i <= n; i++) { X += fl; Y -= fr; d += ` L ${X} ${Y}`; if (i < n) { X += ml; d += ` H ${X}`; } }
  d += ` H ${X + head}`;
  let e = q.path(`${d} V ${14 * u} H 0 Z`, '#dfe3e6', 'none', 0) + q.path(d, 'none', COL[q.mark('slope')], 2.2);
  q.lab(foot + fl / 2, -fr / 2 - 12 * u, g.good ? `1:${Math.floor(g.x * 100 + 1e-6) / 100} ${SYM[q.mark('slope')]}` : '?', { c: COL[q.mark('slope')], dir: -1 });
  e += q.line(X, 0, X + head, 0, SOFT, 0.8, '4 3') + q.vd(-rise, 0, X + head * 0.9, 'none', g.good ? s.rise : null);
  const sec = svg(q, vx, -rise - 8 * u, VW, 18 * u, e, zh ? '斜道剖面圖' : 'Section of the ramp');
  const few = g.n > 12 ? (zh ? ` 圖中只畫出 ${g.n} 個中途平台的其中 12 個。` : ` Only 12 of the ${g.n} intermediate landings are drawn.`) : '';
  return fig((zh ? '平面圖（按比例）。箭咀指向上坡。' : 'Plan, to scale. Arrows point up the slope.') + few + gap(zh, [s.w, s.rise, s.run, s.foot, s.head, s.lw, ...(n ? [s.ml] : [])]), plan)
    + fig(zh ? '剖面圖（高度與長度同一比例）。' : 'Section, height and length at the same scale.', sec);
}

function wheelchair(k, cx, cy, deg) { // indicative outline about 1100 × 700
  return `<g transform="translate(${cx} ${cy}) rotate(${deg})" opacity=".55">${k.rect(-450, -330, 620, 70, '#fff', SOFT, 0.9)}${k.rect(-450, 260, 620, 70, '#fff', SOFT, 0.9)}${k.rect(-330, -230, 480, 460, '#fff', SOFT, 0.9)}${k.rect(150, -180, 330, 120, '#fff', SOFT, 0.9)}${k.rect(150, 60, 330, 120, '#fff', SOFT, 0.9)}</g>`;
}
function toilet(s, marks, zh, px) {
  const rw = num(s.rw, 1500), rd = num(s.rd, 1950), cw = num(s.cw, 1500), cd = num(s.cd, 1500), dw = num(s.door, 850), wt = 100, leaf = dw + 40;
  const dx = Math.max(60, rw - dw - 150), cx = rw - cw, cy = rd - cd;              // the clear space is tested in the corner away from the WC
  const L = Math.min(0, cx), Rr = Math.max(rw, dx + dw), T = Math.min(0, cy), Bt = rd + wt + leaf, body = Math.min(px, 520);
  const g = fit(Rr - L + 2 * wt, Bt - T + wt, body, 22 + wide(zh, s.rd), 6, body * 1.7), u = g.u, vx = L - wt + g.x0, k = kit(u, marks, zh, [vx, vx + g.VW]);
  let b = k.rect(-wt, -wt, rw + 2 * wt, rd + 2 * wt, WALL, 'none', 0) + k.rect(0, 0, rw, rd, '#fff', 'none', 0);
  b += k.rect(dx, rd, dw, wt, '#e4e7ea', SOFT, 0.8) + k.rect(dx - 40, rd + wt, 40, leaf, '#fff', '#06070a', 1) + k.path(`M ${dx} ${rd + wt + leaf} A ${leaf} ${leaf} 0 0 0 ${dx + leaf - 40} ${rd + wt}`, 'none', SOFT, 0.9, '5 4');
  const c = COL[k.mark('cl')];
  b += `<g fill-opacity=".85">${k.rect(cx, cy, cw, cd, '#eef4da', c, 1.8, '7 4')}</g>` + (cw >= 700 && cd >= 1100 ? wheelchair(k, cx + cw * 0.5, cy + cd * 0.5, -90) : '');
  if (rw >= 650 && rd >= 700) b += k.rect(WC.cl - 200, 0, 400, 180, '#fff', '#06070a', 1) + k.path(`M ${WC.cl - WC.w / 2} 180 V ${WC.d - 185} a ${WC.w / 2} 185 0 0 0 ${WC.w} 0 V 180 Z`, '#fff', '#06070a', 1); // WC (indicative)
  if (rw >= 815 && rd >= 850) b += k.rect(0, 250, 45, 600, '#c9ced3', SOFT, 0.8) + k.rect(WC.cl + 320, 0, 45, 750, 'none', SOFT, 0.9, '3 3');
  if (rw >= 1500 && rd >= 400) b += k.rect(rw - 480, 0, 450, 330, '#fff', '#06070a', 1) + k.rect(rw - 420, 60, 330, 210, FLOOR, SOFT, 0.8);
  const two = `${ok(s.cw) ? s.cw : '?'} × ${ok(s.cd) ? s.cd : '?'}`, nil = s.cw === 0 || s.cd === 0;
  k.lab(cx + cw / 2, rd - 30 * u, nil ? `${two} ${zh ? '沒有繪出' : 'not drawn'}` : `${two} ${SYM[k.mark('cl')]}`.trim(), { c, dir: -1 });
  b += k.hd(0, rw, T - wt - 10 * u, 'rw', s.rw) + k.vd(0, rd, L - wt - 10 * u, 'rd', s.rd) + k.hd(dx, dx + dw, Bt + 12 * u, 'door', s.door, false);
  const plan = svg(k, vx, T - wt - 16 * u, g.VW, Bt + 18 * u, b, zh ? '暢通易達水廁間平面圖' : 'Plan of the accessible toilet', ` style="max-width:${body}px"`);
  // heights: every fitting on one wall line
  const items = [['seat', s.seat, 415, zh ? '座廁廁板' : 'WC seat'], ['rail', s.rail, 740, zh ? '摺合扶手' : 'Fold rail'], ['flush', s.flush, 900, zh ? '沖水掣' : 'Flush'], ['bell', s.bell, 625, zh ? '召援鐘' : 'Call bell'], ['rim', s.rim, 750, zh ? '盆邊' : 'Basin rim'], ['knee', s.knee, 600, zh ? '盆底' : 'Under basin']];
  const cols = px < 470 ? 3 : 6, rows = 6 / cols, high = Math.max(1150, ...items.map((i) => (ok(i[1]) ? i[1] + 140 : 0)));
  const U2 = Math.max((cols * 620) / px, (high * rows) / (px * 1.3)), cell = (U2 * px) / cols, q = kit(U2, marks, zh, [0, cols * cell]), rowH = high + 56 * U2;
  let e = '';
  items.forEach(([key, v, dflt, name], i) => {
    const r = Math.floor(i / cols), X = (i % cols) * cell, Y = (r + 1) * rowH - 34 * U2, h = num(v, dflt), C2 = COL[q.mark(key)], fx = X + 210, lo = Math.min(160, h * 0.5);
    e += q.line(X + 4 * U2, Y, X + cell - 4 * U2, Y, '#06070a', 1.2);
    if (key === 'seat') e += q.path(`M ${fx} ${Y} L ${fx + 40} ${Y - h + Math.min(40, h)} H ${fx + 330} L ${fx + 240} ${Y} Z`, FLOOR, SOFT, 1) + q.rect(fx, Y - h, 340, Math.min(40, h), '#fff', C2, 1.6);
    if (key === 'rail') e += q.rect(fx, Y - h, 340, Math.min(35, h), '#fff', C2, 1.6);
    if (key === 'flush') e += q.rect(fx + 60, Y - h - 130, 260, 130 + Math.min(130, h), FLOOR, SOFT, 1) + q.rect(fx + 90, Y - h - 18, 120, 18 + Math.min(18, h), '#fff', C2, 1.6);
    if (key === 'bell') e += `<circle cx="${fx + 160}" cy="${Y - h}" r="${Math.min(48, h)}" fill="#fff" stroke="${C2}" stroke-width="${q.w(1.8)}"/>`;
    if (key === 'rim') e += q.path(`M ${fx} ${Y - h} H ${fx + 340} L ${fx + 270} ${Y - h + lo} H ${fx} Z`, FLOOR, C2, 1.6);
    if (key === 'knee') { const t = num(s.rim, 750); e += q.path(`M ${fx} ${Y - Math.max(t, h + 60)} H ${fx + 340} L ${fx + 270} ${Y - h} H ${fx} Z`, FLOOR, C2, 1.6); }
    e += q.line(X + 130, Y - h, fx, Y - h, C2, 0.8, '4 3') + q.line(X + 130, Y, X + 130, Y - h, C2, 1.8) + q.line(X + 130 - 4 * U2, Y - h, X + 130 + 4 * U2, Y - h, C2, 1.6);
    q.lab(X + 130, Y - h - 6 * U2, q.val(key, v), { c: C2, dir: -1, lim: [X, X + cell] });
    q.name(X + cell / 2, Y + 16 * U2, name, cell);
  });
  const el = svg(q, 0, 0, cols * cell, rows * rowH, e, zh ? '裝置高度' : 'Heights of the fittings');
  return fig((zh ? '平面圖（按比例）。虛線 = 離地 350 處的活動淨空間，由遠離座廁的角位起計。座廁、洗手盆、扶手（摺合扶手以虛線表示放下時）及輪椅的位置只作示意。' : 'Plan, to scale. Dashed = the clear space at 350 above the floor, set out from the corner away from the WC. WC, basin, rails (folding one dashed, lowered) and wheelchair are indicative.') + gap(zh, [s.rw, s.rd, s.cw, s.cd, s.door]), plan)
    + fig((zh ? '裝置高度（同一比例）。' : 'Heights of the fittings, all to one scale.') + gap(zh, items.map((i) => i[1])), el);
}

function parking(s, marks, zh, px) {
  const w = num(s.w, 3500), d = num(s.d, 5000), pair = s.kind === 'pair', sh = num(s.sh, 1200), W = pair ? 2 * w + sh : w, body = Math.min(px, pair ? 620 : 420);
  const g = fit(W, d, body, 22 + wide(zh, s.d), 6, body * 1.8), u = g.u, vx = g.x0, k = kit(u, marks, zh, [vx, vx + g.VW]);
  const isa = 1500, sign = (x) => { if (w < isa || d < 1900) return ''; const a = x + w / 2, y = d - 400 - isa; return k.rect(a - isa / 2, y, isa, isa, '#2d5c9e', 'none', 0)
    + `<g fill="none" stroke="#fff" stroke-width="85" stroke-linecap="round" stroke-linejoin="round"><circle cx="${a - 60}" cy="${y + 260}" r="85" fill="#fff" stroke="none"/><path d="M ${a - 60} ${y + 420} V ${y + 800} H ${a + 230} L ${a + 360} ${y + 1180} H ${a + 450}"/><path d="M ${a - 60} ${y + 560} H ${a + 190}"/><path d="M ${a - 190} ${y + 660} A 330 330 0 1 0 ${a + 210} ${y + 1060}"/></g>`; };
  const car = (x) => (w < 1800 || d < 2300 ? '' : `<g opacity=".6">${k.path(`M ${x - 900} 500 q 0 -300 300 -300 h 1200 q 300 0 300 300 v ${Math.max(1200, Math.min(d - 500, 4500) - 600)} q 0 300 -300 300 h -1200 q -300 0 -300 -300 Z`, 'none', SOFT, 1, '4 3')}</g>`);
  let b = k.rect(0, 0, W, d, '#f4f5f6', 'none', 0);
  const bay = (x) => k.path(`M ${x} ${d} V 0 H ${x + w} V ${d}`, 'none', '#06070a', 2) + car(x + w / 2) + sign(x);
  b += bay(0) + k.hd(0, w, -10 * u, 'w', s.w);
  if (pair) {
    b += `<defs><pattern id="hx" width="300" height="300" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="300" height="300" fill="#fff"/><rect width="130" height="300" fill="#f0c419"/></pattern></defs>` + k.rect(w, 0, sh, d, 'url(#hx)', '#06070a', 1.2) + bay(w + sh);
    b += k.hd(w, w + sh, -10 * u, 'sh', s.sh) + k.hd(w + sh, W, -10 * u, 'w', s.w);
  }
  b += k.vd(0, d, -10 * u, 'd', s.d);
  k.name(W / 2, d + 18 * u, zh ? '行車道' : 'Driveway');
  const v = svg(k, vx, -18 * u, g.VW, d + 26 * u, b, zh ? '暢通易達停車位平面圖' : 'Plan of the accessible parking space', ` style="max-width:${body}px"`);
  return fig((zh ? '平面圖（按比例）。地面標誌畫成 1500 × 1500。虛線 = 私家車示意，闊 1800。' : 'Plan, to scale. Floor symbol drawn at 1500 × 1500. Dashed = an indicative car, 1800 wide.') + gap(zh, pair ? [s.w, s.d, s.sh] : [s.w, s.d]), v);
}
export const DRAW = { door, ramp, toilet, parking };
