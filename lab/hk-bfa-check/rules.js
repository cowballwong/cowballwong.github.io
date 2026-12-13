// HK BFA Check · 無障礙自查 (Lab tool, 2026-12-13): the clauses and the arithmetic, no DOM. Used by bfa.js and by tests/.
// Every figure was read from the official text and is re-checked by tools/verify_quotes.py:
//   law72 / law73 = Building (Planning) Regulations (Cap. 123F) Third / Fourth Schedule, e-Legislation version 17 Sep 2026
//   man / adv     = Design Manual on Universal Accessibility 2026 (Buildings Department, first issue September 2026)
// Tiers: law72 (law, reg. 72) · law73 (law since 1 Aug 2026, where reg. 73 applies) · man (obligatory in the manual, which
// itself says such items are advisory until legislated) · adv (advisory design requirement).
export const DM_URL = 'https://www.bd.gov.hk/doc/en/resources/codes-and-references/code-and-design-manuals/DMUA2026e.pdf';
export const LAW_URL = ['https://www.elegislation.gov.hk/hk/cap123F!en', 'https://www.elegislation.gov.hk/hk/cap123F!zh-Hant-HK'];

// q = exact words [en, zh]; zh only for the law (the manual is in English only). dp = printed page of the manual.
export const C = {
  door800: { t: 'law72', s: '38', q: ['A door shall have a clear width of not less than 800 mm', '之間的淨闊度，不得少於800毫米'] },
  door850: { t: 'law73', s: '6', q: ['there must be a clear width of not less than 850 mm between the door and the opposite jamb', '與相對的門框邊之間的淨闊度，須不少於850毫米'] },
  door850m: { t: 'man', p: '5.5(1)', dp: 27, q: ['All doors on accessible routes, including one leaf of a pair of double doors, shall have a clear width of not less than 850 mm'] },
  cor1050: { t: 'law72', s: '31(1)', q: ['A corridor, lobby, path or similar space shall have a clear width of not less than 1 050 mm', '走廊、門廊、小路及類似空間的淨闊度，不得少於1 050毫米'] },
  route1200: { t: 'law73', s: '3(3)', q: ['The regulated route in an indoor area of the building must have a clear width of not less than 1 200 mm', '在建築物室內地方的受規管路徑的淨闊度，須不少於1 200毫米'] },
  cor1200m: { t: 'man', p: '5.4(1)(a)', dp: 23, q: ['area shall have a clear width of not less than 1 200 mm'] },
  cor1500a: { t: 'adv', p: '5.8(1)', dp: 30, q: ['The clear width of an accessible route should not be less than 1 500 mm'] },
  hs330: { t: 'law72', s: '39(1)', q: ['not less than 330 mm in width', '闊度不少於330毫米'] },
  hs600a: { t: 'adv', p: '5.11(2)', dp: 33, q: ['An unobstructed area adjacent to the door frame on the leading face of a single door should not be less than 600 mm in width'] },
  th20: { t: 'law72', s: '42(a)', q: ['not more than 20 mm in height', '高度不得多於20毫米'] },
  th15: { t: 'law73', s: '7(a)', q: ['be not more than 15 mm in height', '高度須不多於15毫米'] },
  th15m: { t: 'man', p: '5.5(3)', dp: 28, q: ['not exceed 15 mm in height'] },
  handle: { t: 'law72', s: '41', q: ['A door handle shall be not less than 950 mm and not more than 1 050 mm above the finished floor level, measured from the top surface of the grip', '門把手須在經修飾的地面水平以上不少於950毫米及不多於1 050毫米的位置(從握位頂部的表面起量度)'] },

  rw1050: { t: 'law72', s: '15', q: ['Ramps shall be not less than 1 050 mm in width', '斜道的闊度不得少於1 050毫米'] },
  rw1200m: { t: 'man', p: '6.2(1)', dp: 35, q: ['not be less than 1 200 mm in width'] },
  rw1500a: { t: 'adv', p: '6.5(2)', dp: 41, q: ['Width of a ramp should be preferably at least 1 500 mm'] },
  rslope: { t: 'law72', s: '17', q: ['No ramp shall be steeper than 1 in 12 gradient except a single minor rise that conforms to the measurements set out in the table below', '除遵照以下列表所列尺寸的單一輕微升高之處的情況外，所有斜道的坡度均不得超過1比12'] },
  rslopea: { t: 'adv', p: '6.5(1)', dp: 41, q: ['A ramp should have a running slope 1:12 (8.33%) to 1:20 (5%)'] },
  rland: { t: 'law72', s: '16(1)', q: ['A clear level space of not less than 1 500 mm in width and in depth shall be provided at the head and foot of every ramp', '每一斜道的頂部及底部，均須設有闊度及深度均不少於1 500毫米的淨平面空間作平台'] },
  rmid: { t: 'law72', s: '18(1)(a)', q: ['with a landing of not less than 1 200 mm in length for each 10 m length of horizontal run or part thereof', '每10米或不足10米的斜道地平線長度，須設有長度不少於1 200毫米的平台'] },

  wcsize: { t: 'law72', s: '49(1)', q: ['The internal area of an accessible water closet cubicle shall be not less than 1 500 mm × 1 750 mm', '暢通易達水廁間的內部面積，不得少於1 500毫米乘以1 750毫米'] },
  wcclear: { t: 'law72', s: '49(2)', q: ['The clear manoeuvring space within an accessible water closet cubicle shall be not less than 1 500 mm × 1 500 mm in area measured at 350 mm above the finished floor level', '暢通易達水廁間內活動範圍的淨空間面積不得少於1 500毫米乘以1 500毫米(於經修飾的地面水平上350毫米處量度)'] },
  wccleara: { t: 'adv', p: '9.4(4)', dp: 76, q: ['clear manoeuvring space within the cubicle should not be less than 1500 mm x 1950 mm'] },
  wcseat: { t: 'law72', s: '49(3)(a)', q: ['at a height of not less than 380 mm and not more than 450 mm, measured to the top of the toilet seat', '其高度量至廁位頂部不得少於380毫米及不得多於450毫米'] },
  wcrim: { t: 'law72', s: '51(2)', q: ['a wash basin mounted with the rim at a height of not more than 750 mm above the finished floor level', '該洗手盆的頂邊與經修飾的地面水平的距離，不得多於高度750毫米'] },
  wcknee: { t: 'law72', s: '51(3)', q: ['There shall be a clearance of 550 mm from the finished floor level to the bottom of the apron of a wash basin', '盆底至經修飾的地面水平之間，須有550毫米的淨空間'] },
  wcrail: { t: 'law72', s: '53(3)', q: ['at a height of not less than 725 mm and not more than 750 mm above the finished floor level when lowered from the wall', '其高度在經修飾的地面水平以上不少於725毫米及不多於750毫米的位置'] },
  wcflush: { t: 'law72', s: '50(2)(a)', q: ['mounted on the wide side of the cubicle at a height of not less than 600 mm and not more than 1 050 mm above the finished floor level', '沿水廁的闊邊而設，並須在經修飾的地面水平以上不少於600毫米及不多於1 050毫米的位置'] },
  wcbell: { t: 'law72', s: '76(2)', q: ['a height of not less than 600 mm and not more than 650 mm above the finished floor level', '不少於600毫米及不多於650毫米'] },

  pcount: { t: 'law72', s: '8(2)', q: ['The number of accessible parking spaces provided under subsection (1) shall conform to the table below', '根據第(1)款提供的暢通易達停車位的數目，須遵照以下列表'] },
  pcounta: { t: 'adv', p: '4.6(3)', dp: 20, q: ['Provision of accessible car parking spaces for buildings other than large scale specified premises should follow paragraph 4.4(2) as far as practicable'] },
  p3500: { t: 'law72', s: '9(2)', q: ['an accessible parking space shall be not less than 3 500 mm in width', '暢通易達停車位的闊度不得少於3 500毫米'] },
  p2500: { t: 'law72', s: '9(3)', q: ['such parking spaces shall be not less than 2 500 mm in width', '則該等停車位的闊度不得少於2 500毫米'] },
  p1200: { t: 'law72', s: '9(4)(a)', q: ['be not less than 1 200 mm in width', '的闊度不得少於1 200毫米'] },
  p5000m: { t: 'man', p: '4.4(4)', dp: 14, q: ['An accessible car parking space shall have a minimum width of 3 500 mm and a minimum depth of 5 000 mm'] },
  pev: { t: 'man', p: '4.4(7)', dp: 15, q: ['each parking space shall be not less than 6 000 mm in length and 4 000 mm in width'] },
  pev2500: { t: 'man', p: '4.4(8)', dp: 15, q: ['each parking spaces shall be not less than 2 500 mm in width'] },
  pev1500: { t: 'man', p: '4.4(9)', dp: 15, q: ['The common loading/unloading area shall be at least 1500 mm wide'] },
};

export function cite(id) {
  const c = C[id];
  if (c.t === 'law72') return [`B(P)R Third Schedule s.${c.s}`, `《規劃規例》附表3第${c.s}條`];
  if (c.t === 'law73') return [`B(P)R Fourth Schedule s.${c.s}`, `《規劃規例》附表4第${c.s}條`];
  return [`Design Manual 2026 para. ${c.p}, p. ${c.dp}`, `《設計手冊：暢道通行2026》第 ${c.p} 段，第 ${c.dp} 頁`];
}

const E = 1e-6;
const ok = (v) => typeof v === 'number' && Number.isFinite(v);
// Typed figures are compared and shown exactly as typed (849.999 is never shown as 850). Worked-out figures (a flight length)
// are shown to 0.1, unless that rounding would land on the other side of the limit.
const mm = (v) => `${v}`;
const wk = (v, lim) => { const r = Math.round(v * 10) / 10; return (r <= lim) === (v <= lim + E) ? `${r}` : `${Number(v.toPrecision(11))}`; };
export const NOIN = ['No figure entered.', '未輸入數字。'];
// NaN marks a figure that was typed but is negative, over the range or not a number; null marks an empty field.
export const RANGE = ['Enter 0 to 99999.', '請輸入 0 至 99999。'];
export const WHOLE = ['Enter a whole number.', '請輸入整數。'];
const TOTAL1 = ['Enter at least 1 space in total.', '車位總數最少為 1。'];
const OVER = ['More accessible spaces than spaces in total. Check the figures.', '暢通易達停車位多於車位總數，請核對數字。'];
const why = (...v) => (v.some((x) => Number.isNaN(x)) ? RANGE : NOIN);
const UNSURE = ['Fails if regulation 73 applies and this is on a regulated route. Confirm that first.', '如第 73 條適用，而且此處屬受規管路徑，即不符合。請先確認。'];
const ONROUTE = ['Not met on a regulated route.', '在受規管路徑上，此數字不符合。'];

// a row: { id, tier, label, need, got, st: pass | fail | below | check | na, note, dims: drawing keys this row colours }
// Fourth Schedule rows that fail say that the figure binds on a regulated route only.
function row(id, label, need, got, good, dims, note, blank) {
  const t = C[id].t;
  const st = good === null ? 'check' : good ? 'pass' : (t === 'law72' || t === 'law73') ? 'fail' : 'below';
  return { id, tier: t, label, need, got, st, note: note || (good === null ? blank || NOIN : st === 'fail' && t === 'law73' ? ONROUTE : null), dims: dims || [] };
}
const min = (id, label, v, lim, dim, note) => row(id, label, [`≥ ${lim}`, `≥ ${lim}`], ok(v) ? mm(v) : '', ok(v) ? v >= lim : null, [dim], ok(v) ? note : null, why(v));
const max = (id, label, v, lim, dim, note) => row(id, label, [`≤ ${lim}`, `≤ ${lim}`], ok(v) ? mm(v) : '', ok(v) ? v <= lim : null, [dim], ok(v) ? note : null, why(v));
const rng = (id, label, v, a, b, dim, note) => row(id, label, [`${a} to ${b}`, `${a} 至 ${b}`], ok(v) ? mm(v) : '', ok(v) ? v >= a && v <= b : null, [dim], ok(v) ? note : null, why(v));

// The reg. 73 row and, where that law is not in play, the manual's own figure. reg73: yes | no | unsure. applies: the section reaches this spot.
function pair73(out, law, man, s, applies) {
  if (applies && s.reg73 !== 'no') {
    if (s.reg73 === 'unsure' && law.st === 'fail') { law.st = 'check'; law.note = law.note && law.note !== ONROUTE ? UNSURE.map((u, i) => (i ? u + law.note[i] : `${u} ${law.note[i]}`)) : UNSURE; }
    out.push(law);
  }
  if ((!applies || s.reg73 !== 'yes') && man) out.push(man);
}

const L = {
  door: ['Door clear width', '門的淨闊度'], cor: ['Corridor clear width', '走廊淨闊度'], hs: ['Clear space at the handle side', '門把手旁的無阻闊度'],
  th: ['Threshold height', '門檻高度'], hh: ['Handle height', '門把手高度'],
};

export function checkDoor(s) {
  const o = [], indoor = s.where !== 'out';
  o.push(min('cor1050', L.cor, s.cor, 1050, 'cor'));
  pair73(o, min('route1200', L.cor, s.cor, 1200, 'cor'), min('cor1200m', L.cor, s.cor, 1200, 'cor'), s, indoor);
  o.push(min('cor1500a', L.cor, s.cor, 1500, 'cor'));
  o.push(min('door800', L.door, s.door, 800, 'door'));
  pair73(o, min('door850', L.door, s.door, 850, 'door'), min('door850m', L.door, s.door, 850, 'door'), s, true);
  if (s.leaf !== 'pair') {
    o.push(min('hs330', L.hs, s.hs, 330, 'hs'));
    o.push(min('hs600a', L.hs, s.hs, 600, 'hs'));
  }
  o.push(max('th20', L.th, s.th, 20, 'th'));
  pair73(o, max('th15', L.th, s.th, 15, 'th'), max('th15m', L.th, s.th, 15, 'th'), s, true);
  o.push(rng('handle', L.hh, s.hh, 950, 1050, 'hh'));
  return o;
}

// Ramp: equal flights assumed. run = total horizontal length of the sloping parts, n = intermediate landings.
export const MINOR = [[10, 1500, 150], [8, 600, 75]]; // s.17 table: 1:x, max length, max rise
export const SLOPE_A = [[20, 10000, 500], [16, 6400, 400], [14, 4200, 300], [12, 1800, 150]]; // manual 6.5(1), advisory
export function rampGeom(s) {
  const n = ok(s.n) ? Math.max(0, Math.floor(s.n)) : 0, nOK = s.n === null || s.n === undefined || Number.isInteger(s.n);
  const good = ok(s.rise) && ok(s.run) && s.rise > 0 && s.run > 0;
  return { n, nOK, good, flight: good ? s.run / (n + 1) : NaN, frise: good ? s.rise / (n + 1) : NaN, x: good ? s.run / s.rise : NaN };
}
// Round DOWN so that a ramp just steeper than a limit never reads as the limit itself (1:11.999 shows as 1:11.99, not 1:12).
const one = (x) => `1:${Math.floor(x * 100 + 1e-6) / 100}`;
export function checkRamp(s) {
  const o = [], g = rampGeom(s), indoor = s.where !== 'out';
  const W = ['Ramp clear width', '斜道淨闊度'], G = ['Gradient', '坡度'];
  o.push(min('rw1050', W, s.w, 1050, 'rw'));
  pair73(o, min('route1200', W, s.w, 1200, 'rw'), min('rw1200m', W, s.w, 1200, 'rw'), s, indoor);
  o.push(min('rw1500a', W, s.w, 1500, 'rw'));
  const needG = ['no steeper than 1:12', '不陡於 1:12'];
  if (!g.good) o.push(row('rslope', G, needG, '', null, ['slope'], null, why(s.rise, s.run)));
  else {
    let pass = g.x >= 12 - E, note = null;
    if (!pass) {
      const m = g.n === 0 && MINOR.find(([x, l, r]) => g.x >= x - E && s.run <= l + E && s.rise <= r + E);
      if (m) { pass = true; note = [`Steeper than 1:12, allowed only as a single minor rise: up to 1:${m[0]}, ${m[1]} long, ${m[2]} high.`, `陡於 1:12，只可作單一輕微升高之處：坡度上限 1:${m[0]}、長 ${m[1]}、高 ${m[2]}。`]; }
    }
    o.push(row('rslope', G, needG, one(g.x), pass, ['slope'], note));
    if (g.x <= 20 + E && g.nOK) {
      const r = SLOPE_A.filter(([x]) => x <= g.x + E)[0];
      const f = ['Gradient against flight length and rise', '坡度與每段的長度及升高'];
      if (!r) o.push(row('rslopea', f, ['1:12 to 1:20', '1:12 至 1:20'], one(g.x), false, ['slope']));
      else o.push(row('rslopea', f, [`flight ≤ ${r[1]}, rise ≤ ${r[2]}`, `每段 ≤ ${r[1]}、升 ≤ ${r[2]}`], `${wk(g.flight, r[1])} / ${wk(g.frise, r[2])}`, g.flight <= r[1] + E && g.frise <= r[2] + E, ['flight'],
        [`From the manual's table, row for slopes up to 1:${r[0]}.`, `按手冊列表中坡度上限 1:${r[0]} 一行。`]));
    }
  }
  const HF = ['Head and foot landings (width × shallower depth)', '頂部及底部平台（闊 × 較淺者的深度）'];
  const d = ok(s.head) && ok(s.foot) ? Math.min(s.head, s.foot) : NaN, all = ok(d) && ok(s.lw);
  o.push(row('rland', HF, ['≥ 1500 × 1500', '≥ 1500 × 1500'], all ? `${mm(s.lw)} × ${mm(d)}` : '', all ? d >= 1500 && s.lw >= 1500 : null, ['head', 'foot', 'lw'],
    all ? ['Door swings must stay clear of both landings (s.16(2)).', '門扇擺動不得進入兩個平台（第16(2)條）。'] : null, why(s.head, s.foot, s.lw)));
  const M = ['Landing for each 10 m of run', '每 10 米須設平台'];
  if (!g.nOK) o.push(row('rmid', M, ['flight ≤ 10000', '每段 ≤ 10000'], '', null, ['flight'], null, Number.isNaN(s.n) ? RANGE : WHOLE));
  else if (g.good) {
    if (g.x > 20 + E || s.run < 300 - E) {
      const r = row('rmid', M, ['1:20 or steeper only', '只限 1:20 或更陡'], one(g.x), true, []);
      r.st = 'na';
      r.note = s.run < 300 - E ? ['Not needed: ramp shorter than 300 mm.', '不適用：斜道長度少於 300 毫米。'] : ['Not needed: gentler than 1:20.', '不適用：坡度緩於 1:20。'];
      o.push(r);
    } else {
      const lenOK = g.flight <= 10000 + E, landOK = g.n === 0 || (ok(s.ml) && s.ml >= 1200);
      const got = g.n ? `${wk(g.flight, 10000)} / ${ok(s.ml) ? mm(s.ml) : '?'}` : wk(g.flight, 10000);
      const unknown = lenOK && g.n > 0 && !ok(s.ml);
      const rr = row('rmid', M, g.n ? ['flight ≤ 10000, landing ≥ 1200', '每段 ≤ 10000、平台 ≥ 1200'] : ['flight ≤ 10000', '每段 ≤ 10000'], got, unknown ? null : lenOK && landOK, ['flight', 'ml'],
        unknown ? null : ['Read here as no flight longer than 10 m between landings. The clause says "or part thereof", so confirm your landing count.', '本工具理解為平台之間每段不超過 10 米。條文寫明「或不足10米」，平台數目請自行確認。'], why(s.ml));
      rr.read = rr.st === 'pass';                       // shown as "Pass, as read": it rests on this tool's reading of the clause
      o.push(rr);
    }
  } else o.push(row('rmid', M, ['flight ≤ 10000', '每段 ≤ 10000'], '', null, ['flight'], null, why(s.rise, s.run)));
  return o;
}

// Indicative WC, used only to spot a clear space that cannot sit clear of the pan: centre 450 from the side wall, 370 wide, 700 deep.
export const WC = { cl: 450, w: 370, d: 700 };
export function checkToilet(s) {
  const o = [];
  const two = (a, b) => (ok(a) && ok(b) ? `${mm(a)} × ${mm(b)}` : '');
  const fits = (a, b, x, y) => (ok(a) && ok(b) ? Math.min(a, b) >= x && Math.max(a, b) >= y : null);
  o.push(row('wcsize', ['Internal size', '內部尺寸'], ['≥ 1500 × 1750', '≥ 1500 × 1750'], two(s.rw, s.rd), fits(s.rw, s.rd, 1500, 1750), ['rw', 'rd'], null, why(s.rw, s.rd)));
  const CL = ['Clear space, 350 above the floor', '離地 350 的活動淨空間'];
  const r = row('wcclear', CL, ['≥ 1500 × 1500', '≥ 1500 × 1500'], two(s.cw, s.cd), fits(s.cw, s.cd, 1500, 1500), ['cl'], null, why(s.cw, s.cd));
  if (r.st === 'pass' && ok(s.rw) && ok(s.rd)) {
    if (s.cw > s.rw + E || s.cd > s.rd + E) { r.st = 'check'; r.note = ['The clear space entered is larger than the room. Check the figures.', '所輸入的淨空間大於房間，請核對數字。']; }
    else if (s.cw > s.rw - WC.cl - WC.w / 2 + E && s.cd > s.rd - WC.d + E) {
      r.st = 'check';
      r.note = ['Big enough, but a typical WC pan (drawn 370 × 700) would stand partly inside it. Figure 29 of the manual draws the space in a 1500 × 1950 room, so confirm how it is measured for your layout.', '尺寸足夠，但一般座廁（圖中以 370 × 700 示意）會部分落在此空間之內。手冊圖 29 把此空間畫在 1500 × 1950 的廁間內，請確認你的佈局應如何量度。'];
    }
  }
  o.push(r);
  o.push(row('wccleara', CL, ['≥ 1500 × 1950', '≥ 1500 × 1950'], two(s.cw, s.cd), fits(s.cw, s.cd, 1500, 1950), [], null, why(s.cw, s.cd)));
  o.push(min('door800', L.door, s.door, 800, 'door'));
  pair73(o, min('door850', L.door, s.door, 850, 'door', ['Taken as a door on a regulated route. True where residents or the public can reach this toilet.', '假設此門位於受規管路徑上。住客或公眾可到達此廁所時，即屬此情況。']), min('door850m', L.door, s.door, 850, 'door'), s, true);
  o.push(rng('wcseat', ['WC seat height', '座廁廁板高度（條文稱「廁位」）'], s.seat, 380, 450, 'seat'));
  o.push(max('wcrim', ['Basin rim height', '洗手盆頂邊高度'], s.rim, 750, 'rim'));
  const k = min('wcknee', ['Clearance under basin', '洗手盆底淨空'], s.knee, 550, 'knee', ['Read here as at least 550.', '本工具理解為不少於 550。']);
  if (ok(s.knee) && ok(s.rim) && s.knee >= s.rim) { k.st = 'check'; k.note = ['The clearance entered is not below the rim. Check the figures.', '所輸入的盆底淨空並不低於盆邊，請核對數字。']; }
  o.push(k);
  o.push(rng('wcrail', ['Folding grab rail height', '摺合扶手高度'], s.rail, 725, 750, 'rail'));
  o.push(rng('wcflush', ['Flush control height', '沖水掣高度'], s.flush, 600, 1050, 'flush'));
  o.push(rng('wcbell', ['Emergency call button height', '緊急召援鐘按鈕高度'], s.bell, 600, 650, 'bell'));
  return o;
}

export const needLaw = (n) => (n < 1 ? 0 : n <= 50 ? 1 : n <= 150 ? 2 : n <= 250 ? 3 : n <= 350 ? 4 : n <= 450 ? 5 : 6);
export const needAdv = (n) => (n < 1 ? 0 : n <= 25 ? 1 : n <= 50 ? 2 : n <= 100 ? 3 : 3 + Math.ceil((n - 100) / 100));
export function checkParking(s) {
  const o = [], pair = s.kind === 'pair', ev = s.ev === 'yes';
  const Wd = pair ? ['Space width (the narrower one)', '車位闊度（較窄一個）'] : ['Space width', '車位闊度'];
  const Sh = ['Shared loading area width', '共用上落車位闊度'], Dp = ['Space length', '車位長度'];
  if (pair) {
    if (ok(s.sh) && s.sh < 1200) o.push(min('p3500', Wd, s.w, 3500, 'w', ['The 2500 width only applies beside a loading area of at least 1200. This one is narrower, so each space needs 3500.', '只有旁邊設有至少 1200 闊的上落車位，車位才可減至 2500。現時上落車位不足，故每個車位須達 3500。']));
    else o.push(min('p2500', Wd, s.w, 2500, 'w'));
    o.push(min('p1200', Sh, s.sh, 1200, 'sh'));
  } else o.push(min('p3500', Wd, s.w, 3500, 'w'));
  if (ev) {
    if (pair) { o.push(min('pev2500', Wd, s.w, 2500, 'w')); o.push(min('pev1500', Sh, s.sh, 1500, 'sh')); } else o.push(min('pev', Wd, s.w, 4000, 'w'));
    o.push(min('pev', Dp, s.d, 6000, 'd'));
  } else o.push(min('p5000m', Dp, s.d, 5000, 'd', ok(s.d) ? ['The Third Schedule sets no length for this space.', '附表3沒有訂明此車位的長度。'] : null));
  const N = ['Number of accessible spaces', '暢通易達停車位數目'];
  const t = Number.isInteger(s.total) && s.total >= 1 ? s.total : NaN, has = ok(t) && Number.isInteger(s.acc) && s.acc <= t;
  const no = Number.isNaN(s.total) || Number.isNaN(s.acc) ? RANGE : (ok(s.total) && !Number.isInteger(s.total)) || (ok(s.acc) && !Number.isInteger(s.acc)) ? WHOLE : s.total === 0 ? TOTAL1 : ok(t) && ok(s.acc) && s.acc > t ? OVER : NOIN;
  const nd = (f) => (ok(t) ? [`≥ ${f(t)} of ${t}`, `${t} 個中 ≥ ${f(t)}`] : ['see table', '見列表']);
  o.push(row('pcount', N, nd(needLaw), ok(s.acc) ? String(s.acc) : '', has ? s.acc >= needLaw(t) : null, [], null, no));
  o.push(row('pcounta', N, nd(needAdv), ok(s.acc) ? String(s.acc) : '', has ? s.acc >= needAdv(t) : null, [], null, no));
  return o;
}
export const CHECK = { door: checkDoor, ramp: checkRamp, toilet: checkToilet, parking: checkParking };

// Things this tool does not measure. Listed under every result as "check by hand".
export const HAND = {
  door: [
    ['A 1500 × 1500 turning space within 3500 of every dead end: Third Schedule s.31(2).', '只有單一出路的走廊，3500 範圍內須有 1500 × 1500 空間：附表3第31(2)條。'],
    ['A level area on both sides of each building entrance, 1200 beyond the door swing and 1500 wide: s.31(4).', '建築物每個入口兩旁須有平坦空間，在門擺幅外延伸 1200，闊 1500：第31(4)條。'],
    ['Nothing projecting more than 90 from the wall below 2000 high: s.34.', '離地 2000 以下的牆面不得有裝置伸出多於 90：第34條。'],
    ['Threshold bevelled, and where regulation 73 applies no steeper than 1 in 2 on each side: s.42(b), Fourth Schedule s.7(b).', '門檻須修成斜面；如第 73 條適用，每邊坡度不得超過 1 比 2：第42(b)條、附表4第7(b)條。'],
    ['A door within 330 of a room corner swings from the side nearer the corner: s.39(2). Opening force and closing time: s.43.', '距房間角位少於 330 的門須從較近角位的一邊打開：第39(2)條。開門力度及關門時間：第43條。'],
  ],
  ramp: [
    ['Handrails on both sides, and tactile warning strips at the head, foot and landings, for 1:20 or steeper: Third Schedule s.18(1)(b) and (c).', '坡度 1:20 或更陡：兩旁須設扶手，頂部、底部及平台須設觸覺警示帶：附表3第18(1)(b)及(c)條。'],
    ['s.18(1) does not apply to a ramp giving access to a lift, or shorter than 300: s.18(2).', '第18(1)條不適用於通往升降機的斜道，或長度少於 300 的斜道：第18(2)條。'],
    ['A kerb at least 100 high, or a rail 200 above the ramp, on both sides: s.19(3).', '兩旁須設至少 100 高的路緣，或離斜道面 200 高的欄杆：第19(3)條。'],
    ['A barrier at least 1500 from the foot, where a ramp rising more than 200 leads down towards vehicles: s.19(1).', '上升超過 200 並向下通往可能有車輛經過地方的斜道，須在離底部至少 1500 處設欄桿或欄障：第19(1)條。'],
  ],
  toilet: [
    ['L-shaped grab rails beside the WC, and a rail on each face of the door: Third Schedule s.53(1), (2) and (5). Diameter, grip space and 150 kg load: s.53(6) and (7).', '座廁旁的 L 型扶手及門兩面的扶手：附表3第53(1)、(2)及(5)條。扶手直徑、手握空間及 150 公斤荷載：第53(6)及(7)條。'],
    ['Door lock releasable from outside, push or lever handles on both sides: s.52. Automatic or lever tap: s.51(4).', '門栓可從外面開啓、兩面設推式或槓桿式手柄：第52條。自動或槓桿式水龍頭：第51(4)條。'],
    ['1500 × 1500 clear space in front of a cubicle inside a larger toilet, unless approached without turning: s.48(1).', '設於多廁間洗手間內的水廁間，前面須有 1500 × 1500 淨空間，除非可直接進入而無需轉向：第48(1)條。'],
    ['A second call button no higher than 200: obligatory in the 2026 manual, para. 9.2(18), p. 68, but not in the law yet.', '離地不高於 200 的第二個召援按鈕：2026 年手冊第 9.2(18) 段（第 68 頁）列為必須，但尚未納入法例。'],
    ['How many accessible cubicles each floor needs, and the unisex toilet: ss.46 and 47.', '每層所需的暢通易達水廁間數目，以及無分性別的洗手間：第46及47條。'],
  ],
  parking: [
    ['An accessible route from the space to a lift lobby or entrance: Third Schedule s.9(1).', '停車位與設有升降機或入口的大堂之間須有暢通易達路徑：附表3第9(1)條。'],
    ['The space number and the accessibility symbol, at least 1500 × 1500, on the floor: s.10.', '地面須標示車位號碼及至少 1500 × 1500 的國際暢通易達標誌：第10條。'],
    ['Yellow hatching on a shared loading area: s.9(4)(b).', '共用上落車位須以黃斜線標示：第9(4)(b)條。'],
    ['"Large scale specified premises" have a higher space count in the obligatory section of the manual, para. 4.4(2), p. 14.', '「大型指明處所」在手冊必須部分有較高的車位數目要求：第 4.4(2) 段（第 14 頁）。'],
  ],
};

// Fictional examples, not a real project. old = drawn to the obligatory figures of the 2008 manual; now = a roomier scheme.
export const PRESET = {
  door: { old: { where: 'in', leaf: 'single', cor: 1100, door: 800, hs: 330, th: 20, hh: 1000 }, now: { where: 'in', leaf: 'single', cor: 1500, door: 900, hs: 600, th: 10, hh: 1000 } },
  ramp: { old: { where: 'in', w: 1050, rise: 600, run: 7200, n: 0, ml: null, lw: 1500, head: 1500, foot: 1500 }, now: { where: 'in', w: 1500, rise: 600, run: 9000, n: 2, ml: 1500, lw: 1500, head: 1500, foot: 1500 } },
  toilet: { old: { rw: 2200, rd: 1900, cw: 1500, cd: 1500, door: 800, seat: 450, rim: 750, knee: 550, rail: 740, flush: 900, bell: 625 }, now: { rw: 2300, rd: 2350, cw: 1500, cd: 1950, door: 900, seat: 450, rim: 750, knee: 600, rail: 740, flush: 900, bell: 625 } },
  parking: { old: { kind: 'single', ev: 'no', w: 3500, d: 5000, sh: null, total: 40, acc: 1 }, now: { kind: 'pair', ev: 'no', w: 2500, d: 5000, sh: 1200, total: 40, acc: 2 } },
};
