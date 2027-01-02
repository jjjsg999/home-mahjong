// Lets 記帳簿 open without internet. Its scope is /ledger/, so the game itself never passes through here.
// The newest files come from the server; the kept copies are used only when it does not answer.
const KEPT = 'ledger-3', FILES = ['/ledger/', '/ledger/ledger.css', '/ledger/ledger.js', '/ledger/book.js', '/ledger/words.js', '/ledger/faan.js', '/ledger/tables.js', '/ledger/dice.js', '/ledger/manifest.webmanifest', '/ledger/icon-192.png', '/ledger/kai.woff2', '/js/rules.js', '/js/text.js', '/fonts/hanken-500.woff2', '/fonts/hanken-700.woff2', '/fonts/hanken-800.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(KEPT).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('ledger-') && k !== KEPT).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const name = e.request.mode === 'navigate' ? '/ledger/' : u.pathname, kept = () => caches.match(name), fresh = fetch(e.request).then(r => { if (r.ok && FILES.includes(name)) { const copy = r.clone(); e.waitUntil(caches.open(KEPT).then(c => c.put(name, copy))); } return r; });
  e.respondWith((async () => { const late = new Promise(done => setTimeout(done, 2500, null)); try { return await Promise.race([fresh, late]) ?? await kept() ?? await fresh; } catch { return await kept() ?? Response.error(); } })());
});
