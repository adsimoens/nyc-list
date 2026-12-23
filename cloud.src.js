// The website's shared list. Everyone with the same secret link (#code) reads and writes the same Firestore folder.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, connectFirestoreEmulator, collection, doc, onSnapshot, setDoc, deleteDoc } from 'firebase/firestore';
const CODE = /^[A-Za-z0-9]{22}$/, KEY = 'nyc-list-code';
const store = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, v); } catch { } } };
const fresh = () => { const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let o = ''; while (o.length < 22) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && o.length < 22) o += c[b % 62]; return o; };
const fromUrl = s => { const m = String(s).trim().match(/#?([A-Za-z0-9]{22})$/); return m ? m[1] : null; };
const site = window.SITE = window.SITE || {};
site.offline = site.firebase ? 'Can’t open the shared list. Check your connection and reload.' : 'This website isn’t connected to its database yet, so nothing is saved.';
let code = fromUrl(location.hash);
const keep = c => { code = c; store.set(c); if (location.hash !== '#' + c) history.replaceState(null, '', '#' + c); };
function welcome() { // no list in the link: start one, or open one from an invite
  return new Promise(done => {
    const last = store.get(), w = document.createElement('dialog'); w.id = 'welcome';
    w.innerHTML = `<form class="dlg" method="dialog"><h2>Plan New York together</h2><p class="sub">Your list lives at a private link. Anyone you send it to can see and change the list.</p>${CODE.test(last || '') ? '<button type="button" class="cab wide" id="w-last">Open my last list</button>' : ''}<button type="button" class="${CODE.test(last || '') ? 'sec' : 'cab'} wide" id="w-new">Start a new list</button><label>Or paste an invite link<input id="w-link" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="warn" id="w-bad" hidden>That link doesn’t have a list in it. Copy the whole link and try again.</p><button class="sec" id="w-open">Open invite</button></form>`;
    document.body.append(w); w.addEventListener('cancel', e => e.preventDefault()); w.showModal(); w.tabIndex = -1; w.focus();
    const go = c => { keep(c); w.remove(); done(); }; const $ = i => w.querySelector(i);
    $('#w-last') && ($('#w-last').onclick = () => go(last)); $('#w-new').onclick = () => go(fresh());
    w.querySelector('form').onsubmit = e => { e.preventDefault(); const c = fromUrl($('#w-link').value); c ? go(c) : $('#w-bad').hidden = false; };
  });
}
async function open() {
  if (!site.firebase) return null; if (code) keep(code); else await welcome();
  const fs = initializeFirestore(initializeApp(site.firebase), site.emulator ? {} : { localCache: persistentLocalCache() }); if (site.emulator) connectFirestoreEmulator(fs, '127.0.0.1', site.emulator);
  const root = ['trips', code], live = { includeMetadataChanges: true }, wrap = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: s.metadata });
  // Offline, Firestore holds a write until it reconnects: don't make the page wait for that
  const soon = p => Promise.race([p, new Promise(r => setTimeout(r, 2500))]);
  return {
    collection: c => ({ onSnapshot: (f, e) => onSnapshot(collection(fs, ...root, c), live, s => f({ docs: s.docs.map(wrap), metadata: s.metadata }), e) }),
    doc: p => { const r = doc(fs, ...root, ...p.split('/')); return { set: v => soon(setDoc(r, v)), delete: () => soon(deleteDoc(r)), onSnapshot: (f, e) => onSnapshot(r, live, s => f(wrap(s)), e) }; }
  };
}
let db; window.claude = { use: async n => n === 'db' ? db ||= open() : null };
addEventListener('hashchange', () => { const c = fromUrl(location.hash); if (c && c !== code) location.reload(); });
document.addEventListener('click', async e => {
  const b = e.target.closest('#invite'); if (!b || !code) return; const url = location.href.split('#')[0] + '#' + code;
  try { if (navigator.share) { await navigator.share({ title: 'NYC list', text: 'Our New York list. Add places and see the plan:', url }); return; } } catch (x) { if (x.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { b.textContent = 'Copy the address bar'; } setTimeout(() => b.textContent = 'Invite', 2500);
});
