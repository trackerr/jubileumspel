// Bewaart het spel op het toestel, zodat het ook zonder internet opent.
// Elke versie heeft een eigen bewaarplaats (cache). Een nieuwe versie haalt bij het installeren alles vers op,
// wordt meteen actief en gooit de bewaarplaatsen van oudere versies weg. Zo krijgt een toestel nooit een mix van
// oude en nieuwe bestanden: er wordt alleen in de eigen bewaarplaats gezocht.
const VOORVOEGSEL = 'jubileumspel-';
const NAAM = VOORVOEGSEL + 'v25';
const EIGEN = ['./', 'index.html', 'game.js', 'regels.js', 'bordregels.js', 'minispel.js', 'bord3d.js', 'style.css', 'minispel.css', 'fx.css', 'config.js', 'insturen.html', 'maker.html', 'maker.css', 'maker-kern.js', 'maker-feest.js', 'maker-bord.js', 'maker-inhoud.js', 'maker-indeling.js', 'manifest.json', 'icon.svg', 'img/icoon-192.png', 'img/vak/afwas.webp', 'img/vak/atelier.webp', 'img/vak/bakfiets.webp', 'img/vak/ballon.webp', 'img/vak/balzaal.webp', 'img/vak/bibliotheek.webp', 'img/vak/boot.webp', 'img/vak/cadeaupot.webp', 'img/vak/corvee.webp', 'img/vak/daktuin.webp', 'img/vak/dans.webp', 'img/vak/dobbel.webp', 'img/vak/feestzaal.webp', 'img/vak/garage.webp', 'img/vak/geld.webp', 'img/vak/hamer.webp', 'img/vak/hart.webp', 'img/vak/herinnering.webp', 'img/vak/huis.webp', 'img/vak/kantine.webp', 'img/vak/kantoortje.webp', 'img/vak/klok.webp', 'img/vak/koffie.webp', 'img/vak/lot.webp', 'img/vak/magazijn.webp', 'img/vak/microfoon.webp', 'img/vak/p-ballon.webp', 'img/vak/p-glazen.webp', 'img/vak/p-hoed.webp', 'img/vak/p-knaller.webp', 'img/vak/p-ster.webp', 'img/vak/p-taart.webp', 'img/vak/partybus.webp', 'img/vak/paviljoen.webp', 'img/vak/plein.webp', 'img/vak/showroom.webp', 'img/vak/sleutel.webp', 'img/vak/slinger.webp', 'img/vak/start.webp', 'img/vak/sterrenwacht.webp', 'img/vak/taart.webp', 'img/vak/terras.webp', 'img/vak/theater.webp', 'img/vak/trofee.webp', 'img/vak/vergaderzaal.webp', 'img/vak/verrassing.webp', 'img/vak/vuurwerk.webp', 'img/vak/werkplaats.webp', 'img/vak/worst.webp', 'img/vak/zolder.webp'];
const EXTERN = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'];
// three.js (voor het 3D-bord, vast op versie in bord3d.js) wordt na de eerste keer laden bewaard. De bestanden op jsdelivr
// veranderen nooit van inhoud, dus daarna komt three.js altijd uit de bewaarplaats: sneller, en ook zonder internet.
const DRIE = 'https://cdn.jsdelivr.net/npm/three@';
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
  if (e.request.method === 'GET' && e.request.url.startsWith(DRIE)) {
    e.respondWith(caches.open(NAAM).then(async c => {
      const heb = await c.match(e.request.url);
      if (heb) return heb;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request.url, r.clone()).catch(() => {});
      return r;
    }));
    return;
  }
  // Alleen de bestanden van het spel zelf (en de hulpbestanden). Al het andere gaat buiten deze bewaker om,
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
