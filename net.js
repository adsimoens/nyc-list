// Streets, footpaths and stairs: real distances, route shapes and turn-by-turn steps.
// Net.init(json); Net.dist(a, b, how, limit) in metres; Net.route(a, b, how) -> {m, pts, turns}. how: w walk, b bike, c car
const Net = (() => {
  const SX = 84300, SY = 111100, CELL = 150, BIT = { w: [1, 1], b: [2, 4], c: [8, 16] }, PATH = 32, STEP = 64, BIG = 128;
  let N = 0, M = 0, X, Y, A, B, NM, F, L, P0, PX, PY, names, head, adj, grid, ok = false;
  const px = p => (p.lng + 74.3) * SX, py = p => (p.lat - 40.4) * SY, ll = (x, y) => [y / SY + 40.4, x / SX - 74.3];
  function init(d) {
    names = d.names; N = d.n.length / 2; X = new Float32Array(N); Y = new Float32Array(N);
    for (let i = 0, x = 0, y = 0; i < N; i++) { x += d.n[2 * i]; y += d.n[2 * i + 1]; X[i] = x / 1e5 * SX; Y[i] = y / 1e5 * SY; }
    const e = d.e; let k = 0; M = 0; for (let i = 0; i < e.length; i += 5 + 2 * e[i + 4]) { M++; k += e[i + 4]; }
    A = new Int32Array(M); B = new Int32Array(M); NM = new Uint16Array(M); F = new Uint8Array(M); L = new Float32Array(M); P0 = new Int32Array(M + 1); PX = new Float32Array(k); PY = new Float32Array(k);
    head = new Int32Array(N + 1); grid = new Map();
    for (let i = 0, j = 0, a = 0, q = 0; j < M; j++) {
      a += e[i]; A[j] = a; B[j] = a + e[i + 1]; NM[j] = e[i + 2]; F[j] = e[i + 3]; const c = e[i + 4]; i += 5; P0[j] = q;
      let x = X[a] / SX * 1e5, y = Y[a] / SY * 1e5, lx = X[a], ly = Y[a], len = 0;
      for (let z = 0; z < c; z++) { x += e[i++]; y += e[i++]; PX[q] = x / 1e5 * SX; PY[q] = y / 1e5 * SY; len += Math.hypot(PX[q] - lx, PY[q] - ly); lx = PX[q]; ly = PY[q++]; }
      L[j] = len + Math.hypot(X[B[j]] - lx, Y[B[j]] - ly); head[a + 1]++; head[B[j] + 1]++; P0[j + 1] = q;
      const pts = shape(j), seen = new Set();
      for (let z = 0; z + 3 < pts.length; z += 2) { const n = Math.ceil(Math.hypot(pts[z + 2] - pts[z], pts[z + 3] - pts[z + 1]) / 70) || 1; for (let t = 0; t <= n; t++) seen.add(Math.floor((pts[z] + (pts[z + 2] - pts[z]) * t / n) / CELL) * 4096 + Math.floor((pts[z + 1] + (pts[z + 3] - pts[z + 1]) * t / n) / CELL)); }
      for (const g of seen) { const c = grid.get(g); c ? c.push(j) : grid.set(g, [j]); }
    }
    for (let i = 0; i < N; i++) head[i + 1] += head[i];
    adj = new Int32Array(2 * M); const at = head.slice(); for (let j = 0; j < M; j++) { adj[at[A[j]]++] = j; adj[at[B[j]]++] = ~j; }
    ok = true;
  }
  function shape(j) { const o = [X[A[j]], Y[A[j]]]; for (let q = P0[j]; q < P0[j + 1]; q++) o.push(PX[q], PY[q]); o.push(X[B[j]], Y[B[j]]); return o; }
  // Comfort weights: stay off highways' edges on foot, prefer named streets to back paths
  const cost = (j, h) => L[j] * (h === 'w' ? F[j] & BIG ? 1.5 : 1 : h === 'b' ? F[j] & BIG ? 2 : F[j] & PATH ? .8 : 1 : F[j] & BIG ? .6 : 1);
  const snaps = new Map();
  function snap(p, h) { // nearest spot on the network: [edge, metres along it, x, y, metres away]
    const k = h + p.lat.toFixed(5) + p.lng.toFixed(5); if (snaps.has(k)) return snaps.get(k);
    const x = px(p), y = py(p), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), bit = BIT[h][0] | BIT[h][1]; let b = null;
    for (let r = 0; r <= 8; r++) {
      if (b && b[4] < (r - 1) * CELL) break;
      for (let i = cx - r; i <= cx + r; i++) for (let j = cy - r; j <= cy + r; j++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== r) continue;
        for (const e of grid.get(i * 4096 + j) || []) {
          if (!(F[e] & bit)) continue; const s = shape(e); let al = 0;
          for (let z = 0; z + 3 < s.length; z += 2) { const dx = s[z + 2] - s[z], dy = s[z + 3] - s[z + 1], q = Math.hypot(dx, dy); if (!q) continue; const t = Math.max(0, Math.min(1, ((x - s[z]) * dx + (y - s[z + 1]) * dy) / q / q)), qx = s[z] + dx * t, qy = s[z + 1] + dy * t, d = Math.hypot(x - qx, y - qy); if (!b || d < b[4]) b = [e, al + q * t, qx, qy, d]; al += q; }
        }
      }
    }
    if (b && b[4] > 900) b = null; snaps.set(k, b); return b;
  }
  // heap of [key, node]
  let hk = new Float64Array(1 << 16), hv = new Int32Array(1 << 16), hn = 0;
  const push = (k, v) => { if (hn === hk.length) { const a = new Float64Array(hn * 2), b = new Int32Array(hn * 2); a.set(hk); b.set(hv); hk = a; hv = b; } let i = hn++; while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk[--hn], w = hv[hn]; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; return v; };
  // search from s; stops at limit, or when goal's edge ends are settled
  function search(s, h, limit, goal) {
    const D = new Float32Array(N).fill(Infinity), R = new Float32Array(goal ? 0 : N), from = goal ? new Int32Array(N) : null, [f, b] = BIT[h], e = s[0]; hn = 0;
    const low = h === 'c' ? .6 : h === 'b' ? .8 : 1, est = goal ? v => Math.hypot(X[v] - goal[2], Y[v] - goal[3]) * low : () => 0;
    const seed = (v, m, tag) => { const c = m * cost(e, h) / (L[e] || 1); if (c < D[v]) { D[v] = c; if (from) from[v] = tag; else R[v] = m; push(c + est(v), v); } };
    if (F[e] & f) seed(B[e], L[e] - s[1], M + 1); if (F[e] & b) seed(A[e], s[1], M + 2);
    const done = new Uint8Array(N), ga = goal ? A[goal[0]] : -1, gb = goal ? B[goal[0]] : -1; let left = goal ? (ga === gb ? 1 : 2) : -1;
    while (hn) {
      const v = pop(); if (done[v]) continue; done[v] = 1; if ((from ? D[v] : R[v]) > limit) { if (from) break; continue; }
      if ((v === ga || v === gb) && !--left) break;
      for (let i = head[v]; i < head[v + 1]; i++) { const r = adj[i], j = r < 0 ? ~r : r; if (!(F[j] & (r < 0 ? b : f))) continue; const w = r < 0 ? A[j] : B[j], c = D[v] + cost(j, h); if (c < D[w]) { D[w] = c; if (from) from[w] = r < 0 ? -j - 1 : j + 1; else R[w] = R[v] + L[j]; push(c + est(w), w); } }
    }
    return { D, R, from };
  }
  const direct = (s, g, h) => s[0] === g[0] && (F[s[0]] & (g[1] >= s[1] ? BIT[h][0] : BIT[h][1])) ? Math.abs(g[1] - s[1]) : Infinity;
  const lru = [];
  function dist(p, q, h, limit = 1e9) {
    const s = snap(p, h), g = snap(q, h); if (!s || !g) return Infinity;
    const k = h + p.lat + ',' + p.lng; let c = lru.find(x => x.k === k && x.limit >= limit);
    if (!c) { c = { k, limit, ...search(s, h, limit) }; lru.unshift(c); lru.length = Math.min(lru.length, 3); }
    const [f, b] = BIT[h], e = g[0]; let m = direct(s, g, h);
    if (F[e] & f) m = Math.min(m, c.D[A[e]] < Infinity ? c.R[A[e]] + g[1] : Infinity); if (F[e] & b) m = Math.min(m, c.D[B[e]] < Infinity ? c.R[B[e]] + L[e] - g[1] : Infinity);
    m += s[4] + g[4]; return m > limit * 1.1 ? Infinity : m;
  }
  const cutShape = (j, a, b) => { const s = shape(j), o = [], back = a > b; if (back) [a, b] = [b, a]; let al = 0; for (let z = 0; z + 3 < s.length; z += 2) { const q = Math.hypot(s[z + 2] - s[z], s[z + 3] - s[z + 1]), at = t => [s[z] + (s[z + 2] - s[z]) * t, s[z + 1] + (s[z + 3] - s[z + 1]) * t]; if (q && al + q >= a && al <= b) { if (!o.length) o.push(at(Math.max(0, (a - al) / q))); o.push(at(Math.min(1, (b - al) / q))); } al += q; } return back ? o.reverse() : o; };
  function route(p, q, h) {
    const s = snap(p, h), g = snap(q, h); if (!s || !g) return null;
    const legs = []; const dm = direct(s, g, h);
    if (dm < Infinity) legs.push([s[0], cutShape(s[0], s[1], g[1])]);
    else {
      const { D, from } = search(s, h, 1e9, g), e = g[0], [f, b] = BIT[h], ca = F[e] & f ? D[A[e]] + g[1] : Infinity, cb = F[e] & b ? D[B[e]] + L[e] - g[1] : Infinity; if (Math.min(ca, cb) === Infinity) return null;
      let v = ca <= cb ? A[e] : B[e]; legs.push([e, ca <= cb ? cutShape(e, 0, g[1]) : cutShape(e, L[e], g[1])]);
      for (; ;) { const r = from[v]; if (r === M + 1) { legs.push([s[0], cutShape(s[0], s[1], L[s[0]])]); break; } if (r === M + 2) { legs.push([s[0], cutShape(s[0], s[1], 0)]); break; } const j = Math.abs(r) - 1; legs.push([j, r > 0 ? cutShape(j, 0, L[j]) : cutShape(j, L[j], 0)]); v = r > 0 ? A[j] : B[j]; }
      legs.reverse();
    }
    const pts = [[px(p), py(p)]]; let parts = [];
    for (const [j, c] of legs) { const m = c.reduce((t, x, i) => i ? t + Math.hypot(x[0] - c[i - 1][0], x[1] - c[i - 1][1]) : 0, 0); pts.push(...c); if (m > .5) parts.push({ n: names[NM[j]], k: F[j] & STEP ? 's' : F[j] & PATH ? 'p' : 'r', m, c: c.slice() }); }
    pts.push([px(q), py(q)]);
    const join = () => { const o = []; for (const x of parts) { const l = o[o.length - 1]; if (l && l.n === x.n && (x.n || l.k === x.k)) { l.m += x.m; l.c.push(...x.c); } else o.push(x); } parts = o; };
    join(); // fold the short unnamed bits: crossings, kerb links, corners
    for (const lim of [15, 45]) { for (let i = 0; i < parts.length && parts.length > 1; i++) { const x = parts[i]; if (x.m < lim && (!x.n && x.k !== 's' || x.m < 12)) { const t = parts[i + 1] || parts[i - 1]; t.m += x.m; if (t === parts[i + 1]) t.lead = x.c; parts.splice(i--, 1); } } join(); }
    for (let i = 1; i < parts.length - 1; i++) if (parts[i].m < 30 && parts[i - 1].n && parts[i - 1].n === parts[i + 1].n) { parts[i - 1].m += parts[i].m; parts[i - 1].c.push(...parts[i].c); parts.splice(i--, 1); } join(); // a jog on the same street
    const bear = (c, end) => { let i = end ? c.length - 1 : 0, d = end ? -1 : 1, a = c[i], b = a; while (c[i + d]) { i += d; b = c[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 22) break; } return end ? Math.atan2(a[0] - b[0], a[1] - b[1]) : Math.atan2(b[0] - a[0], b[1] - a[1]); };
    const nm = x => x.n || (x.k === 's' ? 'the stairs' : x.k === 'p' ? h === 'b' ? 'the path' : 'the footpath' : 'the side road');
    const turns = parts.map((x, i) => {
      let t; if (!i) { let a = bear(x.c, false) * 180 / Math.PI; if (p.lat > 40.70 && p.lat < 40.88 && x.c[0][0] / SX - 74.3 < -73.925 && x.c[0][0] / SX - 74.3 > -74.02) a -= 29 * (inMan(x.c[0]) ? 1 : 0); t = `Head ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round((a + 720) / 45) % 8]} on ${nm(x)}`; }
      else { let a = (bear(x.c, false) - bear(parts[i - 1].c, true)) * 180 / Math.PI; a = (a + 540) % 360 - 180; const s = a > 0 ? 'right' : 'left', b = Math.abs(a); t = x.k === 's' && !x.n ? 'Take the stairs' : (b < 28 ? 'Continue' : b < 55 ? `Bear ${s}` : b < 150 ? `Turn ${s}` : 'Turn around') + ` on${b < 28 || b >= 150 ? '' : 'to'} ${nm(x)}`; }
      return { t, m: x.m, at: ll(...x.c[0]) };
    });
    const m = parts.reduce((t, x) => t + x.m, 0) + s[4] + g[4];
    return { m, pts: pts.map(x => ll(...x)), turns, off: g[4] };
  }
  // Manhattan's "north" follows the avenues. East edge is roughly a line up the East and Harlem rivers.
  const inMan = ([x, y]) => { const la = y / SY + 40.4, lo = x / SX - 74.3; return la > 40.70 && lo < (la < 40.735 ? -73.972 : la < 40.80 ? -73.972 + (la - 40.735) * .62 : -73.932 + (la - 40.80) * .27); };
  // streets inside a box, for drawing the close-up map
  function within(a, b, f) { const x0 = Math.floor(px({ lng: a[1] }) / CELL), x1 = Math.floor(px({ lng: b[1] }) / CELL), y0 = Math.floor(py({ lat: a[0] }) / CELL), y1 = Math.floor(py({ lat: b[0] }) / CELL), s = new Set(); for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const e of grid.get(i * 4096 + j) || []) if (!s.has(e)) { s.add(e); f(shape(e), names[NM[e]], F[e], L[e]); } }
  return { init, dist, route, within, ll, get ready() { return ok; } };
})();
if (typeof module !== 'undefined') module.exports = Net;
