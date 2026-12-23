// Routing and day planning. Pure functions, no page code: Engine.init(base, transit), then journey() and plan().
const Engine = (() => {
  const RAD = Math.PI / 180, WALK = 78; // metres a minute, with waits at lights
  const xy = p => [(p.lng + 74) * 84300, (p.lat - 40.7) * 111100];
  let net = null, regs, stops, pats, n, sx, sy, sreg, grid, near;

  // Land masses, so nobody is sent on foot across a river.
  // M Manhattan, L Brooklyn/Queens, X Bronx, S Staten Island, R Roosevelt I., G Governors I., I Liberty I., E Ellis I.
  const inside = (r, la, lo) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i] > la !== r[j] > la && lo < (r[j + 1] - r[i + 1]) * (la - r[i]) / (r[j] - r[i]) + r[i + 1]) c = !c; return c; };
  const rc = new Map();
  function region(p) {
    const k = p.lat.toFixed(5) + p.lng.toFixed(5); if (rc.has(k)) return rc.get(k);
    let best = 'L', bd = 1e9;
    for (const g in regs) if (inside(regs[g], p.lat, p.lng)) { rc.set(k, g); return g; }
    for (const g in regs) for (let r = regs[g], i = 0; i < r.length; i += 2) { const d = ((r[i] - p.lat) * 111100) ** 2 + ((r[i + 1] - p.lng) * 84300) ** 2; if (d < bd) { bd = d; best = g; } }
    rc.set(k, best); return best;
  }
  // [region, lat, lng, region, lat, lng, who may cross]
  const BR = [
    ['M', 40.7127, -74.0041, 'L', 40.6990, -73.9868, 'wbc'], ['M', 40.7155, -73.9945, 'L', 40.6985, -73.9845, 'wbc'],
    ['M', 40.7167, -73.9855, 'L', 40.7108, -73.9605, 'wbc'], ['M', 40.7609, -73.9640, 'L', 40.7508, -73.9400, 'wbc'],
    ['M', 40.7465, -73.9735, 'L', 40.7425, -73.9530, 'c'], ['M', 40.7065, -74.0155, 'L', 40.6820, -74.0050, 'c'],
    ['M', 40.8020, -73.9310, 'L', 40.7715, -73.9190, 'wbc'], ['X', 40.8045, -73.9210, 'L', 40.7750, -73.9190, 'c'],
    ['X', 40.8180, -73.8280, 'L', 40.7900, -73.8250, 'c'], ['S', 40.6045, -74.0600, 'L', 40.6130, -74.0330, 'c'],
    ['R', 40.7640, -73.9487, 'L', 40.7622, -73.9410, 'wbc'],
    ['M', 40.8065, -73.9335, 'X', 40.8088, -73.9290, 'wbc'], ['M', 40.8140, -73.9355, 'X', 40.8145, -73.9300, 'wbc'],
    ['M', 40.8197, -73.9350, 'X', 40.8193, -73.9300, 'wbc'], ['M', 40.8285, -73.9345, 'X', 40.8282, -73.9290, 'wbc'],
    ['M', 40.8470, -73.9300, 'X', 40.8455, -73.9245, 'wbc'], ['M', 40.8627, -73.9160, 'X', 40.8627, -73.9125, 'wbc'],
    ['M', 40.8735, -73.9110, 'X', 40.8765, -73.9085, 'wbc']];
  const S29 = Math.sin(29 * RAD), C29 = Math.cos(29 * RAD);
  function flat(a, b, g) { // street distance on one land mass; Manhattan follows its grid
    const [ax, ay] = xy(a), [bx, by] = xy(b), dx = bx - ax, dy = by - ay, e = Math.hypot(dx, dy);
    if (g === 'M' && a.lat > 40.728 && b.lat > 40.728) return Math.min(e * 1.42, Math.abs(dx * S29 + dy * C29) + Math.abs(dx * C29 - dy * S29));
    return e * 1.28;
  }
  function road(a, b, how) { // metres over streets and bridges, Infinity if there is no way
    const end = region(b);
    const go = (p, g, seen) => {
      if (g === end) return flat(p, b, g);
      let m = Infinity;
      for (const [g1, a1, o1, g2, a2, o2, w] of BR) {
        if (!w.includes(how)) continue;
        for (const [f, fa, fo, t, ta, to] of [[g1, a1, o1, g2, a2, o2], [g2, a2, o2, g1, a1, o1]])
          if (f === g && !seen.includes(t)) { const P = { lat: fa, lng: fo }, Q = { lat: ta, lng: to }; m = Math.min(m, flat(p, P, g) + Math.hypot(xy(P)[0] - xy(Q)[0], xy(P)[1] - xy(Q)[1]) + go(Q, t, seen + t)); }
      }
      return m;
    };
    const g = region(a); return go(a, g, g);
  }
  function cab(a, b) {
    const m = road(a, b, 'c'); if (m === Infinity) return null;
    const mid = [a, b].filter(p => region(p) === 'M' && p.lat < 40.7685).length;
    const v = m > 7000 ? 400 : mid === 2 ? 190 : mid ? 240 : 300, min = 5 + m / v;
    return { min, m, fare: Math.max(10, Math.round((8 + m / 1609 * 3.5 + (min - 5) * .35) / 5) * 5) };
  }

  function init(base, tr) {
    regs = base.reg;
    stops = tr.s.map(s => ({ name: s[0], lat: 40.4 + s[1] / 1e5, lng: s[2] / 1e5 - 74.3 }));
    pats = tr.p.map(([r, kind, col, head, ids, cnt, dt]) => {
      let c = 0; const s = ids.map(d => c += d); let t = 0; const cum = [0, ...dt.map(d => t += d / 6)];
      return { r, mode: kind ? 'bus' : 'subway', col, head, s, cum, n: cnt, xp: /^(SIM|BM|QM|BxM|X\d)/.test(r) };
    });
    // Ferries and the tram: line, stops, minutes, minutes between departures
    const F = (r, a, b, min, every) => { for (const [p, q] of [[a, b], [b, a]]) { const i = stops.length; stops.push({ ...p }, { ...q }); pats.push({ r, mode: 'ferry', col: '00838F', head: q.name, s: [i, i + 1], cum: [0, min], n: [630 / every, 630 / every, 630 / every] }); } };
    const P = (name, lat, lng) => ({ name, lat, lng }), li = P('Liberty Island', 40.6900, -74.0470), el = P('Ellis Island', 40.6992, -74.0403), ba = P('Battery Park pier', 40.7020, -74.0154);
    F('Staten Island Ferry', P('Whitehall Terminal', 40.7015, -74.0128), P('St. George Terminal', 40.6437, -74.0730), 25, 30);
    F('Governors Island Ferry', P('Battery Maritime Building', 40.7012, -74.0118), P('Soissons Landing', 40.6924, -74.0148), 8, 45);
    F('Statue City Cruises', ba, li, 35, 30); F('Statue City Cruises', li, el, 10, 30); F('Statue City Cruises', el, ba, 15, 30);
    F('Roosevelt Island Tram', P('59 St / 2 Av tram', 40.7614, -73.9641), P('Roosevelt Island tram', 40.7573, -73.9542), 4, 10);
    // trains of one line that share a stretch count together
    const tot = new Map();
    for (const p of pats) for (let i = 0; i < p.s.length - 1; i++) { const k = p.r + '|' + p.s[i] + '|' + p.s[i + 1], v = tot.get(k) || [0, 0, 0]; tot.set(k, v.map((x, j) => x + p.n[j])); }
    for (const p of pats) p.w = p.s.map((s, i) => { const v = tot.get(p.r + '|' + s + '|' + p.s[i + 1]) || p.n; return v.map(x => x < 1 ? Infinity : Math.min(15, 315 / x) + (p.xp ? 10 : 0)); });
    n = stops.length; sx = new Float64Array(n); sy = new Float64Array(n); sreg = new Array(n); near = new Array(n); grid = new Map();
    stops.forEach((s, i) => { [sx[i], sy[i]] = xy(s); const k = Math.floor(sx[i] / 500) + ',' + Math.floor(sy[i] / 500); grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]); });
    for (const p of pats) for (const s of p.s) stops[s].mode = p.mode;
  }
  function around(p, radius, real) {
    const [x, y] = xy(p), g = region(p), o = [], a = Math.ceil(radius / 500), cx = Math.floor(x / 500), cy = Math.floor(y / 500);
    for (let i = cx - a; i <= cx + a; i++) for (let j = cy - a; j <= cy + a; j++) for (const s of grid.get(i + ',' + j) || []) {
      const e = Math.hypot(sx[s] - x, sy[s] - y); if (e > radius) continue;
      if ((sreg[s] ??= region(stops[s])) !== g) continue;
      const m = real && net ? net.dist(p, stops[s], 'w', 2600) : flat(p, stops[s], g); if (m > 2600) continue;
      o.push([s, m / WALK + (stops[s].mode === 'subway' ? 2 : 0)]);
    }
    return o;
  }
  const K = 3;
  const reach = m => Math.max(500, Math.min(1200, m * WALK / 1.2));
  // Fewest minutes from one point to every stop, riding at most K times
  function spread(src, day, on, maxWalk) {
    const W = [], R = [], pp = [], pb = [], pa = [], from = [], best = new Float32Array(n).fill(Infinity);
    for (let k = 0; k <= K; k++) { W.push(new Float32Array(n).fill(Infinity)); R.push(new Float32Array(n).fill(Infinity)); pp.push(new Int16Array(n)); pb.push(new Int16Array(n)); pa.push(new Int16Array(n)); from.push(new Int32Array(n).fill(-1)); }
    for (const [s, t] of around(src, reach(maxWalk), true)) best[s] = W[0][s] = t;
    const act = pats.filter(p => on[p.mode]);
    for (let k = 1; k <= K; k++) {
      const hit = [];
      for (const p of act) {
        let b = -1, dep = 0;
        for (let i = 0; i < p.s.length; i++) {
          const s = p.s[i];
          if (b >= 0) { const t = dep + p.cum[i] - p.cum[b]; if (t < R[k][s] && t < best[s]) { if (R[k][s] === Infinity) hit.push(s); R[k][s] = t; pp[k][s] = p.i; pb[k][s] = b; pa[k][s] = i; } }
          if (i < p.s.length - 1) { const t = W[k - 1][s] + p.w[i][day]; if (t < Infinity && (b < 0 || t < dep + p.cum[i] - p.cum[b])) { b = i; dep = t; } }
        }
      }
      for (const s of hit) {
        const t = R[k][s]; if (t < best[s]) best[s] = t;
        if (t + 1 < W[k][s]) { W[k][s] = t + 1; from[k][s] = s; }
        for (const [q, w] of near[s] ||= around(stops[s], 260)) { const v = t + w + 2; if (v < W[k][q] && v < best[q] + 3) { W[k][q] = v; from[k][q] = s; } }
      }
    }
    return { W, R, pp, pb, pa, from, src, day };
  }
  function arrive(sp, dst, maxWalk) {
    let b = null;
    for (const [s, w] of dst.near || around(dst, reach(maxWalk), true)) for (let k = 1; k <= K; k++) { const t = sp.R[k][s] + w, g = t + (k - 1) * 4; if (t < Infinity && (!b || g < b.gen)) b = { min: t, gen: g + 2, s, k, w }; }
    return b;
  }
  function trace(sp, b, dst) {
    const pt = i => ({ lat: stops[i].lat, lng: stops[i].lng }), st = [{ mode: 'walk', min: b.w, to: null, a: pt(b.s), b: { lat: dst.lat, lng: dst.lng } }]; let s = b.s;
    for (let k = b.k; k > 0; k--) {
      const p = pats[sp.pp[k][s]], i = sp.pb[k][s], j = sp.pa[k][s], o = p.s[i];
      st.unshift({ mode: p.mode, r: p.r, col: p.col, head: p.head, xp: p.xp, from: stops[o].name, to: stops[p.s[j]].name, n: j - i, min: p.cum[j] - p.cum[i], wait: p.w[i][sp.day] - (p.xp ? 10 : 0), every: Math.round(2 * (p.w[i][sp.day] - (p.xp ? 10 : 0))), pts: p.s.slice(i, j + 1).map(x => [stops[x].lat, stops[x].lng]) });
      if (k > 1) { const f = sp.from[k - 1][o], w = sp.W[k - 1][o] - sp.R[k - 1][f]; st.unshift({ mode: 'walk', min: f === o ? 0 : w, to: stops[o].name, xfer: true, a: pt(f), b: pt(o) }); s = f; }
      else st.unshift({ mode: 'walk', min: sp.W[0][o], to: stops[o].name, a: { lat: sp.src.lat, lng: sp.src.lng }, b: pt(o) });
    }
    return st;
  }
  // Best way between two points among the switched-on options
  function pick(a, b, day, opt, sp) {
    const on = opt.modes, c = [], lim0 = Math.max(2600, opt.maxWalk * 1.35 * WALK), crow = road(a, b, 'w');
    const wm = !net ? crow : crow / 1.42 > lim0 && Math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]) > lim0 ? Infinity : net.dist(a, b, 'w', lim0);
    if (wm < 60) return { mode: 'walk', min: 1, gen: 1, m: wm };
    const wmin = wm / WALK, lim = on.walk ? opt.maxWalk : 6;
    if (wm < Infinity && (on.walk ? wmin <= lim * 1.35 : wmin <= lim)) c.push({ mode: 'walk', min: wmin, gen: wmin + Math.max(0, wmin - lim) * 3, m: wm });
    if (on.bus || on.subway || on.ferry) { sp ||= spread(a, day, on, opt.maxWalk); const t = arrive(sp, b, opt.maxWalk); if (t) c.push({ mode: 'transit', ...t, sp }); }
    if (on.bike) { const m = net ? net.dist(a, b, 'b', 14000) : road(a, b, 'b'); if (m < 14000) c.push({ mode: 'bike', min: 5 + m / 215, gen: 10 + m / 215, m }); }
    if (on.taxi) { const t = cab(a, b); if (t) c.push({ mode: 'taxi', ...t, gen: t.min + 14 }); }
    if (!c.length) { const m = net && crow < 12000 ? net.dist(a, b, 'w', 7000) : wm; if (m < 7000) c.push({ mode: 'walk', min: m / WALK, gen: m / WALK * 4, m, forced: true }); }
    return c.length ? c.reduce((x, y) => y.gen < x.gen ? y : x) : null;
  }
  function journey(a, b, day, opt) {
    const j = pick(a, b, day, opt); if (!j) return null;
    if (j.mode === 'transit') { j.steps = trace(j.sp, j, b); delete j.sp; }
    return j;
  }

  const HOL = d => /-(12-25|01-01|07-04)$/.test(d) || thanks(d);
  const wd = d => { const [y, m, q] = d.split('-').map(Number); return new Date(y, m - 1, q).getDay(); };
  const dayType = d => HOL(d) || wd(d) === 0 ? 2 : wd(d) === 6 ? 1 : 0;
  // Big holidays when most of a kind shuts, whatever its usual hours
  const thanks = d => { const [, m, q] = d.split('-').map(Number); return m === 11 && q > 21 && q < 29 && wd(d) === 4; };
  const shut = (p, d) => p.closed.includes(wd(d)) || /-12-25$/.test(d) && ['museum', 'shop', 'cafe'].includes(p.kind) || (/-01-01$/.test(d) || thanks(d)) && p.kind === 'museum';
  // Extra cost for eating or drinking at an odd hour
  const off = (kind, t) => kind === 'food' ? (t >= 690 && t <= 840 || t >= 1050 && t <= 1230 ? 0 : 18) : kind === 'bar' ? (t >= 1020 ? 0 : 25) : kind === 'cafe' ? (t <= 960 ? 0 : 10) : 0;

  // places: [{id,lat,lng,kind,dur,open,close,closed[],must,bookDate,bookTime}], days: [{date,start,end,from}]
  async function plan(places, days, opt, base, tick = async () => { }) {
    const N = places.length, froms = days.map(d => d.from || base), src = [...places]; const fi = froms.map(f => { if (!f) return -1; let i = src.indexOf(f); if (i < 0) i = src.push(f) - 1; return i; });
    let bi = -1; if (base && opt.back) { bi = src.indexOf(base); if (bi < 0) bi = src.push(base) - 1; }
    const T = src.map(p => ({ ...p })); for (const p of T) p.near = around(p, reach(opt.maxWalk), true);
    const M = {}, types = [...new Set(days.map(d => dayType(d.date)))];
    for (const ty of types) { M[ty] = []; for (let i = 0; i < T.length; i++) { const sp = opt.modes.bus || opt.modes.subway || opt.modes.ferry ? spread(T[i], ty, opt.modes, opt.maxWalk) : null; M[ty].push(T.map((q, j) => { if (i === j) return [0, 0]; const r = pick(T[i], q, ty, opt, sp); return r ? [r.min, r.gen] : null; })); if (i % 4 === 3) await tick((types.indexOf(ty) + i / T.length) / types.length * .7); } }
    const D = days.map(d => ({ ...d, ty: dayType(d.date), wd: wd(d.date) }));
    const cost = (d, seq) => {
      if (!seq.length) return 0;
      const q = D[d], m = M[q.ty]; let t = q.start, c = 10 + d * 2, prev = fi[d], meal = -999, bk = false;
      for (const i of seq) {
        const p = places[i], tr = prev < 0 ? [0, 0] : m[prev][i]; if (!tr) return Infinity;
        const a = t + tr[0]; let b = Math.max(a, p.open); bk = !!p.bookDate;
        if (bk) { if (p.bookDate !== q.date) return Infinity; if (p.bookTime != null) { if (a > p.bookTime + 3) return Infinity; b = Math.max(a, p.bookTime); } }
        if (!(bk && p.bookTime != null) && (shut(p, q.date) || b + p.dur > p.close)) return Infinity;
        c += tr[1] + (b - a) * .6;
        if (!(bk && p.bookTime != null)) c += off(p.kind, b); if (p.kind === 'food') { if (b - meal < 150) c += 25; meal = b + p.dur; }
        t = b + p.dur; prev = i;
      }
      if (bi >= 0) { const r = m[prev][bi]; if (!r) return Infinity; c += r[1]; t += r[0]; }
      return t > q.end && !(bk && places[prev].bookTime != null) ? Infinity : c + t * .02;
    };
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = k => Math.floor(rnd() * k);
    const miss = i => places[i].bookDate ? 4000 : places[i].must ? 2500 : 500;
    let top = null;
    for (let run = 0; run < 4 && N; run++) {
      let R = D.map(() => []), c = D.map(() => 0), left = places.map((_, i) => i).sort((a, b) => miss(b) - miss(a) || rnd() - .5), L = left.reduce((s, i) => s + miss(i), 0);
      const put = i => { let b = null; for (let d = 0; d < D.length; d++) for (let k = 0; k <= R[d].length; k++) { const s = R[d].slice(); s.splice(k, 0, i); const v = cost(d, s); if (v < Infinity && (!b || v - c[d] < b.x)) b = { x: v - c[d], d, s, v }; } if (b) { R[b.d] = b.s; c[b.d] = b.v; L -= miss(i); return true; } };
      left = left.filter(i => !put(i));
      const total = () => c.reduce((a, b) => a + b, 0) + L; let cur = total();
      const keep = () => { if (!top || cur < top.v - 1e-6) top = { v: cur, R: R.map(r => r.slice()), left: left.slice() }; }; keep();
      const IT = 9000 + N * 700;
      for (let it = 0; it < IT; it++) {
        const temp = 40 * (.01 ** (it / IT)), kind = rnd(), ch = [], a = ri(D.length); let nl = left, dL = 0;
        if (kind < .2 && left.length) { const x = ri(left.length), s = R[a].slice(); s.splice(ri(s.length + 1), 0, left[x]); ch.push([a, s]); nl = left.filter((_, i) => i !== x); dL = -miss(left[x]);
          if (rnd() < .5 && R[a].length) { const o = R[a][ri(R[a].length)]; ch[0][1] = s.filter(i => i !== o); nl = [...nl, o]; dL += miss(o); }
        } else if (!R[a].length) continue;
        else if (kind < .65) { const s = R[a].slice(), [i] = s.splice(ri(s.length), 1), b = ri(D.length); if (a === b) { s.splice(ri(s.length + 1), 0, i); ch.push([a, s]); } else { const q = R[b].slice(); q.splice(ri(q.length + 1), 0, i); ch.push([a, s], [b, q]); } }
        else if (kind < .8) { const b = ri(D.length); if (a === b || !R[b].length) continue; const s = R[a].slice(), q = R[b].slice(), x = ri(s.length), y = ri(q.length);[s[x], q[y]] = [q[y], s[x]]; ch.push([a, s], [b, q]); }
        else { const s = R[a].slice(), x = ri(s.length), y = ri(s.length), l = Math.min(x, y), h = Math.max(x, y) + 1; ch.push([a, [...s.slice(0, l), ...s.slice(l, h).reverse(), ...s.slice(h)]]); }
        const v = ch.map(([d, s]) => cost(d, s)); if (v.includes(Infinity)) continue;
        const dx = v.reduce((s, x, i) => s + x - c[ch[i][0]], 0) + dL;
        if (dx <= 0 || rnd() < Math.exp(-dx / temp)) { ch.forEach(([d, s], i) => { R[d] = s; c[d] = v[i]; }); left = nl; L += dL; cur = total(); keep(); }
      }
      await tick(.7 + (run + 1) * .075);
    }
    top ||= { R: D.map(() => []), left: [] };
    const why = i => {
      const p = places[i];
      if (p.bookDate && !D.some(d => d.date === p.bookDate)) return 'Booked on a date outside the trip';
      if (!D.some((d, k) => fi[k] < 0 || M[d.ty][fi[k]][i])) return 'No way to get there with the options switched on';
      if (!p.bookDate && D.every(d => shut(p, d.date))) return 'Closed on every day of the trip';
      if (!D.some((_, d) => cost(d, [i]) < Infinity)) return 'Its hours don’t fit between your start and finish times';
      return 'Not enough time. Add a day or shorten a stop';
    };
    return { days: top.R.map(r => r.map(i => places[i].id)), left: top.left.map(i => [places[i].id, why(i)]), score: top.v };
  }
  return { useNet(x) { net = x; }, init(b, t) { init(b, t); pats.forEach((p, i) => p.i = i); }, journey, plan, road, region, dayType, weekday: wd, shut };
})();
if (typeof module !== 'undefined') module.exports = Engine;
