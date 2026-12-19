// Bewaart het spel op het toestel, zodat het ook zonder internet opent.
// Elke versie heeft een eigen bewaarplaats (cache). Een nieuwe versie haalt bij het installeren alles vers op,
// wordt meteen actief en gooit de bewaarplaatsen van oudere versies weg. Zo krijgt een toestel nooit een mix van
// oude en nieuwe bestanden: er wordt alleen in de eigen bewaarplaats gezocht.
const VOORVOEGSEL = 'jubileumspel-';
const NAAM = VOORVOEGSEL + 'v15';
const EIGEN = ['./', 'index.html', 'game.js', 'regels.js', 'style.css', 'config.js', 'insturen.html', 'maker.html', 'manifest.json', 'icon.svg', 'img/titel.jpg', 'img/herinnering.jpg', 'img/verrassing.jpg', 'img/winnaar.jpg', 'img/veiling.jpg', 'img/icoon-192.png'];
const EXTERN = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAAM).then(async c => {
    // 'reload': langs de tussenopslag van de browser heen, zodat er geen oud bestand in de nieuwe bewaarplaats komt
    await c.addAll(EIGEN.map(u => new Request(u, { cache: 'reload' })));
    await Promise.all(EXTERN.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
// oude versies opruimen (alleen de bewaarplaatsen van dit spel) en open tabbladen meteen overnemen
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(namen => Promise.all(namen.filter(n => n.startsWith(VOORVOEGSEL) && n !== NAAM).map(n => caches.delete(n))))
    .then(() => self.clients.claim())
));
// eerst het netwerk (zodat updates doorkomen), anders de bewaarde versie uit de eigen bewaarplaats
self.addEventListener('fetch', e => {
  // Alleen de bestanden van het spel zelf (en de twee hulpbestanden). Al het andere gaat buiten deze bewaker om,
  // ook het verzoek waarmee het spel om toegang tot het lokale netwerk vraagt: dat moet van de pagina zelf komen.
  if (e.request.method !== 'GET' || !(e.request.url.startsWith(self.location.origin + '/') || EXTERN.includes(e.request.url))) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') {
      const kopie = r.clone();
      caches.open(NAAM).then(c => c.put(e.request, kopie)).catch(() => {});
    }
    return r;
  }).catch(() => caches.open(NAAM).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
