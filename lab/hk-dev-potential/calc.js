// HK Development Potential · 香港發展潛力: the calculation (pure functions, no page code). 2026-11-25.
// Building (Planning) Regulations (Cap. 123F): First Schedule (regs 18A, 20, 21), reg 20(3) podium, reg 21(2) composite
// buildings, reg 22(1) dedication for public passage. OZP limits from ozp_controls.json. Lease figures only as typed in by
// the user. The lowest applicable plot ratio governs, and the result names which control that was.
// Every function here is mirrored in tests/handcheck.py (written separately from the Regulations' text) for the hand check.

export function band(fs, h) {                       // First Schedule row for a building height h (m)
  for (const b of fs.bands) if (b.max_m == null || h <= b.max_m) return b;
  return fs.bands[fs.bands.length - 1];
}
const CI = { A: 0, B: 1, C: 2 };

// B(P)R permitted figures for one site class and building height.
export function bpr(fs, cls, h) {
  const b = band(fs, h), i = CI[cls];
  if (i == null) return null;                       // not a class A/B/C site: reg 19(3), the Building Authority decides
  return { band: b, domPR: b.dom_pr[i], domSC: b.dom_sc[i], ndPR: b.nondom_pr[i], ndSC: b.nondom_sc[i] };
}

// reg 21(2): domestic PR allowed in a composite building, given the actual non-domestic PR in it.
export function compositeDomPR(domPerm, ndPerm, ndActual) {
  return Math.max(0, (ndPerm - ndActual) * domPerm / ndPerm);
}

// reg 22(1)(b): extra PR for land dedicated for public passage = the lesser of 20% of the permitted PR and 5 x area / site.
// reg 22(1)(a): extra site coverage (percentage points) = 1500 x area / (site area x building height).
// Site area includes the dedicated area (reg 23(2)(b)).
export function dedication(prPerm, siteArea, dedArea, h) {
  if (!(dedArea > 0)) return { pr: 0, sc: 0 };
  return { pr: Math.min(0.2 * prPerm, 5 * dedArea / siteArea), sc: 1500 * dedArea / (siteArea * h) };
}

// OZP limit for the chosen use from one ozp_controls.json record. Returns { pr, domPR, kind, text } or a status.
export function ozpLimit(rec, use, siteArea) {
  if (!rec) return { status: 'none' };
  if (rec.status === 'stale') return { status: 'stale' };
  if (rec.status !== 'verified') return { status: 'unverified' };
  if (rec.on_plan) return { status: 'on_plan' };
  if (rec.sub_area) return { status: 'sub_area' };     // figures differ by sub-area inside one label (QA r2 m1)
  if (rec.no_pr_restriction) return rec.devZone ? { status: 'no_limit' } : { status: 'no_limit_other' };
  const r = rec;
  if (use === 'dom') {
    const pr = r.dom_pr ?? r.total_pr;
    if (pr != null) return { status: 'ok', pr, para: r.paras };
  } else if (use === 'nondom') {
    const pr = r.nondom_pr ?? r.total_pr;
    if (pr != null) return { status: 'ok', pr, para: r.paras };
  } else {                                           // composite
    const pr = r.comp_pr ?? r.total_pr, domPR = r.comp_dom_pr ?? null;   // a domestic-part cap only where the Notes state one
    if (pr != null) return { status: 'ok', pr, domPR, para: r.paras };
  }
  if (r.dom_gfa != null || r.nondom_gfa != null || r.total_gfa != null) return { status: 'gfa', gfa: r, para: r.paras };
  return { status: 'not_for_use' };                 // the Notes give a limit, but not one for this kind of building
}

// The whole calculation. i = {
//   fs, cls ('A'|'B'|'C'|'none'), use ('dom'|'nondom'|'comp'), siteArea, h (building height above the mean street level, m),
//   ndPRcomp (actual non-domestic PR in a composite building), dedArea, ozp (record or null),
//   lease { pr, gfa, sc, mpd } (numbers or null), groundMPD, bhMPD (OZP height limit in mPD or null), bhStoreys,
//   concPct (assumed disregarded GFA %, applied on top of the accountable GFA), podiumH, ffPod, ffTower,
//   bhUnsettled (true when the Notes state a height the tool cannot apply: not computed, QA r2 M1),
//   hCap (the height limit in metres above the street, from the plan, the Notes or the lease; null if none) }
// QA r3 N5: a typed height above hCap does not lift the B(P)R row: the row is read at hCap and 'h_capped' is warned.
// QA r3 N4: when the GFA does not fit under the height or storey limit, mass.fitGFA / fitPR give what does fit, and the
// 'height_mismatch' advice (raise the height) is only given when the massing stays within the limit.
export function compute(i) {
  const out = { rows: [], warn: [], ok: true };
  const A = i.siteArea;
  const h = i.hCap != null && i.h > i.hCap + 1e-9 ? Math.max(0, i.hCap) : i.h;
  if (h !== i.h) out.warn.push('h_capped');
  out.hUsed = h;
  // ---- B(P)R
  const B = i.cls === 'none' ? null : bpr(i.fs, i.cls, h);
  let bprPR = null, bprSC = null, bprDomPR = null, ded = { pr: 0, sc: 0 };
  if (B) {
    if (i.use === 'dom') { bprPR = B.domPR; bprSC = B.domSC; }
    else if (i.use === 'nondom') { bprPR = B.ndPR; bprSC = B.ndSC; }
    else {
      const nd = Math.min(Math.max(0, i.ndPRcomp || 0), B.ndPR);
      bprDomPR = compositeDomPR(B.domPR, B.ndPR, nd);
      bprPR = nd + bprDomPR; bprSC = B.domSC;
      out.composite = { nd, dom: bprDomPR };
    }
    const base = i.use === 'comp' ? bprDomPR : bprPR;
    ded = dedication(base, A, i.dedArea, h);
    out.rows.push({ key: 'bpr', pr: bprPR + ded.pr, base: bprPR, ded: ded.pr, sc: bprSC != null ? bprSC + ded.sc : null, band: B.band });
  } else {
    out.rows.push({ key: 'bpr', status: 'ba' });
    out.warn.push('no_class');
  }
  // ---- OZP
  const O = ozpLimit(i.ozp, i.use, A);
  if (O.status === 'ok') {
    let pr = O.pr;
    if (i.use === 'comp' && O.domPR != null && out.composite) {
      const domCap = Math.min(O.domPR, out.composite.dom + ded.pr);
      pr = Math.min(O.pr, out.composite.nd + domCap);
    }
    out.rows.push({ key: 'ozp', pr, para: O.para, domPR: O.domPR, sc: i.ozp.sc_pct ?? null });
  } else out.rows.push({ key: 'ozp', status: O.status, gfa: O.gfa, sc: O.status === 'no_limit' && i.ozp ? (i.ozp.sc_pct ?? null) : null });
  if (['stale', 'unverified', 'on_plan', 'sub_area', 'gfa', 'not_for_use', 'none', 'no_limit_other'].includes(O.status)) out.ok = false;
  if (i.bhUnsettled) { out.ok = false; out.warn.push('bh_unsettled'); }   // the B(P)R row depends on the height: do not guess it
  // ---- lease (user's figures only)
  const L = i.lease || {};
  const leasePR = [L.pr, L.gfa != null ? L.gfa / A : null].filter((x) => x != null && isFinite(x));
  out.rows.push({ key: 'lease', pr: leasePR.length ? Math.min(...leasePR) : null, sc: L.sc ?? null, user: leasePR.length > 0 || L.sc != null || L.mpd != null });
  // ---- governing (lowest wins)
  const cand = out.rows.filter((r) => r.pr != null);
  if (!cand.length || out.rows[0].status === 'ba') out.ok = false;
  if (out.ok) {
    const g = cand.reduce((a, b) => (b.pr < a.pr - 1e-9 ? b : a));
    g.governs = true;
    out.pr = g.pr; out.gfa = g.pr * A; out.gov = g.key;
    const scs = out.rows.map((r) => r.sc).filter((x) => x != null);
    out.sc = scs.length ? Math.min(...scs) : null;
    // ---- massing: podium (non-domestic / composite: reg 20(3) up to 15 m, 100%) and a tower
    const conc = Math.max(0, i.concPct || 0) / 100;
    out.built = out.gfa * (1 + conc);
    const ffT = i.ffTower || 3.15, ffP = i.ffPod || 5;
    let pod = null, remaining = out.built;
    if (i.use !== 'dom' && i.podiumH > 0) {
      const n = Math.max(1, Math.floor(Math.min(15, i.podiumH) / ffP + 1e-9));
      // podium: at most n floors over the whole site (reg 20(3), to 15 m); composite: only the non-domestic part goes there.
      // Whatever does not fit stays in `remaining` and is stacked in the tower, so no floor area is lost.
      const podGFA = Math.min(remaining, n * A, i.use === 'comp' ? (out.composite ? out.composite.nd : 0) * A * (1 + conc) : Infinity);
      const floors = Math.min(n, Math.ceil(podGFA / A - 1e-9));
      pod = { floors, h: floors * ffP, area: podGFA };
      remaining -= podGFA;
    }
    const plate = Math.max(1, (out.sc != null ? out.sc / 100 : 0.4) * A);
    const tf = remaining > 0.5 ? Math.ceil(remaining / plate - 1e-9) : 0;
    const top = (pod ? pod.h : 0) + tf * ffT;
    out.mass = { pod, tower: { floors: tf, plate, h: tf * ffT }, height: top, topMPD: i.groundMPD + top };
    const cap = [i.bhMPD != null ? i.bhMPD : null, L.mpd ?? null].filter((x) => x != null);
    if (cap.length) {
      out.mass.capMPD = Math.min(...cap);
      out.mass.capH = out.mass.capMPD - i.groundMPD;
      if (out.mass.topMPD > out.mass.capMPD + 0.01) out.warn.push('over_height');
    }
    if (i.bhStoreys != null && (pod ? pod.floors : 0) + tf > i.bhStoreys) out.warn.push('over_storeys');
    const over = out.warn.includes('over_height') || out.warn.includes('over_storeys');
    if (over) {                                       // floor area that fits under the limits at this site coverage (N4)
      let nT = Infinity;
      if (i.bhStoreys != null) nT = Math.min(nT, i.bhStoreys - (pod ? pod.floors : 0));
      if (out.mass.capH != null) nT = Math.min(nT, Math.floor((out.mass.capH - (pod ? pod.h : 0)) / ffT + 1e-9));
      const fitBuilt = (pod ? pod.area : 0) + Math.max(0, nT) * plate;
      out.mass.fitGFA = Math.min(out.gfa, fitBuilt / (1 + conc)); out.mass.fitPR = out.mass.fitGFA / A;
    }
    // massing in another First Schedule row: advise a consistent height only if that height stays within the limit
    if (B && band(i.fs, top) !== B.band && !over && !(i.hCap != null && top > i.hCap + 0.01)) { out.warn.push('height_mismatch'); out.mass.bandH = band(i.fs, top); }
  }
  return out;
}
