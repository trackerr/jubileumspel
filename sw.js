// Bewaart het spel op het toestel, zodat het ook zonder internet opent.
const NAAM = 'jubileumspel-v12';
const EIGEN = ['./', 'index.html', 'game.js', 'regels.js', 'style.css', 'config.js', 'insturen.html', 'maker.html', 'manifest.json', 'icon.svg', 'img/titel.jpg', 'img/herinnering.jpg', 'img/verrassing.jpg', 'img/winnaar.jpg', 'img/veiling.jpg', 'img/icoon-192.png'];
const EXTERN = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAAM).then(async c => {
    await c.addAll(EIGEN);
    await Promise.all(EXTERN.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// eerst het netwerk (zodat updates doorkomen), anders de bewaarde versie
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const kopie = r.clone();
    caches.open(NAAM).then(c => c.put(e.request, kopie)).catch(() => {});
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
