// Lưu sẵn trò chơi trong máy để mở được cả khi không có mạng. Đổi V khi cập nhật trò chơi.
const V = 'co-tuong-1';
const FILES = ['./', 'index.html', 'app.js', 'board3d.js', 'engine.js', 'puzzles.js', 'quan-co.woff2', 'three.module.min.js', 'three.core.min.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || !(u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(caches.open(V).then(async c => {
    const old = await c.match(r, { ignoreSearch: true });
    const fresh = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => old);
    return old || fresh;
  }));
});
