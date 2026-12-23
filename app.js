{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const MODES = [['walk', 'Walk'], ['bus', 'Bus'], ['subway', 'Subway'], ['taxi', 'Taxi'], ['bike', 'Bike'], ['ferry', 'Ferry']];
const COL = ['#c8102e', '#0b57c2', '#00713d', '#8a3ab9', '#b45309', '#00707f', '#a3195b', '#4b4b9b'];
const KIND = { food: ['Food', 60, 660, 1320], cafe: ['Café', 30, 480, 1080], bar: ['Bar', 75, 1020, 1500], museum: ['Museum or gallery', 90, 600, 1020], show: ['Show or event', 150, 600, 1380], park: ['Outdoors', 60, 420, 1200], sight: ['Sight', 45, 540, 1260], shop: ['Shop', 45, 660, 1140], stay: ['Hotel', 30, 0, 1440], other: ['Other', 60, 540, 1260] };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NB = 'Financial District,40.7075,-74.0100|Tribeca,40.7180,-74.0085|SoHo,40.7235,-74.0010|Chinatown,40.7155,-73.9970|Lower East Side,40.7165,-73.9860|East Village,40.7270,-73.9835|Greenwich Village,40.7325,-73.9985|West Village,40.7350,-74.0055|Chelsea,40.7455,-74.0010|Flatiron,40.7405,-73.9890|Murray Hill,40.7475,-73.9780|Midtown,40.7560,-73.9820|Hell’s Kitchen,40.7635,-73.9925|Upper East Side,40.7735,-73.9580|Upper West Side,40.7865,-73.9760|East Harlem,40.7955,-73.9405|Harlem,40.8110,-73.9470|Washington Heights,40.8420,-73.9385|Inwood,40.8675,-73.9215|Dumbo,40.7030,-73.9890|Brooklyn Heights,40.6955,-73.9945|Williamsburg,40.7125,-73.9575|Greenpoint,40.7300,-73.9520|Bushwick,40.6960,-73.9190|Bed-Stuy,40.6850,-73.9420|Fort Greene,40.6890,-73.9740|Carroll Gardens,40.6800,-73.9980|Park Slope,40.6710,-73.9800|Crown Heights,40.6695,-73.9440|Red Hook,40.6755,-74.0110|Sunset Park,40.6480,-74.0080|Bay Ridge,40.6280,-74.0280|Bensonhurst,40.6080,-73.9950|Flatbush,40.6430,-73.9600|Coney Island,40.5765,-73.9820|Brighton Beach,40.5785,-73.9610|East New York,40.6660,-73.8850|Long Island City,40.7470,-73.9430|Astoria,40.7680,-73.9200|Jackson Heights,40.7520,-73.8840|Forest Hills,40.7200,-73.8450|Ridgewood,40.7060,-73.9010|Flushing,40.7610,-73.8300|Jamaica,40.7030,-73.7980|Rockaway Beach,40.5870,-73.8130|JFK Airport,40.6440,-73.7830|South Bronx,40.8170,-73.9180|Belmont,40.8545,-73.8870|Riverdale,40.8900,-73.9120|City Island,40.8470,-73.7870|St. George,40.6420,-74.0790|Staten Island,40.5830,-74.1500'.split('|').map(s => { const [n, a, o] = s.split(','); return { n, lat: +a, lng: +o }; });
const hood = p => NB.reduce((b, h) => { const d = (h.lat - p.lat) ** 2 + ((h.lng - p.lng) * .76) ** 2; return d < b.d ? { d, n: h.n } : b; }, { d: 9 }).n;

// Clock: everything is New York time
const ny = () => { const o = {}; for (const { type, value } of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())) o[type] = value; return { date: `${o.year}-${o.month}-${o.day}`, min: +o.hour * 60 + +o.minute }; };
const addDay = (d, n) => { const [y, m, q] = d.split('-').map(Number), x = new Date(y, m - 1, q + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, 0)}-${String(x.getDate()).padStart(2, 0)}`; };
const nice = (d, o = { weekday: 'long', month: 'short', day: 'numeric' }) => { const [y, m, q] = d.split('-').map(Number); return new Date(y, m - 1, q).toLocaleDateString('en-US', o); };
const clk = m => { m = Math.round(m); const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, 0)} ${h < 12 ? 'am' : 'pm'}`; };
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, 0)}:${String(m % 60).padStart(2, 0)}`, un = s => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
const dur = m => { m = Math.max(1, Math.round(m)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };

let db = null, ready = false, tab = 'list', engine = false, poi = null, filter = 'all', pinning = null, busy = false, S = null, plan = null;
const P = new Map();
const DEF = () => ({ start: ny().date, days: 3, from: 600, to: 1260, base: null, back: true, maxWalk: 20, modes: { walk: true, bus: true, subway: false, taxi: true, bike: false, ferry: true } });
const cfg = () => { const d = DEF(), s = S || {}; return { ...d, ...s, modes: { ...d.modes, ...s.modes } }; };

// ---------- saving
const fail = e => { const c = e?.code; toast(c === 'quota_exceeded' ? 'Storage is full. Delete some places and try again.' : c === 'permission-denied' ? 'Not saved. This list link isn’t valid. Ask for a new one.' : c === 'invalid_argument' ? 'Not saved. You need Editor or Contributor access to change this list.' : 'Not saved. Check your connection and try again.'); };
const q = new Map(); // one write at a time per document
const write = (path, f) => { if (!db) return Promise.resolve(); const p = (q.get(path) || Promise.resolve()).then(() => f(db.doc(path))).catch(e => { fail(e); }); q.set(path, p); return p; };
const clean = o => JSON.parse(JSON.stringify(o));
const canSave = () => { if (ready) return true; toast('Your list is still loading. Try again in a moment.'); return false; };
function save(p) { if (!canSave()) return; P.set(p.id, p); const { id, ...d } = p; write('places/' + id, r => r.set(clean(d))); draw(); }
function drop(id) { P.delete(id); write('places/' + id, r => r.delete()); draw(); }
function saveCfg(c) { if (!canSave()) return; S = { ...cfg(), ...c }; write('trip/settings', r => r.set(clean(S))); draw(); }
function savePlan(p) { plan = p; write('trip/plan', r => r.set(clean(p))); draw(); }
async function connect() {
  let t = setTimeout(() => $('stat').textContent = 'Can’t reach your saved list yet. Still trying.', 12000);
  db = await window.claude?.use?.('db') ?? null;
  if (!db) { clearTimeout(t); ready = true; $('stat').textContent = window.SITE?.offline || 'Not saving. Open this page signed in to Claude to keep and share your list.'; draw(); return; }
  const got = {}, dead = () => { clearTimeout(t); $('stat').textContent = 'Lost the connection to your list. Reopen the page to continue.'; };
  const ok = (k, s) => { if (s.metadata?.fromCache) return; got[k] = 1; if (got.p && got.s && got.l && !ready) { ready = true; clearTimeout(t); $('stat').textContent = ''; } };
  db.collection('places').onSnapshot(s => { P.clear(); for (const d of s.docs) { const v = d.data(); if (Number.isFinite(v?.lat) && Number.isFinite(v?.lng)) P.set(d.id, { closed: [], kind: 'other', dur: 60, open: 540, close: 1260, ...v, id: d.id, name: String(v.name || 'Place') }); } ok('p', s); draw(); }, dead);
  db.doc('trip/settings').onSnapshot(s => { S = s.exists ? s.data() : null; ok('s', s); draw(); }, dead);
  db.doc('trip/plan').onSnapshot(s => { plan = s.exists ? s.data() : null; ok('l', s); draw(); }, dead);
}

// ---------- adding places
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f’'`.]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const fromIdea = a => ({ name: a[0], kind: a[1], lat: a[2], lng: a[3], dur: a[4], open: a[5], close: a[6], closed: a[7], area: a[8], known: true });
const idea = [...IDEAS, ...PIERS].map(a => { const pier = PIERS.includes(a); return { ...fromIdea(a), known: !pier, pier, k: ' ' + norm(a[0] + ' ' + a[8]) }; });
const make = p => { const k = KIND[p.kind] || KIND.other; return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: p.name, kind: p.kind, lat: p.lat, lng: p.lng, street: p.street || '', area: p.area || hood(p), dur: p.dur ?? k[1], open: p.open ?? k[2], close: p.close ?? k[3], closed: p.closed || [], known: !!p.known, must: false, bookDate: '', bookTime: null, note: '', done: false, added: Date.now() }; };
const STOP = new Set(['the', 'a', 'an', 'at', 'in', 'to', 'of', 'and', 'go', 'visit', 'see', 'eat', 'nyc', 'on', 'for']);
function search(s, lim = 8, loose = false) {
  const nq = norm(s); if (nq.length < 2) return [];
  let w = nq.split(' ').filter(x => !STOP.has(x)); if (!w.length) w = nq.split(' ');
  const c = cfg().base || { lat: 40.745, lng: -73.985 }, out = [], sc = (p, curated) => {
    let v = curated ? 45 : 0; const nm = p.nk || (p.nk = ' ' + norm(p.name));
    for (const x of w) { if ((nm + ' ').includes(' ' + x + ' ')) v += 14; else if (nm.includes(' ' + x)) v += 10; else if (p.k.includes(' ' + x)) v += 4; else return; }
    if (nm.slice(1) === nq) v += 40; else if (nm.startsWith(' ' + nq)) v += 18;
    v -= Math.min(20, nm.length * .25) + Math.min(20, Math.hypot(p.lat - c.lat, (p.lng - c.lng) * .76) * 130); out.push([v, p]);
  };
  for (const p of idea) sc(p, true); if (poi) for (const p of poi) sc(p);
  if (!out.length && !loose) { // "strand bookstore" finds "Strand Book Store"
    const z = nq.replace(/ /g, ''), all = [...idea, ...(poi || [])];
    for (const p of all) if ((p.nk ||= ' ' + norm(p.name)).replace(/ /g, '').includes(z)) out.push([p.known || p.pier ? 9 : 0, p]);
    if (!out.length && w.length > 1) return search(w.slice(0, -1).join(' '), lim, true);
  }
  const o = []; for (const [, p] of out.sort((a, b) => b[0] - a[0])) { if (!o.some(x => (x.nk.startsWith(p.nk) || p.nk.startsWith(x.nk)) && Math.hypot(x.lat - p.lat, x.lng - p.lng) < .0015)) o.push(p); if (o.length === lim) break; }
  return o;
}
const coords = s => { const m = s.match(/(?:ll=|q=|@|daddr=|coordinate=|!3d|^)\s*(40\.\d+)(?:,|%2C|!4d|\s)+\s*(-7[34]\.\d+)/i); return m && { lat: +m[1], lng: +m[2] }; };
const same = p => [...P.values()].find(x => norm(x.name) === norm(p.name) && Math.abs(x.lat - p.lat) < .002 && Math.abs(x.lng - p.lng) < .002);
function add(p) { if (!canSave()) return; if (same(p)) return toast(p.name + ' is already on the list.'); const n = make(p); save(n); toast('Added ' + n.name, 'Edit', () => edit(n.id)); return n; }
let hits = [], hitCb = null;
const hitRow = (p, i, act = 'Add') => `<button class="hit" data-hit="${i}"><span>${esc(p.name)}<small>${esc([p.type || KIND[p.kind]?.[0], p.street, p.area || hood(p)].filter(Boolean).join(' · '))}</small></span><b>${act}</b></button>`;
function showHits() {
  const v = $('q').value.trim(); hitCb = add;
  if (v.length < 2) { hits = []; $('res').innerHTML = ''; return; }
  const c = coords(v); if (c) { hits = [{ name: 'Pinned place', kind: 'other', ...c }]; } else hits = search(v);
  $('res').innerHTML = hits.map((p, i) => hitRow(p, i)).join('') + (hits.length ? '' : poi ? '' : '<p class="hit">Loading the place finder</p>') + `<button class="hit" data-a="pinname"><span>Not here? Put “${esc(v)}” on the map</span><b>Pin</b></button>`;
}
async function loadPoi() {
  try {
    const t = await (await fetch('places.csv')).text(), a = t.split('\n'), o = [];
    for (let i = 1; i < a.length; i++) { if (!a[i]) continue; const [name, kind, la, lo, street, type] = a[i].split('\t'); o.push({ name, kind, lat: 40.4 + la / 1e5, lng: lo / 1e5 - 74.3, street, type }); if (i % 6000 === 0) await new Promise(r => setTimeout(r)); }
    for (let i = 0; i < o.length; i++) { o[i].nk = ' ' + norm(o[i].name); o[i].k = o[i].nk + ' ' + norm(o[i].street + ' ' + (o[i].type || '')); if (i % 6000 === 0) await new Promise(r => setTimeout(r)); }
    poi = o; draw(); if ($('q').value) showHits();
  } catch { toast('The full place finder didn’t load. Popular ideas still work.'); }
}

// ---------- the plan
const opt = () => { const c = cfg(); return { modes: c.modes, maxWalk: c.maxWalk, back: c.back }; };
const sig = () => { const c = cfg(); return JSON.stringify([c.start, c.days, c.from, c.to, c.base && [c.base.lat, c.base.lng], c.back, c.maxWalk, MODES.map(m => +!!c.modes[m[0]]), [...P.values()].map(p => [p.id, p.dur, p.open, p.close, p.closed.join(''), +!!p.must, p.bookDate, p.bookTime, p.lat, p.lng].join()).sort()]); };
// a short stamp, so the saved plan stays small
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
async function run() {
  if (busy || !canSave()) return; if (!engine) return toast('Timetables are still loading. Try again in a moment.');
  const c = cfg(), todo = [...P.values()].filter(p => !p.done), now = ny(); if (!todo.length) return toast('Add a few places first.');
  let days = []; for (let i = 0; i < c.days; i++) { const date = addDay(c.start, i); let start = c.from, from = null; if (date < now.date) continue; if (date === now.date && now.min > c.from) { start = Math.ceil((now.min + 5) / 5) * 5; const l = [...P.values()].filter(p => p.done && p.doneDate === date).sort((a, b) => b.doneAt - a.doneAt)[0]; from = l ? l.id : null; if (start > c.to - 45) continue; } days.push({ date, start, end: c.to, from }); }
  if (!days.length) { toast('Your trip dates have passed.', 'Change', tripDlg); return; }
  busy = true; $('go').disabled = true; $('go').textContent = 'Working out routes 0%'; const s = hash(sig());
  try {
    const r = await Engine.plan(todo.map(p => ({ ...p })), days.map(d => ({ ...d, from: d.from ? { ...P.get(d.from) } : null })), opt(), c.base ? { ...c.base } : null, async f => { $('go').textContent = `Working out routes ${Math.round(f * 100)}%`; await new Promise(q => setTimeout(q)); });
    savePlan({ days: days.map((d, i) => ({ ...d, ids: r.days[i] })), left: r.left.map(([id, why]) => ({ id, why })), sig: s, at: Date.now() });
    toast(r.left.length ? `Planned ${todo.length - r.left.length} of ${todo.length}. The rest are listed below your days.` : `All ${todo.length} planned.`);
  } catch (e) { console.error(e); toast('Planning stopped. Please try again.'); }
  busy = false; draw();
}
const memo = new Map();
const way = (a, b, date) => { const o = opt(), k = [a.lat, a.lng, b.lat, b.lng, Engine.dayType(date), o.maxWalk, JSON.stringify(o.modes)].join(); if (!memo.has(k)) memo.set(k, Engine.journey(a, b, Engine.dayType(date), o)); return memo.get(k); };
function timeline(d) {
  const c = cfg(), o = []; let prev = d.from && P.get(d.from) || c.base, t = d.start;
  for (const id of d.ids) {
    const p = P.get(id); if (!p) continue; let j = null, warn = '';
    if (prev) { j = way(prev, p, d.date); if (j) t += j.min; else warn = 'No route with these options on'; }
    let s = Math.max(t, p.open); const bk = p.bookDate === d.date && p.bookTime != null;
    if (bk) { if (t > p.bookTime + 3) warn = `Arrives after your ${clk(p.bookTime)} booking`; s = Math.max(t, p.bookTime); }
    else if (p.closed.includes(Engine.weekday(d.date))) warn = 'Closed on ' + DAYS[Engine.weekday(d.date)] + 's'; else if (Engine.shut(p, d.date)) warn = 'Probably closed for the holiday';
    else if (s + p.dur > p.close + 1) warn = 'Too late: closes ' + clk(p.close);
    o.push({ p, j, prev, arr: t, s, e: s + p.dur, warn, wait: s - t, bk }); t = s + p.dur; prev = p;
  }
  let home = null; if (o.length && c.back && c.base) { home = { j: way(prev, c.base, d.date), prev }; if (home.j) t += home.j.min; }
  return { o, home, end: t };
}
const pill = (r, c) => `<span class="ln" style="background:#${/^[0-9A-Fa-f]{6}$/.test(c) ? c === 'F6BC26' ? '7a5a00' : c === '00AEEF' ? '00679a' : c : '555'}">${esc(r)}</span>`;
const miles = m => m < 290 ? Math.max(20, Math.round(m * 3.281 / 20) * 20) + ' ft' : (m / 1609).toFixed(1) + ' mi';
// Street-by-street path for one walk, ride or drive, worked out once
const paths = new Map();
function path(a, b, h) { const k = [h, a.lat, a.lng, b.lat, b.lng].join(); if (!paths.has(k)) paths.set(k, Net.ready ? Net.route(a, b, h) : null); return paths.get(k); }
const turns = (a, b, h, to) => { const r = path(a, b, h); return r ? `<ol class="turns">${r.turns.map(t => `<li>${esc(t.t)} <span>${miles(t.m)}</span></li>`).join('')}<li>Arrive at ${esc(to)}</li></ol>` : ''; };
const dash = { walk: '1 8', bike: '10 7' };
// Pieces of a leg to draw: [points, dash]
function drawn(j, a, b) {
  if (j.pieces) return j.pieces; const o = [], raw = (p, q) => [[p.lat, p.lng], [q.lat, q.lng]];
  const go = (p, q, h) => path(p, q, h)?.pts || raw(p, q);
  if (!j.steps) o.push([go(a, b, { walk: 'w', bike: 'b', taxi: 'c' }[j.mode]), dash[j.mode]]);
  else for (const s of j.steps) {
    if (s.mode === 'walk') { if (s.min >= .3) o.push([go(s.a, s.b, 'w'), dash.walk]); continue; }
    let g = s.pts; if (s.mode === 'bus' && Net.ready) g = s.pts.flatMap((p, i) => { if (!i) return [p]; const u = { lat: s.pts[i - 1][0], lng: s.pts[i - 1][1] }, v = { lat: p[0], lng: p[1] }, c = Math.hypot((u.lat - v.lat) * 111100, (u.lng - v.lng) * 84300), q = c < 2500 && path(u, v, 'c'); return q && q.m < c * 1.7 + 120 ? q.pts.slice(1, -1) : [p]; });
    o.push([g, null]);
  }
  if (Net.ready) j.pieces = o; return o;
}
function leg(j, a, b, key) {
  const see = `<button class="sec" data-see="${esc(key)}">Show on map</button>`;
  const link = f => `<a target="_blank" rel="noopener" href="https://maps.apple.com/?saddr=${a.lat},${a.lng}&daddr=${b.lat},${b.lng}${f ? '&dirflg=' + f : ''}">Open in Apple Maps</a>`;
  if (!j) return `<div class="leg warn" style="padding:10px 14px">No way there with these options. Try switching on another one.</div>`;
  if (j.mode === 'transit') {
    const r = j.steps.filter(s => s.r);
    return `<details class="leg"><summary>${r.map(s => pill(s.r, s.col)).join(' then ')} ${dur(j.min)}</summary><ol>${j.steps.map(s => s.mode === 'walk' ? s.min < 1 ? '' : `<li>Walk ${dur(s.min)} to ${esc(s.to || b.name)}${turns(s.a, s.b, 'w', s.to || b.name)}</li>` : `<li>${pill(s.r, s.col)} from ${esc(s.from)} toward ${esc(s.head)}, ${s.n} stop${s.n > 1 ? 's' : ''}, ${dur(s.min)}. Get off at ${esc(s.to)}. About every ${Math.max(2, s.every)} min${s.xp ? '. Express bus, higher fare' : ''}</li>`).join('')}</ol><div class="legend">${see}${link('r')}</div></details>`;
  }
  const t = j.mode === 'walk' ? `Walk ${dur(j.min)}` : j.mode === 'bike' ? `Bike ${dur(j.min)}` : `Taxi ${dur(j.min)}, about $${j.fare}`;
  return `<details class="leg"><summary>${t}</summary><p>${miles(j.m)}${j.mode === 'taxi' ? ', including 5 min to find a cab. Fare is a rough guess before tip.' : j.mode === 'bike' ? ', including 5 min to pick up and park.' : ''}</p>${j.mode === 'taxi' ? '' : turns(a, b, j.mode === 'walk' ? 'w' : 'b', b.name)}<div class="legend">${see}${link(j.mode === 'walk' ? 'w' : j.mode === 'taxi' ? 'd' : '')}</div></details>`;
}

// ---------- food and restrooms
let wc = null, showWc = false;
// Which stop, if any, is the moment to eat on a day with no lunch or dinner in it
function meals(T) {
  const g = {}; for (const [name, a, b, best] of [['lunch', 690, 870, 750], ['dinner', 1050, 1230, 1110]]) {
    if (T.o.some(x => x.p.kind === 'food' && x.e > a - 30 && x.s < b)) continue;
    let k = -1, d = 1e9; T.o.forEach((x, i) => { const v = Math.abs(x.e - best); if (x.e >= a && x.e <= b && v < d) { d = v; k = i; } }); if (k >= 0) g[k] = name;
  } return g;
}
const metres = (p, q) => Math.hypot((p.lat - q.lat) * 111100, (p.lng - q.lng) * 84300);
const onFoot = (p, q) => Net.ready ? Net.dist(p, q, 'w', 1900) : metres(p, q) * 1.3;
const wcName = w => w.name || 'Restroom near ' + hood(w), wcInfo = w => [w.hours ? 'Open ' + w.hours.replace(/\d\d:\d\d/g, t => clk(un(t))).replace(/-/g, ' to ') : '', w.wheel ? 'Wheelchair accessible' : '', w.season ? 'Warmer months only' : '', w.pub ? '' : 'Access not confirmed'].filter(Boolean).join(' · ');
function nearby(key) {
  const [i, k] = key.split('-').map(Number), l = lines[i], here = l?.T.o[k]?.p; if (!here) return;
  let next = l.T.o[k + 1]?.p || (l.T.home && cfg().base); if (next && metres(here, next) > 1300) next = null;
  let tab = 'food', n = 15; const base = next ? onFoot(here, next) : 0, cache = {};
  open(`<h2>Near ${esc(here.name)}</h2><div class="chips" style="margin:0" id="b-k"></div><input id="b-q" type="search" placeholder="Filter: pizza, ramen, vegan" aria-label="Filter by name or cuisine" autocomplete="off"><p class="sub" id="b-n"></p><div id="b-l"></div><div class="end" style="position:sticky;bottom:0;background:var(--bg);padding:8px 0"><button type="button" class="pri" data-a="close">Done</button></div>`);
  const list = () => {
    if (cache[tab + $('b-q').value]) return cache[tab + $('b-q').value]; const f = norm($('b-q').value), src = tab === 'wc' ? wc || [] : [...idea.filter(p => p.kind === tab && metres(p, here) < 1100), ...(poi || []).filter(p => p.kind === tab)];
    let c = src.map(p => [metres(p, here), p]).filter(x => x[0] < 1100 && x[0] > (tab === 'wc' ? -1 : 8) && (tab === 'wc' || !f || f.split(' ').every(w => (x[1].k + ' ').includes(' ' + w)))).sort((x, y) => x[0] - y[0]).slice(0, 160), out = [];
    c = c.map(([, p]) => ({ p, m: onFoot(here, p) })).filter(x => x.m < 1500);
    if (next && base < 1900 && tab !== 'wc') for (const x of c) { x.extra = x.m + onFoot(x.p, next) - base; } // sort by how far out of the way it is
    c.sort((x, y) => (x.extra ?? x.m) + x.m * .25 - (y.extra ?? y.m) - y.m * .25);
    for (const x of c) if (tab === 'wc' || !out.some(o => (o.p.nk || '').slice(0, 12) === (x.p.nk || '').slice(0, 12) && metres(o.p, x.p) < 120)) out.push(x);
    return cache[tab + $('b-q').value] = out;
  };
  const dr = () => {
    const L = list(), w = tab === 'wc'; $('b-q').hidden = w;
    $('b-k').innerHTML = [['food', 'Food'], ['cafe', 'Coffee and sweets'], ['bar', 'Bars'], ['wc', 'Restrooms']].map(([v, t]) => `<button type="button" data-bk="${v}" style="${v === tab ? 'background:var(--cab);color:#141414' : ''}">${t}</button>`).join('');
    $('b-n').textContent = w ? 'Mapped by volunteers. Park restrooms often close by dusk or in winter.' : (next ? `Least out of your way to ${next.name} first.` : 'Closest first.') + ' No ratings here, so look a place up before you go.';
    $('b-l').innerHTML = L.slice(0, n).map((x, j) => w ? `<details class="nr"><summary><span>${esc(wcName(x.p))}<small>${esc(wcInfo(x.p))}</small></span><b>${dur(x.m / 78)}</b></summary>${turns(here, x.p, 'w', 'the restroom')}<a target="_blank" rel="noopener" href="https://maps.apple.com/?saddr=${here.lat},${here.lng}&daddr=${x.p.lat},${x.p.lng}&dirflg=w">Open in Apple Maps</a></details>`
      : `<div class="nr"><span>${esc(x.p.name)}<small>${esc([x.p.type, x.p.street || x.p.area, `${dur(x.m / 78)} walk`, x.extra != null && x.extra < 160 ? 'on your way' : ''].filter(Boolean).join(' · '))}</small><a target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(x.p.name)}&ll=${x.p.lat},${x.p.lng}">Look it up</a></span><button type="button" class="sec" data-ba="${j}">${same(x.p) ? 'On list' : 'Add'}</button></div>`).join('') + (L.length > n ? '<button type="button" class="sec wide" id="b-m">Show more</button>' : '') || `<p class="note">${(w ? wc : poi) ? 'Nothing found within about 15 minutes on foot.' : 'Still loading. Close this and try again in a moment.'}</p>`;
    for (const b of d.querySelectorAll('[data-bk]')) b.onclick = () => { tab = b.dataset.bk; n = 15; dr(); }; if ($('b-m')) $('b-m').onclick = () => { n += 15; dr(); };
    for (const b of d.querySelectorAll('[data-ba]')) b.onclick = () => { const p = L[+b.dataset.ba].p; if (same(p)) return toast(p.name + ' is already on the list.'); slot(p, i, here.id); d.close(); };
  };
  $('b-q').oninput = () => { n = 15; dr(); }; dr();
}
// Put a new place straight after a stop, without re-sorting the day
function slot(p, i, after) {
  if (!canSave()) return; const fresh = plan.sig === hash(sig()), x = make(p); save(x);
  const n = clean(plan), ids = n.days[i].ids; ids.splice(ids.indexOf(after) + 1, 0, x.id); if (fresh) n.sig = hash(sig()); savePlan(n);
  const late = timeline(n.days[i]).o.filter(o => o.warn && o.p.id !== x.id).length;
  toast(`Added ${x.name} after ${P.get(after).name}.${late ? ' A later stop no longer fits.' : ''}`, 'Undo', () => { drop(x.id); const u = clean(plan); for (const q of u.days) q.ids = q.ids.filter(z => z !== x.id); if (fresh) u.sig = hash(sig()); savePlan(u); });
}

// ---------- drawing
const put = (el, h) => { if (el._h !== h) { const o = [...el.querySelectorAll('details[open]')].map(x => x.dataset.k); el.innerHTML = el._h = h; for (const x of el.querySelectorAll('details')) if (o.includes(x.dataset.k)) x.open = true; } };
const hours = p => p.open === 0 && p.close >= 1440 ? 'open all day' : `${clk(p.open)} to ${clk(p.close)}`;
function drawList() {
  const a = [...P.values()].sort((x, y) => (y.added || 0) - (x.added || 0)), todo = a.filter(p => !p.done), done = a.filter(p => p.done);
  if (!a.length) return put($('list'), ready ? `<div class="empty"><h2>What do you want to do?</h2><p class="sub">Search above, or start with a few of these.</p><div class="chips">${['Metropolitan Museum of Art', 'The High Line', 'Brooklyn Bridge walk', "Katz's Delicatessen", 'Rockefeller Center tree & rink', 'Statue of Liberty & Ellis Island', 'Chelsea Market', 'Central Park (Bethesda Terrace)'].map(n => `<button data-idea="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>` : '<p class="sub">Loading your list</p>');
  const row = p => `<div class="row${p.done ? ' done' : ''}"><label><input type="checkbox" data-done="${esc(p.id)}" aria-label="Done: ${esc(p.name)}"${p.done ? ' checked' : ''}></label><button data-edit="${esc(p.id)}">${esc(p.name)}${p.must && !p.done ? '<span class="tag">Must do</span>' : ''}${p.done ? '' : `<small>${esc(p.area)} · ${dur(p.dur)} · ${p.bookDate ? `booked ${nice(p.bookDate, { month: 'short', day: 'numeric' })}${p.bookTime != null ? ' ' + clk(p.bookTime) : ''}` : hours(p)}</small>${p.note ? `<small>${esc(p.note)}</small>` : ''}`}</button></div>`;
  put($('list'), `<h2 style="margin-bottom:8px">${todo.length ? todo.length + ' to do' : 'All done'}</h2>${todo.map(row).join('')}${done.length ? `<h2 style="margin:26px 0 8px">Done</h2>${done.map(row).join('')}` : ''}`);
}
let lines = [];
function drawPlan() {
  const c = cfg();
  put($('modes'), MODES.map(([k, n]) => `<button data-mode="${k}" aria-pressed="${!!c.modes[k]}">${n}</button>`).join(''));
  put($('tripsum'), `${nice(c.start, { month: 'short', day: 'numeric' })}, ${c.days} day${c.days > 1 ? 's' : ''}, ${clk(c.from)} to ${clk(c.to)}<br>${c.base ? 'From ' + esc(c.base.name) : 'Add where you’re staying for better routes'}`);
  const has = plan?.days?.length, stale = has && plan.sig !== hash(sig());
  if (!busy) { $('go').disabled = false; $('go').textContent = has ? stale ? 'Update the plan' : 'Plan again' : 'Plan my days'; }
  $('go').className = 'wide ' + (has && !stale ? 'sec' : 'cab');
  lines = [];
  if (!has) return put($('plan'), `<p class="note">${P.size ? 'Tap Plan my days to sort your list into days, in the quickest order.' : 'Add places on the List tab, then plan them here.'}</p>`);
  if (!engine) return put($('plan'), '<p class="note">Loading maps and timetables</p>');
  let h = stale ? '<p class="note">Your list or settings changed. Update the plan to get the best order again.</p>' : '', n = 0;
  const used = new Set();
  plan.days.forEach((d, i) => {
    const T = timeline(d), col = COL[i % 8]; T.o.forEach(x => used.add(x.p.id)); lines.push({ d, T, col });
    const tr = [...T.o.map(x => x.j), T.home?.j].reduce((s, j) => s + (j?.min || 0), 0), fare = [...T.o.map(x => x.j), T.home?.j].reduce((s, j) => s + (j?.fare || 0), 0);
    h += `<div class="day"><h2><span class="dot" style="background:${col}"></span>${nice(d.date)}</h2>`;
    if (!T.o.length) { h += '<p class="sub">Nothing planned. A free day.</p></div>'; return; }
    h += `<p class="sub">${T.o.length} stop${T.o.length > 1 ? 's' : ''}, ${dur(tr)} getting around${fare ? `, about $${fare} in taxis` : ''}, done by ${clk(T.end)}</p>`;
    if (/-(12-24|12-25|12-31|01-01|07-04)$/.test(d.date)) h += '<p class="note">Holiday hours likely. Check each place before you go.</p>';
    if (d.from && P.get(d.from) || c.base) h += `<div class="stop" style="cursor:default"><time>${clk(d.start)}</time><span>Leave ${esc((d.from && P.get(d.from) || c.base).name)}</span></div>`;
    const gap = meals(T);
    T.o.forEach((x, k) => { n++; const l = x.prev ? leg(x.j, x.prev, x.p, `${i}-${k}`).replace('<details', `<details data-k="${i}-${x.p.id}"`) : '';
      h += l + `<button class="stop" data-edit="${esc(x.p.id)}"><time>${clk(x.s)}</time><span>${k + 1}. ${x.p.done ? `<s>${esc(x.p.name)}</s>` : esc(x.p.name)}${x.bk ? '<span class="tag">Booked</span>' : ''}<small>${dur(x.p.dur)}, until ${clk(x.e)}${x.wait > 9 && x.prev ? `. Arrive ${clk(x.arr)}, ${dur(x.wait)} to spare` : ''}</small>${x.warn ? `<small class="warn">${esc(x.warn)}</small>` : ''}</span></button><button class="nearb" data-near="${i}-${k}">${gap[k] ? `No ${gap[k]} planned. Find food here` : 'Food and restrooms nearby'}</button>`; });
    if (T.home) h += leg(T.home.j, T.home.prev, c.base, `${i}-home`).replace('<details', `<details data-k="${i}-home"`) + `<div class="stop" style="cursor:default"><time>${clk(T.end)}</time><span>Back at ${esc(c.base.name)}</span></div>`;
    h += '</div>';
  });
  const why = new Map((plan.left || []).map(x => [x.id, x.why])), miss = [...P.values()].filter(p => !p.done && !used.has(p.id));
  if (miss.length) h += `<div class="day"><h2>Not in the plan</h2>${miss.map(p => `<div class="row"><button data-edit="${esc(p.id)}">${esc(p.name)}<small>${esc(why.get(p.id) || 'Added since the last plan')}</small></button></div>`).join('')}</div>`;
  h += '<p class="sub" style="margin-top:26px;font-size:14px">Walking directions follow mapped streets and paths, but not closures. Bus and subway times come from the MTA’s published timetables, not live arrivals. Taxi and bike times are estimates. Restroom locations come from OpenStreetMap. Opening hours are typical ones you can edit, so check before you go.</p>';
  put($('plan'), h);
}

// ---------- map
let map, base, layer, land;
const css = v => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const un1 = a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([y / 1e4 + 40.48, x / 1e4 - 74.3]); } return o; };
function drawBase() {
  if (!map || !base) return; land?.remove(); const r = L.canvas({ padding: .4 }), pg = (a, c) => L.polygon(a.map(p => p.map(un1)), { renderer: r, stroke: false, fillColor: c, fillOpacity: 1, interactive: false, smoothFactor: .6 });
  const ln = (a, c, w) => L.polyline(a.map(un1), { renderer: r, color: c, weight: w, interactive: false, smoothFactor: 1.2 });
  land = L.layerGroup([L.rectangle([[40.48, -74.28], [40.93, -73.68]], { renderer: r, stroke: false, fillColor: css('--land'), fillOpacity: 1, interactive: false }), pg(base.park, css('--park')), pg(base.water, css('--water')), ln(base.rd, css('--road'), 2), ln(base.hw, css('--hw'), 2.5), ...NB.map(h => L.marker([h.lat, h.lng], { interactive: false, keyboard: false, pane: 'lab', icon: L.divIcon({ className: 'nb', html: esc(h.n), iconSize: [110, 14] }) }))]).addTo(map);
}
// Close up, draw every street and path, with names
const Near = L.GridLayer.extend({
  createTile(c) {
    const t = document.createElement('canvas'), z = this.getTileSize(), r = Math.min(3, devicePixelRatio || 1); t.width = z.x * r; t.height = z.y * r; if (!Net.ready || !ink) return t;
    const g = t.getContext('2d'); g.scale(r, r); const o = c.scaleBy(z), pt = (x, y) => { const p = map.project(Net.ll(x, y), c.z); return [p.x - o.x, p.y - o.y]; };
    const nw = map.unproject(o, c.z), se = map.unproject(o.add(z), c.z), S = [[], [], []], lab = new Map();
    Net.within([se.lat, nw.lng], [nw.lat, se.lng], (s, n, f, len) => { const p = []; for (let i = 0; i < s.length; i += 2) p.push(pt(s[i], s[i + 1])); S[f & 96 ? 0 : f & 128 ? 2 : 1].push(p); if (n && c.z >= 16 && !(f & 64)) { let b = null; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), m = [(p[i][0] + p[i - 1][0]) / 2, (p[i][1] + p[i - 1][1]) / 2]; if ((!b || d > b.d) && m[0] > 0 && m[1] > 0 && m[0] < z.x && m[1] < z.y) b = { d, m, a: Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) }; } const w = lab.get(n); if (b && (!w || b.d > w.d)) lab.set(n, b); } });
    const st = (a, w, col, ds) => { g.beginPath(); for (const p of a) p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.lineWidth = w; g.strokeStyle = col; g.setLineDash(ds || []); g.stroke(); };
    const k = 2 ** (c.z - 16); g.lineCap = g.lineJoin = 'round'; st(S[1], 9 * k + 1.5, ink.edge); st(S[2], 12 * k + 1.5, ink.edge); st(S[1], 9 * k, ink.road); st(S[2], 12 * k, ink.hw); g.lineCap = 'butt'; if (c.z >= 15) st(S[0], 1.6, ink.path, [4, 3]);
    g.setLineDash([]); g.font = '600 12px Archivo,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = ink.road; g.fillStyle = ink.soft;
    for (const [n, b] of lab) { const s = n.replace(/^(West|East|North|South) /, x => x[0] + ' ').replace(/ Street$/, ' St').replace(/ Avenue$/, ' Ave').replace(/ Boulevard$/, ' Blvd'), w = g.measureText(s).width / 2 + 3; let a = b.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; const ex = Math.abs(Math.cos(a)) * w + 6, ey = Math.abs(Math.sin(a)) * w + 6; if (ex * 2 > z.x || ey * 2 > z.y) continue; const tx = b.m[0], ty = b.m[1]; if (tx < ex || tx > z.x - ex || ty < ey || ty > z.y - ey) continue; g.save(); g.translate(tx, ty); g.rotate(a); g.strokeText(s, 0, 0); g.fillText(s, 0, 0); g.restore(); }
    return t;
  }
});
let near, ink;
function drawNear() { if (!map || !Net.ready) return; near?.remove(); ink = { road: css('--street'), edge: css('--line'), hw: css('--hw'), path: css('--trail'), soft: css('--ink') }; near = new Near({ minZoom: 14, pane: 'near', tileSize: 384 }).addTo(map); }
function initMap() {
  map = L.map('map', { minZoom: 10, maxZoom: 18, maxBounds: [[40.45, -74.35], [40.96, -73.6]], zoomSnap: 1 }).setView([40.744, -73.975], 12);
  map.attributionControl.setPrefix('').addAttribution('© OpenStreetMap contributors, Overture Maps, MTA');
  map.createPane('lab').style.zIndex = 450; map.createPane('near').style.zIndex = 410; map.getPane('near').style.pointerEvents = 'none'; map.createPane('way').style.zIndex = 420; const z = () => map.getPane('lab').style.display = map.getZoom() < 12 || map.getZoom() > 15 ? 'none' : ''; map.on('zoomend', z); map.on('moveend', drawWc);
  layer = L.layerGroup().addTo(map); drawBase(); z();
  map.on('click', e => { if (!pinning) return; const f = pinning; stopPin(); f({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5) }); });
  new ResizeObserver(() => map.invalidateSize()).observe($('map'));
}
let fitKey = '';
let route = [], wcL;
function drawWc() {
  if (!map) return; wcL ||= L.layerGroup().addTo(map); wcL.clearLayers(); if (!showWc || !wc) return; const b = map.getBounds().pad(.1), close = map.getZoom() >= 15;
  for (const w of wc) { if (!b.contains([w.lat, w.lng]) || !(close || (route.length ? route.some(q => Math.abs(q[0] - w.lat) < .003 && metres({ lat: q[0], lng: q[1] }, w) < 320) : map.getZoom() >= 13))) continue;
    L.marker([w.lat, w.lng], { title: wcName(w), icon: L.divIcon({ className: 'wc', html: 'WC', iconSize: [28, 20] }) }).bindPopup(`<b>${esc(wcName(w))}</b><br>${esc(wcInfo(w))}<br><a target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${w.lat},${w.lng}&dirflg=w">Walk there in Apple Maps</a>`).addTo(wcL); }
}
function drawMap() {
  if (!map) return; layer.clearLayers(); route = []; const c = cfg(), pts = [], seen = new Set();
  const mk = (p, t, col, z = 0) => { pts.push([p.lat, p.lng]); const e = document.createElement('div'); e.innerHTML = `<b>${esc(p.name)}</b><br>${esc(p.area || '')}${p.id ? `<br><button class="sec" data-edit="${esc(p.id)}" style="margin-top:6px">Edit</button>` : ''}`; L.marker([p.lat, p.lng], { zIndexOffset: z, title: p.name, icon: L.divIcon({ className: 'mk', html: t, iconSize: [28, 28] }) }).bindPopup(e).addTo(layer).getElement().style.background = col; };
  lines.forEach((l, i) => {
    l.T.o.forEach(x => seen.add(x.p.id)); if (filter !== 'all' && filter !== i) return;
    const seg = (a, b, j) => { if (!j) return; for (const [g, ds] of drawn(j, a, b)) { if (j.mode !== 'taxi') for (let z = 0; z < g.length; z += 1 + (g.length > 60)) route.push(g[z]); L.polyline(g, { color: '#fff', weight: ds === dash.walk ? 9 : 7, opacity: .85, interactive: false, pane: 'way' }).addTo(layer); L.polyline(g, { color: l.col, weight: ds === dash.walk ? 5 : 4, dashArray: ds, interactive: false, pane: 'way' }).addTo(layer); } };
    l.T.o.forEach((x, k) => { if (x.prev) seg(x.prev, x.p, x.j); mk(x.p, k + 1, l.col, 100); route.push([x.p.lat, x.p.lng]); }); if (l.T.home) seg(l.T.home.prev, c.base, l.T.home.j);
  });
  if (filter === 'all') for (const p of P.values()) if (!p.done && !seen.has(p.id)) mk(p, '', '#555');
  if (c.base) mk(c.base, 'H', '#141414', 200);
  drawWc(); put($('mf'), `<button data-wc aria-pressed="${showWc}">Restrooms</button>` + (lines.length ? `<button data-f="all" aria-pressed="${filter === 'all'}">All</button>` + lines.map((l, i) => `<button data-f="${i}" aria-pressed="${filter === i}"><span class="dot" style="background:${l.col};display:inline-block;vertical-align:-2px"></span> ${nice(l.d.date, { weekday: 'short', day: 'numeric' })}</button>`).join('') : ''));
  const k = filter + '|' + pts.join(';'); if (pts.length && k !== fitKey && $('map').clientWidth) { fitKey = k; map.fitBounds(pts, { paddingTopLeft: [40, 70], paddingBottomRight: [40, 40], maxZoom: 15, animate: false }); }
}
let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (filter !== 'all' && !plan?.days?.[filter]) filter = 'all'; drawList(); drawPlan(); drawMap(); }); };
function go(t) { tab = t; for (const x of ['list', 'plan', 'map']) $(x + '-s').classList.toggle('on', x === t); for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current', b.dataset.t === t); if (t === 'map') requestAnimationFrame(() => { map?.invalidateSize(); fitKey = pinning ? fitKey : ''; if (!pinning) drawMap(); }); try { localStorage.setItem('nyc-tab', t); } catch { } }
const wide = () => innerWidth >= 860;
function see(key) { // zoom the map to one leg
  const [i, k] = key.split('-'), l = lines[+i]; if (!l) return; const x = k === 'home' ? { j: l.T.home.j, prev: l.T.home.prev, p: cfg().base } : l.T.o[+k];
  filter = +i; const g = [[x.prev.lat, x.prev.lng], [x.p.lat, x.p.lng], ...drawn(x.j, x.prev, x.p).flatMap(q => q[0])];
  if (!wide()) go('map'); requestAnimationFrame(() => requestAnimationFrame(() => { map.invalidateSize(); drawMap(); map.fitBounds(g, { paddingTopLeft: [30, 66], paddingBottomRight: [30, 30], maxZoom: 17, animate: false }); }));
}
function startPin(text, f) { d.close(); pinning = f; $('pint').textContent = text; $('pin').hidden = false; if (!wide()) go('map'); }
function stopPin() { pinning = null; $('pin').hidden = true; if (!wide()) go('list'); }

// ---------- dialogs
const d = $('d'); let tt;
function toast(m, act, f) { $('toast').innerHTML = `<span>${esc(m)}</span>${act ? `<button>${esc(act)}</button>` : '<i style="width:8px"></i>'}`; if (act) $('toast').querySelector('button').onclick = () => { $('toast').hidden = true; f(); }; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 5000); }
const open = h => { d.innerHTML = `<form class="dlg" method="dialog">${h}</form>`; if (!d.open) d.showModal(); d.tabIndex = -1; d.focus(); d.scrollTop = 0; d.querySelector('form').onsubmit = e => e.preventDefault(); };
function newAt(name, c) {
  open(`<h2>Add a pinned place</h2><p class="sub">Near ${esc(hood(c))}</p><label>Name<input id="n-name" value="${esc(name)}" maxlength="80"></label><label>Type<select id="n-kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}"${k === 'other' ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label><div class="end"><button type="button" class="sec" data-a="close">Cancel</button><button class="pri" id="n-ok">Add</button></div>`);
  $('n-ok').onclick = () => { add({ name: $('n-name').value.trim() || 'Pinned place', kind: $('n-kind').value, ...c }); $('q').value = ''; showHits(); d.close(); };
}
function edit(id) {
  const p = P.get(id); if (!p) return; const di = plan?.days?.findIndex(x => x.ids.includes(id)) ?? -1, closed = new Set(p.closed);
  open(`<h2>${esc(p.name)}</h2><p class="sub">${esc([p.street, p.area].filter(Boolean).join(', '))}</p>
  <label>Name<input id="e-name" value="${esc(p.name)}" maxlength="80"></label>
  <div class="two"><label>Type<select id="e-kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}"${k === p.kind ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label><label>Minutes there<input id="e-dur" type="number" inputmode="numeric" min="5" max="720" step="5" value="${p.dur}"></label></div>
  <div class="two"><label>Opens<input id="e-open" type="time" value="${hm(p.open)}"></label><label>Closes<input id="e-close" type="time" value="${hm(p.close)}"></label></div>
  <p class="sub" style="margin-top:-8px">${p.known ? 'Usual hours. Check before you go.' : 'These hours are a guess. Check with the place.'}</p>
  <fieldset><legend>Closed on</legend><div class="wk">${DAYS.map((x, i) => `<button type="button" data-w="${i}" aria-label="${x}" aria-pressed="${closed.has(i)}">${x.slice(0, 2)}</button>`).join('')}</div></fieldset>
  <label class="ck"><input type="checkbox" id="e-must"${p.must ? ' checked' : ''}>Must do, plan this first</label>
  <div class="two"><label>Booked date<input id="e-bd" type="date" value="${esc(p.bookDate || '')}"></label><label>Booked time<input id="e-bt" type="time" value="${p.bookTime != null ? hm(p.bookTime) : ''}"></label></div>
  <label>Note<textarea id="e-note" rows="2" maxlength="400">${esc(p.note)}</textarea></label>
  ${di >= 0 ? `<fieldset><legend>Move in the plan</legend><div class="end"><button type="button" class="sec" data-mv="-1">Earlier</button><button type="button" class="sec" data-mv="1">Later</button></div><label style="margin-top:8px">Day<select id="e-day">${plan.days.map((x, i) => `<option value="${i}"${i === di ? ' selected' : ''}>${nice(x.date)}</option>`).join('')}</select></label></fieldset>` : ''}
  <div class="end"><button type="button" class="del" id="e-del">Delete</button><button type="button" class="sec" data-a="close">Cancel</button><button class="pri" id="e-ok">Save</button></div>`);
  for (const b of d.querySelectorAll('[data-w]')) b.onclick = () => { const w = +b.dataset.w; closed.has(w) ? closed.delete(w) : closed.add(w); b.setAttribute('aria-pressed', closed.has(w)); };
  const move = (day, by) => { const n = clean(plan), a = n.days[di].ids, i = a.indexOf(id); a.splice(i, 1); if (day !== di) n.days[day].ids.push(id); else a.splice(Math.max(0, Math.min(a.length, i + by)), 0, id); savePlan(n); };
  for (const b of d.querySelectorAll('[data-mv]')) b.onclick = () => { move(di, +b.dataset.mv); d.close(); toast('Moved'); };
  $('e-del').onclick = () => { const o = P.get(id) || p; drop(id); d.close(); toast('Deleted ' + o.name, 'Undo', () => save(o)); };
  $('e-ok').onclick = () => {
    const op = $('e-open').value ? un($('e-open').value) : p.open; let cl = $('e-close').value ? un($('e-close').value) : p.close; if (cl <= op) cl += 1440;
    const cur = P.get(id) || p, day = $('e-day') ? +$('e-day').value : di;
    save({ ...cur, name: $('e-name').value.trim() || p.name, kind: $('e-kind').value, dur: Math.max(5, Math.min(720, +$('e-dur').value || p.dur)), open: op, close: cl, closed: [...closed].sort(), must: $('e-must').checked, bookDate: $('e-bd').value, bookTime: $('e-bd').value && $('e-bt').value ? un($('e-bt').value) : null, note: $('e-note').value.trim() });
    if (day !== di) move(day, 0); d.close();
    if ($('e-bt')?.value && !$('e-bd')?.value) toast('Add a booked date too, so the time counts.');
  };
}
function ideas() {
  open(`<h2>Popular ideas</h2><div class="chips" style="margin:0" id="i-k"></div><div id="i-l" style="margin:0 -16px"></div><div class="end" style="position:sticky;bottom:0;background:var(--bg);padding:8px 0"><button type="button" class="pri" data-a="close">Done</button></div>`);
  let k = ''; const dr = () => { hits = idea.filter(p => k === 'pier' ? p.pier : !p.pier && (!k || p.kind === k)); hitCb = p => { const x = same(p); x ? drop(x.id) : save(make(p)); dr(); }; const st = d.scrollTop;
    $('i-k').innerHTML = [['', 'All'], ['sight', 'Sights'], ['museum', 'Museums'], ['food', 'Food'], ['park', 'Outdoors'], ['pier', 'Piers'], ['show', 'Shows'], ['shop', 'Shops']].map(([v, n]) => `<button type="button" data-ik="${v}" style="${v === k ? 'background:var(--cab);color:#141414' : ''}">${n}</button>`).join('');
    $('i-l').innerHTML = hits.map((p, i) => hitRow(p, i, same(p) ? 'Added' : 'Add').replace('<button', '<button type="button"')).join(''); d.scrollTop = st;
    for (const b of d.querySelectorAll('[data-ik]')) b.onclick = () => { k = b.dataset.ik; dr(); }; }; dr();
}
function paste() {
  open(`<h2>Paste a list</h2><label>One place per line<textarea id="p-t" rows="8" placeholder="Katz's Delicatessen&#10;The High Line&#10;Lucali"></textarea></label><div class="end"><button type="button" class="sec" data-a="close">Cancel</button><button class="pri" id="p-ok">Find them</button></div>`);
  $('p-ok').onclick = () => {
    const L = $('p-t').value.split(/\n|;/).map(s => s.replace(/^[\s\-*•\d.)\]\[]+(?=\D)/, '').trim()).filter(Boolean).slice(0, 60); if (!L.length) return;
    if (!poi) return toast('The place finder is still loading. Try again in a moment.');
    const R = L.map(l => { let h = search(l, 5); if (!h.length) h = search(l.split(/,| - | \(|:/)[0], 5); return { l, h }; });
    open(`<h2>Check the matches</h2>${R.map((r, i) => r.h.length ? `<label>${esc(r.l)}<select id="m-${i}">${r.h.map((p, j) => `<option value="${j}">${esc(p.name + ', ' + (p.street || p.area || hood(p)) + (p.street ? ', ' + hood(p) : ''))}</option>`).join('')}<option value="">Skip this one</option></select></label>` : `<p><b>${esc(r.l)}</b><br><span class="sub">Not found. Search it by another name, or drop a pin.</span></p>`).join('')}<div class="end"><button type="button" class="sec" data-a="close">Cancel</button><button class="pri" id="m-ok">Add to the list</button></div>`);
    $('m-ok').onclick = () => { let n = 0; R.forEach((r, i) => { const v = $('m-' + i)?.value; if (v) { const p = r.h[+v]; if (!same(p)) { save(make(p)); n++; } } }); d.close(); toast(`Added ${n} place${n === 1 ? '' : 's'}.`); };
  };
}
function tripDlg() {
  const c = cfg(); let b = c.base;
  open(`<h2>Your trip</h2><div class="two"><label>First day<input id="t-start" type="date" value="${esc(c.start)}"></label><label>Days<input id="t-days" type="number" inputmode="numeric" min="1" max="14" value="${c.days}"></label></div>
  <div class="two"><label>Start each day<input id="t-from" type="time" value="${hm(c.from)}"></label><label>Finish by<input id="t-to" type="time" value="${hm(c.to)}"></label></div>
  <label>Where you’re staying<input id="t-base" value="${esc(b?.name || '')}" placeholder="Hotel, or a place near it" autocomplete="off"></label><div id="t-res" style="margin-top:-14px"></div>
  <button type="button" class="sec" id="t-pin">Choose it on the map</button>
  <label class="ck"><input type="checkbox" id="t-back"${c.back ? ' checked' : ''}>Finish each day back there</label>
  <label>Longest walk between stops<select id="t-walk">${[10, 15, 20, 30, 45].map(m => `<option value="${m}"${m === c.maxWalk ? ' selected' : ''}>${m} minutes</option>`).join('')}</select></label>
  <div class="end"><button type="button" class="sec" data-a="close">Cancel</button><button class="pri" id="t-ok">Save</button></div>`);
  const read = () => { const f = $('t-from').value ? un($('t-from').value) : c.from; let t = $('t-to').value ? un($('t-to').value) : c.to; if (t <= f) t += 1440; return { start: $('t-start').value || c.start, days: Math.max(1, Math.min(14, Math.round(+$('t-days').value) || c.days)), from: f, to: t, back: $('t-back').checked, maxWalk: +$('t-walk').value, base: b }; };
  $('t-base').oninput = () => { const v = $('t-base').value.trim(); if (!v) { b = null; $('t-res').innerHTML = ''; return; } hits = search(v, 6); hitCb = p => { b = { name: p.name, lat: p.lat, lng: p.lng }; $('t-base').value = p.name; $('t-res').innerHTML = ''; }; $('t-res').innerHTML = hits.map((p, i) => hitRow(p, i, 'Choose').replace('<button', '<button type="button"')).join('') || '<p class="sub">No match. Choose it on the map instead.</p>'; };
  $('t-pin').onclick = () => { const r = read(); startPin('Tap where you’re staying', x => { saveCfg({ ...r, base: { name: 'Where you’re staying', ...x } }); if (!wide()) go('plan'); }); };
  $('t-ok').onclick = () => { if ($('t-base').value.trim() && $('t-base').value.trim() !== b?.name) return toast('Pick your place from the results, or choose it on the map.'); saveCfg(read()); d.close(); };
}

// ---------- events
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) { if (e.target === d) d.close(); return; }
  const s = b.dataset;
  if (s.t) go(s.t); else if (s.edit) edit(s.edit); else if (s.idea) add(idea.find(p => p.name === s.idea));
  else if (s.hit) { const p = hits[+s.hit], main = !!b.closest('#res'); if (p) hitCb(p); if (main) { $('q').value = ''; showHits(); } }
  else if (s.mode) { const m = { ...cfg().modes, [s.mode]: !cfg().modes[s.mode] }; if (!Object.values(m).some(Boolean)) return toast('Leave at least one way to get around on.'); saveCfg({ modes: m }); }
  else if (s.see) see(s.see); else if (s.near) nearby(s.near); else if ('wc' in s) { showWc = !showWc; if (showWc && !wc) toast('Restrooms are still loading.'); drawMap(); } else if (s.f) { filter = s.f === 'all' ? 'all' : +s.f; drawMap(); }
  else if (s.a) ({ ideas, paste, trip: tripDlg, plan: run, close: () => d.close(), unpin: stopPin, pin: () => startPin('Tap the spot on the map', c => newAt('', c)), pinname: () => { const n = $('q').value.trim(); startPin(`Tap where ${n} is`, c => newAt(n, c)); } })[s.a]?.();
});
document.addEventListener('change', e => { const id = e.target.dataset.done, p = P.get(id); if (!p) return; const n = ny(); save({ ...p, done: e.target.checked, doneAt: e.target.checked ? Date.now() : null, doneDate: e.target.checked ? n.date : null }); });
let st; $('q').addEventListener('input', () => { clearTimeout(st); st = setTimeout(showHits, 120); });
$('q').addEventListener('keydown', e => { if (e.key === 'Escape') { $('q').value = ''; showHits(); } if (e.key === 'Enter') { showHits(); $('q').blur(); } });
const theme = () => { drawBase(); drawNear(); };
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);

// ---------- start. If the page reloads itself for an update, the search box and tab come back
const boot = h => { if (h.q) $('q').value = h.q; let t = h.tab; try { t ||= localStorage.getItem('nyc-tab'); } catch { } if (t === 'plan' || t === 'map' && !wide()) go(t); };
window.claude?.hot?.snapshot?.(() => ({ tab, q: $('q').value })); window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
initMap(); draw(); connect();
(async () => {
  try { const [a, b] = await Promise.all(['base.json', 'transit.json'].map(async f => { const r = await fetch(f); if (!r.ok) throw f; return r.json(); })); base = a; drawBase(); Engine.init(a, b); $('go').textContent = 'Loading streets'; try { const s = await fetch('streets.json'); if (!s.ok) throw 0; Net.init(await s.json()); Engine.useNet(Net); drawNear(); } catch (e) { console.error(e); toast('Street directions didn’t load, so routes are approximate. Reopen the page to try again.'); } engine = true; draw(); } catch (e) { console.error(e); $('stat').textContent = 'The map and timetables didn’t load. Reopen the page to try again.'; }
  loadPoi();
  try { wc = (await (await fetch('restrooms.json')).json()).map(([name, lat, lng, hours, wheel, season, pub]) => ({ name, lat, lng, hours, wheel, season, pub })); drawWc(); } catch { toast('Restrooms didn’t load. Reopen the page to try again.'); }
})();
}
