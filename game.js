'use strict';
// Jubileumspel - verbinding tussen de toestellen en alles wat je op het scherm ziet.
// De spelregels staan in regels.js; de opmaak in style.css.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Zonder config.js en regels.js kan het spel niet starten. Zeg dat dan netjes (laadFout staat in index.html).
let geladen = false;
try { geladen = !!(C && Array.isArray(C.vakken) && N > 0 && typeof nieuweStand === 'function' && typeof VERSIE === 'string'); } catch (e) {}
if (!geladen) { if (window.laadFout) window.laadFout(); throw new Error('Het spel is niet compleet geladen (config.js of regels.js ontbreekt).'); }
const PREFIX = 'jubileumspel-v1-';
const QS = new URLSearchParams(location.search);
const LOKAAL = QS.has('lokaal');           // testmodus: tabbladen in dezelfde browser, zonder internet
const KLEUREN = ['#dd5f52', '#2f8f83', '#e59a2f', '#4a7fc1', '#8a68bd', '#6c9f45'];
const PIONNEN = ['🎈', '🎂', '🥂', '🎁', '🎉', '🌟'];
// Eigen plaatjes (img/vak/*.webp) voor de emoji die het spel kent: zo ziet het bord er op elk toestel hetzelfde uit.
// Een emoji die hier niet staat (bijvoorbeeld zelf gekozen in de maker) wordt gewoon als emoji getoond.
const BEELD = { '🚀': 'start', '🪜': 'zolder', '📸': 'herinnering', '🔧': 'garage', '🗄️': 'kantoortje', '🚲': 'bakfiets', '☕': 'koffie', '🥪': 'kantine',
  '🧽': 'afwas', '⛱️': 'terras', '🛠️': 'werkplaats', '🎁': 'verrassing', '📦': 'magazijn', '🚌': 'partybus', '✨': 'showroom', '💝': 'cadeaupot',
  '🥳': 'feestzaal', '🪑': 'vergaderzaal', '📚': 'bibliotheek', '🎨': 'atelier', '⛴️': 'boot', '🌿': 'daktuin', '🎪': 'paviljoen', '🍽️': 'corvee',
  '🔭': 'sterrenwacht', '🎭': 'theater', '🎈': 'ballon', '💃': 'balzaal', '🏆': 'plein', '🎂': 'p-taart', '🥂': 'feestzaal', '🎉': 'p-knaller',
  '🌟': 'p-ster', '🔨': 'hamer', '💰': 'geld', '🌭': 'worst', '🎤': 'microfoon', '🎟️': 'lot', '🎆': 'vuurwerk', '🎶': 'dans', '🎲': 'dobbel',
  '🍰': 'taart', '🔑': 'sleutel', '❤️': 'hart', '🏠': 'huis', '⏰': 'klok' };
function pl(e) { const b = BEELD[e]; return b ? '<img class="pl" src="img/vak/' + b + '.webp" alt="" draggable="false">' : esc(e || ''); }
const PION = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a4.200 4.200 0 0 0-2.800 7.300C8.400 9.700 8 10.300 8 11h2.200c-.2 3.200-1.300 5.200-3.400 6.800-.5.400-.8.900-.8 1.500V21a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1.700c0-.6-.3-1.100-.8-1.500-2.100-1.600-3.200-3.600-3.400-6.800H16c0-.700-.4-1.300-1.200-1.700A4.200 4.200 0 0 0 12 2z" fill="currentColor"/></svg>';
const VLAK = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const opslag = LOKAAL ? sessionStorage : localStorage;   // vast id per apparaat, zodat je na opnieuw verbinden je plek terugkrijgt
const me = opslag.jubId || (opslag.jubId = Math.random().toString(36).slice(2, 10));
let V = null;          // wat dit apparaat laat zien
let isHost = false, code = '', stuur = null, zendAllen = () => {};
let gezien = { rol: 0, kaart: 0, fx: 0 }, openVak = null, bezigMetRol = 0;

function sync() {
  veilHostBij();
  try { localStorage.setItem('jub-stand-' + code, JSON.stringify(S)); stempelStand(); } catch (e) {}
  const st = JSON.parse(JSON.stringify(S));
  zendAllen(st);
  ontvang(st);
}

// Bewaarde standen krijgen een tijdstempel (in 'jub-standen'), zodat oude spellen bij het starten opgeruimd kunnen worden.
let standTijden = {}, standGestempeld = 0;
function stempelStand() {
  const nu = Date.now();
  if (!code || (standTijden[code] && nu - standGestempeld < 60000)) return;
  standTijden[code] = standGestempeld = nu;
  try { localStorage.setItem('jub-standen', JSON.stringify(standTijden)); } catch (e) {}
}
// Ruimt standen op die ouder zijn dan 14 dagen. Het spel dat in dit tabblad loopt blijft altijd staan.
// Een stand zonder tijdstempel (van een oudere versie) krijgt er nu een en gaat dus over 14 dagen weg.
function ruimStandenOp() {
  try {
    let tijden = {};
    try { tijden = JSON.parse(localStorage.getItem('jub-standen')) || {}; } catch (e) {}
    const nu = Date.now(), lopend = sessionStorage.jubCode || '', grens = 14 * 24 * 3600 * 1000, blijft = {};
    Object.keys(localStorage).filter(k => k.startsWith('jub-stand-')).forEach(k => {
      const c = k.slice(10), tijd = +tijden[c] > 0 ? +tijden[c] : nu;
      if (c !== lopend && nu - tijd > grens) localStorage.removeItem(k); else blijft[c] = tijd;
    });
    standTijden = blijft;
    localStorage.setItem('jub-standen', JSON.stringify(blijft));
  } catch (e) {}
}

// ---------------------------------------------------------------- verbinding
// Een melding voor de speler. De tekst staat in melding.tekst; plaatsMeldingen zet hem op de goede plek op het scherm.
// 'blijf' = blijft staan tot hij weggetikt wordt (of tot het venster waar hij bij hoort sluit).
function melding(t, blijf) {
  clearTimeout(melding.t);
  melding.tekst = t ? String(t) : '';
  const top = t ? bovensteVenster() : null;
  melding.bij = top ? top.id : null;
  if (t && !blijf) melding.t = setTimeout(() => melding(''), 5000);
  plaatsMeldingen();
}
function bovensteVenster() {
  const open = [...document.querySelectorAll('.overlay:not(.hidden)')].filter(o => o.id !== 'kaart');
  return open.find(o => o.id === 'vraagModal') || open[open.length - 1] || null;
}
// Het meldingsvak. Sommige vensters worden bij elke zet opnieuw opgebouwd; is het vak daarbij verdwenen, dan komt er een nieuw.
function statusEl() {
  let el = $('#status');
  if (!el) { el = document.createElement('div'); el.id = 'status'; el.className = 'hidden'; el.setAttribute('role', 'alert'); }
  if (!el.querySelector('.st-x')) el.innerHTML = '<span class="st-tekst"></span><button type="button" class="st-x" aria-label="Melding sluiten">✕</button>';
  return el;
}
// Zet de melding en de korte berichten (toasts) op hun plek:
// - staat er een venster open, dan staat de melding in dat venster, boven de inhoud (hij bedekt dus niets);
// - op het begin- en wachtscherm staat hij bovenaan in de pagina, boven de invoervelden;
// - in het spel hangt hij boven het bord.
// De korte berichten staan boven het bord en wijken naar de onderrand als ze anders de kop van een venster of de
// actiebalk ("Klaar met je beurt?") zouden bedekken.
function plaatsMeldingen() {
  const bak = $('#toasts');
  if (!bak) return;
  const st = statusEl(), tekst = melding.tekst || '';
  let h = 0;
  if (!tekst) st.classList.add('hidden');
  else {
    const top = bovensteVenster(), sectie = top ? null : ['home', 'lobby'].map(id => $('#' + id)).find(s => s && !s.classList.contains('hidden'));
    const ouder = top || sectie || document.body, soort = top ? 'in-venster' : sectie ? 'in-paneel' : 'los';
    const nieuw = st.classList.contains('hidden') || st.parentNode !== ouder;
    if (st.parentNode !== ouder || (ouder !== document.body && ouder.firstElementChild !== st)) ouder.insertBefore(st, ouder.firstChild);
    st.className = soort;
    const vak = st.querySelector('.st-tekst');
    if (vak.textContent !== tekst) vak.textContent = tekst;
    if (soort === 'los') h = Math.ceil(st.getBoundingClientRect().height) + 14;
    else if (nieuw && soort === 'in-paneel') { try { st.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  document.documentElement.style.setProperty('--status-h', h + 'px');
  bak.classList.remove('onder'); bak.style.left = bak.style.right = '';
  if (!bak.children.length) return;
  const game = $('#game'), actie = $('#actie'), inSpel = !game.classList.contains('hidden');
  if (inSpel && getComputedStyle(game).flexDirection === 'row') {      // bord links, paneel rechts: de berichten blijven boven het bord
    const b = $('#bord').getBoundingClientRect();
    bak.style.left = Math.max(0, b.left) + 'px'; bak.style.right = Math.max(0, window.innerWidth - b.right) + 'px';
  }
  // offsetTop in plaats van getBoundingClientRect: een venster dat nog in beeld veert, telt op zijn eindplek
  const hoog = bak.offsetHeight, boven = bak.offsetTop, nodig = boven + hoog + 6;
  let onder = [...document.querySelectorAll('.overlay:not(.hidden)')].some(o => { const v = o.querySelector('.venster,.kaartin'); return v && v.offsetTop < nodig; });
  if (!onder && inSpel && actie && actie.offsetParent) {
    const a = actie.getBoundingClientRect(), k = bak.getBoundingClientRect();
    if (a.right > k.left && a.left < k.right) {
      const over = (van, tot) => Math.max(0, Math.min(a.bottom, tot) - Math.max(a.top, van));
      const bovenin = over(boven, boven + hoog + 4), onderin = over(window.innerHeight - hoog - 12, window.innerHeight);
      onder = bovenin > 0 && onderin < bovenin;
    }
  }
  bak.classList.toggle('onder', onder);
}
window.addEventListener('resize', plaatsMeldingen);
window.addEventListener('scroll', () => { if ($('#toasts').children.length) plaatsMeldingen(); }, { passive: true });
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#status')) melding(''); });      // een melding tik je weg (of met het kruisje)
function onthoud(rol, naam) { sessionStorage.jubRol = rol; sessionStorage.jubCode = code; sessionStorage.jubNaam = naam; }
function vergeet() { delete sessionStorage.jubRol; delete sessionStorage.jubCode; }

// Verbinden zonder tussenstation: de spelleider maakt een uitnodiging met zijn verbindingsgegevens,
// de speler stuurt een antwoord met de zijne terug. Daarna praten de apparaten rechtstreeks.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
// telt welke soorten adressen een toestel aanbiedt: lokaal (zelfde netwerk) en internet
function adressen(sdp) {
  const n = t => (sdp.match(new RegExp('typ ' + t, 'g')) || []).length;
  return `lokaal ${n('host')} (verborgen ${(sdp.match(/\.local /g) || []).length}), internet ${n('srflx')}`;
}
// Bewaakt een verbinding: houdt het toestel-object vast en laat onderin het verloop zien,
// zodat bij problemen te zien is in welke stap het misgaat.
// De regel onderin (#diag) is voor de maker: hij staat alleen aan met ?diag in het adres of na vijf keer tikken op het
// versienummer op het beginscherm. De uitleg voor spelers komt pas als verbinden echt mislukt:
// - de verbinding meldt 'failed';
// - spelleider: twintig tellen na het aannemen van een antwoord is er nog geen verbinding;
// - speler: zijn kant heeft het zoeken opgegeven ('disconnected' zonder ooit contact) en hij wacht al een halve minuut.
//   In een werkend netwerk heeft de speler al contact ('connected') voordat de spelleider zijn code scant.
const alleVerbindingen = [];
let diagAan = QS.has('diag'), diagVan = null;
try { diagAan = diagAan || sessionStorage.jubDiag === '1'; } catch (e) {}
function bewaak(pc, isOpen, rol) {
  alleVerbindingen.push(pc);
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000), verloop = [];
  let gemeld = false, klaar = false, tik = 0, wachtT = 0, begin = t0, contact = false;
  const regel = () => {
    const dtls = pc.sctp && pc.sctp.transport ? pc.sctp.transport.state : '-', l = pc.localDescription, r = pc.remoteDescription;
    return `${VERSIE} ${rol} ${verloop.join(' ')} | nu: ice ${pc.iceConnectionState}, dtls ${dtls}, lokaal netwerk ${lnaStaat}, ${sec()}s | dit toestel: ${l ? adressen(l.sdp) : '-'} | ander: ${r ? adressen(r.sdp) : '-'}`;
  };
  const stop = () => {
    clearInterval(tik); tik = 0;
    if (diagVan === pc) { diagVan = null; $('#diag').classList.add('hidden'); }
  };
  const toon = () => {
    if (klaar) return;
    if (isOpen()) { klaar = true; clearTimeout(wachtT); stop(); return netHulpWeg(rol); }
    if (pc.connectionState === 'closed' || pc.signalingState === 'closed' || Date.now() - begin > 180000) return stop();
    if (rol === 'spelleider' && !pc.beantwoord && $('#nodigModal').classList.contains('hidden')) return stop();      // venster dicht en nog geen antwoord: niets te tonen
    if (!diagAan || !tik) return;
    diagVan = pc;
    $('#diag').textContent = regel(); $('#diag').classList.remove('hidden');
  };
  const start = () => { begin = Date.now(); if (!tik && !klaar) tik = setInterval(toon, 1000); toon(); };
  const mislukt = () => {
    if (gemeld || klaar || isOpen()) return;
    gemeld = true;
    const r = regel();
    stop();                                   // de regel voor de maker staat nu in de uitleg zelf
    toonNetHulp(rol, r);
  };
  pc.addEventListener('iceconnectionstatechange', () => {
    const s = pc.iceConnectionState;
    verloop.push(s + '@' + sec());
    if (s === 'connected' || s === 'completed') {      // er is contact: een eerdere uitleg klopt niet meer
      contact = true; clearTimeout(wachtT);
      if (gemeld) { gemeld = false; netHulpWeg(rol); }
    } else if (s === 'failed') mislukt();
    else if (s === 'disconnected' && rol === 'speler' && !contact) { clearTimeout(wachtT); wachtT = setTimeout(mislukt, Math.max(0, 30000 - (Date.now() - t0))); }
    toon();
  });
  pc.addEventListener('connectionstatechange', toon);
  start();
  pc.bewaakStop = stop;                                              // de uitnodiging vervalt of het venster sluit: de teller stopt
  pc.bewaakStart = () => { start(); clearTimeout(wachtT); wachtT = setTimeout(mislukt, 20000); };   // antwoord aangenomen: nu moet het snel lukken
}
// Stopt de teller voor de maker bij alle verbindingen (ook een uitnodiging die nog gemaakt wordt) en haalt de regel weg.
function stopDiag() {
  alleVerbindingen.forEach(pc => { if (pc.bewaakStop) pc.bewaakStop(); });
  diagVan = null; $('#diag').classList.add('hidden');
}
// De uitleg bij een mislukte verbinding, stap voor stap. Bij de spelleider staat hij in het uitnodigingsvenster,
// bij de speler in het kaartje met zijn antwoordcode.
function netHulpHtml(rol, regel) {
  return '<div class="nethulp" role="alert">' + (rol === 'spelleider' ? '<b>Verbinden lukt niet.</b>'
    : '<b>Nog geen verbinding met de spelleider.</b><div>Is je code nog niet gescand? Laat de spelleider dat eerst doen; dit bericht verdwijnt vanzelf zodra het lukt. Is je code wel gescand en gebeurt er niets? Lees dan verder.</div>')
    + '<div>Zitten jullie op dezelfde wifi? Dan mag Chrome waarschijnlijk nog niet met andere toestellen op je wifi praten. Loop dit na op <b>beide</b> telefoons:</div><ol>'
    + '<li>Vraagt Chrome of deze site apparaten op je lokale netwerk mag vinden? Tik op <b>Toestaan</b>.</li>'
    + (lnaStaat === 'denied' ? '<li>Chrome houdt het lokale netwerk nu tegen voor deze site. Tik links van het webadres op het icoon, kies Machtigingen en sta het lokale netwerk toe.</li>' : '')
    + '<li>Komt die vraag niet? Open op je telefoon <b>Instellingen → Apps → Chrome → Machtigingen</b> en sta <b>Apparaten in de buurt</b> of <b>Lokaal netwerk</b> toe. De naam kan per toestel verschillen.</li>'
    + '<li>' + (rol === 'spelleider' ? 'Ververs daarna deze pagina en maak een nieuwe uitnodiging. Je spel blijft bewaard; wie al binnen was, nodig je daarna opnieuw uit.'
      : 'Ververs daarna deze pagina en vraag de spelleider om een nieuwe uitnodiging.') + '</li></ol>'
    + (rol === 'spelleider' ? '<button class="nodig">Opnieuw proberen</button><button class="sec" data-ververs>Pagina verversen</button><div class="hint">Opnieuw proberen maakt een nieuwe code, zonder dat de andere spelers hun verbinding kwijtraken.</div>'
      : '<button data-ververs>Opnieuw proberen</button>')
    + '<details><summary>Gegevens voor de maker</summary><code>' + esc(regel) + '</code></details></div>';
}
function toonNetHulp(rol, regel) {
  const html = netHulpHtml(rol, regel);
  if (rol === 'spelleider') {
    if ($('#nStap3').classList.contains('hidden')) nodigStap(3);
    $('#nWacht').classList.add('hidden');
    $('#nLang').innerHTML = html; $('#nLang').classList.remove('hidden');
    if (melding.tekst === 'Verbinden...') melding('');
    venster($('#nodigModal'), true);
  } else {
    // onder de antwoordcode, zodat die te scannen blijft; bovenaan de pagina wijst een melding ernaar
    const el = $('#netHulpS');
    el.innerHTML = html; el.classList.remove('hidden');
    melding(NET_WIJS, true);
  }
}
const NET_WIJS = 'Nog geen verbinding. Onder je code lees je wat je kunt doen.';
function netHulpWeg(rol) {
  const el = $(rol === 'spelleider' ? '#nLang' : '#netHulpS');
  if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
  if (rol !== 'spelleider' && melding.tekst === NET_WIJS) melding('');
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-ververs]')) location.reload(); });
const BASIS = location.origin + location.pathname;
const conns = [], wachtend = {};
function iceKlaar(pc) {
  return new Promise(r => {
    if (pc.iceGatheringState === 'complete') return r();
    const t = setTimeout(r, 4000);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
  });
}
async function pak(o) {
  let b = new TextEncoder().encode(JSON.stringify(o)), pre = 'r';
  if (window.CompressionStream) {
    b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    pre = 'z';
  }
  let s = ''; b.forEach(x => { s += String.fromCharCode(x); });
  return pre + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function uitpak(c) {
  c = c.trim();
  let b = Uint8Array.from(atob(c.slice(1).replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
  if (c[0] === 'z') b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(b));
}

function startHost(c, naam, oud) {
  isHost = true; code = c; S = oud || nieuweStand(me); S.host = me; S.code = c;
  if (oud) S.players.forEach(p => { p.on = p.id === me; });
  onthoud('host', naam);
  if (LOKAAL) {
    const ch = new BroadcastChannel(PREFIX + code);
    ch.onmessage = e => { if (e.data.naar !== 'host') return; if (e.data.a && (e.data.a.t === 'join' || e.data.a.t === 'kijk')) ch.postMessage({ naar: 'allen', cfg: C, log: heleLog.slice(-400), voor: e.data.pid }); if (e.data.a && e.data.a.t === 'kijk') return ch.postMessage({ naar: 'allen', state: S }); handel(e.data.pid, e.data.a); };
    zendAllen = st => ch.postMessage({ naar: 'allen', state: st });
  } else {
    zendAllen = st => { const t = JSON.stringify({ state: st }); conns.forEach(k => { if (k.dc.readyState === 'open') k.dc.send(t); }); };
    window.addEventListener('storage', e => { if (e.key === 'jubAntwoord') haalAntwoord(); });
    document.addEventListener('visibilitychange', haalAntwoord);
    if (oud && oud.players.length > 1) melding('Spel hersteld. Nodig de andere spelers opnieuw uit om ze terug te verbinden.', true);
  }
  handel(me, { t: 'join', name: naam });
}
// Nieuwe Chrome-versies (Local Network Access, vanaf Chrome 142) en Android 16/17 laten een site pas met toestellen
// op het lokale netwerk praten na toestemming. Chrome toont die vraag bij een verzoek naar een lokaal adres dat
// bereikbaar is: fetch met targetAddressSpace 'local' naar een privé-adres. De vorige versie vroeg poort 9 op; die
// staat bij Chrome op de lijst met verboden poorten, dus dat verzoek sneuvelde al voor de vraag kon komen.
// Dit is een stille poging: hij wacht nergens op en geeft nooit een melding. Lukt verbinden daarna toch niet, dan
// komt de uitleg van toonNetHulp. Het adres van de router wordt afgeleid uit de wifi-adressen in de uitnodiging of
// het antwoord (x.x.x.1 en x.x.x.254); staan die er niet in, dan proberen we een paar veelgebruikte routeradressen.
let lnaStaat = '-', lnaAc = null;
const lnaGevraagd = new Set();
async function lokaalNetwerk(...sdps) {
  if (LOKAAL || !navigator.permissions || !window.fetch) return;
  let st = null;
  try { st = await navigator.permissions.query({ name: 'local-network' }); } catch (e) { lnaStaat = 'onbekend'; return; }   // browser kent de toestemming niet: niets te vragen
  lnaStaat = st.state;
  st.onchange = () => { lnaStaat = st.state; if (st.state !== 'prompt' && lnaAc) lnaAc.abort(); };
  if (st.state !== 'prompt') return;
  const doelen = new Set();
  sdps.forEach(s => (String(s || '').match(/ (?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2,3} \d+ typ host/g) || []).forEach(m => {
    const basis = m.trim().split(' ')[0].replace(/\.\d+$/, '.');
    doelen.add(basis + '1'); doelen.add(basis + '254');
  }));
  if (!doelen.size && !lnaGevraagd.size) ['192.168.1.1', '192.168.0.1', '192.168.178.1', '192.168.2.254'].forEach(d => doelen.add(d));
  lnaAc = lnaAc && !lnaAc.signal.aborted ? lnaAc : new AbortController();
  doelen.forEach(ip => {
    if (lnaGevraagd.has(ip)) return;
    lnaGevraagd.add(ip);
    try { fetch('http://' + ip + '/', { mode: 'no-cors', cache: 'no-store', targetAddressSpace: 'local', signal: lnaAc.signal }).catch(() => {}); } catch (e) {}
  });
}
// Met cameratoestemming geeft de browser het echte wifi-adres vrij in plaats van een schuilnaam
// die veel routers niet doorgeven. De spelleider heeft de camera toch nodig om het antwoord te scannen.
async function metCamera(werk) {
  let str = null, voorbij = false;
  const vraag = navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ video: true }).then(x => { if (voorbij) x.getTracks().forEach(t => t.stop()); else str = x; }).catch(() => {}) : Promise.resolve();
  await Promise.race([vraag, new Promise(r => setTimeout(r, 10000))]);   // niet eindeloos wachten als er geen antwoord komt
  try { return await werk(); } finally { voorbij = true; if (str) str.getTracks().forEach(t => t.stop()); }
}
// De editie (met het logboek) gaat naar een nieuwe speler. Met foto's in de kaarten kan dat te groot zijn voor een
// bericht (grens rond 256 kB), dus een grote editie gaat in stukken. Het eerste stuk gaat meteen de deur uit, zodat
// het voor de spelstand aankomt; de rest volgt zodra de verzendbuffer ruimte heeft. Een fout bij het versturen
// mag het spel van de spelleider nooit laten vastlopen.
const EDITIE_STUK = 60000;
function stuurEditie(dc) {
  let tekst;
  try { tekst = JSON.stringify({ cfg: C, log: heleLog.slice(-400) }); } catch (e) { return; }
  const veilig = t => { try { if (dc.readyState !== 'open') return false; dc.send(t); return true; } catch (e) { return false; } };
  if (tekst.length <= EDITIE_STUK) return veilig(tekst);      // klein: in een keer, zoals altijd
  if (dc.editieBezig) return true;                            // dezelfde speler vroeg er net al om: die zending loopt nog
  const n = Math.ceil(tekst.length / EDITIE_STUK), id = Math.random().toString(36).slice(2, 8);
  const stuk = i => veilig(JSON.stringify({ cfgDeel: i, van: n, id, data: tekst.slice(i * EDITIE_STUK, (i + 1) * EDITIE_STUK) }));
  if (!stuk(0)) return false;
  dc.editieBezig = true;
  (async () => {
    for (let i = 1; i < n; i++) {
      for (let k = 0; dc.bufferedAmount > 200000 && dc.readyState === 'open' && k < 400; k++) await new Promise(r => setTimeout(r, 50));
      if (!stuk(i)) return;
    }
  })().catch(() => {}).then(() => { dc.editieBezig = false; });
  return true;
}
// Speler: een bericht van de spelleider. Stukken van de editie worden eerst samengevoegd; een spelstand die
// tussendoor binnenkomt wacht tot de editie compleet is, zodat het bord meteen met de goede namen getekend wordt.
const editieIn = { id: null, delen: [], van: 0, stand: null, t: 0 };
function neemBericht(m) {
  if (Number.isInteger(m.cfgDeel) && Number.isInteger(m.van) && m.van > 0 && m.van <= 400 && m.cfgDeel >= 0 && m.cfgDeel < m.van) {
    if (editieIn.id !== m.id || m.cfgDeel === 0) { editieIn.id = m.id; editieIn.delen = []; editieIn.van = m.van; }
    editieIn.delen[m.cfgDeel] = String(m.data); editieIn.t = Date.now();
    if (m.cfgDeel < m.van - 1) return;
    let heel = null;
    try { if (editieIn.delen.length === m.van && !editieIn.delen.includes(undefined)) heel = JSON.parse(editieIn.delen.join('')); } catch (e) {}
    const stand = editieIn.stand;
    editieIn.id = null; editieIn.delen = []; editieIn.stand = null;
    if (heel && heel.cfg) pasToe(heel.cfg);
    if (heel && heel.log) neemLogOver(heel.log);
    if (!heel) melding('De versie van het spel kwam niet goed over. Vraag de spelleider om een nieuwe uitnodiging.');
    if (stand) ontvang(stand);
    return;
  }
  if (editieIn.id != null && Date.now() - editieIn.t < 15000) { if (m.state) editieIn.stand = m.state; return; }
  if (editieIn.id != null) { const stand = editieIn.stand; editieIn.id = null; editieIn.delen = []; editieIn.stand = null; if (stand && !m.state) ontvang(stand); }   // de rest komt niet meer: speel door met wat er is
  if (m.cfg) pasToe(m.cfg);
  if (m.log) neemLogOver(m.log);
  if (m.state) ontvang(m.state);
}
async function nodigUit() {
  const id = Math.random().toString(36).slice(2, 6);
  const pc = new RTCPeerConnection(ICE), dc = pc.createDataChannel('spel'), k = { pc, dc, pid: null };
  dc.onopen = () => { conns.push(k); delete wachtend[id]; sluitNodig(); melding('Speler verbonden!'); };
  dc.onmessage = e => {
    const m = JSON.parse(e.data); k.pid = m.pid;
    if (m.a && (m.a.t === 'join' || m.a.t === 'kijk')) stuurEditie(dc);   // de editie van de spelleider geldt voor iedereen
    if (m.a && m.a.t === 'kijk') { k.pid = null; return dc.send(JSON.stringify({ state: S })); }   // tv of meekijker: krijgt de stand, speelt niet mee
    handel(m.pid, m.a);
  };
  dc.onclose = () => { const n = conns.indexOf(k); if (n >= 0) conns.splice(n, 1); if (k.pid) handel(k.pid, { t: 'weg' }); };
  bewaak(pc, () => dc.readyState === 'open', 'spelleider');
  await pc.setLocalDescription(await pc.createOffer());
  await iceKlaar(pc);
  lokaalNetwerk(pc.localDescription.sdp);
  wachtend[id] = pc;
  return BASIS + '#u=' + await pak({ i: id, s: pc.localDescription.sdp });
}
async function neemAntwoord(tekst) {
  try {
    const m = tekst.match(/#a=([\w-]+)/), o = await uitpak(m ? m[1] : tekst), pc = wachtend[o.i];
    if (!pc) return melding('Dit antwoord hoort niet bij een open uitnodiging. Maak een nieuwe uitnodiging.');
    if (pc.beantwoord) {    // hetzelfde antwoord nog een keer (gescand en ook als link): alleen iets zeggen als het al mislukt is
      if (pc.iceConnectionState === 'failed' || Date.now() - pc.beantwoord > 20000) melding('Dit antwoord is al gebruikt. Maak een nieuwe uitnodiging voor deze speler.');
      return;
    }
    pc.beantwoord = Date.now();
    await pc.setRemoteDescription({ type: 'answer', sdp: o.s });
    lokaalNetwerk(o.s, pc.localDescription && pc.localDescription.sdp);
    if ($('#nodigModal').classList.contains('hidden')) melding('Verbinden...', true);      // met het venster open staat dit al bij stap 3
    pc.bewaakStart();
  } catch (e) { melding('Dit antwoord is niet compleet. Kopieer het opnieuw.'); }
}
function haalAntwoord() {
  const a = localStorage.jubAntwoord;
  if (!isHost || !a) return;
  localStorage.removeItem('jubAntwoord');
  neemAntwoord(a);
}
// speler: uitnodiging aannemen en een antwoord maken
async function beantwoord(u, naam) {
  const o = await uitpak(u), pc = new RTCPeerConnection(ICE);
  let kanaal = null;
  lokaalNetwerk(o.s);      // nog binnen de tik op Meedoen
  bewaak(pc, () => !!kanaal && kanaal.readyState === 'open', 'speler');
  pc.ondatachannel = e => {
    const dc = kanaal = e.channel;
    stuur = a => { if (dc.readyState === 'open') dc.send(JSON.stringify({ pid: me, a })); };
    const open = () => stuur(alleenKijken ? { t: 'kijk' } : { t: 'join', name: naam });
    dc.onopen = open; if (dc.readyState === 'open') open();
    dc.onmessage = ev => { let m = null; try { m = JSON.parse(ev.data); } catch (e) {} if (m) neemBericht(m); };
    dc.onclose = () => melding('Verbinding verbroken. Vraag de spelleider om een nieuwe uitnodiging.', true);
  };
  await pc.setRemoteDescription({ type: 'offer', sdp: o.s });
  // De speler wacht passief: de spelleider begint de beveiligde verbinding pas als hij het antwoord heeft.
  // Anders probeert de speler het al tijdens het scannen en geeft hij op voordat de spelleider klaar is.
  const antw = await pc.createAnswer();
  await pc.setLocalDescription({ type: 'answer', sdp: antw.sdp.replace(/a=setup:active/g, 'a=setup:passive') });
  await iceKlaar(pc);
  lokaalNetwerk(o.s, pc.localDescription.sdp);
  return BASIS + '#a=' + await pak({ i: o.i, s: pc.localDescription.sdp });
}
function startClient(c, naam) {   // alleen voor de testmodus (?lokaal)
  isHost = false; code = c; onthoud('client', naam);
  const ch = new BroadcastChannel(PREFIX + code);
  ch.onmessage = e => { if (e.data.naar !== 'allen') return; if (e.data.cfg) pasToe(e.data.cfg); if (e.data.log && e.data.voor === me) neemLogOver(e.data.log); if (e.data.state) ontvang(e.data.state); };
  stuur = a => ch.postMessage({ naar: 'host', pid: me, a });
  stuur(alleenKijken ? { t: 'kijk' } : { t: 'join', name: naam });
}
// op het bord staat de naam zonder lidwoord (of het veld 'kort' uit de editie); de volledige naam staat in het venster
const hoofd = t => { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); };
const kortNaam = v => String(v.kort || String(v.naam).replace(/^(De|Het|Een) /, ''));
const doe = a => (isHost ? handel(me, a) : stuur && stuur(a));

// Tv-stand: alleen het bord met de spelers ernaast, voor een groot scherm dat iedereen kan zien.
// Kan op elk toestel aan (bijv. een telefoon die naar de tv spiegelt) of bij meedoen als 'alleen meekijken'.
let alleenKijken = false;
function tvStand(aan) {
  document.body.classList.toggle('tv', aan);
  try { sessionStorage.jubTv = aan ? '1' : ''; } catch (e) {}
  if (aan && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  if (!aan && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tv]'); if (b) tvStand(b.dataset.tv === '1'); });
try { if (sessionStorage.jubTv) document.body.classList.add('tv'); } catch (e) {}

// ---------------------------------------------------------------- weergave
function toon(id) { ['home', 'lobby', 'game'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id)); }

function ontvang(st) {
  const eerste = !V, vorige = V;
  V = st; if (st.code) code = st.code;
  werkLogBij(st.log || []);
  veilOntvang(st);
  if (eerste) { gezien = { rol: st.rollSeq, kaart: st.cardSeq, fx: st.fx ? st.fx.seq : 0 }; melding(''); }
  if (st.phase === 'play' && st.rollSeq > gezien.rol) {
    gezien.rol = st.rollSeq; bezigMetRol++;
    document.body.classList.add('bezig');      // tijdens de worp en de route staan de knoppen van de actiebalk even uit
    // De spelleider stuurt de route van de pion mee (st.zet). Ontbreekt die (oud bewaard spel of oudere spelleider),
    // dan stond wie gooide in de vorige stand aan de beurt en loopt zijn pion alleen het gegooide aantal vakken.
    const zet = st.zet && st.zet.seq === st.rollSeq && Array.isArray(st.zet.via) && Number.isInteger(st.zet.van) ? st.zet : null;
    const loper = zet ? st.players.find(p => p.id === zet.pid) : vorige && vorige.players[vorige.turn], van = zet ? zet.van : loper ? loper.pos : null;
    // elke animatie heeft een uiterste tijd: wat er ook gebeurt, de stand wordt daarna getekend
    const grens = zet ? Math.min(40000, 7000 + zet.via.length * 2500 + zet.via.filter(x => x.kaart).length * 8000) : 7000;
    const metLimiet = (werk, ms) => new Promise(r => { const t = setTimeout(() => { animatieNr++; r(); }, ms); Promise.resolve().then(werk).catch(() => {}).then(() => { clearTimeout(t); r(); }); });
    if (isHost && st.auction) veilHost.naRol = true;
    animatieRij = animatieRij.then(() => metLimiet(() => rolAnimatie(st.dice), 4000)).then(() => loper && metLimiet(() => (zet ? loopRoute(loper.id, zet, st) : loopPion(loper.id, van, st)), grens))
      .catch(() => {}).then(() => {
        bezigMetRol--; if (bezigMetRol) return;
        document.body.classList.remove('bezig');
        // een veiling die door deze worp begon: de klok start pas nu iedereen het bord weer ziet
        if (isHost && veilHost.naRol && S && S.auction && veilSig(S.auction) === veilHost.sig) { veilHost = { sig: '', eind: 0 }; S.auction.rest = veilDuur(); return sync(); }
        veilHost.naRol = false;
        teken(); toonKaart();
      });
  } else if (!bezigMetRol) { teken(); toonKaart(); }
}
let animatieRij = Promise.resolve(), animatieNr = 0;
// Instellingen en regels die niet in elke versie van regels.js zitten: met een veilige terugval.
const instelling = (k, d) => typeof getal === 'function' ? getal(k, d) : (C[k] != null && Number.isFinite(+C[k]) ? +C[k] : d);
const magSlinger = (st, i) => typeof magVersieren === 'function' ? magVersieren(st, i) : groepVol(st, i);
const keerHuur = st => (typeof huurKeer === 'function' && st ? huurKeer(st) : 1) || 1;
const metRondes = st => !!st && st.maxRondes > 0 && 'ronde' in st;
const laatsteRonde = st => metRondes(st) && st.ronde >= st.maxRondes && st.phase === 'play';
const rustig = () => document.hidden || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// Zet een animatie-class (uit style.css) even aan. Bestaat de class niet, dan gebeurt er niets.
function fx(el, klas, ms) {
  if (!el || rustig()) return;
  el.classList.remove(klas); void el.offsetWidth; el.classList.add(klas);
  setTimeout(() => el.classList.remove(klas), ms || 900);
}
function confetti(aantal) {
  const laag = $('#confetti');
  if (!laag || rustig()) return;
  const kleuren = ['#e63946', '#fca311', '#2a9d8f', '#8ecae6', '#fdf0d5'];
  for (let n = 0; n < aantal; n++) {
    const c = document.createElement('i');
    c.className = 'confetto';
    c.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
    c.style.setProperty('--d', (Math.random() * 0.9).toFixed(2) + 's');
    c.style.setProperty('--k', kleuren[n % kleuren.length]);
    laag.appendChild(c);
    setTimeout(() => c.remove(), 5000);
  }
}
// Laat een bedrag optellen of aftellen en zwevende bedragen ("+200", "-50") bij de speler zien.
// 'delen' zijn de losse bedragen uit S.fx (bijv. +200 van Start en -24 huur); zonder lijstje zweeft alleen het verschil.
function geldFx(rij, van, naar, delen) {
  const el = rij && rij.querySelector('.c');
  if (!el || rustig()) return;
  const plus = naar > van, t0 = Date.now(), duur = 700;
  fx(el, plus ? 'fx-flits-plus' : 'fx-flits-min', 1200);
  el.textContent = geld(van);
  const t = setInterval(() => {
    const f = Math.min(1, (Date.now() - t0) / duur);
    if (!el.isConnected) return clearInterval(t);
    el.textContent = geld(Math.round(van + (naar - van) * (1 - Math.pow(1 - f, 3))));
    if (f >= 1) { clearInterval(t); el.classList.toggle('neg', naar < 0); }
  }, 40);
  const r = el.getBoundingClientRect();
  (delen && delen.length ? delen.slice(0, 3) : [naar - van]).forEach((d, n) => setTimeout(() => {
    const z = document.createElement('span');
    z.className = 'fx-zweef ' + (d > 0 ? 'plus' : 'min'); z.setAttribute('aria-hidden', 'true');
    z.textContent = (d > 0 ? '+' : '-') + geld(Math.abs(d));
    z.style.cssText = 'position:fixed;z-index:44;pointer-events:none;font-weight:800;text-shadow:0 1px 3px #000c;right:' + Math.max(4, window.innerWidth - r.right) + 'px;top:' + (r.top - 6) + 'px;color:' + (d > 0 ? '#5fe0a5' : '#ff8095');
    document.body.appendChild(z);
    if (z.animate) z.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'translateY(-6px)', opacity: 1, offset: .25 }, { transform: 'translateY(-34px)', opacity: 0 }], { duration: 1500, easing: 'ease-out' });
    setTimeout(() => z.remove(), 1450);
  }, n * 450));
}

function rolAnimatie(d) {
  return new Promise(klaar => {
    const box = $('#dobbel'), el = box.children, nr = animatieNr;
    const eind = () => { box.classList.remove('rol', 'fx-schud'); el[0].textContent = VLAK[d[0] - 1]; el[1].textContent = VLAK[d[1] - 1]; box.setAttribute('aria-label', 'Gegooid: ' + d[0] + ' en ' + d[1]); };
    if (document.hidden) { eind(); return klaar(); }
    box.classList.add('rol', 'fx-schud');
    if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120]);
    geluid('dobbel');
    const t0 = Date.now();
    const t = setInterval(() => {
      if (Date.now() - t0 >= 900 || nr !== animatieNr) {   // op tijd, zodat een tabblad op de achtergrond niet blijft hangen
        clearInterval(t); eind(); fx(el[0], 'fx-stuiter', 700); fx(el[1], 'fx-stuiter', 700);
        return setTimeout(klaar, 450);
      }
      el[0].textContent = VLAK[rnd() - 1]; el[1].textContent = VLAK[rnd() - 1];
    }, 90);
  });
}
// ---- de pion onderweg. Alleen de pion verhuist; de rest van het bord wordt pas daarna getekend.
// Elk vak dat de pion aanraakt wordt als 'niet meer actueel' gemerkt, zodat teken() het daarna opnieuw opbouwt.
const celVan = i => document.querySelector('#cellen .vak[data-i="' + i + '"]');
function zetTok(tok, van, naar) {
  const oud = celVan(van), nieuw = celVan(naar);
  if (!nieuw || !tok.isConnected) return false;
  if (oud) oud.classList.remove('hier');
  nieuw.classList.add('hier');
  nieuw.querySelector('.toks').appendChild(tok);
  getoond[van] = getoond[naar] = null;
  return true;
}
// Loopt n vakken (vooruit, of achteruit bij een negatief getal). Geeft het vak terug waar de pion uitkomt, of null als het afgebroken is.
function loopStappen(tok, van, n, nr) {
  return new Promise(klaar => {
    const totaal = Math.abs(n), richting = n < 0 ? -1 : 1, t0 = Date.now();
    let nu = van, gedaan = 0;
    if (!totaal) return klaar(van);
    const t = setInterval(() => {
      if (nr !== animatieNr) { clearInterval(t); return klaar(null); }
      // het aantal stappen volgt de klok, zodat de pion ook aankomt als het tabblad even op de achtergrond stond
      // (afgerond: de eerste tik valt rond 170 ms en is dan precies een stap; naar beneden afronden plus een gaf er twee)
      const moet = Math.max(gedaan + 1, Math.min(totaal, Math.round((Date.now() - t0) / 170)));
      while (gedaan < moet) {
        const volgend = ((nu + richting) % N + N) % N;
        if (!zetTok(tok, nu, volgend)) { clearInterval(t); return klaar(null); }
        nu = volgend; gedaan++;
      }
      geluid('stap');
      if (gedaan >= totaal) { clearInterval(t); fx(tok, 'fx-stuiter', 700); setTimeout(() => klaar(nu), 450); }
    }, 170);
  });
}
// Een sprong (kaart of afwas): de pion stijgt op, vliegt in een boog over het bord en landt op het nieuwe vak.
function vlieg(tok, van, naar, hoe, nr) {
  return new Promise(klaar => {
    if (van === naar) return klaar(naar);
    if (!tok.isConnected) return klaar(null);
    const a = tok.getBoundingClientRect(), stijl = getComputedStyle(tok);
    const geest = tok.cloneNode(true);
    geest.className = 'tok vlieger'; geest.setAttribute('aria-hidden', 'true');
    geest.style.cssText = 'position:fixed;z-index:15;pointer-events:none;animation:none;margin:0;left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height + 'px;font-size:' + stijl.fontSize
      + ';border-width:' + stijl.borderTopWidth + ';background:' + stijl.backgroundColor + ';box-shadow:0 10px 18px #0009';
    if (!zetTok(tok, van, naar)) return klaar(null);
    const b = tok.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top;
    if (!geest.animate) { fx(tok, 'fx-stuiter', 700); return setTimeout(() => klaar(naar), 450); }
    const duur = Math.round(Math.min(1300, 750 + Math.hypot(dx, dy) * 1.2)), draai = hoe === 'afwas' ? 720 : 360, hoog = Math.max(30, a.height * 1.6);
    document.body.appendChild(geest); tok.style.visibility = 'hidden';
    let af = false;
    const eind = lukt => {
      if (af) return; af = true;
      clearInterval(wacht); geest.remove(); tok.style.visibility = '';
      if (!lukt) return klaar(null);
      fx(tok, 'fx-stuiter', 700); geluid('land'); setTimeout(() => klaar(naar), 450);
    };
    const anim = geest.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', offset: 0, easing: 'ease-out' },
      { transform: 'translate(0,' + -hoog + 'px) scale(2.3) rotate(-14deg)', offset: .22, easing: 'ease-in-out' },
      { transform: 'translate(' + dx * .55 + 'px,' + (dy * .55 - hoog) + 'px) scale(2.7) rotate(' + draai * .6 + 'deg)', offset: .68, easing: 'ease-in' },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1) rotate(' + draai + 'deg)', offset: 1 }], { duration: duur, fill: 'forwards' });
    geluid('vlieg');
    anim.onfinish = () => eind(true);
    const t0 = Date.now(), wacht = setInterval(() => { if (nr !== animatieNr) { try { anim.cancel(); } catch (e) {} eind(false); } else if (Date.now() - t0 > duur + 300) eind(true); }, 100);
  });
}
// Toont tijdens de route de kaart die de pion verder stuurt, en wacht tot hij weggetikt is (of een paar tellen).
function kaartTussendoor(kaart, wie, nr) {
  return new Promise(klaar => {
    const el = $('#kaart'), t0 = Date.now();
    if (!Array.isArray(kaart) || !toonKaartVan(String(kaart[0]), kaart[1], wie, 'tik om verder te gaan', 0)) return klaar(false);
    let open = false;
    const t = setInterval(() => {
      const zichtbaar = !el.classList.contains('hidden');
      open = open || zichtbaar;
      if (nr !== animatieNr || (open && !zichtbaar) || Date.now() - t0 > 6500) {
        clearInterval(t); kaartNr++; venster(el, false);
        setTimeout(() => klaar(nr === animatieNr), 300);
      }
    }, 100);
  });
}
// De hele route van een worp: lopen, en daarna elke sprong uit zet.via (lopen bij 'stappen', vliegen bij 'naar').
async function loopRoute(pid, zet, st) {
  const p = st.players.find(q => q.id === pid);
  if (!p || rustig() || $('#game').classList.contains('hidden')) return;
  const tok = document.querySelector('#cellen .tok[data-p="' + p.k + '"]'), start = tok && tok.closest('.vak');
  if (!start || +start.dataset.i !== zet.van) return;
  const nr = animatieNr, metKaart = zet.via.filter(x => x.kaart);
  let nu = await loopStappen(tok, zet.van, Math.max(0, Math.min(12, zet.stappen | 0)), nr);
  for (const x of zet.via.slice(0, 6)) {
    if (nu == null || nr !== animatieNr) return;
    if (x.kaart) {
      const getoondK = await kaartTussendoor(x.kaart, p.name, nr);
      if (nr !== animatieNr) return;
      // was dit de laatste kaart van de worp, dan hoeft hij straks niet nog een keer in beeld
      if (getoondK && x === metKaart[metKaart.length - 1] && st.card && String(st.card.stapel) === String(x.kaart[0]) && st.card.i === x.kaart[1]) gezien.kaart = Math.max(gezien.kaart, st.card.seq);
    }
    nu = Number.isInteger(x.naar) ? await vlieg(tok, nu, x.naar, x.hoe, nr) : await loopStappen(tok, nu, Math.max(-12, Math.min(12, x.stappen | 0)), nr);
  }
  if (nu != null) posGetoond[pid] = nu;
}
// Zonder route van de spelleider (oud bewaard spel): de pion loopt het gegooide aantal vakken.
// Wie door een kaart of de afwas ergens anders eindigt, springt daarna bij het tekenen.
function loopPion(pid, van, st) {
  const p = st.players.find(q => q.id === pid), stappen = st.dice[0] + st.dice[1];
  if (!p || van == null || rustig() || $('#game').classList.contains('hidden')) return;
  const doel = (van + stappen) % N, soort = C.vakken[doel].type;
  // drie keer dubbel: je gaat meteen naar de afwas, zonder te lopen
  if (p.pos !== doel && soort !== 'kaart' && soort !== 'naarafwas') return;
  const tok = document.querySelector('#cellen .vak[data-i="' + van + '"] .tok[data-p="' + p.k + '"]');
  if (!tok) return;
  return loopStappen(tok, van, stappen, animatieNr).then(nu => { if (nu != null) posGetoond[pid] = nu; });
}

let kaartNr = 0;
function toonKaart() {
  if (!V.card || V.card.seq <= gezien.kaart) return;
  gezien.kaart = V.card.seq;
  toonKaartVan(String(V.card.stapel), V.card.i, V.card.wie, 'tik om te sluiten', 8000);
}
// Laat een kaart zien: eerst even de achterkant, dan de tekst. Sluit vanzelf na 'duur' ms (0 = blijft tot hij gesloten wordt).
function toonKaartVan(stapel, i, wie, sluitTekst, duur) {
  const k = (C.kaarten[stapel] || [])[i], el = $('#kaart'), nr = ++kaartNr;
  if (!k) return false;
  const beeld = k.video ? '<video src="' + esc(k.video) + '" autoplay muted loop playsinline></video>'
    : k.foto ? '<img src="' + esc(k.foto) + '" alt="" style="max-width:100%;max-height:50%;border-radius:12px" onerror="this.remove()">'
    : '<div class="kanim a-' + esc(k.anim || 'stuiter') + '" aria-hidden="true">' + pl(k.ico || '🎉') + '</div>';
  const voorkant = () => {
    if (kaartNr !== nr) return;
    el.innerHTML = '<div class="kaartin ' + esc(stapel) + '"><div class="kstapel">' + esc(stapel) + ' voor ' + esc(wie || '') + '</div>'
      + beeld + '<p>' + esc(k.tekst) + '</p><small>' + (k.van ? 'Ingestuurd door ' + esc(k.van) + ' · ' : '') + esc(sluitTekst) + '</small></div>';
    clearTimeout(toonKaart.t);
    if (duur) toonKaart.t = setTimeout(() => { if (kaartNr === nr) venster(el, false); }, duur);
  };
  // de achterkant is een plaatje van de stapel (img/<stapel>.jpg); ontbreekt dat, dan komt meteen de tekst
  clearTimeout(toonKaart.t);
  if (rustig() || !/^[\w-]+$/.test(stapel)) { voorkant(); venster(el, true); return true; }
  const im = new Image();
  let gedaan = false;
  const door = () => { if (!gedaan && kaartNr === nr) { gedaan = true; voorkant(); venster(el, true); } };
  im.onload = () => {
    if (gedaan || kaartNr !== nr) return;
    el.innerHTML = '<div class="kaartin achterkant ' + esc(stapel) + '" style="padding:0;overflow:hidden"><img src="img/' + esc(stapel) + '.jpg" alt="" style="width:100%;height:100%;max-width:none;max-height:none;object-fit:cover;border:0;border-radius:0"></div>';
    venster(el, true);
    setTimeout(door, 1100);
  };
  im.onerror = door;
  setTimeout(door, 1500);   // nooit blijven wachten op een plaatje
  im.src = 'img/' + stapel + '.jpg';
  return true;
}

function plek(i) {
  const z = N / 4;
  if (i <= z) return [z + 1, z + 1 - i];
  if (i <= 2 * z) return [z + 1 - (i - z), 1];
  if (i <= 3 * z) return [1, 1 + (i - 2 * z)];
  return [1 + (i - 3 * z), z + 1];
}
const kleurVan = id => { const p = V.players.find(q => q.id === id); return p ? KLEUREN[p.k] : '#888'; };

let kasGetoond = {}, bordGetoond = null, potGetoond = null, posGetoond = {}, bodGetoond = null;
const getoond = [];   // per vak wat er nu op het scherm staat, zodat alleen gewijzigde vakken opnieuw getekend worden
function teken() {
  if (!V) return;
  const ik = V.players.find(p => p.id === me);
  document.querySelectorAll('.nodig').forEach(b => b.classList.toggle('hidden', !isHost || LOKAAL));
  if (V.phase === 'lobby') {
    toon('lobby'); document.title = C.titel; logGemeld = heleLog.length; kasGetoond = {}; bordGetoond = null; posGetoond = {};
    vorigBeeld = ik ? { cash: ik.cash, skip: 0, failliet: false, beurt: false, turn: -1, phase: 'lobby', rol: V.rollSeq, trade: '', weg: '' } : null;
    return tekenLobby(ik);
  }
  toon('game');
  const cur = V.players[V.turn], spelend = V.phase === 'play';
  const mijnBeurt = !!ik && spelend && cur.id === me && !ik.bankrupt;
  // bord
  const cellen = $('#cellen');
  if (cellen.children.length !== N) { cellen.innerHTML = C.vakken.map(() => '<div></div>').join(''); getoond.length = 0; }
  C.vakken.forEach((v, i) => {
    const [r, c] = plek(i), o = V.owner[i], l = V.level[i] || 0, eig = o != null ? V.players.find(p => p.id === o) : null;
    const hier = V.players.filter(p => p.pos === i && !p.bankrupt);
    const toks = hier.map(p => '<span class="tok" data-p="' + p.k + '" style="color:' + KLEUREN[p.k] + '">' + PION + '</span>').join('');
    const zeg = v.naam + (v.prijs ? (eig ? ', van ' + eig.name + (l ? ', ' + l + ' ' + C.upgradeNaam + (l > 1 ? 's' : '') : '') : ', te koop voor ' + geld(v.prijs)) : '')
      + (hier.length ? '. Hier staat: ' + hier.map(p => p.name).join(', ') : '');
    const html = '<div class="vak t-' + v.type + (i % (N / 4) === 0 ? ' hoek' : '') + (o != null ? ' bezit' : '') + (cur && cur.pos === i && spelend ? ' hier' : '') + '"'
      + ' data-i="' + i + '" role="button" tabindex="0" aria-label="' + esc(zeg) + '" style="grid-row:' + r + ';grid-column:' + c + ';' + (v.groep ? '--g:' + C.groepen[v.groep].kleur + ';' : '') + (o != null ? '--o:' + kleurVan(o) : '') + '">'
      + (v.groep ? '<div class="strip"></div>' : '') + (l ? '<div class="lvl" style="--n:' + l + '">' + '●'.repeat(l) + '</div>' : '')
      + '<div class="ico">' + pl(v.ico) + '</div><div class="nm' + (Math.max(...kortNaam(v).split(/[ -]/).map(w => w.length)) > 11 ? ' lang' : '') + '">' + esc(kortNaam(v)) + '</div>' + (v.prijs ? '<div class="pr">' + geld(v.prijs) + '</div>' : '')
      + '<div class="toks">' + toks + '</div></div>';
    if (getoond[i] !== html) {
      const oud = cellen.children[i], focus = document.activeElement === oud;
      oud.outerHTML = html; getoond[i] = html;
      if (focus) cellen.children[i].focus();
    }
  });
  V.players.forEach(p => {   // wie sinds het vorige beeld verplaatst is (kaart, afwas), stuitert op zijn nieuwe vak
    if (posGetoond[p.id] != null && posGetoond[p.id] !== p.pos && !p.bankrupt) fx(cellen.querySelector('.tok[data-p="' + p.k + '"]'), 'fx-stuiter', 700);
    posGetoond[p.id] = p.pos;
  });
  const bordNu = C.vakken.map((v, i) => (V.owner[i] || '') + '/' + (V.level[i] || 0));
  if (bordGetoond) bordNu.forEach((s, i) => { if (s !== bordGetoond[i]) fx(cellen.children[i], 'fx-pop', 700); });
  bordGetoond = bordNu;
  if (potGetoond !== V.pot) { if (potGetoond != null) fx($('#pot'), 'fx-stuiter', 900); potGetoond = V.pot; }
  if (!bezigMetRol) { $('#dobbel').children[0].textContent = VLAK[V.dice[0] - 1]; $('#dobbel').children[1].textContent = VLAK[V.dice[1] - 1]; }
  $('#pot').textContent = [V.phase === 'end' ? 'Het spel is afgelopen' : 'ronde' in V ? (laatsteRonde(V) ? 'Laatste ronde!' : 'Ronde ' + V.ronde + (V.maxRondes > 0 ? ' van ' + V.maxRondes : '')) + (keerHuur(V) > 1 ? ' Alle huur telt ' + keerHuur(V) + ' keer' : '') : '', V.pot ? 'Cadeaupot: ' + geld(V.pot) : ''].filter(Boolean).join(' · ');
  $('#bStop').classList.toggle('hidden', !(isHost && spelend && 'eind' in V));
  $('#log').innerHTML = V.log.length ? V.log.slice(-6).reverse().map(t => '<div>' + esc(t) + '</div>').join('') : '<div>Hier lees je straks wat er gebeurt.</div>';
  // spelers
  $('#spelers').innerHTML = V.players.map((p, n) => {
    const bezit = Object.values(V.owner).filter(o => o === p.id).length;
    const extra = p.bankrupt ? 'failliet, kijkt mee' : !p.on ? 'verbinding kwijt' : (p.skip ? 'afwasdienst: slaat een beurt over' : bezit + (bezit === 1 ? ' plek' : ' plekken')) + (p.door ? ' · ' + p.door + ' keer opnieuw begonnen' : '');
    const aan = n === V.turn && spelend;
    return '<div class="sp' + (aan ? ' aan' : '') + (p.bankrupt || !p.on ? ' weg' : '') + '"' + (aan ? ' aria-current="true"' : '') + '>'
      + '<div class="tk" style="color:' + KLEUREN[p.k] + '" aria-hidden="true">' + PION + '</div>'
      + '<div class="n">' + esc(p.name) + (p.id === me ? ' (jij)' : '') + (aan ? ' · aan de beurt' : '') + '<small>' + extra + '</small></div>'
      + '<div class="c' + (p.cash < 0 ? ' neg' : '') + '">' + geld(p.cash) + '</div></div>';
  }).join('') || '<div class="klein">Nog geen spelers.</div>';
  // redenen van de laatste geldwijzigingen (V.fx), als die bij deze stand nieuw zijn
  const fxNieuw = V.fx && Array.isArray(V.fx.lijst) && V.fx.seq !== gezien.fx ? V.fx.lijst : null;
  if (V.fx) gezien.fx = V.fx.seq;
  const kasNu = {};
  V.players.forEach((p, n) => {
    kasNu[p.id] = p.cash;
    if (kasGetoond[p.id] == null || kasGetoond[p.id] === p.cash) return;
    const delen = fxNieuw ? fxNieuw.filter(e => e.pid === p.id).map(e => e.d) : [];
    geldFx($('#spelers').children[n], kasGetoond[p.id], p.cash, delen.reduce((t, d) => t + d, 0) === p.cash - kasGetoond[p.id] ? delen : null);
  });
  kasGetoond = kasNu;
  // actiebalk: wie is er aan de beurt en wat moet JIJ nu doen
  const mijnPlekken = ik ? Object.values(V.owner).filter(o => o === me).length : 0;
  const BEZITKNOP = ik && !ik.bankrupt ? '<button class="sec" data-bezit>Mijn bezit (' + mijnPlekken + ')</button>' : '';
  const afkoop = instelling('afkoop', 50);
  const AFKOOPKNOP = ik && 'ronde' in V && ik.skip > 0 && !ik.bankrupt && ik.cash >= afkoop ? '<button class="sec" data-act="afkoop">Afwas afkopen (' + geld(afkoop) + ' in de cadeaupot)</button>' : '';
  const extraKnoppen = ruil => '<div class="rij">' + BEZITKNOP + (ruil ? RUILKNOP : '') + '</div>' + AFKOOPKNOP;
  let h = '';
  if (V.phase === 'end') {
    h = '<img class="sfeerbeeld" src="img/vak/trofee.webp" alt="" onerror="this.remove()">'
      + '<div class="beurt winst"><b>' + esc(V.winner) + '</b> wint het spel!</div>'
      + (Array.isArray(V.eind) && V.eind.length ? '<div class="hint" style="text-align:left"><b>Eindstand</b> (geld + plekken + ' + esc(C.upgradeNaam) + 's)'
        + V.eind.map((r, n) => '<div>' + (n + 1) + '. ' + esc(r.name) + (r.id === me ? ' (jij)' : '') + ' · ' + (r.uit ? 'failliet' : geld(r.w)) + '</div>').join('') + '</div>' : '')
      + (isHost ? '<button data-act="opnieuw">Nog een keer spelen</button>' : '<div class="hint">De spelleider kan een nieuw spel starten.</div>');
  } else if (!ik) {
    h = '<div class="beurt"><b>Je kijkt mee.</b></div><div class="hint">Je speelt in dit spel niet mee. ' + esc(cur.name) + ' is aan de beurt.</div>';
  } else if (ik.bankrupt) {
    h = '<div class="beurt">Je bent <b>failliet</b> en kijkt verder mee.</div><div class="hint">' + esc(cur.name) + ' is aan de beurt. Bij een volgend spel doe je gewoon weer mee.</div>';
    if (isHost) h += '<button class="sec" data-act="force">Beurt van ' + esc(cur.name) + ' overslaan</button>';
  } else if (!mijnBeurt) {
    const wat = V.stage === 'veiling' ? 'Er loopt een veiling: je mag meebieden.' : V.stage === 'buy' ? 'Die denkt na over ' + esc(C.vakken[cur.pos].naam) + '.'
      : V.stage === 'roll' ? 'Die mag nu gooien.' : 'Die rondt de beurt af.';
    h = '<div class="beurt"><b>' + esc(cur.name) + '</b> is aan de beurt' + (cur.on ? '' : ' (verbinding kwijt)') + '</div>'
      + '<div class="hint">' + wat + (ik.skip ? ' Jij hebt afwasdienst en slaat je volgende beurt over' + (AFKOOPKNOP ? ', tenzij je hem afkoopt.' : '.') : ' Jij hoeft nu niets te doen.') + '</div>' + extraKnoppen(false);
    if (isHost) h += '<button class="sec" data-act="force">Beurt van ' + esc(cur.name) + ' overslaan</button>';
  } else if (V.trade) {
    h = '<div class="beurt">Wachten op antwoord van <b>' + esc((V.players.find(p => p.id === V.trade.to) || {}).name || '?') + '</b> op je ruilvoorstel</div><button class="sec" data-act="ruilnee">Voorstel intrekken</button>';
  } else if (V.stage === 'roll') {
    h = '<div class="beurt"><b>Jij bent aan de beurt!</b></div>'
      + (V.doubles > 0 ? '<div class="hint">Je gooide dubbel: je mag nog een keer.</div>' : '')
      + '<button data-act="roll">Gooi' + (schudAan ? ' (of schud je telefoon)' : ' de dobbelstenen') + '</button>' + extraKnoppen(true);
  } else if (V.stage === 'veiling') {
    h = '<div class="beurt">De veiling loopt…</div><div class="hint">Daarna gaat jouw beurt verder.</div>';
  } else if (V.stage === 'buy') {
    const v = C.vakken[ik.pos];
    h = '<div class="beurt">Je staat op ' + pl(v.ico) + ' <b>' + esc(v.naam) + '</b>. Die is nog vrij.</div>'
      + '<button data-act="buy">Koop voor ' + geld(v.prijs) + '</button><button class="sec" data-act="pass">Niet kopen (dan wordt hij geveild)</button>'
      + '<div class="hint">Je hebt ' + geld(ik.cash) + '. Na het kopen houd je ' + geld(ik.cash - v.prijs) + ' over.</div>';
  } else if (ik.cash < 0) {
    const eiser = ik.schuld ? V.players.find(p => p.id === ik.schuld) : null, door = metRondes(V);
    const kanNog = typeof verkoopWaarde !== 'function' || verkoopWaarde(V, me) + ik.cash >= 0;
    h = '<div class="beurt">Je staat <b>' + geld(-ik.cash) + ' rood</b>' + ('schuld' in ik ? (eiser ? ' bij ' + esc(eiser.name) : ' bij de bank') : '') + '.</div>'
      + '<div class="hint">' + (mijnPlekken ? 'Verkoop ' + esc(C.upgradeNaam) + 's of plekken via Mijn bezit, of ruil, tot je weer boven nul staat.' + (kanNog ? '' : ' Let op: ook als je alles verkoopt, kom je er niet uit. Alleen een goede ruil kan je nog redden.') : 'Je hebt niets meer om te verkopen. Probeer te ruilen, of geef op.') + '</div>'
      + (door ? '<div class="hint">Geef je op, dan ' + (eiser ? 'gaan je plekken naar ' + esc(eiser.name) : 'komen je plekken weer vrij') + ' en begin je opnieuw met ' + geld(instelling('doorstart', 300)) + '.</div>' : '')
      + extraKnoppen(true) + '<button class="rood" data-act="bankrupt">' + (door ? 'Ik geef op en begin opnieuw' : 'Ik geef op (failliet)') + '</button>';
  } else {
    h = '<div class="beurt"><b>Klaar met je beurt?</b></div><button data-act="end">Beurt klaar</button>'
      + '<div class="hint">' + (ik.skip ? 'Je hebt afwasdienst: je slaat je volgende beurt over. ' : '') + 'Je kunt eerst nog ' + esc(C.upgradeNaam) + 's ophangen (Mijn bezit) of ruilen.</div>' + extraKnoppen(true);
  }
  $('#actie').innerHTML = h;
  tekenVakRegel(ik, cur);
  document.title = (mijnBeurt ? '● Jij bent aan de beurt · ' : '') + C.titel;
  // veiling: iedereen ziet hetzelfde venster en kan bieden
  const au = V.auction, vv = $('#veiling');
  if (au && spelend) {
    const v = C.vakken[au.i], leider = V.players.find(p => p.id === au.leader);
    const meedoen = ik && !ik.bankrupt && !au.uit.includes(me);
    let kn;
    if (!ik) kn = '<div class="hint">Je kijkt mee en kunt niet bieden.</div>';
    else if (!meedoen) kn = '<div class="hint">Je doet niet (meer) mee met deze veiling. Even wachten tot de anderen klaar zijn.</div>';
    else if (au.leader === me) kn = '<div><b>Jij hebt het hoogste bod.</b> Wachten op de anderen…</div>';
    else kn = '<div>Hoeveel bied je erbovenop?</div><div class="rij">' + [10, 50, 100].map(n => '<button data-act="bod" data-n="' + n + '" ' + (au.bid + n > ik.cash ? 'disabled' : '') + ' aria-label="Bied ' + esc(geld(au.bid + n)) + '">+' + n + '</button>').join('') + '</div>'
      + '<button class="sec" data-act="veilpas">Ik pas</button>';
    const wachten = V.players.filter(p => !p.bankrupt && !au.uit.includes(p.id) && p.id !== au.leader).map(p => p.name);
    vv.innerHTML = '<div class="venster"><img class="sfeerbeeld" src="img/vak/hamer.webp" alt="" onerror="this.remove()"><div class="kop" style="' + (v.groep ? 'background:' + C.groepen[v.groep].kleur : '') + '">Veiling: ' + pl(v.ico) + ' ' + esc(v.naam) + '</div><div class="in">'
      + '<div>Normale prijs: ' + geld(v.prijs) + (ik ? ' · jij hebt ' + geld(ik.cash) : '') + '</div>'
      + '<div class="bod" role="status"><b>' + (au.bid ? geld(au.bid) : 'Nog geen bod') + '</b>' + (leider ? ' door ' + esc(leider.name) + (leider.id === me ? ' (jij)' : '') : '') + '</div>'
      + kn
      + '<div class="hint">' + (wachten.length ? 'Nog aan zet: ' + esc(wachten.join(', ')) + '. Wie het hoogste bod heeft als de rest past, krijgt de plek.' : '') + '</div>'
      + '<div class="hint" id="veilTel" role="timer"></div>'
      + (isHost ? '<button class="sec" data-act="force">Veiling nu afronden (spelleider)</button>' : '') + '</div></div>';
    venster(vv, true);
    if (bodGetoond !== au.i + '/' + au.bid) { if (bodGetoond != null && au.bid) fx(vv.querySelector('.bod'), 'fx-pop', 600); bodGetoond = au.i + '/' + au.bid; }
    veilTik();
  } else { venster(vv, false); bodGetoond = null; }
  // ruilvoorstel voor mij?
  const tr = V.trade, rv = $('#ruilVraag');
  if (tr && tr.to === me && spelend) {
    const van = (V.players.find(p => p.id === tr.from) || {}).name || '?';
    rv.innerHTML = '<div class="venster"><div class="kop">Ruilvoorstel van ' + esc(van) + '</div><div class="in">'
      + '<div><b>Jij krijgt:</b> ' + esc(ruilTekst(tr.give, tr.mg)) + '</div><div><b>Jij geeft:</b> ' + esc(ruilTekst(tr.get, tr.mv)) + '</div>'
      + '<button data-act="ruilja">Akkoord, ruilen</button><button class="sec" data-act="ruilnee">Nee, bedankt</button></div></div>';
    venster(rv, true);
  } else venster(rv, false);
  if (!mijnBeurt || V.trade) venster($('#ruilModal'), false);
  if (openVak != null) tekenVak();
  if (!$('#bezitModal').classList.contains('hidden')) tekenBezit();
  if (!$('#logModal').classList.contains('hidden')) tekenLog();
  meldNieuws(ik, cur, mijnBeurt, fxNieuw);
  plaatsMeldingen();
}

// Op een smal bord (telefoon) staan er geen namen en prijzen in de vakken. Daarom staat onder het bord een vaste regel
// met het vak waar je pion staat, of het vak dat je net aantikte. Tik je op de regel, dan opent het vakvenster.
let kijkVak = null, kijkBij = '';
function tekenVakRegel(ik, cur) {
  const el = $('#vakRegel');
  if (!el || !V) return;
  const sleutel = V.turn + '/' + V.rollSeq + '/' + V.phase;
  if (sleutel !== kijkBij) { kijkBij = sleutel; kijkVak = null; }      // na een worp of een nieuwe beurt weer je eigen vak
  const wie = ik && !ik.bankrupt ? ik : cur;
  const i = kijkVak != null ? kijkVak : wie ? wie.pos : null, v = i != null ? C.vakken[i] : null;
  if (!v) { el.classList.add('hidden'); return; }
  const o = V.owner[i], eig = o != null ? V.players.find(p => p.id === o) : null;
  const kop = kijkVak != null ? 'Aangetikt' : wie === ik ? 'Je staat op' : wie.name + ' staat op';
  let rest = '';
  if (v.prijs) rest = o == null ? ' · ' + geld(v.prijs) + ' · vrij' : ' · van ' + (o === me ? 'jou' : eig ? eig.name : '?') + ' · huur ' + geld(huur(V, i));
  else if (v.type === 'belasting' && v.bedrag) rest = ' · betaal ' + geld(v.bedrag);
  el.innerHTML = '<span>' + esc(kop) + ':</span> <b>' + pl(v.ico) + ' ' + esc(v.naam) + '</b>' + esc(rest);
  el.dataset.vak = i; el.classList.remove('hidden');
  el.setAttribute('aria-label', kop + ': ' + v.naam + rest + '. Tik voor details.');
}
// het bord is 'smal' onder 520 px: dan toont style.css alleen iconen in de vakken en komt de regel hierboven in beeld
function meetBord() {
  const b = $('#bord').clientWidth;
  document.body.classList.toggle('smalbord', b > 0 && b < 520);
}
if (window.ResizeObserver) new ResizeObserver(meetBord).observe($('#bord'));
window.addEventListener('resize', meetBord);

// Veiling: gebeurt er een tijdje niets (geen bod, niemand past), dan rondt het toestel van de spelleider hem af.
// De klok loopt bij de spelleider. Bij elke wijziging van de veiling staat in de stand hoeveel tellen er nog zijn
// (auction.rest); elk toestel telt af vanaf het moment dat het die stand ontvangt, zodat iedereen hetzelfde ziet.
// Wie later binnenkomt krijgt de rest van dat moment: de spelleider houdt auction.rest elke tel bij.
const veilDuur = () => Math.max(5, Math.floor(instelling('veilTijd', 20)));
let veil = { sig: '', eind: 0 };         // dit toestel: welke veiling, en tot wanneer de klok loopt
let veilHost = { sig: '', eind: 0 };     // alleen bij de spelleider
const veilSig = au => au ? au.i + '/' + (Number.isInteger(au.n) ? 'n' + au.n : au.bid + '/' + au.leader + '/' + au.uit.length) : '';
function veilHostBij() {
  if (!isHost || !S) return;
  const au = S.phase === 'play' ? S.auction : null;
  if (!au) { veilHost = { sig: '', eind: 0 }; return; }
  const sig = veilSig(au), nu = Date.now();
  if (sig !== veilHost.sig) veilHost = { sig, eind: nu + (au.rest > 0 ? Math.min(au.rest, 600) : veilDuur()) * 1000 };
  au.rest = Math.max(0, Math.ceil((veilHost.eind - nu) / 1000));
}
function veilOntvang(st) {
  const au = st.phase === 'play' ? st.auction : null;
  if (!au) { veil = { sig: '', eind: 0 }; return; }
  const sig = veilSig(au);
  if (Number.isFinite(au.rest)) veil = { sig, eind: Date.now() + au.rest * 1000 };
  else if (sig !== veil.sig) veil = { sig, eind: Date.now() + veilDuur() * 1000 };      // spelleider met een oudere versie: zelf tellen
}
function veilTik() {
  veilHostBij();
  if (!veil.sig || !V || !V.auction || V.phase !== 'play') return;
  const over = Math.max(0, Math.ceil((veil.eind - Date.now()) / 1000)), el = $('#veilTel');
  const tekst = over > 0 ? 'Nog ' + over + (over === 1 ? ' tel' : ' tellen') + (V.auction.leader ? ', dan is hij verkocht.' : ' om te bieden.') : 'De veiling wordt afgerond…';
  if (el && el.textContent !== tekst) { el.textContent = tekst; el.classList.toggle('haast', over > 0 && over <= 5); }
  if (isHost && over === 0 && S && S.auction && veilSig(S.auction) === veil.sig && !bezigMetRol) { veil = { sig: '', eind: 0 }; doe({ t: 'force' }); }
}
setInterval(veilTik, 250);

// ---------------------------------------------------------------- vensters, bevestigen, toetsenbord
// Opent of sluit een venster. Bij openen gaat de focus naar het venster, bij sluiten terug naar waar je was.
function venster(el, open) {
  const was = !el.classList.contains('hidden');
  if (open === was) return;
  el.classList.toggle('hidden', !open);
  if (open) {
    el.terugNaar = document.activeElement;
    fx(el.querySelector('.venster'), 'fx-draai-in', 700);
    const eerst = el.querySelector('button:not([disabled]),select,input,[tabindex]');
    if (eerst) { try { eerst.focus({ preventScroll: true }); } catch (e) {} }
  } else {
    if (el.terugNaar && el.terugNaar.isConnected) { try { el.terugNaar.focus({ preventScroll: true }); } catch (e) {} }
    if (melding.tekst && melding.bij === el.id) { clearTimeout(melding.t); melding.tekst = ''; melding.bij = null; }      // de melding hoorde bij dit venster
  }
  plaatsMeldingen();
}
// eigen bevestigingsvraag (in plaats van het kale venster van de browser)
function vraag(tekst, ja, nee) {
  return new Promise(klaar => {
    const el = $('#vraagModal');
    if (el.antwoord) el.antwoord(false);
    $('#vraagTekst').textContent = tekst;
    $('#vraagJa').textContent = ja || 'Ja'; $('#vraagNee').textContent = nee || 'Nee, terug';
    el.antwoord = x => { el.antwoord = null; venster(el, false); klaar(x); };
    venster(el, true); $('#vraagNee').focus();
  });
}
$('#vraagJa').onclick = () => { const el = $('#vraagModal'); if (el.antwoord) el.antwoord(true); };
$('#vraagNee').onclick = () => { const el = $('#vraagModal'); if (el.antwoord) el.antwoord(false); };
function sluitBovenste() {
  const v = $('#vraagModal');
  if (!v.classList.contains('hidden')) { if (v.antwoord) v.antwoord(false); return true; }
  for (const id of ['regelsModal', 'logModal', 'kaart', 'vakModal', 'ruilModal', 'bezitModal', 'nodigModal']) {
    const el = $('#' + id);
    if (el.classList.contains('hidden')) continue;
    if (id === 'vakModal') openVak = null;
    if (id === 'kaart') { clearTimeout(toonKaart.t); kaartNr++; }
    if (id === 'nodigModal') { sluitNodig(); return true; }
    venster(el, false); return true;
  }
  return false;
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (sluitBovenste()) e.preventDefault(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.vak,#log')) { e.preventDefault(); e.target.click(); return; }
  if (e.key === 'Tab') {   // focus blijft binnen het bovenste venster
    const open = [...document.querySelectorAll('.overlay:not(.hidden)')];
    if (!open.length) return;
    const top = open.find(x => x.id === 'vraagModal') || open[open.length - 1];
    const f = [...top.querySelectorAll('button:not([disabled]),select,input,a[href],[tabindex="0"]')].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (!top.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
    else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

// ---------------------------------------------------------------- meldingen, geluid en trillen
// Hoogstens twee meldingen tegelijk. De uitslag ('win') staat altijd alleen: hij haalt de rest weg en houdt nieuwe tegen.
function toast(titel, tekst, soort) {
  const bak = $('#toasts'), win = /\bwin\b/.test(soort || '');
  if (!win && bak.querySelector('.win')) return;
  if (win) bak.textContent = '';
  const el = document.createElement('div');
  el.className = 'toast' + (soort ? ' ' + soort : '');
  el.innerHTML = '<b>' + esc(titel) + '</b>' + (tekst ? '<span>' + esc(tekst) + '</span>' : '');
  while (bak.children.length >= 2) bak.firstChild.remove();
  bak.appendChild(el);
  plaatsMeldingen();
  setTimeout(() => { el.classList.add('weg'); setTimeout(() => { el.remove(); plaatsMeldingen(); }, 450); }, win ? 6000 : tekst ? 5000 : 3200);
}
let geluidAan = localStorage.jubGeluid !== 'uit', audio = null;
function geluid(soort) {
  if (!geluidAan) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    audio = audio || new AC();
    if (audio.state === 'suspended') audio.resume();
    if (audio.state !== 'running' && soort === 'stap') return;
    const toon1 = (hz, start, duur, vol, vorm) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + start;
      o.type = vorm || 'sine'; o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + duur + 0.02);
    };
    if (soort === 'beurt') { toon1(660, 0, .18, .18); toon1(880, .16, .28, .18); }
    else if (soort === 'plus') { toon1(880, 0, .1, .14); toon1(1320, .09, .22, .14); }
    else if (soort === 'min') { toon1(330, 0, .16, .16, 'triangle'); toon1(220, .14, .3, .16, 'triangle'); }
    else if (soort === 'stap') toon1(520, 0, .05, .05, 'triangle');
    else if (soort === 'dobbel') [0, .09, .18, .27, .36, .5, .68].forEach((s, n) => toon1(180 + (n * 53) % 140, s, .05, .08, 'square'));
    else if (soort === 'vlieg') [330, 440, 587, 784, 1047].forEach((hz, n) => toon1(hz, n * .09, .16, .09, 'triangle'));
    else if (soort === 'land') { toon1(300, 0, .12, .14, 'triangle'); toon1(450, .08, .14, .1); }
    else if (soort === 'win') [523, 659, 784, 1047].forEach((hz, n) => toon1(hz, n * .14, .3, .16));
    else toon1(700, 0, .08, .1);
  } catch (e) {}
}
const tril = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
function tekenGeluidKnop() {
  document.querySelectorAll('[data-geluid]').forEach(b => { b.textContent = geluidAan ? 'Geluid aan' : 'Geluid uit'; b.setAttribute('aria-pressed', geluidAan); });
}
tekenGeluidKnop();

// Het volledige logboek: de spelleider stuurt alleen de laatste regels mee, dus dit toestel onthoudt zelf alles wat het gezien heeft.
let heleLog = [], logGemeld = 0;
// wie later aanhaakt krijgt het logboek van de spelleider, zodat iedereen hetzelfde terugleest
function neemLogOver(l) { if (Array.isArray(l) && l.length > heleLog.length) { heleLog = l.map(String); logGemeld = heleLog.length; } }
function werkLogBij(nieuw) {
  if (!nieuw.length) { heleLog = []; logGemeld = 0; return; }
  for (let o = Math.min(heleLog.length, nieuw.length); o >= 0; o--) {
    if (heleLog.slice(heleLog.length - o).every((t, n) => t === nieuw[n])) { heleLog.push(...nieuw.slice(o)); break; }
  }
  if (heleLog.length > 2000) { const weg = heleLog.length - 2000; heleLog.splice(0, weg); logGemeld = Math.max(0, logGemeld - weg); }
}
function tekenLog() {
  $('#logIn').innerHTML = '<div class="kop">Logboek</div><div class="in">'
    + (heleLog.length ? '<div class="hint">Het nieuwste staat bovenaan.</div><div class="loglijst" tabindex="0">' + heleLog.slice().reverse().map(t => '<div>' + esc(t) + '</div>').join('') + '</div>'
      : '<div>Er is nog niets gebeurd. Zodra het spel loopt, lees je hier alles terug.</div>')
    + '<button class="sec" data-dicht="logModal">Sluiten</button></div>';
}

// Zegt in gewone woorden waarom er geld bij of af ging (een regel uit V.fx).
function fxReden(e) {
  const plus = e.d > 0, v = Number.isInteger(e.vak) ? C.vakken[e.vak] : null, vak = v ? v.naam : '';
  const ander = e.van ? (V.players.find(p => p.id === e.van) || {}).name || 'een speler' : '';
  switch (e.r) {
    case 'start': return 'Langs ' + C.vakken[0].naam;
    case 'steun': return 'Steun voor de hekkensluiter';
    case 'huur': return (plus ? 'Huur van ' : 'Huur aan ') + ander + (vak ? ' voor ' + vak : '');
    case 'kaart': return ander ? (plus ? 'Kaart: van ' : 'Kaart: aan ') + ander : 'Kaart';
    case 'pot': return plus ? 'Je wint de cadeaupot!' : 'In de cadeaupot';
    case 'koop': return (vak || 'Plek') + ' gekocht';
    case 'veiling': return (vak || 'Plek') + ' gewonnen op de veiling';
    case 'ruil': return 'Ruil met ' + ander;
    case 'afkoop': return 'Afwas afgekocht';
    case 'slinger': return hoofd(C.upgradeNaam) + ' opgehangen' + (vak ? ' bij ' + vak : '');
    case 'verkoop': return vak ? 'Verkoop: ' + vak : 'Verkocht aan de bank';
    default: return '';
  }
}
function fxTekst(lijst) {
  // een kaart waarbij iedereen betaalt of krijgt: een regel in plaats van een per speler
  const rond = lijst.filter(e => e.r === 'kaart' && e.van), rest = rond.length > 1 ? lijst.filter(e => !rond.includes(e)) : lijst;
  const delen = rest.map(e => [fxReden(e), e.d]);
  if (rond.length > 1) delen.push([rond[0].d > 0 ? 'Kaart: van iedereen' : 'Kaart: aan iedereen', rond.reduce((t, e) => t + e.d, 0)]);
  const goed = delen.filter(x => x[0]);
  return goed.slice(0, 3).map(x => x[0] + (goed.length > 1 ? ' ' + (x[1] > 0 ? '+' : '-') + geld(Math.abs(x[1])) : '')).join(' · ') + (goed.length > 3 ? ' · …' : '');
}
// Vergelijkt wat er nu op het scherm komt met het vorige beeld en vertelt jou wat er voor jou veranderd is.
// De reden van een geldwijziging komt uit V.fx (fxLijst); ontbreekt die of klopt hij niet met het verschil
// (oudere spelleider, of een stand gemist), dan wordt de reden zoals vroeger uit het logboek gehaald.
let vorigBeeld = null;
function meldNieuws(ik, cur, mijnBeurt, fxLijst) {
  const nieuweRegels = heleLog.slice(logGemeld); logGemeld = heleLog.length;
  const nu = { cash: ik ? ik.cash : 0, skip: ik ? ik.skip : 0, failliet: ik ? ik.bankrupt : false, beurt: mijnBeurt && V.stage === 'roll' && !V.trade, turn: V.turn, phase: V.phase, rol: V.rollSeq,
    trade: V.trade ? V.trade.from + '>' + V.trade.to : '', weg: V.players.filter(p => p.bankrupt).map(p => p.id).join() };
  const was = vorigBeeld; vorigBeeld = nu;
  if (!was) return;
  if (nu.phase === 'end' && was.phase !== 'end') { confetti(56); fx($('#actie'), 'fx-pop', 700); }
  else if ((fxLijst && fxLijst.some(e => (e.r === 'pot' && e.d > 0) || e.r === 'veiling')) || nieuweRegels.some(t => /wint de cadeaupot|wint de veiling/.test(t))) confetti(28);
  if (!ik) return;
  const overMij = nieuweRegels.filter(t => t.includes(ik.name));
  if (nu.phase === 'end' && was.phase !== 'end') { toast('' + V.winner + ' wint het spel!', '', 'plus win'); geluid('win'); tril([100, 60, 100, 60, 250]); return; }
  if (nu.phase !== 'play') return;
  const d = nu.cash - was.cash, mijnFx = fxLijst ? fxLijst.filter(e => e.pid === me) : [];
  const klopt = mijnFx.length > 0 && mijnFx.reduce((t, e) => t + e.d, 0) === d;
  const doorstart = overMij.filter(t => t.includes(ik.name + ' maakt een doorstart')).pop();
  const opnieuw = klopt ? mijnFx.some(e => e.r === 'doorstart') : !!doorstart;
  if (d && !nu.failliet && !opnieuw) {
    const waarom = klopt ? fxTekst(mijnFx) : overMij.filter(t => !/ gooit \d| maakt een doorstart/.test(t)).slice(-2).join(' · ');
    toast(d > 0 ? 'Je krijgt ' + geld(d) : 'Je betaalt ' + geld(-d), waarom, d > 0 ? 'plus' : 'min');
    geluid(d > 0 ? 'plus' : 'min'); if (d < 0) tril(140);
  }
  if (opnieuw) toast('Nieuwe start', doorstart || 'Je begint opnieuw met ' + geld(nu.cash) + '.');
  if (nu.skip > was.skip) { toast('Afwasdienst!', 'Je slaat je volgende beurt over.', 'min'); tril([80, 50, 80]); }
  if (nu.failliet && !was.failliet) toast('Je bent failliet', 'Je kijkt verder mee met de anderen.', 'min');
  if (was.trade && !nu.trade && was.trade.startsWith(me + '>')) {
    const r = nieuweRegels.filter(t => /^Ruil!|wijst de ruil af|kan niet meer doorgaan/.test(t)).pop();
    if (r) toast(r.startsWith('Ruil!') ? 'Ruil gelukt' : 'Ruil gaat niet door', r, r.startsWith('Ruil!') ? 'plus' : '');
  }
  if (nu.weg !== was.weg && !(nu.failliet && !was.failliet)) {
    const r = nieuweRegels.filter(t => t.includes('is failliet')).pop(); if (r) toast(r);
  }
  if (nu.beurt && (!was.beurt || was.turn !== nu.turn || was.rol !== nu.rol)) {
    const weer = V.doubles > 0;
    toast(weer ? 'Dubbel! Gooi nog een keer' : 'Jij bent aan de beurt!');
    fx($('#actie [data-act="roll"]'), 'fx-stuiter', 900);
    geluid('beurt'); if (!weer) tril([90, 60, 90]);
  }
}

const RUILKNOP = '<button class="sec" id="bRuil">Ruilen</button>';
function tekenRuil(met) {
  const anderen = V.players.filter(p => p.id !== me && !p.bankrupt);
  if (!anderen.length) return melding('Er is niemand om mee te ruilen.');
  met = anderen.some(p => p.id === met) ? met : anderen[0].id;
  const rij = (pid, soort) => C.vakken.map((v, i) => ruilbaar(V, i, pid)
    ? `<label class="ri"><input type="checkbox" data-${soort}="${i}"><span class="stip" style="--g:${v.groep ? C.groepen[v.groep].kleur : '#999'}"></span>${pl(v.ico)} ${esc(v.naam)}</label>` : '').join('')
    || '<div class="ri" style="opacity:.6">Geen plekken om te ruilen (plekken in een kleur met ' + esc(C.upgradeNaam) + 's kunnen niet geruild worden)</div>';
  $('#ruilIn').innerHTML = `<div class="kop">Ruilen</div><div class="in">
    <div class="hint">Kies wat je geeft en wat je terug wilt. De ander mag daarna ja of nee zeggen.</div>
    <label>Met wie?<select id="ruilMet">${anderen.map(p => `<option value="${esc(p.id)}" ${p.id === met ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <h4>Jij geeft</h4>${rij(me, 'geef')}
    <label>Geld erbij (${C.munt})<input type="number" id="ruilMg" min="0" step="10" inputmode="numeric" placeholder="0"></label>
    <h4>Jij vraagt</h4>${rij(met, 'vraag')}
    <label>Geld erbij (${C.munt})<input type="number" id="ruilMv" min="0" step="10" inputmode="numeric" placeholder="0"></label>
    <button id="bRuilStuur">Stel voor</button><button class="sec" id="bRuilDicht">Annuleren</button></div>`;
  venster($('#ruilModal'), true);
}
document.addEventListener('change', e => {
  if (e.target.id === 'ruilMet') tekenRuil(e.target.value);
  if (e.target.id === 'lRondes') doe({ t: 'instel', maxRondes: +e.target.value });
});
document.addEventListener('click', e => {
  if (e.target.closest('#bRuil')) return tekenRuil();
  if (e.target.closest('#bRuilDicht')) return venster($('#ruilModal'), false);
  if (e.target.closest('#bRuilStuur')) {
    const kies = s => [...document.querySelectorAll(`#ruilIn [data-${s}]:checked`)].map(x => +x.dataset[s]);
    const t = { t: 'ruil', to: $('#ruilMet').value, give: kies('geef'), get: kies('vraag'), mg: +$('#ruilMg').value || 0, mv: +$('#ruilMv').value || 0 };
    if (!(t.give.length + t.get.length + t.mg + t.mv)) return melding('Kies eerst wat je wilt ruilen.');
    const ik = V.players.find(p => p.id === me), hij = V.players.find(p => p.id === t.to);
    if (t.mg < 0 || t.mv < 0) return melding('Vul een bedrag van 0 of meer in.');
    if (t.mg > Math.max(ik.cash, 0)) return melding('Zoveel geld heb je niet. Je hebt ' + geld(ik.cash) + '.');
    if (t.mv > Math.max(hij.cash, 0)) return melding(hij.name + ' heeft niet zoveel geld (' + geld(hij.cash) + ').');
    venster($('#ruilModal'), false);
    doe(t);
  }
});
function tekenLobby(ik) {
  $('#kCode').classList.toggle('hidden', !LOKAAL);
  $('#lCode').textContent = code;
  $('#lAantal').textContent = 'Spelers (' + V.players.length + ' van maximaal 6)';
  $('#lSpelers').innerHTML = V.players.map(p =>
    '<li><span class="tok" style="color:' + KLEUREN[p.k] + ';width:30px;height:30px" aria-hidden="true">' + PION + '</span> '
    + esc(p.name) + (p.id === V.host ? ' (spelleider)' : '') + (p.id === me ? ' (jij)' : '') + (p.on ? '' : ' · verbinding kwijt') + '</li>').join('');
  let inst = '';
  if ('maxRondes' in V && 'ronde' in V) {
    const m = V.maxRondes, uitleg = m > 0 ? 'Na ' + m + ' rondes wint wie het meeste waard is.' : 'We spelen door tot er nog één speler over is.';
    if (isHost) {
      const keuzes = [...new Set([8, 12, 16, 20, m])].filter(n => n > 0).sort((a, b) => a - b);
      inst = '<label for="lRondes">Hoe lang spelen we?</label><select id="lRondes" style="font:inherit;width:100%;padding:.6em;border-radius:12px;border:2px solid #33456e;background:#0d1730;color:#fff">'
        + keuzes.map(n => '<option value="' + n + '"' + (n === m ? ' selected' : '') + '>' + n + ' rondes' + (n <= 8 ? ' (kort spel)' : n >= 16 ? ' (lang spel)' : '') + '</option>').join('')
        + '<option value="0"' + (m === 0 ? ' selected' : '') + '>Geen einde: tot er één speler over is</option></select><div class="hint">' + uitleg + '</div>';
    } else inst = '<div class="hint">' + uitleg + '</div>';
  }
  if ($('#lInstel').dataset.h !== inst) { $('#lInstel').innerHTML = inst; $('#lInstel').dataset.h = inst; }
  $('#bStart').classList.toggle('hidden', !isHost);
  $('#bStart').disabled = V.players.length < 2;
  $('#lWacht').textContent = !ik ? 'Het spel zit vol of is al begonnen. Je kunt wel meekijken zodra het loopt.'
    : isHost ? (V.players.length < 2 ? (LOKAAL ? 'Wacht tot er minstens 1 medespeler is.' : 'Je bent nog alleen. Tik op "Nodig een speler uit" en doe dat voor elke speler opnieuw.')
      : V.players.length >= 6 ? 'De tafel zit vol. Start maar!' : 'Iedereen binnen? Start maar! Of nodig nog iemand uit.')
    : 'Je bent binnen! Wachten tot de spelleider het spel start…';
}

function tekenVak() {
  const i = openVak, v = C.vakken[i], o = V.owner[i], ik = V.players.find(p => p.id === me);
  const cur = V.players[V.turn], mijnBeurt = ik && !ik.bankrupt && cur.id === me && V.phase === 'play' && V.stage !== 'buy' && V.stage !== 'veiling';
  const hk = keerHuur(V), keerRegel = hk > 1 ? '<div class="hint"><b>Nu telt alle huur ' + hk + ' keer.</b> Dat is in deze bedragen al meegeteld.</div>' : '';
  let r = '';
  if (v.type === 'straat') {
    const l = V.level[i] || 0, g = C.groepen[v.groep];
    r = '<table>' + [['Huur', v.huur * hk, l === 0 && !(o != null && groepVol(V, i))], ['Met hele kleur', v.huur * 2 * hk, l === 0 && o != null && groepVol(V, i)],
      ...C.upgradeFactor.map((f, n) => [`Met ${n + 1} ${C.upgradeNaam}${n ? 's' : ''}`, v.huur * f * hk, l === n + 1])]
      .map(([a, b, nu]) => `<tr class="${nu && o != null ? 'nu' : ''}"><td>${a}</td><td>${geld(b)}</td></tr>`).join('') +
      `<tr><td>Prijs per ${C.upgradeNaam}</td><td>${geld(g.upgrade)}</td></tr></table>` + keerRegel;
  } else if (v.type === 'special') {
    const heb = o != null ? C.vakken.filter((w, j) => w.type === 'special' && V.owner[j] === o).length : 0;
    r = '<table>' + C.specialHuur.map((h, n) => `<tr class="${heb === n + 1 ? 'nu' : ''}"><td>Huur met ${n + 1} voertuig${n ? 'en' : ''}</td><td>${geld(h * hk)}</td></tr>`).join('') + '</table>' + keerRegel;
  } else r = `<div>${{
    start: `Elke keer dat je langskomt krijg je ${geld(C.salaris)}.` + (typeof huurKeer === 'function' && instelling('steun', 100) > 0 ? ` Wie op dat moment het minst waard is, krijgt ${geld(instelling('steun', 100))} extra.` : ''),
    kaart: 'Trek een kaart en kijk wat er gebeurt.',
    belasting: `Stort ${geld(v.bedrag || 0)} in de cadeaupot.`,
    pot: 'Wie hier landt, wint de hele cadeaupot.',
    afwas: 'Hier sta je als je afwasdienst hebt. Alleen op bezoek? Niets aan de hand.',
    naarafwas: 'Direct naar de afwasdienst: je slaat een beurt over' + (typeof huurKeer === 'function' ? ' (of je koopt hem af voor ' + geld(instelling('afkoop', 50)) + ').' : '.') }[v.type] || ''}</div>`;
  let kn = '';
  if (v.prijs) {
    r = `<div>${o != null ? 'Eigenaar: <b>' + esc((V.players.find(p => p.id === o) || {}).name || '?') + '</b>' : 'Nog te koop voor <b>' + geld(v.prijs) + '</b>'}</div>` + r;
    if (o === me && mijnBeurt) {
      const l = V.level[i] || 0;
      if (v.type === 'straat' && magSlinger(V, i) && l < 4)
        kn += `<button data-act="upgrade" data-i="${i}" ${ik.cash < C.groepen[v.groep].upgrade ? 'disabled' : ''}>${esc(hoofd(C.upgradeNaam))} ophangen (${geld(C.groepen[v.groep].upgrade)})</button>`;
      if (!l && !ruilbaar(V, i, me)) kn += '<div class="hint">Verkopen kan pas als de ' + esc(C.upgradeNaam) + 's in deze kleur weg zijn.</div>';
      else kn += `<button class="sec" data-act="sell" data-i="${i}">${l ? esc(hoofd(C.upgradeNaam)) + ' verkopen (+' + geld(C.groepen[v.groep].upgrade / 2) + ')' : 'Verkopen aan de bank (+' + geld(v.prijs / 2) + ')'}</button>`;
    }
  }
  if (v.prijs && o === me && !kn) kn = '<div class="hint">' + (cur.id === me && V.phase === 'play' ? 'Rond eerst af wat er nu speelt; daarna kun je hier ophangen en verkopen.' : 'Ophangen en verkopen kan alleen in je eigen beurt.') + '</div>';
  $('#vakIn').innerHTML = `<div class="kop" style="${v.groep ? 'background:' + C.groepen[v.groep].kleur : ''}">${pl(v.ico)} ${esc(v.naam)}</div>
    <div class="in">${r}${kn}<button class="sec" data-sluit>Sluiten</button></div>`;
  venster($('#vakModal'), true);
}

// ---------------------------------------------------------------- mijn bezit
// Overzicht van je eigen plekken, met de knoppen om slingers op te hangen of te verkopen.
function tekenBezit() {
  const ik = V.players.find(p => p.id === me); if (!ik) return venster($('#bezitModal'), false);
  const cur = V.players[V.turn], mag = cur.id === me && V.phase === 'play' && V.stage !== 'buy' && V.stage !== 'veiling' && !ik.bankrupt;
  const mijn = C.vakken.map((v, i) => i).filter(i => V.owner[i] === me);
  let waarde = 0;
  const rijen = mijn.map(i => {
    const v = C.vakken[i], l = V.level[i] || 0, g = v.groep ? C.groepen[v.groep] : null, vol = v.type === 'straat' && groepVol(V, i), mag4 = v.type === 'straat' && !!g && magSlinger(V, i);
    const inKleur = !ruilbaar(V, i, me);
    waarde += v.prijs / 2 + (g ? l * g.upgrade / 2 : 0);
    let info = 'Huur nu: ' + geld(huur(V, i));
    if (v.type === 'straat') info += l ? ' · ' + l + ' ' + esc(C.upgradeNaam) + (l > 1 ? 's' : '') : vol ? ' · hele kleur (dubbele huur)' : mag4 ? ' · je kunt hier ' + esc(C.upgradeNaam) + 's ophangen' : ' · nog te weinig van deze kleur';
    let kn = '';
    if (mag) {
      if (mag4 && l < 4) kn += '<button data-act="upgrade" data-i="' + i + '" ' + (ik.cash < g.upgrade ? 'disabled' : '') + '>+ ' + esc(C.upgradeNaam) + ' (' + geld(g.upgrade) + ')</button>';
      if (l) kn += '<button class="sec" data-act="sell" data-i="' + i + '">' + esc(hoofd(C.upgradeNaam)) + ' verkopen (+' + geld(g.upgrade / 2) + ')</button>';
      else if (!inKleur) kn += '<button class="sec" data-act="sell" data-i="' + i + '">Verkopen (+' + geld(v.prijs / 2) + ')</button>';
      else kn += '<span class="hint">Verkoop eerst de ' + esc(C.upgradeNaam) + 's in deze kleur.</span>';
    }
    return '<div class="bezitrij"><span class="stip" style="background:' + (g ? g.kleur : '#999') + '" aria-hidden="true"></span>'
      + '<div><b>' + pl(v.ico) + ' ' + esc(v.naam) + '</b>' + (l ? ' <span aria-hidden="true">' + '●'.repeat(l) + '</span>' : '') + '<small>' + info + '</small></div>'
      + '<button class="sec info" data-vak="' + i + '" aria-label="Details van ' + esc(v.naam) + '">ⓘ</button>'
      + (kn ? '<div class="knoppen">' + kn + '</div>' : '') + '</div>';
  }).join('');
  const uitleg = !mijn.length ? '' : mag ? (ik.cash < 0 ? 'Je staat ' + geld(-ik.cash) + ' rood. Verkopen levert de helft van de prijs op.' : slingerUitleg() + ' Dan gaat de huur flink omhoog.')
    : cur.id === me && V.phase === 'play' ? 'Rond eerst af wat er nu speelt; daarna kun je hier ophangen en verkopen.' : 'Ophangen en verkopen kan alleen in je eigen beurt.';
  const scroll = $('#bezitIn').scrollTop;
  $('#bezitIn').innerHTML = '<div class="kop">Mijn bezit</div><div class="in">'
    + '<div>Geld: <b' + (ik.cash < 0 ? ' style="color:#e63946"' : '') + '>' + geld(ik.cash) + '</b>' + (mijn.length ? ' · bij verkoop van alles: +' + geld(waarde) : '') + '</div>'
    + (mijn.length ? rijen : '<div>Je hebt nog geen plekken. Kom je op een vrije plek, dan mag je hem kopen.</div>')
    + (uitleg ? '<div class="hint">' + uitleg + '</div>' : '')
    + '<button class="sec" data-dicht="bezitModal">Sluiten</button></div>';
  $('#bezitIn').scrollTop = scroll;
}

// ---------------------------------------------------------------- spelregels
function slingerUitleg() {
  const n = typeof magVersieren === 'function' ? instelling('slingerVanaf', 2) : 0;
  return n > 0 ? 'Heb je ' + n + ' of meer plekken van dezelfde kleur, dan kun je daar ' + esc(C.upgradeNaam) + 's ophangen.' : 'Heb je een hele kleur, dan kun je daar ' + esc(C.upgradeNaam) + 's ophangen.';
}
function tekenRegels() {
  const nieuw = typeof huurKeer === 'function', rondes = V && 'ronde' in V ? V.maxRondes : nieuw ? instelling('maxRondes', 12) : 0;
  const up = esc(C.upgradeNaam), start = C.vakken[0], pot = C.vakken.find(v => v.type === 'pot'), afwas = C.vakken[C.afwasVak] || {}, corvee = C.vakken.find(v => v.type === 'naarafwas');
  const stukken = [
    ['Doel', rondes > 0 ? 'Koop plekken en vang huur. We spelen ' + rondes + ' rondes. Een ronde is voorbij als iedereen aan de beurt is geweest. Daarna wint wie het meeste waard is: je geld plus wat je plekken en ' + up + 's gekost hebben.' : 'Koop plekken, vang huur en blijf als laatste over. Wie niet meer kan betalen, ligt eruit.'],
    ['Je beurt', 'Gooi de dobbelstenen (tik op de knop of schud je telefoon). Je pion loopt vanzelf. Gooi je dubbel, dan mag je nog een keer. Drie keer dubbel achter elkaar? Dan ga je naar de afwas. Tik op "Beurt klaar" als je niets meer wilt doen.'],
    ['' + esc(start.naam), 'Elke keer dat je langs ' + esc(start.naam) + ' komt, krijg je ' + geld(C.salaris) + '. Iedereen begint met ' + geld(C.startGeld) + '.' + (nieuw && instelling('steun', 100) > 0 ? ' Wie op dat moment het minst waard is, krijgt ' + geld(instelling('steun', 100)) + ' extra.' : '')],
    ['Kopen', 'Kom je op een plek die nog van niemand is, dan mag je hem kopen. Koop je niet (of heb je te weinig geld), dan wordt de plek geveild.'],
    ['Veiling', 'Iedereen mag bieden, in stappen van 10, 50 of 100. Wie niet meer wil, tikt op "Ik pas". De hoogste bieder krijgt de plek. Biedt niemand, dan blijft de plek vrij. Gebeurt er ' + veilDuur() + ' tellen niets, dan is de veiling voorbij.'],
    ['Huur', 'Kom je op een plek van iemand anders, dan betaal je huur. Dat gaat vanzelf. Heeft iemand alle plekken van één kleur, dan is de huur daar dubbel.' + (!nieuw ? '' : rondes > 0 ? (instelling('finaleHuur', 2) > 1 ? ' In de laatste ronde telt alle huur ' + instelling('finaleHuur', 2) + ' keer: dan kan er nog van alles gebeuren.' : '') : (instelling('duurderPer', 10) > 0 ? ' Het feest wordt steeds duurder: elke ' + instelling('duurderPer', 10) + ' rondes komt er een keer de gewone huur bij.' : ''))],
    ['' + up.charAt(0).toUpperCase() + up.slice(1) + 's', slingerUitleg() + ' Dat doe je in je eigen beurt, hoogstens 4 per plek. De huur wordt dan ' + (C.upgradeFactor || []).join(', ') + ' keer zo hoog bij 1, 2, 3 en 4 ' + up + 's. Ophangen doe je via "Mijn bezit" of door op het vak te tikken.'],
    ['Voertuigen', 'De grijze vakken zijn voertuigen. Hoe meer voertuigen je hebt, hoe hoger de huur: ' + (C.specialHuur || []).map(geld).join(', ') + ' bij 1, 2, 3 en 4 voertuigen.'],
    ['Cadeaupot', 'Boetes en bijdragen gaan in de cadeaupot. Wie op ' + esc(pot ? pot.naam : 'het feestvak') + ' komt, wint alles wat erin zit.'],
    ['Afwasdienst', 'Kom je op ' + esc(corvee ? corvee.naam : 'het corvee-vak') + ' of trek je een afwaskaart, dan ga je naar ' + esc(afwas.naam || 'de afwas') + ' en sla je één beurt over.' + (nieuw ? ' Je kunt de afwas afkopen voor ' + geld(instelling('afkoop', 50)) + ' in de cadeaupot.' : '') + ' Kom je daar gewoon langs, dan is er niets aan de hand.'],
    ['Kaarten', 'Op een kaartvak trek je een kaart. Daar staat op wat er gebeurt: geld krijgen, betalen of verplaatsen. De kaarten komen van een geschudde stapel: elke kaart komt één keer voorbij voordat er opnieuw geschud wordt.'],
    ['Ruilen', 'In je eigen beurt kun je een andere speler een ruil voorstellen: plekken en geld. De ander zegt ja of nee. Plekken in een kleur waar ' + up + 's hangen kun je niet ruilen.'],
    ['Rood staan', 'Sta je onder nul, dan moet je eerst ' + up + 's of plekken verkopen (je krijgt de helft van de prijs terug) of ruilen. Lukt dat niet, dan ben je failliet: ' + (nieuw ? 'je plekken gaan naar de speler aan wie je moest betalen (of komen weer vrij). ' + (rondes > 0 ? 'Je ligt er niet uit: je begint opnieuw met ' + geld(instelling('doorstart', 300)) + '.' : 'Je kijkt daarna verder mee.') : 'je plekken komen weer vrij en je kijkt verder mee.')],
    ['Spelleider', 'De spelleider nodigt de spelers uit en start het spel. Is iemand even weg, dan kan de spelleider een beurt overslaan.' + (nieuw ? ' Wie zijn verbinding kwijt is, wordt vanzelf overgeslagen.' : '') + (nieuw ? ' De spelleider kiest ook hoeveel rondes er gespeeld worden en kan het spel eerder stoppen; dan wint wie op dat moment het meeste waard is.' : '')]
  ];
  $('#regelsIn').innerHTML = '<div class="kop">Spelregels</div><div class="in regels">'
    + stukken.map(([k, t]) => '<h4>' + k + '</h4><p>' + t + '</p>').join('')
    + '<button class="sec" data-dicht="regelsModal">Sluiten</button></div>';
  venster($('#regelsModal'), true);
  $('#regelsIn').scrollTop = 0;
}

// ---------------------------------------------------------------- schudden
let schudAan = false, schudTest = 0, schudTestT = 0, schudGezien = 0;
// Een schud is: twee keer kort na elkaar (binnen een tel) een flinke versnelling. De kracht komt uit 'acceleration'
// (zonder zwaartekracht) als het toestel die geeft, en anders uit het verschil met een voortschrijdend gemiddelde van
// de meting met zwaartekracht. Van die twee telt de grootste, zodat het op elk toestel werkt.
const SCHUD_KRACHT = 13, SCHUD_RUST = 7;      // m/s²: boven KRACHT telt als piek, onder RUST is de piek voorbij
function schudden(vraag) {
  if (schudAan || !window.DeviceMotionEvent) return;
  const luister = () => {
    schudAan = true; $('#bSchud').classList.add('hidden');
    let g = null, vorigeT = 0, boven = false, pieken = [], pauze = 0;
    window.addEventListener('devicemotion', e => {
      const nu = Date.now(), a = e.acceleration, z = e.accelerationIncludingGravity;
      let kracht = null;
      if (a && a.x != null) kracht = Math.hypot(a.x, a.y || 0, a.z || 0);
      if (z && z.x != null) {
        if (!g) g = { x: z.x, y: z.y, z: z.z };
        else {
          const f = 1 - Math.exp(-Math.min(500, Math.max(1, nu - vorigeT)) / 300);      // gemiddelde over ongeveer 0,3 tel
          g.x += (z.x - g.x) * f; g.y += (z.y - g.y) * f; g.z += (z.z - g.z) * f;
        }
        kracht = Math.max(kracht || 0, Math.hypot(z.x - g.x, z.y - g.y, z.z - g.z));
      }
      vorigeT = nu;
      if (kracht == null) return;
      schudGezien = nu;
      if (kracht > SCHUD_KRACHT) { if (!boven) pieken.push(nu); boven = true; }
      else if (kracht < SCHUD_RUST) boven = false;
      pieken = pieken.filter(t => nu - t <= 1000);
      if (pieken.length >= 2 && nu > pauze) { pauze = nu + 1500; pieken = []; schudHerkend(); }
    });
  };
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    if (vraag) DeviceMotionEvent.requestPermission().then(r => { if (r === 'granted') luister(); }).catch(() => {});
  } else luister();
}
function schudHerkend() {
  if (schudTest) {      // de proef van "Schudden testen": laat alleen zien dat het werkt, er wordt niet gegooid
    schudTest = 0; clearTimeout(schudTestT);
    toast('Schud herkend!', 'Zo gooi je straks de dobbelstenen.', 'plus'); tril([80, 50, 80]); geluid('plus');
    return;
  }
  const cur = V && V.players[V.turn];
  if (V && V.phase === 'play' && cur.id === me && V.stage === 'roll' && !bezigMetRol) doe({ t: 'roll' });
}
function schudProef() {
  if (!window.DeviceMotionEvent) return toast('Schudden werkt hier niet', 'Dit toestel meet geen beweging. Gooi met de knop.', 'min');
  schudden(true);
  const begin = Date.now();
  schudTest = begin; clearTimeout(schudTestT);
  toast('Schud nu je telefoon', 'Je hebt tien tellen.');
  schudTestT = setTimeout(() => {
    if (!schudTest) return;
    schudTest = 0;
    if (schudGezien >= begin) toast('Geen schud herkend', 'Schud wat steviger en probeer het nog eens.', 'min');
    else toast('Geen beweging gemeten', 'Dit toestel geeft geen beweging door. Gooi met de knop.', 'min');
  }, 10000);
}

// ---------------------------------------------------------------- knoppen en start
// Voor deze acties vragen we eerst of je het zeker weet.
function zekerVraag(t, i) {
  if (t === 'bankrupt') { const ik = V.players.find(p => p.id === me), door = metRondes(V) && ik && ik.cash < 0, eiser = ik && ik.schuld ? V.players.find(p => p.id === ik.schuld) : null;
    return [door ? 'Weet je zeker dat je opgeeft? ' + (eiser ? 'Al je plekken gaan naar ' + eiser.name : 'Je raakt al je plekken kwijt') + ' en je begint opnieuw met ' + geld(instelling('doorstart', 300)) + '.' : 'Weet je zeker dat je opgeeft? Je raakt je plekken kwijt en kunt in dit spel niet meer terugkomen.', 'Ja, ik geef op']; }
  if (t === 'stop') return ['Het spel nu stoppen? De kas wordt opgemaakt: wie het meeste waard is, wint.', 'Ja, stoppen'];
  if (t === 'sell' && !(V.level[i] || 0)) { const v = C.vakken[i]; return ['Wil je ' + v.naam + ' verkopen voor ' + geld(v.prijs / 2) + '? Daarna kan iedereen de plek weer kopen.', 'Ja, verkopen']; }
  if (t === 'force') return V.auction ? ['De veiling nu afronden? Het hoogste bod wint.', 'Ja, afronden'] : ['De beurt van ' + V.players[V.turn].name + ' overslaan?' + (V.players[V.turn].cash < 0 ? ' Die staat rood: er worden eerst ' + C.upgradeNaam + 's en plekken verkocht om de schuld af te lossen.' : ''), 'Ja, overslaan'];
  if (t === 'opnieuw') return ['Een nieuw spel beginnen met dezelfde spelers?', 'Ja, nieuw spel'];
  return null;
}
let laatsteActie = { sleutel: '', tijd: 0 };
document.addEventListener('click', async e => {
  if (audio && audio.state === 'suspended') audio.resume();
  const b = e.target.closest('[data-act]');
  if (b) {
    if (b.disabled) return;
    const t = b.dataset.act, i = b.dataset.i != null ? +b.dataset.i : undefined, n = b.dataset.n != null ? +b.dataset.n : undefined;
    // niet per ongeluk twee keer dezelfde knop
    const sleutel = t + '/' + i + '/' + n, nu = Date.now();
    if (laatsteActie.sleutel === sleutel && nu - laatsteActie.tijd < 400) return;
    laatsteActie = { sleutel, tijd: nu };
    const z = V && zekerVraag(t, i);
    if (z && !(await vraag(z[0], z[1]))) { laatsteActie.tijd = 0; return; }
    if (t === 'roll') schudden(true);
    if (!isHost && !stuur) return melding('Er is geen verbinding met de spelleider. Vraag om een nieuwe uitnodiging.');
    if (['roll', 'buy', 'pass', 'end', 'start', 'ruilja', 'ruilnee', 'veilpas', 'bod', 'afkoop', 'stop'].includes(t) && b.isConnected) {
      // even uitzetten tot de nieuwe stand binnen is (die tekent de knoppen opnieuw)
      b.disabled = true;
      setTimeout(() => { if (b.isConnected) b.disabled = false; if (V && !bezigMetRol) teken(); }, 2500);
    }
    return doe({ t, i, n });
  }
  if (e.target.closest('[data-regels]')) return tekenRegels();
  if (e.target.closest('[data-log]') || e.target.closest('#log')) { tekenLog(); return venster($('#logModal'), true); }
  if (e.target.closest('[data-bezit]')) { tekenBezit(); return venster($('#bezitModal'), true); }
  if (e.target.closest('[data-geluid]')) {
    geluidAan = !geluidAan; localStorage.jubGeluid = geluidAan ? 'aan' : 'uit'; tekenGeluidKnop();
    if (geluidAan) geluid('plus');
    return;
  }
  const dicht = e.target.closest('[data-dicht]');
  if (dicht) return venster($('#' + dicht.dataset.dicht), false);
  if (['regelsModal', 'logModal', 'bezitModal'].includes(e.target.id)) return venster(e.target, false);   // tik naast het venster
  if (e.target.closest('[data-sluit]') || e.target.id === 'vakModal') { openVak = null; return venster($('#vakModal'), false); }
  if (e.target.closest('#kaart')) { clearTimeout(toonKaart.t); kaartNr++; return venster($('#kaart'), false); }
  const vak = e.target.closest('.vak,[data-vak]');
  if (vak) {
    openVak = +(vak.dataset.vak != null ? vak.dataset.vak : vak.dataset.i);
    if (vak.classList.contains('vak') && V && V.phase !== 'lobby') { kijkVak = openVak; tekenVakRegel(V.players.find(p => p.id === me), V.players[V.turn]); }
    tekenVak();
  }
});
function naamOk() {
  const n = $('#naam').value.trim();
  if (!n) { melding('Vul eerst je naam in.'); $('#naam').focus(); return null; }
  localStorage.jubNaam = n; return n;
}
function qrIn(sel, tekst) {
  try { const q = qrcode(0, 'L'); q.addData(tekst); q.make(); $(sel).innerHTML = q.createSvgTag({ cellSize: 2, margin: 4, scalable: true }); }
  catch (e) { $(sel).innerHTML = '<div class="hint" style="padding:1rem 0">De code kon niet getekend worden. Gebruik de link hieronder.</div>'; }
}
// QR-scanner voor de spelleider (antwoord van een speler aan tafel)
let camStream = null;
function stopScan() {
  if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
  $('#cam').classList.add('hidden');
}
async function scan() {
  const v = $('#cam');
  if (camStream) return;
  try { camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch (e) { return melding('Camera niet beschikbaar. Plak het antwoord of gebruik de link.'); }
  v.srcObject = camStream; v.classList.remove('hidden'); await v.play();
  let det = null;
  try { if (window.BarcodeDetector) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {}
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const tik = async () => {
    if (!camStream) return;
    let t = '';
    try {
      if (det) { const r = await det.detect(v); if (r[0]) t = r[0].rawValue; }
      else if (window.jsQR && v.videoWidth) {
        cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0);
        const r = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
        if (r) t = r.data;
      }
    } catch (e) {}
    if (t.includes('#a=')) { stopScan(); return neemAntwoord(t); }
    setTimeout(tik, 200);
  };
  tik();
}
const HASH = location.hash;
const UITN = HASH.startsWith('#u=') ? HASH.slice(3) : null;
let nodigLink = '', antwLink = '';
const deel = t => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
const kopieer = t => navigator.clipboard.writeText(t).then(() => melding('Gekopieerd!'), () => prompt('Kopieer deze tekst:', t));

$('#bNieuw').onclick = () => {
  const n = naamOk(); if (!n) return;
  schudden(true);
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  startHost(Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''), n);
};
$('#bKijk').onclick = () => { alleenKijken = true; if (!$('#naam').value.trim()) $('#naam').value = 'Tv'; tvStand(true); $('#bJoin').onclick(); };
$('#bJoin').onclick = async () => {
  const n = naamOk(); if (!n) return;
  schudden(true);
  if (LOKAAL) return startClient($('#code').value.trim().toUpperCase(), n);
  const knop = $('#bJoin'); knop.disabled = true; knop.textContent = 'Even geduld, je code wordt gemaakt…';
  setTimeout(() => { knop.disabled = false; knop.textContent = 'Meedoen'; }, 15000);
  try {
    antwLink = await beantwoord(UITN, n);
    $('#kJoin').classList.add('hidden'); $('#kNaam').classList.add('hidden'); $('#kAntw').classList.remove('hidden');
    qrIn('#qrAntw', antwLink);
  } catch (e) { melding('Deze uitnodiging is niet compleet. Vraag de spelleider om een nieuwe.', true); }
};
$('#bAntwWa').onclick = () => deel(`Mijn antwoord voor ${C.titel}, tik erop om me toe te laten:\n${antwLink}`);
$('#bAntwKopie').onclick = () => kopieer(antwLink);
let nodigTimer = 0;
const alBeantwoord = new WeakSet();
function nodigStap(n) {
  [1, 2, 3].forEach(k => $('#nStap' + k).classList.toggle('hidden', k !== n));
  [...$('#nodigStappen').children].forEach((li, k) => {
    li.className = k + 1 < n ? 'klaar' : k + 1 === n ? 'nu' : '';
    if (k + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  if (n !== 2) stopScan();
  $('#nLang').classList.add('hidden'); $('#nLang').innerHTML = ''; $('#nWacht').classList.remove('hidden');      // de uitleg bij mislukken komt van toonNetHulp
}
// Sluit het uitnodigingsvenster. Uitnodigingen waar nog geen antwoord op is blijven geldig (het antwoord kan nog als link
// binnenkomen), maar de teller voor de maker stopt.
function sluitNodig() {
  stopScan(); clearInterval(nodigTimer);
  stopDiag();
  venster($('#nodigModal'), false);
}
document.addEventListener('click', async e => {
  if (e.target.closest('[data-sluitnodig]')) return sluitNodig();
  if (e.target.closest('#bNaar2')) { nodigStap(2); return scan(); }
  if (e.target.closest('#bNaar1')) return nodigStap(1);
  if (!e.target.closest('.nodig')) return;
  nodigStap(1); $('#bNaar2').disabled = true;
  $('#qr').innerHTML = '<div style="padding:1.5rem 0;text-align:center">De code wordt gemaakt…<br><small>Vraagt je telefoon of de camera gebruikt mag worden? Kies dan Toestaan: die is zo nodig om het antwoord te scannen.</small></div>';
  $('#antwIn').value = '';
  venster($('#nodigModal'), true);
  // zodra een antwoord is aangenomen (gescand, geplakt of via de link) springt het venster naar stap 3
  Object.values(wachtend).forEach(pc => { if (pc.beantwoord) alBeantwoord.add(pc); });
  stopDiag();
  clearInterval(nodigTimer);
  nodigTimer = setInterval(() => {
    if ($('#nodigModal').classList.contains('hidden')) return clearInterval(nodigTimer);
    if ($('#nStap3').classList.contains('hidden') && Object.values(wachtend).some(pc => pc.beantwoord && !alBeantwoord.has(pc))) nodigStap(3);
  }, 400);
  try {
    nodigLink = await metCamera(nodigUit);
    qrIn('#qr', nodigLink);
    $('#bNaar2').disabled = false;
  } catch (x) { $('#qr').textContent = 'Het maken van de code lukte niet. Sluit dit venster en probeer het opnieuw.'; }
});
$('#bScan').onclick = scan;
$('#bVerbind').onclick = () => { const t = $('#antwIn').value.trim(); if (t) neemAntwoord(t); };
$('#bSchud').onclick = () => schudden(true);
$('#bSchudTest').onclick = schudProef;
$('#bWa').onclick = () => deel(`Doe mee met ${C.titel}! Open deze link en stuur daarna je antwoord terug:\n${nodigLink}`);
$('#bKopie').onclick = () => kopieer(nodigLink);

function titels() {
  document.title = C.titel;
  ['#hTitel', '#lTitel', '#mTitel'].forEach(s => { $(s).textContent = C.titel; });
  $('#hSub').textContent = $('#mSub').textContent = C.ondertitel;
  $('#hSub').textContent += ' · ' + VERSIE;
}
// speler neemt de editie van de spelleider over
function pasToe(cfg) {
  if (!cfg || !Array.isArray(cfg.vakken) || cfg.vakken.length !== N || !cfg.kaarten) return;
  const s = schoon(cfg);
  Object.keys(C).forEach(k => { delete C[k]; });
  Object.assign(C, s);
  titels();
}
titels();
// sfeerbeeld achter beginscherm en middenvak; ontbreekt het plaatje, dan blijft de gewone achtergrond

$('#naam').value = localStorage.jubNaam || '';
if (LOKAAL) { $('#kJoin').classList.remove('hidden'); $('#code').classList.remove('hidden'); $('#lblJoin').textContent = 'Testcode'; $('#code').value = (QS.get('spel') || '').toUpperCase(); }
if (UITN) { $('#kJoin').classList.remove('hidden'); $('#kNieuw').classList.add('hidden'); $('#joinStappen').classList.remove('hidden'); }
if (HASH.startsWith('#a=')) {   // antwoordlink geopend op het toestel van de spelleider: geef door aan het speltabblad
  localStorage.jubAntwoord = HASH;
  ['#kNaam', '#kNieuw'].forEach(x => $(x).classList.add('hidden')); $('#kDoor').classList.remove('hidden');
}
if (!window.DeviceMotionEvent) { $('#bSchud').classList.add('hidden'); $('#bSchudTest').classList.add('hidden'); }
// liggend op een telefoon: de hint "Draai je telefoon rechtop" (style.css toont hem) kun je voor deze sessie wegtikken
try { if (sessionStorage.jubLiggend) document.body.classList.add('liggend-ok'); } catch (e) {}
$('#bDraaiOk').onclick = () => { document.body.classList.add('liggend-ok'); try { sessionStorage.jubLiggend = '1'; } catch (e) {} plaatsMeldingen(); };
// vijf keer tikken op de regel met het versienummer zet de diagnoseregel voor de maker aan of uit
{ let tikken = [];
  $('#hSub').addEventListener('click', () => {
    const nu = Date.now(); tikken = tikken.filter(t => nu - t < 3000); tikken.push(nu);
    if (tikken.length < 5) return;
    tikken = []; diagAan = !diagAan;
    try { sessionStorage.jubDiag = diagAan ? '1' : ''; } catch (e) {}
    if (!diagAan) { diagVan = null; $('#diag').classList.add('hidden'); }
    melding(diagAan ? 'Diagnose staat aan. Bij het verbinden zie je onderin een regel voor de maker.' : 'Diagnose staat uit.');
  }); }
ruimStandenOp();

// Demo-stand om schermen te bekijken zonder tweede toestel: ?demo=lobby|spel|koop|veiling|ruil|kaart|rood|einde|wacht|kijker|failliet
const DEMO = QS.get('demo');
(function demo() {
  if (!DEMO) return;
  isHost = true; code = 'DEMO1'; S = nieuweStand(me); S.code = code;
  ['Anna', 'Bob', 'Chris', 'Dana'].forEach((n, i) => S.players.push({ id: i ? 'd' + i : me, name: n, k: i, pos: [5, 12, 20, 27][i], cash: [1240, 860, 310, 1975][i], skip: i === 3 ? 1 : 0, bankrupt: false, on: i !== 2 }));
  if (DEMO === 'lobby') return sync();
  S.phase = 'play'; S.pot = 150; S.dice = [3, 5];
  [1, 3, 4].forEach(v => { S.owner[v] = me; }); S.level[1] = 2; S.level[3] = 1; S.level[4] = 4;
  [6, 7, 13, 21].forEach(v => { S.owner[v] = 'd1'; }); [10, 12, 22].forEach(v => { S.owner[v] = 'd2'; }); [27, 29, 31, 28].forEach(v => { S.owner[v] = 'd3'; });
  S.log = ['Het spel begint! Anna mag gooien', 'Anna gooit 2 + 3', 'Anna koopt De Bakfiets voor €150', 'Bob gooit 6 + 6 (dubbel!)', 'Bob betaalt €16 huur aan Chris (Het Magazijn)', 'Dana moet naar de afwasdienst en slaat een beurt over'];
  S.stage = DEMO === 'koop' ? 'buy' : DEMO === 'rood' ? 'done' : 'roll';
  if (DEMO === 'koop') S.players[0].pos = 9;
  if (DEMO === 'rood') S.players[0].cash = -120;
  if (DEMO === 'veiling') { S.auction = { i: 9, bid: 60, leader: 'd1', uit: ['d3'] }; S.stage = 'veiling'; }
  if (DEMO === 'ruil') { S.turn = 1; S.trade = { from: 'd1', to: me, give: [6], get: [10], mg: 50, mv: 0 }; S.owner[10] = me; }
  if (DEMO === 'einde') { S.phase = 'end'; S.winner = 'Anna'; }
  if (DEMO === 'wacht') { S.turn = 1; S.stage = 'buy'; S.players[1].pos = 9; }
  if (DEMO === 'kijker') { S.players[0].id = 'd0'; [1, 3, 4].forEach(v => { S.owner[v] = 'd0'; }); }
  if (DEMO === 'failliet') { S.players[0].bankrupt = true; S.players[0].cash = 0; [1, 3, 4].forEach(v => { delete S.owner[v]; delete S.level[v]; }); S.turn = 1; }
  sync();
  if (DEMO === 'kaart') { S.card = { seq: ++S.cardSeq, stapel: 'herinnering', i: 0, wie: 'Anna' }; sync(); }
})();

// terugkomen na verversen
(function hervat() {
  if (DEMO) return;
  const rol = sessionStorage.jubRol, c = sessionStorage.jubCode, n = sessionStorage.jubNaam;
  if (!rol || !c || UITN || HASH.startsWith('#a=')) return;
  if (rol === 'host') {
    let oud = null;
    try { oud = JSON.parse(localStorage.getItem('jub-stand-' + c)); } catch (e) {}
    if (oud) startHost(c, n, oud);
  } else if (LOKAAL) startClient(c, n);
  schudden(false);
})();

// offline beschikbaar maken (werkt alleen op https of localhost)
if ('serviceWorker' in navigator && !LOKAAL) navigator.serviceWorker.register('sw.js').catch(() => {});
