// HK BFA Check · 無障礙自查: the page. Reads the form, runs rules.js, draws with draw.js. Nothing leaves the browser.
import { C, CHECK, HAND, PRESET, RANGE, WHOLE, cite, DM_URL, LAW_URL } from './rules.js';
import { DRAW } from './draw.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const zh = () => root.dataset.lang === 'zh' || (root.lang || '').startsWith('zh');
const T = (p) => p[zh() ? 1 : 0];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ITEMS = [['door', ['Door and corridor', '門及走廊']], ['ramp', ['Ramp', '斜道']], ['toilet', ['Accessible toilet', '暢通易達廁所']], ['parking', ['Parking space', '停車位']]];
// [key, label, type, options or max]
const F = {
  door: [
    ['where', ['Position', '位置'], 'sel', [['in', ['Indoor', '室內']], ['out', ['Outdoor', '室外']]]],
    ['leaf', ['Door type', '門的種類'], 'sel', [['single', ['Single door', '單扇門']], ['pair', ['One leaf of a pair', '一對門的其中一扇']]]],
    ['cor', ['Corridor clear width', '走廊淨闊度']], ['door', ['Door clear width', '門的淨闊度']], ['hs', ['Clear space at handle side', '門把手旁的無阻闊度']],
    ['th', ['Threshold height (0 if none)', '門檻高度（沒有則填 0）']], ['hh', ['Handle height, top of grip', '門把手高度（握位頂部）']]],
  ramp: [
    ['where', ['Position', '位置'], 'sel', [['in', ['Indoor', '室內']], ['out', ['Outdoor', '室外']]]],
    ['w', ['Ramp clear width', '斜道淨闊度']], ['rise', ['Total rise', '總升高']], ['run', ['Total sloping length, on plan', '斜面總長度（平面量度）']],
    ['n', ['Intermediate landings', '中途平台數目'], 'int'], ['ml', ['Intermediate landing length', '中途平台長度']],
    ['lw', ['Head and foot landing width', '頂部及底部平台闊度']], ['foot', ['Foot landing depth', '底部平台深度']], ['head', ['Head landing depth', '頂部平台深度']]],
  toilet: [
    ['rw', ['Room width, inside', '廁間內部闊度']], ['rd', ['Room depth, inside', '廁間內部深度']], ['cw', ['Clear space width', '淨空間闊度']], ['cd', ['Clear space depth', '淨空間深度']],
    ['door', ['Door clear width', '門的淨闊度']], ['seat', ['WC seat height', '座廁廁板高度（條文稱「廁位」）']], ['rim', ['Basin rim height', '洗手盆頂邊高度']], ['knee', ['Clearance under basin', '洗手盆底淨空']],
    ['rail', ['Folding grab rail, lowered', '摺合扶手放下後高度']], ['flush', ['Flush control height', '沖水掣高度']], ['bell', ['Emergency call button height', '緊急召援鐘按鈕高度']]],
  parking: [
    ['kind', ['Layout', '佈局'], 'sel', [['single', ['Single space', '單一車位']], ['pair', ['Two, shared loading', '兩個，共用上落']]]],
    ['ev', ['EV charging', '電動車充電'], 'sel', [['no', ['No', '沒有']], ['yes', ['Yes', '有']]]],
    ['w', ['Space width', '車位闊度']], ['d', ['Space length', '車位長度']], ['sh', ['Shared loading area width', '共用上落車位闊度']],
    ['total', ['All parking spaces in the car park', '停車場車位總數'], 'int'], ['acc', ['Accessible spaces provided', '暢通易達停車位數目'], 'int']],
};
const ST = {
  pass: ['Pass', '符合'], fail: ['Fail', '不符合'], below: ['Below', '未達'], check: ['Check', '待查'], na: ['N/A', '不適用'],
};
const READ = ['Pass, as read', '符合，按本工具理解'];   // a pass that rests on this tool's own reading of the clause
const TIER = {
  law72: ['Law', '法例'], law73: ['Law since 1 Aug 2026', '2026年8月1日起法例'], man: ['2026 manual, obligatory section, not yet law', '2026 手冊必須部分，未成法例'], adv: ['2026 manual, advisory', '2026 手冊建議'],
};
const ASK = { law72: ['Required', '要求'], law73: ['Required', '要求'], man: ['Manual figure', '手冊數字'], adv: ['Recommended', '建議'] };
// null = empty; NaN = typed but not usable (negative, over the range, not a number). raw keeps what was typed, so it can be corrected.
const INT = new Set(Object.values(F).flat().filter((f) => f[2] === 'int').map((f) => f[0]));
const read = (el) => { if (el.value === '' && !el.validity.badInput) return null; const n = parseFloat(el.value); return Number.isFinite(n) && n >= 0 && n <= 99999 ? n : NaN; };
const problem = (k, v) => (Number.isNaN(v) ? RANGE : INT.has(k) && typeof v === 'number' && !Number.isInteger(v) ? WHOLE : null);
const R73 = { unsure: ['Not sure', '未確定'], yes: ['Yes', '適用'], no: ['No', '不適用'] };
const clone = (o) => JSON.parse(JSON.stringify(o));
const S = { item: 'door', reg73: 'unsure', v: { door: clone(PRESET.door.old), ramp: clone(PRESET.ramp.old), toilet: clone(PRESET.toilet.old), parking: clone(PRESET.parking.old) }, sample: { door: 'old', ramp: 'old', toilet: 'old', parking: 'old' }, raw: {} };

function hidden(item, key, v) {
  return (item === 'door' && key === 'hs' && v.leaf === 'pair') || (item === 'ramp' && key === 'ml' && !(v.n > 0)) || (item === 'parking' && key === 'sh' && v.kind !== 'pair');
}
function tabs() {
  $('bfaTabs').innerHTML = ITEMS.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" aria-selected="${S.item === k}" aria-controls="bfaPanel" tabindex="${S.item === k ? 0 : -1}" data-item="${k}">${esc(T(l))}</button>`).join('');
}
function form() {
  const v = S.v[S.item];
  $('bfaForm').innerHTML = F[S.item].map(([k, l, type, opt]) => {
    const bad = type === 'sel' ? null : problem(k, v[k]), shown = Number.isNaN(v[k]) ? S.raw[`${S.item}.${k}`] ?? '' : v[k] ?? '';
    const hid = hidden(S.item, k, v) ? ' hidden' : '';
    if (type === 'sel') return `<label class="bfa-f"${hid} data-k="${k}"><span>${esc(T(l))}</span><select data-k="${k}">${opt.map(([o, t]) => `<option value="${o}"${v[k] === o ? ' selected' : ''}>${esc(T(t))}</option>`).join('')}</select></label>`;
    return `<label class="bfa-f"${hid} data-k="${k}"><span>${esc(T(l))}</span><span class="bfa-in"><input type="number" inputmode="${type === 'int' ? 'numeric' : 'decimal'}" min="0" max="99999" step="${type === 'int' ? 1 : 'any'}" data-k="${k}" value="${esc(shown)}"${bad ? ' aria-invalid="true"' : ''}><i>${type === 'int' ? '' : 'mm'}</i></span><em class="bfa-err"${bad ? '' : ' hidden'}>${bad ? esc(T(bad)) : ''}</em></label>`;
  }).join('');
}
const RANK = { fail: 4, check: 3, below: 2, pass: 1 };
function marksOf(rows) {
  const m = {};
  for (const r of rows) for (const d of r.dims) if (RANK[r.st] && (!m[d] || RANK[r.st] > RANK[m[d]])) m[d] = r.st;
  return m;
}
export function compute() { const st = { ...S.v[S.item], reg73: S.reg73 }; return CHECK[S.item](st); }

function verdict(rows) {
  const n = (f) => rows.filter(f).length, n73 = rows.filter((r) => r.st === 'fail' && r.tier === 'law73').length, law = (r) => r.tier === 'law72' || r.tier === 'law73';
  const fail = n((r) => r.st === 'fail'), chk = n((r) => r.st === 'check' && law(r)), man = n((r) => r.st === 'below' && r.tier === 'man'), adv = n((r) => r.st === 'below' && r.tier === 'adv');
  const pl = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  const c = fail ? 'fail' : chk ? 'check' : man ? 'below' : 'pass';
  const head = zh()
    ? fail ? `${fail} 項低於現行法例數字` : chk ? `${chk} 項法例要求待查` : '所查的法例數字全部符合'
    : fail ? `${pl(fail, 'figure fails', 'figures fail')} the law in force` : chk ? `${pl(chk, 'legal requirement needs', 'legal requirements need')} checking` : 'Every legal figure checked here is met';
  const bits = [];
  if (n73) bits.push(zh() ? `其中 ${n73} 項屬附表 4（受規管路徑）` : `${n73} under the Fourth Schedule, on a regulated route`);
  if (fail && chk) bits.push(zh() ? `${chk} 項法例要求待查` : `${chk} to check`);
  if (man) bits.push(zh() ? `${man} 項未達 2026 手冊必須部分（未成法例）` : `${man} below the 2026 manual's obligatory section (not yet law)`);
  if (adv) bits.push(zh() ? `${adv} 項未達手冊建議` : `${adv} below the 2026 manual's advisory figures`);
  if (!man && !adv) bits.push(zh() ? '亦無低於手冊所查數字' : "Nothing below the manual's figures checked here");
  return `<div class="bfa-v ${c}"><b>${esc(head)}</b><span>${esc(bits.join(zh() ? '；' : '; '))}${zh() ? '。只計本工具有查的項目。' : '. Only what this tool checks.'}</span></div>`;
}
function card(r) {
  const c = C[r.id], law = r.tier[0] === 'l', url = law ? LAW_URL[zh() ? 1 : 0] : `${DM_URL}#page=${c.dp + 7}`;
  const quote = zh() && c.q[1] ? c.q[1] : c.q[0];
  return `<li class="${r.st}" data-id="${r.id}"><span class="bfa-st ${r.st}">${esc(T(r.read ? READ : ST[r.st]))}</span><div><div class="bfa-l"><b>${esc(T(r.label))}</b><span class="bfa-t ${r.tier}">${esc(T(TIER[r.tier]))}</span></div>
<div class="bfa-n"><span>${esc(T(ASK[r.tier]))} <b>${esc(T(r.need))}</b></span><span>${zh() ? '輸入' : 'Entered'} <b>${esc(r.got === '' ? '?' : r.got)}</b></span></div>${r.note ? `<p class="bfa-note">${esc(T(r.note))}</p>` : ''}
<details><summary>${esc(T(cite(r.id)))}</summary><blockquote${zh() && c.q[1] ? '' : ' lang="en"'}>${esc(quote)}</blockquote><a href="${url}" target="_blank" rel="noopener">${law ? (zh() ? '開啟電子版香港法例' : 'Open on Hong Kong e-Legislation') : (zh() ? '開啟手冊該頁（PDF，只有英文）' : 'Open this page of the manual (PDF)')}</a></details></div></li>`;
}
function results(width) {
  const rows = compute(), law = rows.filter((r) => r.tier[0] === 'l'), man = rows.filter((r) => r.tier[0] !== 'l');
  $('bfaVerdict').innerHTML = verdict(rows);
  $('bfaLaw').innerHTML = law.map(card).join('');
  $('bfaMan').innerHTML = man.map(card).join('');
  $('bfaHand').innerHTML = HAND[S.item].map((h) => `<li>${esc(T(h))}</li>`).join('');
  const px = typeof width === 'number' ? width : Math.max(280, Math.round($('bfaDraw').clientWidth || 600));
  $('bfaDraw').innerHTML = DRAW[S.item](S.v[S.item], marksOf(rows), zh(), px);
  const smp = S.sample[S.item];
  $('bfaSample').hidden = !smp;
  document.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === smp)));
  link();
  return rows;
}
// the figures live in the address after #, so the link can be kept or shared; nothing is sent anywhere
function link() {
  const v = S.v[S.item], q = new URLSearchParams({ i: S.item, r: S.reg73 });
  for (const [k] of F[S.item]) if (v[k] !== null && v[k] !== undefined && v[k] !== '' && !Number.isNaN(v[k])) q.set(k, v[k]);
  if (S.sample[S.item]) q.set('eg', S.sample[S.item]);
  history.replaceState(null, '', `#${q}`);
}
function fromLink() {
  const q = new URLSearchParams(location.hash.slice(1)), it = q.get('i');
  if (!F[it]) return;
  S.item = it;
  if (['yes', 'no', 'unsure'].includes(q.get('r'))) S.reg73 = q.get('r');
  const v = {};
  for (const [k, , type, opt] of F[it]) {
    if (type === 'sel') v[k] = opt.some(([o]) => o === q.get(k)) ? q.get(k) : opt[0][0];
    else if (!q.get(k)) v[k] = null;
    else { const n = Number(q.get(k)); v[k] = Number.isFinite(n) && n >= 0 && n <= 99999 ? n : NaN; S.raw[`${it}.${k}`] = Number.isFinite(n) ? String(n) : ''; }
  }
  S.v[it] = v;
  const eg = q.get('eg'), same = PRESET[it][eg] && F[it].every(([k]) => (PRESET[it][eg][k] ?? null) === (v[k] ?? null));
  S.sample[it] = same ? eg : null;
}
function text() {
  const rows = compute(), it = ITEMS.find(([k]) => k === S.item)[1], L = [];
  L.push(`HK BFA Check · ${T(it)}${S.sample[S.item] ? (zh() ? '（虛構示例）' : ' (fictional example)') : ''}`);
  const r73 = { yes: ['applies', '適用'], no: ['does not apply', '不適用'], unsure: ['not confirmed', '未確認'] }[S.reg73];
  L.push(zh() ? `規例第 73 條（長者）：${r73[1]}${S.reg73 === 'no' ? '' : '。附表 4 的數字適用於受規管路徑；門 850 及門檻 15 亦適用於住宅單位大門。本結果假設此處屬於其中一類。'}` : `Regulation 73 (elderly persons): ${r73[0]}${S.reg73 === 'no' ? '' : '. Fourth Schedule figures apply on a regulated route; the 850 door and 15 threshold also apply to the main entrance door of a residential unit. These results assume one of these fits.'}`);
  for (const r of rows) L.push(`[${T(r.read ? READ : ST[r.st])}] ${T(r.label)}: ${T(ASK[r.tier]).toLowerCase()} ${T(r.need)}, ${zh() ? '輸入' : 'entered'} ${r.got || '?'}. ${T(cite(r.id))} (${T(TIER[r.tier])})${r.note ? `${zh() ? '。' : '. '}${T(r.note)}` : ''}`);
  L.push(zh() ? '草圖階段的自我檢查，並非符合規例的證明。' : 'A self-check at sketch stage, not proof of compliance.');
  return L.join('\n');
}
function all() { tabs(); form(); for (const o of $('bfaR73').options) o.textContent = T(R73[o.value]); $('bfaR73').value = S.reg73; $('bfaPanel').setAttribute('aria-labelledby', `tab-${S.item}`); results(); }

$('bfaTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) { S.item = b.dataset.item; all(); $(`tab-${S.item}`).focus({ preventScroll: true }); } });
$('bfaTabs').addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
  e.preventDefault(); const i = ITEMS.findIndex(([k]) => k === S.item); S.item = ITEMS[(i + d + ITEMS.length) % ITEMS.length][0]; all(); $(`tab-${S.item}`).focus();
});
$('bfaForm').addEventListener('input', (e) => {
  const k = e.target.dataset.k; if (!k) return;
  const v = S.v[S.item], sel = e.target.tagName === 'SELECT';
  v[k] = sel ? e.target.value : read(e.target);
  if (!sel) {
    S.raw[`${S.item}.${k}`] = e.target.value;
    const bad = problem(k, v[k]), em = e.target.closest('label').querySelector('.bfa-err');
    em.hidden = !bad; em.textContent = bad ? T(bad) : '';
    if (bad) e.target.setAttribute('aria-invalid', 'true'); else e.target.removeAttribute('aria-invalid');
  }
  S.sample[S.item] = null;
  $('bfaForm').querySelectorAll('label[data-k]').forEach((l) => { l.hidden = hidden(S.item, l.dataset.k, v); });
  results();
});
$('bfaForm').addEventListener('submit', (e) => e.preventDefault());
$('bfaR73').addEventListener('change', (e) => { S.reg73 = e.target.value; results(); });
document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => { S.v[S.item] = clone(PRESET[S.item][b.dataset.preset]); S.sample[S.item] = b.dataset.preset; all(); }));
$('bfaClear').addEventListener('click', () => { const v = S.v[S.item]; for (const [k, , t] of F[S.item]) if (t !== 'sel') v[k] = null; S.sample[S.item] = null; all(); });
$('bfaCopy').addEventListener('click', async () => {
  let done = true; try { await navigator.clipboard.writeText(text()); } catch { done = false; }
  $('bfaMsg').textContent = done ? (zh() ? '已複製結果。' : 'Results copied.') : (zh() ? '瀏覽器不允許複製。' : 'The browser blocked copying.');
});
// on paper the drawing column is about 330 px wide: redraw for that, so the figures print at a readable size
let paper = false;
window.addEventListener('beforeprint', () => { paper = true; results(330); });
window.addEventListener('afterprint', () => { paper = false; results(); });
$('bfaPrint').addEventListener('click', () => window.print());
// going to the other language keeps the figures: the switch is a plain link, so carry the # part over
document.addEventListener('click', (e) => { const a = e.target.closest('a[hreflang]'); if (a && location.hash) a.href = a.href.split('#')[0] + location.hash; }, true);
let t = 0, last = 0;
new ResizeObserver(() => { if (paper) return; const w = $('bfaDraw').clientWidth; if (Math.abs(w - last) > 8) { last = w; clearTimeout(t); t = setTimeout(results, 60); } }).observe($('bfaDraw'));
new MutationObserver(all).observe(root, { attributes: true, attributeFilter: ['data-lang', 'lang'] });
window.addEventListener('hashchange', () => { fromLink(); all(); });
fromLink(); all();
window.__bfa = { S, compute, text };
