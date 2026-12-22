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
const KLEUREN_STD = ['#c0182f', '#1a8560', '#d9730a', '#2a5bd8', '#8c2593', '#3a2d3b'];
let KLEUREN = KLEUREN_STD, PIONTEK = null;      // per plaats aan tafel; zetSpelers() neemt ze over uit de editie (veld 'spelers')
// Eigen plaatjes (img/vak/*.webp) voor de emoji die het spel kent: zo ziet het bord er op elk toestel hetzelfde uit.
// Een emoji die hier niet staat (bijvoorbeeld zelf gekozen in de maker) wordt gewoon als emoji getoond.
const BEELD = { '🚀': 'start', '🪜': 'zolder', '📸': 'herinnering', '🔧': 'garage', '🗄️': 'kantoortje', '🚲': 'bakfiets', '☕': 'koffie', '🥪': 'kantine',
  '🧽': 'afwas', '⛱️': 'terras', '🛠️': 'werkplaats', '🎁': 'verrassing', '📦': 'magazijn', '🚌': 'partybus', '✨': 'showroom', '💝': 'cadeaupot',
  '🥳': 'feestzaal', '🪑': 'vergaderzaal', '📚': 'bibliotheek', '🎨': 'atelier', '⛴️': 'boot', '🌿': 'daktuin', '🎪': 'paviljoen', '🍽️': 'corvee',
  '🔭': 'sterrenwacht', '🎭': 'theater', '🎈': 'ballon', '💃': 'balzaal', '🏆': 'plein', '🎂': 'p-taart', '🥂': 'feestzaal', '🎉': 'p-knaller',
  '🌟': 'p-ster', '🔨': 'hamer', '💰': 'geld', '🌭': 'worst', '🎤': 'microfoon', '🎟️': 'lot', '🎆': 'vuurwerk', '🎶': 'dans', '🎲': 'dobbel',
  '🍰': 'taart', '🔑': 'sleutel', '❤️': 'hart', '🏠': 'huis', '⏰': 'klok', '🎏': 'slinger' };
function pl(e) { const b = Object.prototype.hasOwnProperty.call(BEELD, e) ? BEELD[e] : ''; return b ? '<img class="pl" src="img/vak/' + b + '.webp" alt="" draggable="false">' : esc(e || ''); }
const PION = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a4.200 4.200 0 0 0-2.800 7.300C8.400 9.700 8 10.300 8 11h2.200c-.2 3.200-1.300 5.200-3.400 6.800-.5.400-.8.900-.8 1.500V21a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-1.700c0-.6-.3-1.100-.8-1.500-2.100-1.600-3.200-3.600-3.400-6.800H16c0-.700-.4-1.300-1.200-1.700A4.200 4.200 0 0 0 12 2z" fill="currentColor"/></svg>';
// De pion van plaats k aan tafel. Koos de editie eigen pionnen, dan heeft elke speler zijn eigen tekening; anders is het voor iedereen dezelfde.
const pionTek = k => (PIONTEK && PIONTEK[k]) || PION;
function zetSpelers() {
  const l = Array.isArray(C.spelers) && C.spelers.length === 6 ? C.spelers : null;
  KLEUREN = l ? l.map(s => s.kleur) : KLEUREN_STD; PIONTEK = l ? l.map(s => BORD.pionSvg(s.pion)) : null;
}
const steen = (el, n) => { el.dataset.n = n; };   // de ogen tekent style.css

const opslag = LOKAAL ? sessionStorage : localStorage;   // vast id per apparaat, zodat je na opnieuw verbinden je plek terugkrijgt
const me = opslag.jubId || (opslag.jubId = Math.random().toString(36).slice(2, 10));
let V = null;          // wat dit apparaat laat zien
let isHost = false, code = '', stuur = null, zendAllen = () => {};
let gezien = { rol: 0, kaart: 0, fx: 0 }, openVak = null, bezigMetRol = 0;      // bezigMetRol: er wordt nog iets getoond (worp, route, kaart, moment)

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
// Zet de melding op zijn plek:
// - staat er een venster open, dan staat de melding in dat venster, boven de inhoud (hij bedekt dus niets);
// - op het begin- en wachtscherm staat hij bovenaan in de pagina, boven de invoervelden;
// - in het spel hangt hij boven het bord, onder de spelersrij. De korte berichten (toasts) schuiven er dan onder.
function plaatsMeldingen() {
  if (!$('#toasts')) return;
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
    if (soort === 'los') h = Math.ceil(st.getBoundingClientRect().height) + 8;
    else if (nieuw && soort === 'in-paneel') { try { st.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  document.documentElement.style.setProperty('--status-h', h + 'px');
  document.body.classList.toggle('venster-open', !!bovensteVenster());
}
window.addEventListener('resize', plaatsMeldingen);
// hoeveel ruimte de spelersrij bovenin inneemt (style.css zet het bord en de meldingen eronder)
const meetBoven = () => { const h = $('#boven').offsetHeight; if (h) document.documentElement.style.setProperty('--boven', h + 'px'); };
if (window.ResizeObserver) new ResizeObserver(meetBoven).observe($('#boven')); else window.addEventListener('resize', meetBoven);
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#status')) melding(''); });      // een melding tik je weg (of met het kruisje)
function onthoud(rol, naam) { sessionStorage.jubRol = rol; sessionStorage.jubCode = code; sessionStorage.jubNaam = naam; sessionStorage.jubKijk = rol === 'client' && alleenKijken ? '1' : ''; }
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
    if (oud && oud.players.length > 1) melding('Spel hersteld. De andere spelers verbinden vanzelf opnieuw; lukt dat niet, nodig ze dan opnieuw uit.', true);
    startMakelaar();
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
// Spelleider: een bericht van een speler, en het wegvallen van een speler (voor beide manieren van verbinden).
function vanSpeler(k, tekst) {
  let m = null; try { m = JSON.parse(tekst); } catch (e) {}
  if (!m || !k.dc) return;
  k.pid = m.pid;
  if (m.a && (m.a.t === 'join' || m.a.t === 'kijk')) stuurEditie(k.dc);   // de editie van de spelleider geldt voor iedereen
  if (m.a && m.a.t === 'kijk') { k.pid = null; try { k.dc.send(JSON.stringify({ state: S })); } catch (e) {} return; }   // tv of meekijker: krijgt de stand, speelt niet mee
  handel(m.pid, m.a);
}
function spelerWeg(k) {
  const n = conns.indexOf(k); if (n >= 0) conns.splice(n, 1);
  // dezelfde speler kan al opnieuw verbonden zijn: dan is hij er gewoon nog
  if (k.pid && !conns.some(x => x.pid === k.pid)) handel(k.pid, { t: 'weg' });
}
// ---- Aanmelden met een scan. De spelleider meldt zich onder de spelcode bij de openbare PeerJS-dienst; een speler
// die de code scant vraagt daar de verbinding aan. De dienst geeft alleen bij het aanmelden de verbindingsgegevens
// door: het spel zelf loopt daarna rechtstreeks tussen de toestellen. Is de dienst er niet (geen internet), dan
// blijft de manier met twee scans over.
const kamerId = c => 'jubileumspel-' + c;
const kamerLink = () => BASIS + '#k=' + code;
// de bibliotheek komt van internet; was dat er net niet bij het laden van de pagina, dan halen we hem alsnog op
function laadPeer() {
  if (window.Peer) return Promise.resolve(true);
  const oud = document.querySelector('script[src*="peerjs"]'); if (!oud) return Promise.resolve(false);
  return new Promise(r => { const s = document.createElement('script'), t = setTimeout(() => r(!!window.Peer), 10000); s.src = oud.src; s.onload = s.onerror = () => { clearTimeout(t); s.remove(); r(!!window.Peer); }; document.head.appendChild(s); });
}
let makelaar = null, makelaarKlaar = false, makelaarT = 0, makelaarKeer = 0;
// Valt alleen de dienst weg (wifi hapert, telefoon sliep), dan meldt de spelleider zich met dezelfde verbinding opnieuw aan. Nooit
// zomaar een nieuwe maken: daarmee zouden alle spelers die al aan tafel zitten hun verbinding kwijtraken.
function startMakelaar() {
  if (LOKAAL || !isHost) return;
  clearTimeout(makelaarT);
  const opnieuw = () => { clearTimeout(makelaarT); makelaarT = setTimeout(startMakelaar, Math.min(15000, 1000 * 2 ** Math.min(makelaarKeer++, 4))); };
  if (!window.Peer) { laadPeer().then(ok => { if (ok) startMakelaar(); else opnieuw(); }); return; }
  let p = makelaar;
  if (p && !p.destroyed) {
    if (p.open) return;
    if (makelaarKeer % 6 === 5 && !p.disconnected && !conns.length) p.destroy();      // blijft hangen en er zit nog niemand aan: opnieuw beginnen
    else { if (p.disconnected) try { p.reconnect(); } catch (e) {} return opnieuw(); }      // 'open' zet deze wekker weer uit
  }
  try { p = makelaar = new Peer(kamerId(code), { config: ICE }); } catch (e) { return opnieuw(); }
  const weg = () => { if (p !== makelaar) return; makelaarKlaar = false; tekenKamer(); opnieuw(); };
  p.on('open', () => { if (p !== makelaar) return; clearTimeout(makelaarT); makelaarKeer = 0; makelaarKlaar = true; tekenKamer(); });
  p.on('disconnected', weg);
  p.on('error', e => { if (!p.open && !(e && (e.type === 'peer-unavailable' || e.type === 'webrtc'))) weg(); });
  p.on('connection', c => {
    const k = { pc: c.peerConnection, dc: null, pid: null };
    // het eerste bericht kan er al zijn voor 'open' gemeld wordt: ook dan hoort deze speler er meteen bij
    const erbij = () => { if (k.dc) return; k.dc = c.dataChannel; conns.push(k); if (!$('#nodigModal').classList.contains('hidden')) sluitNodig(); melding('Speler verbonden!'); };
    c.on('open', erbij);
    c.on('data', d => { erbij(); vanSpeler(k, d); });
    c.on('close', () => spelerWeg(k));
    c.on('error', () => {});
  });
  opnieuw();
}
// scherm weer aan of internet terug: niet op de wekker wachten
const weerOnline = () => { if (document.hidden) return; if (isHost && code && !LOKAAL && !makelaarKlaar) { makelaarKeer = 0; startMakelaar(); } if (kamerWek) kamerWek(); };
window.addEventListener('online', weerOnline); document.addEventListener('visibilitychange', weerOnline);
function tekenKamer() {
  const blok = $('#kamerBlok'); if (!blok) return;
  const aan = isHost && !LOKAAL && makelaarKlaar;
  blok.classList.toggle('hidden', !aan);
  if (aan && blok.dataset.code !== code) { blok.dataset.code = code; qrIn('#qrKamer', kamerLink()); }
  document.querySelectorAll('[data-tweescans]').forEach(b => { b.textContent = aan ? 'Lukt scannen niet? Verbind met twee scans' : 'Nodig een speler uit'; });
}
// Speler: verbinden via de spelcode. Dat lukt niet altijd in een keer (de spelleider herlaadt net, het wifi hapert, de dienst is druk),
// dus het gaat vanzelf een aantal keer opnieuw, met op het scherm wat er gebeurt. Valt de verbinding later weg, dan ook.
let kamerPeer = null, kamerNr = 0, kamerWek = null;
// Een poging. Geeft '' als de spelstand binnen is en anders waar het misging: 'stuk' (bibliotheek niet geladen), 'dienst' (geen internet of
// dienst onbereikbaar), 'weg' (geen spelleider onder deze code) of 'lijn' (spelleider gevonden, maar de toestellen bereiken elkaar niet).
async function kamerPoging(kamer, naam, nr) {
  if (!await laadPeer()) return 'stuk';
  return new Promise(klaar => {
    let af = false, c = null, waar = 'dienst', t = 0, p = kamerPeer;
    const eind = fout => {
      if (af) return; af = true; clearTimeout(t); p.off('open', bel); p.off('error', mis);
      if (fout && c) { if (fout === 'lijn') { const pc = c.peerConnection; if (pc) lokaalNetwerk(pc.localDescription && pc.localDescription.sdp, pc.remoteDescription && pc.remoteDescription.sdp); } try { c.close(); } catch (e) {} }
      klaar(fout);
    };
    const wacht = (ms, fout) => { clearTimeout(t); t = setTimeout(() => eind(fout), ms); };
    const mis = e => { const s = e && e.type; eind(s === 'peer-unavailable' ? 'weg' : s === 'webrtc' ? 'lijn' : 'dienst'); };
    const bel = () => {
      if (af || nr !== kamerNr) return eind('weg');
      waar = 'lijn'; wacht(14000, 'lijn');
      c = p.connect(kamerId(kamer), { reliable: true, serialization: 'raw' });
      if (!c) return eind('dienst');
      const ditC = c, meld = () => stuur && stuur(alleenKijken ? { t: 'kijk' } : { t: 'join', name: naam });
      c.on('open', () => {
        if (af || nr !== kamerNr) { try { ditC.close(); } catch (e) {} return; }
        const dc = ditC.dataChannel;
        stuur = a => { try { if (dc.readyState === 'open') dc.send(JSON.stringify({ pid: me, a })); } catch (e) {} };
        meld(); setTimeout(() => { if (!af) meld(); }, 3000);      // nog geen antwoord: een keer opnieuw aanmelden (dat kan geen kwaad)
        onthoud('client', naam); wacht(8000, 'lijn');
      });
      c.on('data', d => { let m = null; try { m = JSON.parse(d); } catch (e) {} if (!m || nr !== kamerNr || (af && !ditC.binnen)) return; if (!ditC.binnen) { ditC.binnen = true; eind(''); } neemBericht(m); });
      c.on('close', () => { if (!af) return eind('lijn'); if (ditC.binnen && nr === kamerNr) kamerVerbind(kamer, naam, true); });
      c.on('error', () => { if (!af) eind('lijn'); });
    };
    if (p && !p.destroyed && p.open) return bel();
    if (p) { try { p.destroy(); } catch (e) {} }
    try { p = kamerPeer = new Peer({ config: ICE }); } catch (e) { p = { off() {} }; return eind('dienst'); }
    wacht(9000, waar); p.on('open', bel); p.on('error', mis);
    p.on('error', () => {});      // een latere storing bij de dienst raakt de lopende verbinding niet
  });
}
const KAMER_ZEG = {
  weg: 'De spelleider is nog niet te vinden',
  dienst: 'Er is even geen verbinding met internet',
  stuk: 'Er is even geen verbinding met internet',
  lijn: 'De spelleider is gevonden, maar de verbinding komt nog niet tot stand'
};
const KAMER_EIND = {
  weg: 'De spelleider is niet te vinden. Staat het spel bij de spelleider open en is dit de code die nu op zijn scherm staat? Scan hem opnieuw of tik nog eens op Meedoen.',
  dienst: 'Verbinden lukte niet: dit toestel krijgt geen contact met internet. Zet wifi of mobiele data aan en tik nog eens op Meedoen, of vraag de spelleider om "verbind met twee scans".',
  lijn: 'De spelleider is gevonden, maar jullie toestellen kunnen elkaar niet bereiken. Ga op dezelfde wifi zitten (geen gastnetwerk, geen VPN) en tik nog eens op Meedoen, of vraag de spelleider om "verbind met twee scans".'
};
KAMER_EIND.stuk = KAMER_EIND.dienst;
// Blijft proberen tot het lukt, het geduld op is of iemand op Stoppen tikt. Geeft true als de speler aan tafel zit.
const KAMER_RUST = [0, 1, 2, 3, 4, 6, 8, 8];
async function kamerVerbind(kamer, naam, terug) {
  const nr = ++kamerNr, keer = terug ? 60 : KAMER_RUST.length; let fout = '';
  isHost = false; code = kamer;
  if (terug) melding('Verbinding kwijt. Opnieuw verbinden…', true);
  for (let k = 0; k < keer; k++) {
    const rust = terug && !k ? 1.5 : KAMER_RUST[Math.min(k, KAMER_RUST.length - 1)];
    if (rust) await new Promise(r => { const t = setTimeout(r, rust * 1000); kamerWek = () => { clearTimeout(t); r(); }; });
    kamerWek = null; if (nr !== kamerNr) return false;
    if (k || terug) melding((terug ? 'Verbinding kwijt. ' : '') + (fout ? KAMER_ZEG[fout] + '. ' : '') + 'We proberen het vanzelf opnieuw (poging ' + (k + 1) + (terug ? '' : ' van ' + keer) + ')…', true);
    fout = await kamerPoging(kamer, naam, nr);
    if (nr !== kamerNr) return false;
    if (!fout) { if (terug) melding('Weer verbonden!'); else if (k) melding('Gelukt, je bent verbonden!'); return true; }
  }
  melding(terug ? 'De verbinding met de spelleider is niet teruggekomen. Ververs deze pagina of scan de code van de spelleider opnieuw.' : KAMER_EIND[fout], true);
  return false;
}
const kamerStop = () => { kamerNr++; if (kamerWek) kamerWek(); if (kamerPeer) { try { kamerPeer.destroy(); } catch (e) {} kamerPeer = null; } melding(''); };
async function nodigUit() {
  const id = Math.random().toString(36).slice(2, 6);
  const pc = new RTCPeerConnection(ICE), dc = pc.createDataChannel('spel'), k = { pc, dc, pid: null };
  dc.onopen = () => { conns.push(k); delete wachtend[id]; sluitNodig(); melding('Speler verbonden!'); };
  dc.onmessage = e => vanSpeler(k, e.data);
  dc.onclose = () => spelerWeg(k);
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
// Een lang samengesteld woord mag op het platte bord netjes afbreken (Jubileum-plein); zelfde lijst als in bord3d.js. Het streepje verschijnt alleen als het nodig is.
const STAART = /(?:plein|boot|zaal|wacht|ballon|terras|hoek|theek|kamer|kantoor|box|tuin|bus|fiets|plaats|room|huisje|huis|kelder|feest|school|straat|laan|park|winkel|tent|toren|markt|brug|haven|strand|keuken|gang|zolder|schuur|loods|hal|club|café|molen|kerk|station|dienst|pot|wagen|auto|tje|nering|sing|toernooi|avond|reis|baan|veld)$/i;
const breekNaam = t => String(t).split(' ').map(w => { const m = w.length > 9 && w.match(STAART); return m && m.index > 3 ? w.slice(0, m.index) + '\u00ad' + m[0] : w; }).join(' ');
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

// kleine hulpjes voor de weergave
// Instellingen en regels die niet in elke versie van regels.js zitten: met een veilige terugval.
const instelling = (k, d) => typeof getal === 'function' ? getal(k, d) : (C[k] != null && Number.isFinite(+C[k]) ? +C[k] : d);
const magSlinger = (st, i) => typeof magVersieren === 'function' ? magVersieren(st, i) : groepVol(st, i);
const keerHuur = st => (typeof huurKeer === 'function' && st ? huurKeer(st) : 1) || 1;
const metRondes = st => !!st && st.maxRondes > 0 && 'ronde' in st;
const laatsteRonde = st => metRondes(st) && st.ronde >= st.maxRondes && st.phase === 'play';
const rustigeWens = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const rustig = () => document.hidden || rustigeWens();
// Zet een animatie-class (uit style.css) even aan. Bestaat de class niet, dan gebeurt er niets.
function fx(el, klas, ms) {
  if (!el || rustig()) return;
  el.classList.remove(klas); void el.offsetWidth; el.classList.add(klas);
  clearTimeout(el['t-' + klas]); el['t-' + klas] = setTimeout(() => el.classList.remove(klas), ms || 900);
}
function confetti(aantal) {
  const laag = $('#confetti');
  if (!laag || rustig()) return;
  const kleuren = ['var(--lint)', 'var(--letop)', 'var(--g-b)', 'var(--g-a)', 'var(--g-f)', 'var(--wit)'];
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
// ---------------------------------------------------------------- weergave: standen verwerken
function toon(id) {
  ['home', 'lobby', 'game'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));
  if (document.body.dataset.scherm !== id) { document.body.dataset.scherm = id; window.scrollTo(0, 0); fx($('#' + id), 'fx-scherm', 700); }
}

// Een nieuwe stand komt binnen. V blijft wat er nu op het scherm staat tot alles wat er gebeurd is ook echt getoond is
// (troef, worp, route, kaart, nieuwe ronde). Zo verklapt niets de uitslag. Komen er intussen meer standen binnen, dan
// wachten die in de rij; is er al een volgende worp, dan loopt dit toestel achter en haalt het in.
const rij = [];
let animatieNr = 0, rolBezig = 0;
function ontvang(st) {
  if (st.code) code = st.code;
  veilOntvang(st);
  if (!V) {
    V = st; werkLogBij(st.log || []);
    gezien = { rol: st.rollSeq, kaart: st.cardSeq, fx: st.fx ? st.fx.seq : 0 }; melding('');
    return teken();
  }
  rij.push(st);
  if (!bezigMetRol) return werkRijAf();
  if (st.rollSeq > rolBezig || st.phase !== 'play' || rij.length > 8) haalIn();
}
// Breekt lopende bewegingen af; de stand die erbij hoort wordt meteen getekend.
function haalIn() {
  animatieNr++;
  if (bord) { try { bord.stop(); } catch (e) {} }
}
function neemOver(st) {
  V = st; werkLogBij(st.log || []);
  if (st.cardSeq < gezien.kaart) gezien.kaart = st.cardSeq;      // een nieuw spel telt weer vanaf nul
  teken();
}
function werkRijAf() {
  while (rij.length) {
    const st = rij.shift(), ingehaald = rij.some(x => x.rollSeq > st.rollSeq);
    if (!ingehaald && !document.hidden && st.phase !== 'lobby' && ietsTeZien(V, st)) {
      bezigMetRol = 1; rolBezig = st.rollSeq; stopRoep();
      document.body.classList.add('bezig');      // tijdens de worp en de route staan de knoppen even uit
      if (isHost && st.auction) veilHost.naRol = true;
      // wat er ook gebeurt: na een uiterste tijd wordt de stand getekend
      const route = st.zet && Array.isArray(st.zet.via) ? st.zet.via.length : 0;
      limiet(speelAf(V, st), 24000 + route * 9000).catch(() => {}).then(() => {
        animatieNr++; bezigMetRol = 0; document.body.classList.remove('bezig');
        neemOver(st);
        // een veiling die door deze worp begon: de klok start pas nu iedereen het bord weer ziet
        if (isHost && veilHost.naRol && S && S.auction && veilSig(S.auction) === veilHost.sig) { veilHost = { sig: '', eind: 0 }; S.auction.rest = veilDuur(); sync(); }
        veilHost.naRol = false;
        werkRijAf();
      });
      return;
    }
    if (st.card) gezien.kaart = Math.max(gezien.kaart, st.card.seq);
    neemOver(st);
  }
}
const slaap = ms => new Promise(r => setTimeout(r, ms));
const limiet = (belofte, ms, waarde) => new Promise(r => { const t = setTimeout(() => r(waarde), ms); Promise.resolve(belofte).catch(() => waarde).then(x => { clearTimeout(t); r(x); }); });
const verplaatst = (was, st) => st.players.filter(p => { const o = was.players.find(q => q.id === p.id); return o && o.pos !== p.pos && !p.bankrupt; });
const nieuweRonde = (was, st) => st.phase === 'play' && was.phase === 'play' && 'ronde' in st && st.ronde > was.ronde;
function ietsTeZien(was, st) {
  if (was.phase !== 'play') return false;
  return st.rollSeq > was.rollSeq || verplaatst(was, st).length > 0 || !!gespeeldeTroef(was, st) || (st.card && st.card.seq > gezien.kaart)
    || (nieuweRonde(was, st) && (!!gebeurtenisVan(st) || laatsteRonde(st)));
}
// Speelt alles af wat er tussen twee standen gebeurd is, in de volgorde waarin het gebeurde.
async function speelAf(was, st) {
  const nr = animatieNr, bezig = () => nr === animatieNr && !document.hidden;
  const tr = gespeeldeTroef(was, st);
  if (tr) await troefMoment(tr, st, nr, was);
  let gelopen = null;
  if (st.rollSeq > was.rollSeq && bezig()) {
    // De spelleider stuurt de route van de pion mee (st.zet). Ontbreekt die (oud bewaard spel of oudere spelleider),
    // dan stond wie gooide in de vorige stand aan de beurt en loopt zijn pion alleen het gegooide aantal vakken.
    const zet = st.zet && st.zet.seq === st.rollSeq && Array.isArray(st.zet.via) && Number.isInteger(st.zet.van) ? st.zet : null;
    const loper = zet ? st.players.find(p => p.id === zet.pid) : was.players[was.turn];
    if (loper) { gelopen = loper.id; zegBezig(loper.id === me ? 'Je gooit…' : loper.name + ' gooit…'); }
    await werp(st.dice, nr);
    if (bezig() && loper) { zegBezig((loper.id === me ? 'Je loopt ' : loper.name + ' loopt ') + (st.dice[0] + st.dice[1]) + ' vakken'); if (zet) await loopRoute(loper.id, zet, st, nr); else await loopPion(loper.id, loper.pos, st, nr); }
  }
  if (nieuweRonde(was, st) && bezig() && (gebeurtenisVan(st) || laatsteRonde(st))) await rondeMoment(st, nr);
  // wie door iets anders verplaatst is (een troef of de stoelendans) springt naar zijn nieuwe plek
  if (bezig()) await Promise.all(verplaatst(was, st).filter(p => p.id !== gelopen).map(p => {
    const b = beweger(p, nr);
    return b && b.spring(was.players.find(q => q.id === p.id).pos, p.pos, 'kaart').then(nu => { if (nu != null) posGetoond[p.id] = nu; });
  }));
  if (st.card && st.card.seq > gezien.kaart) {
    if (bezig()) await kaartTussendoor([String(st.card.stapel), st.card.i], st.card.wie, nr, 'tik om verder te gaan');
    gezien.kaart = Math.max(gezien.kaart, st.card.seq);
  }
}

// ---- het bord: in 3D als het kan (bord3d.js), anders het platte bord. Het platte bord blijft altijd meegetekend,
// zodat het spel meteen verder kan als 3D niet laadt of wegvalt.
let bord = null, bordVan = '', bordBezig = false, bordMis = false;
const wilPlat = () => QS.has('plat') || localStorage.jubBord === 'plat';
const bordTekst = () => JSON.stringify([C.titel, C.ondertitel, C.munt, C.groepen, C.vakken, C.spelers, (C.uiterlijk || {}).tafel || 'turkoois']);
async function start3d() {
  if (bord || bordBezig || bordMis || wilPlat() || !window.Bord3D) return tekenBordKeuze();
  bordBezig = true;
  const vak = $('#tafel');
  try {
    if (!Bord3D.beschikbaar()) throw new Error('geen WebGL');
    const van = bordTekst();
    let laat = false;
    const maak = Bord3D.maak(vak, { config: C, kleuren: KLEUREN, pionnen: Array.isArray(C.spelers) ? C.spelers.map(s => s.pion) : null, beeld: e => (Object.prototype.hasOwnProperty.call(BEELD, e) ? 'img/vak/' + BEELD[e] + '.webp' : null), rustig: rustigeWens(), opVak: tikVak, zicht: () => ($('#veld').clientHeight - 22) / (vak.clientHeight || 1),
      opGeluid: x => geluid(x === 'tik' ? 'steen' : x), opKapot: () => { if (bord) stop3d(true); } });
    maak.then(b => { if (laat) b.ruim(); }).catch(() => {});
    const b = await limiet(maak, 20000);
    if (!b) { laat = true; throw new Error('het 3D-bord kwam niet klaar'); }
    if (van !== bordTekst() || wilPlat()) { b.ruim(); bordBezig = false; return wilPlat() ? tekenBordKeuze() : start3d(); }      // intussen kwam de editie van de spelleider binnen
    bord = b; bordVan = van;
    document.body.classList.add('d3');
    if (V && V.phase !== 'lobby') { bord.zetStand(V, me); }
    kijkRust();
  } catch (e) { bordMis = true; vak.textContent = ''; console.info('3D-bord niet beschikbaar: ' + (e && e.message)); }
  bordBezig = false;
  tekenBordKeuze();
}
function stop3d(mis) {
  const b = bord; bord = null; if (mis) bordMis = true;
  document.body.classList.remove('d3');
  if (b) { haalIn(); try { b.ruim(); } catch (e) {} }
  $('#tafel').textContent = '';
  getoond.length = 0; if (V) teken();
  tekenBordKeuze();
}
function tekenBordKeuze() {
  const kan = !!window.Bord3D && !bordMis;
  $('#bBord').classList.toggle('hidden', !kan);
  $('#bBord span').textContent = wilPlat() ? 'Bord in 3D' : 'Plat bord';
}
window.addEventListener('bord3d-klaar', () => start3d());
// waar de camera naar kijkt als er niets beweegt
// Op een telefoon zijn de namen in het overzicht klein; in je eigen beurt blijft de camera daarom bij je pion.
let dichtbij = false;
function kijkRust() {
  if (!bord) return;
  const cur = V && V.players[V.turn], speelt = !!V && V.phase === 'play' && !!cur;
  if (speelt && V.stage === 'buy') { bord.kijk('vak', cur.pos); dichtbij = true; }
  else if (speelt && cur.id === me && !V.mini && innerWidth < innerHeight && !document.body.classList.contains('tv')) { bord.kijk('speler', me); dichtbij = true; }
  else { bord.kijk('overzicht'); dichtbij = false; }
  tekenKijkKnop();
}
function tekenKijkKnop() {
  $('#kijkKnop').innerHTML = dichtbij ? ICO.heel : ICO.zoek;
  $('#kijkKnop').setAttribute('aria-label', dichtbij ? 'Hele bord bekijken' : 'Naar de pion');
}
$('#kijkKnop').addEventListener('click', () => {
  const cur = V && V.players[V.turn], p = V && (V.players.find(q => q.id === me && !q.bankrupt) || cur);
  if (!bord || !p) return;
  dichtbij = !dichtbij; geluid('tik');
  if (dichtbij) bord.kijk('speler', p.id); else bord.kijk('overzicht');
  tekenKijkKnop();
});

// ---- dobbelen
async function werp(d, nr) {
  tril([60, 40, 60, 40, 120]);
  if (bord) await limiet(bord.rol(d), 7000); else { geluid('dobbel'); await rolAnimatie(d); geluid('land'); }
  if (nr !== animatieNr) return;
  toonWorp(d);
  await slaap(150);
}
function toonWorp(d) {
  const el = $('#worp');
  el.innerHTML = '<b>' + (d[0] + d[1]) + '</b>' + (d[0] === d[1] ? '<span>dubbel!</span>' : '');
  el.classList.remove('hidden'); fx(el, 'fx-plop', 500);
  clearTimeout(toonWorp.t); toonWorp.t = setTimeout(() => el.classList.add('hidden'), 1500);
}
function rolAnimatie(d) {
  return new Promise(klaar => {
    const box = $('#dobbel'), el = box.children, nr = animatieNr;
    const eind = () => { box.classList.remove('rol'); steen(el[0], d[0]); steen(el[1], d[1]); box.setAttribute('aria-label', 'Gegooid: ' + d[0] + ' en ' + d[1]); };
    if (rustig()) { eind(); return klaar(); }
    box.classList.add('rol');
    const t0 = Date.now();
    const t = setInterval(() => {
      if (Date.now() - t0 >= 900 || nr !== animatieNr) {   // op tijd, zodat een tabblad op de achtergrond niet blijft hangen
        clearInterval(t); eind(); fx(el[0], 'fx-stuiter', 700); fx(el[1], 'fx-stuiter', 700);
        return setTimeout(klaar, 300);
      }
      steen(el[0], rnd()); steen(el[1], rnd());
    }, 90);
  });
}
// De pion van een speler, op het 3D-bord of op het platte bord. loop() en spring() geven het vak terug waar hij uitkomt,
// of null als het afgebroken is.
function beweger(p, nr) {
  const goed = x => (nr === animatieNr ? x : null);
  if (bord) {
    const b = bord;
    return {
      loop: async (van, n) => {
        const doel = ((van + n) % N + N) % N;
        await limiet(b.loop(p.id, van, n), 2500 + Math.abs(n) * 700);
        return goed(doel);
      },
      spring: async (van, naar, hoe) => { await limiet(b.spring(p.id, van, naar, hoe), 5000); return goed(naar); }
    };
  }
  if (rustig()) return null;
  const tok = document.querySelector('#cellen .tok[data-p="' + p.k + '"]');
  if (!tok) return null;
  return { loop: (van, n) => loopStappen(tok, van, n, nr), spring: (van, naar, hoe) => vlieg(tok, van, naar, hoe, nr) };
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
// Toont de kaart en wacht tot hij weggetikt is (of een paar tellen). Bij wie de kaart trok staat hij vol in beeld;
// bij de anderen hangt hij boven het bord, zodat zij gewoon door kunnen.
function kaartTussendoor(kaart, wie, nr, tekst) {
  return new Promise(klaar => {
    const el = $('#kaart'), t0 = Date.now(), cur = V.players[V.turn], mijn = !!cur && cur.id === me;
    if (!Array.isArray(kaart) || !toonKaartVan(String(kaart[0]), kaart[1], wie, mijn ? tekst : '', mijn)) return klaar(false);
    const t = setInterval(() => {
      if (nr !== animatieNr || el.classList.contains('hidden') || Date.now() - t0 > (mijn ? 7000 : 4600)) {
        clearInterval(t); venster(el, false);
        setTimeout(() => klaar(nr === animatieNr), 250);
      }
    }, 80);
  });
}
// De hele route van een worp: lopen, en daarna elke sprong uit zet.via (lopen bij 'stappen', springen bij 'naar').
async function loopRoute(pid, zet, st, nr) {
  const p = st.players.find(q => q.id === pid);
  if (!p) return;
  const b = beweger(p, nr), metKaart = zet.via.filter(x => x.kaart);
  let nu = b ? await b.loop(zet.van, Math.max(0, Math.min(12, zet.stappen | 0))) : zet.van;
  for (const x of zet.via.slice(0, 6)) {
    if (nu == null || nr !== animatieNr) return;
    if (x.kaart) {
      const getoondK = await kaartTussendoor(x.kaart, p.name, nr, 'tik om verder te gaan');
      if (nr !== animatieNr) return;
      // was dit de laatste kaart van de worp, dan hoeft hij straks niet nog een keer in beeld
      if (getoondK && x === metKaart[metKaart.length - 1] && st.card && String(st.card.stapel) === String(x.kaart[0]) && st.card.i === x.kaart[1]) gezien.kaart = Math.max(gezien.kaart, st.card.seq);
    }
    if (b) nu = Number.isInteger(x.naar) ? await b.spring(nu, x.naar, x.hoe) : await b.loop(nu, Math.max(-12, Math.min(12, x.stappen | 0)));
  }
  if (nu != null) posGetoond[pid] = nu;
  if (nr === animatieNr) await slaap(250);
}
// Zonder route van de spelleider (oud bewaard spel): de pion loopt het gegooide aantal vakken.
// Wie door een kaart of de afwas ergens anders eindigt, springt daarna bij het tekenen.
async function loopPion(pid, van, st, nr) {
  const p = st.players.find(q => q.id === pid), stappen = st.dice[0] + st.dice[1];
  if (!p || van == null) return;
  const doel = (van + stappen) % N, soort = C.vakken[doel].type;
  if (p.pos !== doel && soort !== 'kaart' && soort !== 'naarafwas') return;      // drie keer dubbel: meteen naar de afwas
  const b = beweger(p, nr), nu = b ? await b.loop(van, stappen) : null;
  if (nu != null) posGetoond[pid] = nu;
}

// Laat een kaart zien: hij valt met de rug naar boven op tafel en draait dan om.
let kaartNr = 0;
function toonKaartVan(stapel, i, wie, sluitTekst, vol) {
  const k = (C.kaarten[stapel] || [])[i], el = $('#kaart'), nr = ++kaartNr;
  if (!k) return false;
  const beeld = k.video ? '<video src="' + esc(k.video) + '" autoplay muted loop playsinline></video>'
    : k.foto ? '<img class="foto" src="' + esc(k.foto) + '" alt="" onerror="this.remove()">'
    : '<div class="kanim a-' + esc(k.anim || 'stuiter') + '" aria-hidden="true">' + pl(k.ico || '🎉') + '</div>';
  const rug = C.vakken.find(v => v.type === 'kaart' && String(v.stapel) === stapel);
  el.classList.toggle('mee', !vol);
  el.innerHTML = '<div class="kaart3 s-' + esc(stapel) + '"><div class="kaartin rug" aria-hidden="true"><div class="rugin">' + pl(rug ? rug.ico : '🎁') + '<b>' + esc(rug ? rug.naam : stapel) + '</b></div></div>'
    + '<div class="kaartin voor"><div class="kstapel">' + esc(stapel) + ' voor ' + esc(wie || '') + '</div>'
    + beeld + '<p>' + esc(kaartTekst(k)) + '</p><small>' + [k.van ? 'Ingestuurd door ' + esc(k.van) : '', esc(sluitTekst)].filter(Boolean).join(' · ') + '</small></div></div>';
  const kaart = el.firstChild;
  venster(el, true); geluid('kaart');
  if (rustigeWens()) kaart.classList.add('om'); else setTimeout(() => { if (kaartNr === nr) { kaart.classList.add('om'); geluid('omdraai'); } }, 620);
  return true;
}

// ---- grote momenten: een troef die gespeeld wordt en een nieuwe ronde. Ze houden niemand tegen: tikken gaat erdoorheen,
// behalve op het kaartje zelf (dan is het moment meteen voorbij).
// naar: (mag ontbreken) het element waar de grote kaart aan het eind heen vliegt, bijvoorbeeld de balk met de gebeurtenis.
function moment(html, klas, duur, nr, naar) {
  return new Promise(klaar => {
    const el = $('#moment'), t0 = Date.now();
    el.innerHTML = html; el.className = klas;
    let af = false;
    const eind = () => {
      if (af) return; af = true; clearInterval(t);
      const kaart = el.querySelector('.gebkaart,.troefkaart'), ms = naar && nr === animatieNr ? vliegNaar(kaart, $(naar), 420) : 0;
      el.classList.add(ms ? 'reist' : 'weg'); setTimeout(() => { el.className = 'hidden'; el.innerHTML = ''; klaar(); }, rustigeWens() ? 0 : ms || 260);
    };
    el.onclick = eind;
    const t = setInterval(() => { if (nr !== animatieNr || Date.now() - t0 > duur) eind(); }, 80);
  });
}
const troefInfo = id => { const t = (typeof TROEVEN !== 'undefined' && TROEVEN[id]) || { naam: String(id), tekst: '', ico: '🌟', wanneer: 'altijd', doel: null }; return id === 'slinger' ? Object.assign({}, t, { ico: '🎏' }) : t; };
// lange namen breken op een klein kaartje netjes af (zacht afbreekstreepje)
const kaartNaam = id => esc(troefInfo(id).naam).replace(/(Geluks|Afwas|Vrij|Los)(dobbel|briefje|kaartje|geknoopt)/, '$1\u00AD$2').replace('dobbelstenen', 'dobbel\u00ADstenen');
const magTroefNu = id => typeof magTroef === 'function' && !!V && magTroef(V, me, id);
const doelenVan = id => (typeof troefDoelen === 'function' && V ? troefDoelen(V, me, id) : null) || [];
const mijnTroeven = p => (p && Array.isArray(p.troef) ? p.troef : []);
// Welke troef is er tussen twee standen gespeeld? Vergelijkt de hand van wie aan de beurt was.
function gespeeldeTroef(was, st) {
  const cur = was.players[was.turn], nu = cur && st.players.find(p => p.id === cur.id);
  if (!nu || st.turn !== was.turn || st.rollSeq !== was.rollSeq) return null;
  const over = mijnTroeven(nu).slice(), weg = mijnTroeven(cur).filter(id => { const i = over.indexOf(id); if (i < 0) return true; over.splice(i, 1); return false; });
  return weg.length === 1 ? { pid: cur.id, id: weg[0] } : null;
}
function troefKaart(id, extra) {
  const t = troefInfo(id);
  return '<div class="troefkaart ' + (extra || '') + '"><div class="tico">' + pl(t.ico) + '</div><b>' + esc(t.naam) + '</b><p>' + esc(t.tekst) + '</p></div>';
}
// Raakt een gespeelde troef iemand anders? Dan staat hier wie, en wat het voor die speler betekent.
function troefRaakt(was, st, tr) {
  const oud = id => was.players.find(q => q.id === id) || {}, dader = (st.players.find(q => q.id === tr.pid) || {}).name || 'Iemand';
  const anders = f => st.players.find(q => q.id !== tr.pid && f(q, oud(q.id)));
  const vak = f => C.vakken.findIndex((v, i) => was.owner[i] != null && was.owner[i] !== tr.pid && f(i));
  if (tr.id === 'corvee') { const q = anders((n, o) => n.skip > (o.skip || 0)); return q && { pid: q.id, tekst: 'Jij slaat een beurt over. Afkopen kan voor ' + geld(instelling('afkoop', 50)) + '.' }; }
  if (tr.id === 'graai') { const q = anders((n, o) => mijnTroeven(n).length < mijnTroeven(o).length), weg = q && mijnTroeven(oud(q.id)).find(x => !mijnTroeven(q).includes(x)); return q && { pid: q.id, tekst: dader + ' pakt ' + (weg ? '"' + troefInfo(weg).naam + '"' : 'een troef') + ' uit jouw hand.' }; }
  if (tr.id === 'losknoop') { const i = vak(j => (st.level[j] || 0) < (was.level[j] || 0)); return i >= 0 ? { pid: was.owner[i], vak: i, tekst: 'Er is een ' + C.upgradeNaam + ' weg bij ' + C.vakken[i].naam + '.' } : null; }
  if (tr.id === 'uitkoop') { const i = vak(j => st.owner[j] === tr.pid); return i >= 0 ? { pid: was.owner[i], vak: i, tekst: dader + ' neemt ' + C.vakken[i].naam + ' over. Jij krijgt ' + geld(uitkoopPrijs(i)) + '.' } : null; }
  return null;
}
function troefMoment(tr, st, nr, was) {
  const p = st.players.find(q => q.id === tr.pid), t = troefInfo(tr.id), begin = (p ? p.name : '') + ' speelt ' + t.naam,
    regel = (st.log || []).slice(-6).filter(r => r.startsWith(begin)).pop(), rest = regel ? regel.slice(begin.length).replace(/^[:\s]+/, '').replace(/^en /, '') : '';
  const raak = was ? troefRaakt(was, st, tr) : null, opMij = !!raak && raak.pid === me;
  if (opMij) { geluid('opjou'); tril([80, 50, 80, 50, 220]); lijst('min', 2400); } else { geluid('troef'); tril(tr.pid === me ? [40, 40, 120] : 40); }
  return moment('<div class="mo-kop"><span class="tk" style="color:' + KLEUREN[p ? p.k : 0] + '">' + pionTek(p ? p.k : 0) + '</span>' + (tr.pid === me ? 'Jij speelt een troef' : esc(p ? p.name : '') + (opMij ? ' speelt een troef op jou!' : ' speelt een troef')) + '</div>'
    + troefKaart(tr.id, 'groot') + (opMij || rest ? '<div class="mo-doel">' + esc(opMij ? raak.tekst : hoofd(rest)) + '</div>' : ''), 'troef' + (opMij ? ' opjou' : ''), opMij ? 3400 : tr.pid === me ? 1900 : 2500, nr)
    // op het 3D-bord komt de kaart daarna neer op wie of wat hij raakt; het spel wacht daar niet op
    .then(() => { if (raak && bord && bord.troef && nr === animatieNr) { try { bord.troef(t.ico, raak.vak != null ? { vak: raak.vak } : { pid: raak.pid }); } catch (e) {} } });
}
const gebeurtenisVan = st => (st && st.gebeurtenis && typeof GEBEURTENISSEN !== 'undefined' && GEBEURTENISSEN[st.gebeurtenis.id]) || null;
function rondeMoment(st, nr) {
  const g = gebeurtenisVan(st), laatste = laatsteRonde(st);
  geluid(laatste ? 'finale' : 'ronde'); tril([60, 50, 60]);
  if (laatste) lijst('beurt', 2200);
  const rondes = st.maxRondes > 0 && st.maxRondes <= 20 ? '<div class="rondes" aria-hidden="true">' + Array.from({ length: st.maxRondes }, (x, n) => '<i class="' + (n + 1 < st.ronde ? 'was' : n + 1 === st.ronde ? 'nu' : '') + '"></i>').join('') + '</div>' : '';
  return moment('<div class="mo-kop">' + (laatste ? 'Laatste ronde!' : 'Ronde ' + st.ronde + (st.maxRondes > 0 ? ' van ' + st.maxRondes : '')) + rondes + '</div>'
    + (g ? '<div class="gebkaart"><div class="tico">' + pl(g.ico) + '</div><b>' + esc(g.naam) + '</b><p>' + esc(g.tekst) + '</p></div>' : '')
    + (laatste && keerHuur(st) > 1 ? '<div class="mo-doel">Alle huur telt nu <b>' + keerHuur(st) + ' keer</b></div>' : ''), 'ronde' + (laatste ? ' finale' : ''), g ? 3200 : 2200, nr, g ? '#balk' : null);
}

function plek(i) {
  const z = N / 4;
  if (i <= z) return [z + 1, z + 1 - i];
  if (i <= 2 * z) return [z + 1 - (i - z), 1];
  if (i <= 3 * z) return [1, 1 + (i - 2 * z)];
  return [1 + (i - 3 * z), z + 1];
}
const kleurVan = id => { const p = V.players.find(q => q.id === id); return p ? KLEUREN[p.k] : '#888'; };
const pion = p => '<span class="tk" style="color:' + KLEUREN[p.k] + '" aria-hidden="true">' + pionTek(p.k) + '</span>';

// ---------------------------------------------------------------- weergave: tekenen
let kasGetoond = {}, bordGetoond = null, potGetoond = null, posGetoond = {}, stageGetoond = '';
const getoond = [];   // per vak wat er nu op het platte bord staat, zodat alleen gewijzigde vakken opnieuw getekend worden
function teken() {
  if (!V) return;
  const ik = V.players.find(p => p.id === me);
  document.querySelectorAll('.nodig').forEach(b => b.classList.toggle('hidden', !isHost || LOKAAL));
  if (V.phase === 'lobby') {
    toon('lobby'); document.title = C.titel; logGemeld = heleLog.length; kasGetoond = {}; bordGetoond = null; posGetoond = {}; eindeDicht = false;
    vorigBeeld = { cash: ik ? ik.cash : 0, skip: 0, failliet: false, beurt: false, turn: -1, phase: 'lobby', rol: V.rollSeq, trade: '', weg: '', troef: 0 };
    ['#veiling', '#ruilVraag', '#ruilModal', '#bezitModal', '#vakModal', '#troefModal', '#menuModal'].forEach(s => venster($(s), false));
    $('#einde').classList.add('hidden'); tekenMini(null);
    return tekenLobby(ik);
  }
  toon('game');
  const cur = V.players[V.turn], spelend = V.phase === 'play';
  const mijnBeurt = !!ik && spelend && cur.id === me && !ik.bankrupt;
  document.body.classList.toggle('mijnbeurt', mijnBeurt);
  if (kies && (!mijnBeurt || !magTroefNu(kies.id))) stopKiezen(true);
  tekenPlatBord(cur, spelend);
  if (bord) {
    try { bord.zetStand(V, me); } catch (e) { console.error(e); }
    // de camera gaat alleen terug als er iets verandert: wie zelf rondkijkt, wordt niet gestoord
    const nu = V.phase + '/' + V.stage + '/' + V.turn + '/' + V.rollSeq;
    if (nu !== stageGetoond && !kies) kijkRust();
    stageGetoond = nu;
  }
  document.body.dataset.vraagt = watVraagt(ik, mijnBeurt);
  tekenBalk(spelend);
  const fxNieuw = tekenSpelers(cur, spelend);
  tekenActie(ik, cur, mijnBeurt);
  tekenHand(ik);
  tekenKoopkaart(cur, spelend);
  tekenTv(cur, spelend);
  tekenEinde();
  document.title = (mijnBeurt ? '● Jij bent aan de beurt · ' : '') + C.titel;
  tekenVeiling(ik, spelend);
  tekenRuilVraag(spelend);
  if (!mijnBeurt || V.trade) venster($('#ruilModal'), false);
  if (!spelend) { venster($('#troefModal'), false); }
  if (openVak != null) tekenVak();
  if (!$('#bezitModal').classList.contains('hidden')) tekenBezit();
  if (!$('#plekkenModal').classList.contains('hidden')) tekenPlekken();
  if (!$('#logModal').classList.contains('hidden')) tekenLog();
  if (!$('#menuModal').classList.contains('hidden')) tekenMenu();
  if (!$('#troefModal').classList.contains('hidden')) tekenTroef();
  tekenMini(spelend ? V.mini : null);
  meldNieuws(ik, cur, mijnBeurt, fxNieuw);
  plaatsMeldingen();
}

function tekenPlatBord(cur, spelend) {
  const cellen = $('#cellen'), doelen = kies ? kies.doelen : [];
  if ($('#bord').dataset.n !== String(N)) $('#bord').dataset.n = N;      // style.css kiest hiermee de rijen en de lettermaten
  if (cellen.children.length !== N) { cellen.innerHTML = C.vakken.map(() => '<div></div>').join(''); getoond.length = 0; }
  C.vakken.forEach((v, i) => {
    const [r, c] = plek(i), o = V.owner[i], l = V.level[i] || 0, eig = o != null ? V.players.find(p => p.id === o) : null;
    const hier = V.players.filter(p => p.pos === i && !p.bankrupt);
    const toks = hier.map(p => '<span class="tok" data-p="' + p.k + '" style="color:' + KLEUREN[p.k] + '">' + pionTek(p.k) + '</span>').join('');
    const zeg = v.naam + (v.prijs ? (eig ? ', van ' + eig.name + (l ? ', ' + l + ' ' + C.upgradeNaam + (l > 1 ? 's' : '') : '') : ', te koop voor ' + geld(koopPrijs(V, i))) : '')
      + (hier.length ? '. Hier staat: ' + hier.map(p => p.name).join(', ') : '');
    const html = '<div class="vak t-' + v.type + (i % (N / 4) === 0 ? ' hoek' : '') + (o != null ? ' bezit' : '') + (cur && cur.pos === i && spelend ? ' hier' : '')
      + (kies ? (kies.keus === i ? ' keus' : doelen.includes(i) ? ' keuze' : ' flets') : '') + '"'
      + ' data-i="' + i + '" role="button" tabindex="0" aria-label="' + esc(zeg) + '" style="grid-row:' + r + ';grid-column:' + c + ';' + (v.groep ? '--g:' + C.groepen[v.groep].kleur + ';' : '') + (o != null ? '--o:' + kleurVan(o) : '') + '">'
      + (v.groep ? '<div class="strip"></div>' : '') + (l ? '<div class="lvl" style="--n:' + l + '">' + '●'.repeat(l) + '</div>' : '')
      + '<div class="ico">' + pl(v.ico) + '</div><div class="nm' + (Math.max(...kortNaam(v).split(/[ -]/).map(w => w.length)) > 11 ? ' lang' : '') + (/ /.test(kortNaam(v)) && kortNaam(v).length > 11 ? ' twee' : '') + '">' + esc(breekNaam(kortNaam(v))) + '</div>' + (v.prijs ? '<div class="pr">' + geld(koopPrijs(V, i)) + '</div>' : v.type === 'bonus' ? '<div class="pr">+' + geld(v.bedrag) + '</div>' : '')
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
  steen($('#dobbel').children[0], V.dice[0]); steen($('#dobbel').children[1], V.dice[1]);
  $('#log').innerHTML = V.log.length ? V.log.slice(-5).reverse().map(t => '<div>' + esc(t) + '</div>').join('') : '<div>Hier lees je straks wat er gebeurt.</div>';
}

const rondeTekst = kort => V.phase === 'end' ? 'Klaar' : !('ronde' in V) ? '' : laatsteRonde(V) ? 'Laatste ronde' : 'Ronde ' + V.ronde + (V.maxRondes > 0 ? (kort ? '/' : ' van ') + V.maxRondes : '');
function tekenBalk(spelend) {
  $('#rondeKnop').innerHTML = esc(rondeTekst(true)) + (spelend && keerHuur(V) > 1 ? '<small>huur ' + keerHuur(V) + 'x</small>' : '');
  $('#rondeKnop').classList.toggle('hidden', !rondeTekst(true));
  const g = spelend ? gebeurtenisVan(V) : null;
  $('#gebLabel').classList.toggle('hidden', !g);
  if (g) $('#gebLabel').innerHTML = pl(g.ico) + '<span>' + esc(g.naam) + '</span>';
  $('#pot').innerHTML = pl('💝') + '<b>' + geld(V.pot || 0) + '</b>';
  $('#pot').setAttribute('aria-label', 'Cadeaupot: ' + geld(V.pot || 0));
  if (potGetoond !== V.pot) { if (potGetoond != null) fx($('#pot'), 'fx-tik', 700); potGetoond = V.pot; }
  $('#mSub').textContent = [rondeTekst(), g ? g.naam : ''].filter(Boolean).join(' · ') || C.ondertitel;
}
// Tik op de ronde, de gebeurtenis of de pot: een korte uitleg.
document.addEventListener('click', e => {
  if (!V || !e.target.closest) return;
  const g = gebeurtenisVan(V), pot = C.vakken.find(v => v.type === 'pot');
  if (e.target.closest('#gebLabel') && g) toast(g.naam, g.tekst + ' Geldt tot het eind van ronde ' + V.ronde + '.');
  else if (e.target.closest('#rondeKnop')) toast(rondeTekst(), V.maxRondes > 0 ? 'Na ronde ' + V.maxRondes + ' wint wie het meeste waard is: geld, plekken en ' + C.upgradeNaam + 's samen.' : 'We spelen door tot er één speler over is.');
  else if (e.target.closest('#pot')) toast('Cadeaupot: ' + geld(V.pot || 0), 'Wie op ' + (pot ? pot.naam : 'het feestvak') + ' komt, wint de hele pot.');
});

let spelersHtml = '', beurtGetoond = '', miniFx = null;
function tekenSpelers(cur, spelend) {
  const bak = $('#spelers');
  bak.dataset.n = V.players.length;
  const html = V.players.map((p, n) => {
    const bezit = Object.values(V.owner).filter(o => o === p.id).length, t = mijnTroeven(p).length, aan = n === V.turn && spelend;
    const extra = p.bankrupt ? 'failliet, kijkt mee' : !p.on ? 'verbinding kwijt' : p.skip ? 'afwasdienst' : bezit + (bezit === 1 ? ' plek' : ' plekken') + (t ? ' · ' + t + (t === 1 ? ' troef' : ' troeven') : '');
    const teken1 = (e, zeg) => '<i title="' + zeg + '" aria-label="' + zeg + '" role="img">' + pl(e) + '</i>';
    const staat = p.bankrupt ? '' : (p.skip ? teken1('🧽', 'afwasdienst') : '') + (p.vrij ? teken1('🎟️', 'vrijkaartje') : '') + (p.feest ? teken1('💃', 'dubbele huur') : '');
    return '<button class="sp' + (aan ? ' aan' : '') + (p.bankrupt || !p.on ? ' weg' : '') + (p.id === me ? ' ik' : '') + '" data-bezit="' + esc(p.id) + '" style="--pk:' + KLEUREN[p.k] + '"' + (aan ? ' aria-current="true"' : '')
      + ' aria-label="' + esc(p.name + (p.id === me ? ' (jij)' : '') + ', ' + geld(p.cash) + ', ' + extra + (aan ? ', aan de beurt' : '')) + '">'
      + pion(p) + '<span class="n">' + esc(p.name) + '</span><span class="c' + (p.cash < 0 ? ' neg' : '') + '">' + geld(p.cash) + '</span><small>' + extra + '</small><span class="staat">' + staat + '</span></button>';
  }).join('');
  // alleen opnieuw opbouwen als er iets anders staat, zodat een lopende teller niet afbreekt
  if (html !== spelersHtml || bak.children.length !== V.players.length) { bak.innerHTML = html; spelersHtml = html; }
  const beurt = spelend && cur ? cur.id : '';
  if (beurt !== beurtGetoond) {
    if (beurtGetoond && beurt) { fx(kasVan(beurt), 'fx-wissel', 700); if (bord && bord.roep) { try { bord.roep(beurt); } catch (e) {} } }
    beurtGetoond = beurt;
  }
  // redenen van de laatste geldwijzigingen (V.fx), als die bij deze stand nieuw zijn
  const fxNieuw = V.fx && Array.isArray(V.fx.lijst) && V.fx.seq !== gezien.fx ? V.fx.lijst : null;
  if (V.fx) gezien.fx = V.fx.seq;
  // tijdens een minispel ligt het scherm onder het spel: het geld beweegt pas als iedereen zijn kas weer ziet
  if (V.mini) { if (fxNieuw) miniFx = (miniFx || []).concat(fxNieuw); return fxNieuw; }
  const lijst = miniFx ? miniFx.concat(fxNieuw || []) : fxNieuw, veranderd = V.players.filter(p => kasGetoond[p.id] != null && kasGetoond[p.id] !== p.cash);
  miniFx = null;
  if (veranderd.length) geldBeweegt(veranderd, lijst);
  kasGetoond = {}; V.players.forEach(p => { kasGetoond[p.id] = p.cash; });
  return fxNieuw;
}
const kasVan = id => $('#spelers').children[V.players.findIndex(p => p.id === id)] || null;
// ---- geld onderweg: elk bedrag reist zichtbaar van wie betaalt naar wie krijgt, en pas dan loopt de teller.
// 'lijst' zijn de losse bedragen uit S.fx; klopt die niet met het verschil (een stand gemist), dan zweeft alleen het verschil.
const midden = f => { const r = $('#veld').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * (f || .5) }; };
const punt = x => { if (!x) return null; if (!x.getBoundingClientRect) return x; const r = x.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
// waar een vak nu op het scherm staat (het 3D-bord kan dat vertellen; anders het midden van het bord)
function vakPunt(i) {
  if (!Number.isInteger(i)) return null;
  if (bord) {
    if (!bord.schermplek) return null;
    try { const p = bord.schermplek(i), r = $('#veld').getBoundingClientRect(); return p && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom ? p : null; } catch (e) { return null; }      // buiten beeld telt niet
  }
  return punt(celVan(i));
}
function geldBron(e) {
  if (e.r === 'pot' || e.r === 'afkoop' || (e.r === 'kaart' && e.d < 0)) return $('#pot');
  if (e.r === 'start' || e.r === 'steun') return vakPunt(0) || midden();
  return vakPunt(e.vak) || midden();
}
function geldBeweegt(wie, lijst) {
  if (document.hidden) return;
  const van = id => (lijst || []).filter(e => e.pid === id), klopt = !!lijst && wie.every(p => van(p.id).reduce((t, e) => t + e.d, 0) === p.cash - kasGetoond[p.id]);
  const stil = rustigeWens() || !klopt;
  wie.forEach(p => {
    const oud = kasGetoond[p.id], chip = kasVan(p.id);
    telKas(chip, oud, p.cash, stil || van(p.id)[0].d < 0 ? 120 : p.id === me ? 1100 : 780, p.id === me);
    if (stil) zweefBedrag(chip, p.cash - oud);
  });
  if (stil) return;
  const reizen = [];
  lijst.forEach(e => {
    // betaalt de een aan de ander, dan staan er twee regels in de lijst: dat is een reis
    if (e.d > 0 && e.van && lijst.some(x => x.d < 0 && x.pid === e.van && x.van === e.pid && x.r === e.r)) return;
    const ander = e.van ? kasVan(e.van) : geldBron(e), eigen = kasVan(e.pid), af = e.d < 0;
    reizen.push({ van: af ? eigen : ander, naar: af ? ander : eigen, bedrag: Math.abs(e.d), af: af && e.pid === me, bij: af ? e.van === me : e.pid === me });
  });
  // op de tv kijkt iedereen naar het bord: daar gaan de munten van pion naar pion
  const groot = document.body.classList.contains('tv') && bord && bord.geld && lijst.find(e => e.d < 0 && e.van) || null;
  if (groot) { try { bord.geld(groot.pid, groot.van, -groot.d); } catch (e) {} return; }
  reizen.sort((a, b) => (b.af || b.bij) - (a.af || a.bij)).slice(0, 6).forEach((x, n) => geldReis(x, n * 170));
}
// Een bedrag op reis, met een paar muntjes erachteraan. Wat jou aangaat is groter en gekleurd (eraf of erbij).
function geldReis(reis, start) {
  const a = punt(reis.van), b = punt(reis.naar);
  if (!a || !b || !document.body.animate) return;
  const mij = reis.af || reis.bij, dx = b.x - a.x, dy = b.y - a.y, duur = mij ? 1250 : 860, plat = Math.abs(dx) >= Math.abs(dy);
  // liggen de twee kassen naast of onder elkaar, dan maakt het geld een boog over het bord, zodat je het ziet gaan
  const boog = (mij ? 210 : 70) * Math.max(.35, 1 - Math.hypot(dx, dy) / 900), kx = plat ? 0 : (Math.max(a.x, b.x) > innerWidth * .6 ? -boog : boog), ky = plat ? boog : 0;
  const op = (f, k, s) => 'translate(' + (a.x + dx * f + kx * k).toFixed(1) + 'px,' + (a.y + dy * f + ky * k).toFixed(1) + 'px) translate(-50%,-50%) scale(' + s + ')';
  const stuur1 = (el, wacht, groot) => {
    document.body.appendChild(el);
    el.animate([{ transform: op(0, 0, .4), opacity: 0 }, { transform: op(.12, .7, groot), opacity: 1, offset: .24, easing: 'ease-out' }, { transform: op(.5, 1, groot), opacity: 1, offset: .62, easing: 'ease-in' }, { transform: op(1, 0, .5), opacity: .85 }],
      { duration: duur, delay: wacht, fill: 'both' });
    setTimeout(() => el.remove(), wacht + duur + 30);
  };
  for (let n = 0; n < (mij ? 5 : 2); n++) { const m = document.createElement('i'); m.className = 'munt reis-munt'; stuur1(m, start + 70 + n * 55, 1); }
  const z = document.createElement('b');
  z.className = 'reis-geld' + (reis.af ? ' af' : reis.bij ? ' bij' : ''); z.setAttribute('aria-hidden', 'true');
  z.textContent = (reis.af ? '\u2212' : reis.bij ? '+' : '') + geld(reis.bedrag);
  stuur1(z, start, mij ? 1.12 : 1);
  setTimeout(() => { const doel = reis.naar.getBoundingClientRect ? reis.naar : null; if (doel && doel.isConnected && !doel.classList.contains('sp')) fx(doel, 'fx-raak', 450); if (mij) geluid('munten'); }, start + duur - 60);
}
// De teller van een kas loopt op of af; 'na' = zoveel ms wachten (tot het geld er is).
function telKas(chip, van, naar, na, mij) {
  const el = chip && chip.querySelector('.c');
  if (!el || rustig()) return;
  el.textContent = geld(van); el.classList.toggle('neg', van < 0);
  setTimeout(() => {
    if (!el.isConnected) return;
    fx(chip, naar > van ? 'flits-plus' : 'flits-min', 1200); if (mij) fx(el, 'fx-kas', 900);
    const t0 = Date.now(), t = setInterval(() => {
      const f = Math.min(1, (Date.now() - t0) / 700);
      if (!el.isConnected) return clearInterval(t);
      el.textContent = geld(Math.round(van + (naar - van) * (1 - Math.pow(1 - f, 3))));
      if (f >= 1) { clearInterval(t); el.classList.toggle('neg', naar < 0); }
    }, 40);
  }, na);
}
// Het verschil als los kaartje onder de kas: als er geen reis te laten zien is, en bij minder beweging (dan staat het stil).
function zweefBedrag(chip, d) {
  if (!chip || !d) return;
  const r = chip.getBoundingClientRect(), z = document.createElement('span');
  z.className = 'zweef ' + (d > 0 ? 'plus' : 'min'); z.setAttribute('aria-hidden', 'true');
  z.textContent = (d > 0 ? '+' : '\u2212') + geld(Math.abs(d));
  z.style.left = Math.min(window.innerWidth - 44, Math.max(44, r.left + r.width / 2)) + 'px'; z.style.top = r.bottom + 'px';
  document.body.appendChild(z);
  setTimeout(() => z.remove(), rustigeWens() ? 2600 : 1500);
}

// ---- het paneel onderin: wie is er aan de beurt en wat moet JIJ nu doen. Altijd dezelfde plek: links je bezit,
// in het midden de hoofdactie, rechts ruilen. Zo hoef je nooit te zoeken.
const ICO = {
  ruil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3.500-3.500M20 16H7l3.500 3.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
heel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  zoek: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 4a6.500 6.500 0 1 1 0 13a6.500 6.500 0 0 1 0-13M15.500 15.500L20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
let beurtSinds = { sleutel: '', t: 0 };
const lang = () => Date.now() - beurtSinds.t > 45000;      // wie erg lang wacht: de spelleider krijgt een knop om over te slaan
// Wat doet wie er aan de beurt is op dit moment? Rustige regel voor de anderen (en voor de tv).
function watDoetHij(cur) {
  if (!cur.on) return 'is de verbinding kwijt';
  if (V.trade) return 'wacht op antwoord van ' + ((V.players.find(p => p.id === V.trade.to) || {}).id === me ? 'jou' : (V.players.find(p => p.id === V.trade.to) || {}).name || 'een speler');
  if (V.stage === 'veiling') return 'laat ' + kortNaam(C.vakken[V.auction ? V.auction.i : cur.pos]) + ' veilen';
  if (V.stage === 'buy') return 'kiest: kopen of laten veilen';
  if (V.stage === 'roll') return V.doubles > 0 ? 'gooide dubbel en mag nog een keer' : 'mag gooien';
  return cur.cash < 0 ? 'staat rood en moet iets verkopen' : 'rondt de beurt af';
}
// Hoeveel spelers zijn er nog voor mij aan de beurt? (null = ik doe niet mee of sla over)
function voorMij(ik) {
  if (!ik || ik.bankrupt || ik.skip) return null;
  const l = [];
  for (let n = 1; n <= V.players.length; n++) { const q = V.players[(V.turn + n) % V.players.length]; if (q.id === me) return l; if (!q.bankrupt && q.on && !q.skip) l.push(q); }
  return null;
}
const volgendeSpeler = () => { for (let n = 1; n < V.players.length; n++) { const q = V.players[(V.turn + n) % V.players.length]; if (!q.bankrupt && q.on && !q.skip) return q; } return null; };
// plekken waar ik nu een slinger kan ophangen (en betalen)
const slingerKansen = ik => C.vakken.map((v, i) => i).filter(i => C.vakken[i].type === 'straat' && V.owner[i] === ik.id && magSlinger(V, i) && (V.level[i] || 0) < 4 && ik.cash >= slingerKost(V, i));
// Wat vraagt het spel nu van mij? '' = niets. Hier hangt af waar de wenk staat (fx.css) en wanneer hij sterker wordt.
function watVraagt(ik, mijnBeurt) {
  if (!ik || ik.bankrupt || V.phase !== 'play' || V.mini) return '';
  if (V.trade && V.trade.to === me) return 'ruil';
  if (V.auction) return V.auction.uit.includes(me) || V.auction.leader === me ? '' : 'bied';
  if (!mijnBeurt || V.trade) return '';
  return kies ? 'kies' : V.stage === 'roll' ? 'gooi' : V.stage === 'buy' ? 'koop' : V.stage === 'veiling' ? '' : ik.cash < 0 ? 'rood' : 'klaar';
}
// Korte uitleg op het moment dat je hem nodig hebt, op de plek waar je toch al leest. Na een of twee keer weet je het.
let tips = {}; const tipNu = {};
try { tips = JSON.parse(opslag.jubTips || '{}') || {}; } catch (e) {}
function tip(id, tekst, keer) {
  const nu = V.code + '/' + V.ronde + '/' + V.turn + '/' + V.rollSeq;
  if (tipNu[id] !== nu) {
    if ((tips[id] || 0) >= (keer || 1)) return '';
    tips[id] = (tips[id] || 0) + 1; tipNu[id] = nu;
    try { opslag.jubTips = JSON.stringify(tips); } catch (e) {}
  }
  return '<span class="tip">' + tekst + '</span>';
}
// Is er na je worp niets meer te kiezen, dan geeft het spel de beurt na een paar tellen zelf door: dat scheelt elke beurt een tik.
// Je ziet de knop vollopen; raak je iets anders aan (ruilen, bezit, het bord), dan stopt het aftellen voor deze beurt.
const AFTEL = 7000;
let aftel = { beurt: '', eind: 0, uit: '' };
const beurtNr = () => V.ronde + '/' + V.turn + '/' + V.rollSeq;
const magAftellen = ik => !!ik && watVraagt(ik, true) === 'klaar' && !ik.skip && aftel.uit !== beurtNr() && !slingerKansen(ik).length && !mijnTroeven(ik).some(magTroefNu);
function stopAftel() {
  if (!aftel.eind) return;
  aftel.eind = 0; aftel.uit = beurtNr();
  // niet opnieuw tekenen: de tik die dit veroorzaakt moet nog op zijn knop terechtkomen
  const b = $('#actie .aftel'), h = $('#actie .hint'), k = $('#actie .beurt');
  if (b) b.remove(); if (h) h.textContent = 'Neem de tijd. Ruilen kan ook nog.'; if (k) k.textContent = 'Nog iets doen?';
  $('#actie').dataset.h = '';
}
setInterval(() => {
  if (!aftel.eind || !V) return;
  const ik = V.players.find(p => p.id === me);
  if (V.phase !== 'play' || V.players[V.turn].id !== me || aftel.beurt !== beurtNr() || !magAftellen(ik)) { aftel.eind = 0; return; }
  if (document.hidden || bezigMetRol || bovensteVenster()) { aftel.eind = Date.now() + AFTEL; aftel.stil = true; return; }
  if (aftel.stil) { aftel.stil = false; aftel.eind = Date.now() + AFTEL; const b = $('#actie .aftel'); if (b) b.replaceWith(b.cloneNode(true)); }      // terug op het scherm: opnieuw beginnen
  if (Date.now() >= aftel.eind) { aftel.eind = 0; aftel.uit = aftel.beurt; doe({ t: 'end' }); }
}, 150);
// Terwijl er iets beweegt zegt het paneel wat er gebeurt (het paneel wordt na afloop opnieuw getekend).
function zegBezig(tekst) {
  const h = $('#actie .tekst .hint'), t = $('#tvNu .tv-wat');
  if (h) { h.innerHTML = '<span class="nu">' + esc(tekst) + '</span>'; $('#actie').dataset.h = ''; }
  if (t) t.textContent = tekst;
}
let nieuwsGetoond = '';
function tekenActie(ik, cur, mijnBeurt) {
  const sleutel = V.turn + '/' + V.stage + '/' + V.rollSeq;
  if (sleutel !== beurtSinds.sleutel) beurtSinds = { sleutel, t: Date.now() };
  const plekken = ik ? Object.values(V.owner).filter(o => o === me).length : 0, afkoop = instelling('afkoop', 50), up = esc(C.upgradeNaam);
  const kanAfkopen = ik && 'ronde' in V && ik.skip > 0 && !ik.bankrupt && ik.cash >= afkoop && V.phase === 'play';
  const AFKOOP = kanAfkopen ? '<button class="sec klein" data-act="afkoop">Afwas afkopen (' + geld(afkoop) + ')</button>' : '';
  const OVERSLAAN = isHost && !mijnBeurt && (lang() || !cur.on) ? '<button class="sec klein" data-act="force">' + esc(cur.name) + ' overslaan</button>' : '';
  const net = V.log[V.log.length - 1] || '', NIEUWS = '<button class="nieuws' + (net !== nieuwsGetoond ? ' vers' : '') + '" data-log aria-label="Logboek openen. Net gebeurd: ' + esc(net) + '"><small>Net gebeurd</small><span>' + esc(net || 'Het spel is net begonnen.') + '</span></button>';
  nieuwsGetoond = net;
  const knop = (act, tekst, klas) => '<button class="hoofd ' + (klas || '') + '" data-act="' + act + '">' + tekst + '</button>';
  const wacht = tekst => '<div class="hoofd wacht">' + tekst + '</div>';
  const STIP = '<i class="puntjes" aria-hidden="true"><b></b><b></b><b></b></i>';
  const kansen = ik && mijnBeurt && (V.stage === 'roll' || V.stage === 'done') && !V.trade ? slingerKansen(ik) : [], troefKan = mijnTroeven(ik).filter(magTroefNu);
  let kop = '', hint = '', sub = '', groot = '', ruilen = false;
  if (V.phase === 'end') {
    kop = esc(V.winner) + ' wint het spel!'; groot = '<button class="hoofd" data-einde>Toon het podium</button>';
  } else if (V.mini) {
    kop = 'Minispel'; hint = 'Iedereen doet mee.'; groot = wacht('Het minispel is bezig');
  } else if (!ik || ik.bankrupt) {
    kop = ik ? 'Je bent failliet' : 'Je kijkt mee'; hint = ik ? 'Je kijkt verder mee. Bij een volgend spel doe je gewoon weer mee.' : esc(cur.name + ' ' + watDoetHij(cur)) + '.';
    sub = OVERSLAAN; groot = NIEUWS;
  } else if (!mijnBeurt) {
    const eerst = voorMij(ik);
    kop = esc(cur.name) + ' is aan de beurt';
    hint = '<span class="nu">' + esc(hoofd(watDoetHij(cur))) + '</span>' + STIP + '<br>' + (ik.skip ? 'Jij hebt afwasdienst en slaat je volgende beurt over.' : tip('wacht', 'Je telefoon trilt als jij mag.')
      || (!eerst || V.players.length < 3 ? '' : eerst.length ? 'Daarna ' + (eerst.length > 1 ? eerst.length + ' anderen' : esc(eerst[0].name)) + ', dan jij.' : '<b>Jij bent hierna.</b>'));
    groot = NIEUWS; sub = AFKOOP + OVERSLAAN;
  } else if (kies) {
    const t = troefInfo(kies.id), i = kies.keus;
    kop = esc(t.naam); hint = i == null ? 'Tik op een oplichtende plek op het bord of kies hieronder.' : 'Gekozen: <b>' + esc(C.vakken[i].naam) + '</b>' + doelExtra(kies.id, i);
    sub = '<div class="keuzes">' + kies.doelen.map(d => '<button class="sec klein' + (d === i ? ' aan' : '') + '" data-doel="' + d + '">' + pl(C.vakken[d].ico) + esc(kortNaam(C.vakken[d])) + '</button>').join('') + '</div>';
    groot = '<button class="hoofd" data-speeltroef ' + (i == null ? 'disabled' : '') + '>Speel ' + esc(t.naam) + '</button>';
  } else if (V.trade) {
    kop = 'Je voorstel ligt bij ' + esc((V.players.find(p => p.id === V.trade.to) || {}).name || '?'); hint = 'Even wachten op ja of nee' + STIP;
    groot = '<button class="hoofd sec" data-act="ruilnee">Voorstel intrekken</button>';
  } else if (V.stage === 'roll') {
    const toegift = V.log.length && /gooit nog een keer$/.test(V.log[V.log.length - 1]);
    ruilen = true;
    kop = V.doubles > 0 ? 'Dubbel! Nog een keer' : toegift ? 'Toegift! Gooi nog een keer' : 'Jij bent aan de beurt';
    hint = ik.keuze ? 'Je stenen vallen straks op <b>' + ik.keuze + '</b>.' : V.doubles === 2 ? 'Let op: nog een keer dubbel en je moet afwassen.'
      : tip('gooi', 'Tik op <b>Gooi</b>. Je pion loopt vanzelf.') || (troefKan.length && tip('troef', 'Het gele kaartje is een <b>troef</b>. Tik erop om te zien wat hij doet.', 2))
      || (kansen.length && tip('slinger', 'Twee van één kleur! Hang via <b>Bezit</b> ' + up + 's op: meer huur.', 2)) || '';
    groot = knop('roll', pl('🎲') + 'Gooi' + (schudAan ? '<small>of schud</small>' : ''), 'gooi');
  } else if (V.stage === 'veiling') {
    kop = 'De veiling loopt'; hint = 'Daarna gaat jouw beurt verder.'; groot = wacht('Even wachten');
  } else if (V.stage === 'buy') {
    const v = C.vakken[ik.pos], prijs = koopPrijs(V, ik.pos);
    kop = esc(kortNaam(v)) + ' kopen?';
    hint = 'Je houdt ' + geld(ik.cash - prijs) + ' over. ' + tip('koop', 'Wie hier komt, betaalt voortaan <b>huur aan jou</b>.', 2);
    sub = '<button class="sec klein" data-act="pass">Niet kopen, laat veilen</button>';
    groot = knop('buy', 'Koop voor ' + geld(prijs));
  } else if (ik.cash < 0) {
    const eiser = ik.schuld ? V.players.find(p => p.id === ik.schuld) : null, door = metRondes(V), kanNog = verkoopWaarde(V, me) + ik.cash >= 0;
    ruilen = true;
    kop = '<span class="neg">Je staat ' + geld(-ik.cash) + ' rood</span>';
    hint = (eiser ? 'Je bent het ' + esc(eiser.name) + ' schuldig. ' : '') + (plekken ? 'Verkoop iets of ruil tot je boven nul staat.' + (kanNog ? '' : ' Alles verkopen is niet genoeg: alleen een goede ruil redt je nog.') : 'Je hebt niets meer om te verkopen. Ruil, of ' + (door ? 'begin opnieuw met ' + geld(instelling('doorstart', 300)) + '.' : 'geef op.'));
    // opgeven is de laatste uitweg: een rustige knop, behalve als er niets anders meer kan
    sub = plekken ? '<button class="stil" data-act="bankrupt">' + (door ? 'Opgeven en opnieuw beginnen' : 'Ik geef op') + '</button>' : '';
    groot = plekken ? '<button class="hoofd" data-bezit>Kies wat je verkoopt</button>' : '<button class="hoofd" data-act="bankrupt">' + (door ? 'Opnieuw beginnen' : 'Ik geef op') + '</button>';
  } else {
    const af = magAftellen(ik), hierna = volgendeSpeler();
    ruilen = true;
    kop = af ? 'Je beurt zit erop' : 'Nog iets doen?';
    hint = ik.skip ? 'Je hebt afwasdienst: je slaat je volgende beurt over.' : af ? (hierna ? esc(hierna.name) + ' is zo aan de beurt. ' : '') + 'Tik op het bord als je nog iets wilt.'
      : kansen.length ? 'Je mag ' + up + 's ophangen: dat geeft veel meer huur.' : troefKan.length ? 'Je mag nog een troef spelen: tik op het gele kaartje.' : 'Ruilen kan ook nog. Klaar? Geef de beurt door.';
    sub = (kansen.length ? '<button class="sec klein" data-bezit>' + pl('🎏') + ' ' + esc(hoofd(C.upgradeNaam)) + ' ophangen</button>' : '') + AFKOOP;
    groot = knop('end', (af ? '<i class="aftel" aria-hidden="true"></i>' : '') + '<span>Beurt klaar</span>', 'klaar');
    if (af && !(aftel.eind && aftel.beurt === beurtNr())) aftel = { beurt: beurtNr(), eind: Date.now() + AFTEL, uit: aftel.uit };
  }
  if (!hint && ik) { const v = C.vakken[ik.pos]; hint = '<button class="plekknop" data-vak="' + ik.pos + '">' + pl(v.ico) + '<span><small>Je staat op</small><b>' + esc(v.naam) + '</b></span></button>'; }
  const h = '<div class="tekst"><div class="beurt">' + kop + '</div>' + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>'
    + (sub ? '<div class="sub">' + sub + '</div>' : '')
    + '<div class="rijtje">' + (kies ? '<button class="zijknop" data-kiesstop aria-label="Annuleren"><span class="kruis">✕</span><small>Terug</small></button>'
      : '<button class="zijknop' + (kansen.length ? ' kans' : '') + '" data-bezit ' + (ik && !ik.bankrupt ? '' : 'disabled') + ' aria-label="Mijn bezit, ' + plekken + ' plekken' + (kansen.length ? ', je kunt een ' + up + ' ophangen' : '') + '">' + pl('🏠') + (plekken ? '<i>' + plekken + '</i>' : '') + '<small>Bezit</small></button>')
    + groot + '<button class="zijknop" id="bRuil" ' + (ruilen && mijnBeurt ? '' : 'disabled') + '>' + ICO.ruil + '<small>Ruilen</small></button></div>';
  const el = $('#actie');
  if (el.dataset.h !== h) {
    const wissel = el.dataset.v !== document.body.dataset.vraagt + V.turn;
    el.innerHTML = h; el.dataset.h = h; el.dataset.v = document.body.dataset.vraagt + V.turn;
    if (wissel) fx(el, 'fx-paneel', 500);      // er staat iets anders dan net: het paneel komt even omhoog
  } else el.querySelectorAll('[data-wacht]').forEach(b => { b.disabled = false; delete b.dataset.wacht; });
}
setInterval(() => { if (V && V.phase === 'play' && isHost && !bezigMetRol && !kies && lang()) tekenActie(V.players.find(p => p.id === me), V.players[V.turn], V.players[V.turn].id === me); }, 5000);

// Je troeven als kaartjes in de hand. Een kaartje dat je nu mag spelen, steekt omhoog.
function tekenHand(ik) {
  const h = ik && !ik.bankrupt && V.phase === 'play' ? mijnTroeven(ik).slice(0, 5).map((id, n) => {
    const t = troefInfo(id), mag = magTroefNu(id);
    return '<button class="kaartje-troef' + (mag ? ' mag' : '') + (kies && kies.id === id ? ' kies' : '') + '" data-troef="' + n + '" aria-label="Troef: ' + esc(t.naam) + (mag ? ', nu te spelen' : '') + '">' + pl(t.ico) + '<b>' + kaartNaam(id) + '</b></button>';
  }).join('') : '';
  const el = $('#hand');
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  el.classList.toggle('hidden', !h);
}

let koopNu = null;      // het vak dat nu op de koopkaart staat
function verkochtKaart(el, i) {
  if (rustig()) return;
  const r = el.getBoundingClientRect(), k = el.cloneNode(true), eig = V.players.find(p => p.id === V.owner[i]), mij = !!eig && eig.id === me;
  if (!r.width || !eig) return;
  k.removeAttribute('id'); k.className = 'koopkloon' + (mij ? ' mij' : ''); k.setAttribute('aria-hidden', 'true');
  k.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;--pk:' + KLEUREN[eig.k];
  k.insertAdjacentHTML('beforeend', '<div class="stempel">' + (mij ? 'Gekocht!' : 'Voor ' + esc(eig.name)) + '</div>');
  document.body.appendChild(k);
  if (mij) geluid('stempel');
  setTimeout(() => setTimeout(() => k.remove(), vliegNaar(k, mij ? $('#actie [data-bezit]') : kasVan(eig.id), 480) || 10), mij ? 900 : 750);
}
// De plek die te koop is, als kaartje boven het bord. Iedereen ziet hem; alleen wie aan de beurt is kan kopen (in het paneel).
function tekenKoopkaart(cur, spelend) {
  const el = $('#koopkaart'), aan = spelend && V.stage === 'buy' && !!C.vakken[cur.pos], i = cur.pos, v = C.vakken[i];
  if (!aan) {
    if (koopNu != null && V.owner[koopNu] != null && spelend && !el.classList.contains('hidden')) verkochtKaart(el, koopNu);
    koopNu = null; el.classList.add('hidden'); el.dataset.h = ''; return;
  }
  koopNu = i;
  const prijs = koopPrijs(V, i), g = v.groep ? C.groepen[v.groep].kleur : '#d5e6e4';
  const zelfde = v.groep ? C.vakken.map((w, j) => j).filter(j => C.vakken[j].groep === v.groep) : [];
  const h = '<div class="kk-kop" style="--g:' + g + '">' + pl(v.ico) + '<b>' + esc(v.naam) + '</b></div><div class="kk-in"><div><small>Prijs</small><b>' + geld(prijs) + '</b>' + (prijs !== v.prijs ? '<s>' + geld(v.prijs) + '</s>' : '') + '</div><div><small>Huur</small><b>' + geld(v.huur || C.specialHuur[0]) + '</b></div>'
    + (zelfde.length ? '<div><small>Deze kleur</small><span class="stippen">' + zelfde.map(j => '<i style="--o:' + (V.owner[j] != null ? kleurVan(V.owner[j]) : '#0000') + '" class="' + (j === i ? 'dit' : '') + '"></i>').join('') + '</span></div>' : '') + '</div>';
  el.classList.toggle('mijn', cur.id === me);
  if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  if (el.classList.contains('hidden')) { el.classList.remove('hidden'); fx(el, 'fx-kaart', 600); geluid('kaart'); if (cur.id === me) tril(35); }
}

// Tv-stand: groot en van een afstand leesbaar wat er gebeurt.
function tekenTv(cur, spelend) {
  const wat = V.phase === 'end' ? '' : V.mini ? 'Kijk op je telefoon en speel mee.' : watDoetHij(cur);
  $('#tvNu').innerHTML = '<div class="tv-wie">' + (V.phase === 'end' ? esc(V.winner) + ' wint!' : V.mini ? 'Minispel!' : pion(cur) + '<b>' + esc(cur.name) + '</b>') + '</div><div class="tv-wat">' + esc(wat) + '</div>'
    + '<div class="tv-log">' + V.log.slice(-4).reverse().map(t => '<div>' + esc(t) + '</div>').join('') + '</div>';
}

// ---- einde: het podium
let eindeDicht = false, eindeGetoond = '';
function eindstand() {
  if (Array.isArray(V.eind) && V.eind.length) return V.eind;
  return V.players.map(p => ({ id: p.id, name: p.name, w: p.bankrupt ? 0 : vermogen(V, p.id), uit: p.bankrupt })).sort((a, b) => (b.name === V.winner) - (a.name === V.winner) || a.uit - b.uit || b.w - a.w);
}
// De uitslag komt met een roffel: eerst plaats 3, dan 2, dan de winnaar. Wie het spel al afgelopen binnenkrijgt, ziet alles meteen.
const ROFFEL = 2100;
function tekenEinde() {
  const el = $('#einde'), aan = V.phase === 'end' && !eindeDicht;
  if (V.phase !== 'end') { eindeGetoond = ''; eindeDicht = false; }
  const nieuw = aan && el.classList.contains('hidden'), spannend = nieuw && !eindeGetoond && !!vorigBeeld && vorigBeeld.phase === 'play' && !rustig();
  el.classList.toggle('hidden', !aan);
  if (!aan) return;
  const l = eindstand(), wie = r => V.players.find(p => p.id === r.id) || { k: 0 }, mijn = l.findIndex(x => x.id === me);
  const bedrag = r => r.uit ? 'failliet' : geld(r.w), ikke = r => r.id === me ? ' ik' : '';
  const trede = (r, n) => r ? '<div class="trede t' + n + ikke(r) + '"><div class="wie">' + pion(wie(r)) + '<b>' + esc(r.name) + '</b><span' + (r.uit ? '' : ' data-w="' + r.w + '"') + '>' + bedrag(r) + '</span></div><div class="blok">' + n + '</div></div>' : '';
  const slot = mijn === 0 ? 'Gefeliciteerd! Jij bent de feestkoning.' : mijn > 0 ? 'Jij wordt ' + (mijn + 1) + 'e van de ' + l.length + '. Wie het meeste waard is, wint: geld, plekken en ' + esc(C.upgradeNaam) + 's samen.' : 'Wie het meeste waard is, wint: geld, plekken en ' + esc(C.upgradeNaam) + 's samen.';
  const h = '<div class="ein"><div class="trom" aria-hidden="true">En de winnaar is…</div><img class="beker" src="img/vak/trofee.webp" alt=""><h2>' + (mijn === 0 ? 'Jij wint!' : esc(V.winner) + ' wint!') + '</h2><p>' + slot + '</p>'
    + '<div class="podium">' + trede(l[1], 2) + trede(l[0], 1) + trede(l[2], 3) + '</div>'
    + (l.length > 3 ? '<ol class="rest" start="4">' + l.slice(3).map((r, n) => '<li class="' + ikke(r) + '"><span>' + (n + 4) + '</span>' + pion(wie(r)) + '<b>' + esc(r.name) + '</b><span>' + bedrag(r) + '</span></li>').join('') + '</ol>' : '')
    + (isHost ? '<button data-act="opnieuw">Nog een keer spelen</button>' : '<div class="hint">De spelleider kan een nieuw spel starten.</div>') + '<button class="sec" data-eindedicht>Bekijk het bord</button></div>';
  if (eindeGetoond !== h) { el.innerHTML = h; eindeGetoond = h; }
  if (!nieuw) return;
  el.classList.toggle('spannend', spannend);
  if (!spannend) { fx(el, 'fx-vervaag', 500); if (vorigBeeld && vorigBeeld.phase === 'play') eindeFeest(mijn); return; }
  stopRoep(); geluid('trom'); tril([20, 60, 20, 60, 20, 60, 20, 60, 20]);
  // de bedragen tellen op zodra hun trede omhoogkomt
  [[3, 300], [2, 900], [1, ROFFEL - 200]].forEach(([n, na]) => {
    const s = el.querySelector('.t' + n + ' [data-w]'); if (!s) return;
    const w = +s.dataset.w; s.textContent = geld(0);
    setTimeout(() => { const t0 = Date.now(), t = setInterval(() => { const f = Math.min(1, (Date.now() - t0) / 800); s.textContent = geld(Math.round(w * (1 - Math.pow(1 - f, 3)))); if (f >= 1 || !s.isConnected) { clearInterval(t); s.textContent = geld(w); } }, 40); }, na);
  });
  setTimeout(() => eindeFeest(mijn), ROFFEL);
}
function eindeFeest(mijn) {
  if (!V || V.phase !== 'end') return;
  confetti(mijn === 0 ? 110 : 60); if (mijn === 0) setTimeout(() => confetti(70), 1600);
  geluid(mijn > 0 ? 'slot' : 'win'); tril(mijn === 0 ? [100, 60, 100, 60, 250] : 80);
  if (bord) { try { bord.feest(); } catch (e) {} }
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-eindedicht]')) { eindeDicht = true; teken(); }
  else if (e.target.closest('[data-einde]')) { eindeDicht = false; teken(); }
});

// ---- minispel: het hele scherm, op elk toestel tegelijk. De spelleider bewaakt de klok.
let miniUitslag = 0;
let miniGetoond = null, miniKlok = { seq: 0, eind: 0, verder: 0 };
function tekenMini(m) {
  const el = $('#mini');
  if (!m) {
    if (miniGetoond != null) { miniGetoond = null; if (window.Minispel) { try { Minispel.weg($('#miniIn')); } catch (e) {} } $('#miniIn').innerHTML = ''; }
    el.classList.add('hidden'); return;
  }
  const nieuw = miniGetoond !== m.seq, ik = V.players.find(p => p.id === me && !p.bankrupt);
  if (nieuw) { if (miniGetoond != null && window.Minispel) { try { Minispel.weg($('#miniIn')); } catch (e) {} } $('#miniIn').innerHTML = ''; miniGetoond = m.seq; stopRoep(); geluid('mini'); tril([50, 40, 50, 40, 120]); fx(el, 'fx-doek', 800); }
  if (m.uitslag && miniUitslag !== m.seq) { miniUitslag = m.seq; const u = m.uitslag.find(x => x.pid === me); geluid(u && u.prijs ? 'win' : 'ronde'); }
  el.classList.remove('hidden');
  if (isHost && miniKlok.seq !== m.seq) miniKlok = { seq: m.seq, eind: Date.now() + (m.duur + 3) * 1000, verder: 0 };
  if (isHost && m.uitslag && !miniKlok.verder) miniKlok.verder = Date.now() + 25000;
  const opties = { ik: ik ? me : null, spelers: V.players, kleuren: KLEUREN, host: isHost,
    klaar: score => doe({ t: 'mini', seq: m.seq, score: Math.max(0, Math.min(100, Math.round(+score || 0))) }), verder: () => doe({ t: 'miniverder', seq: m.seq }) };
  if (window.Minispel) { try { Minispel.toon($('#miniIn'), m, opties); return; } catch (e) { console.error(e); } }
  // minispel.js ontbreekt of hapert: laat zien wie er klaar is, zodat het spel nooit blijft hangen
  $('#miniIn').innerHTML = '<div class="mininood"><h2>Minispel</h2>' + (m.uitslag ? '<ol>' + m.uitslag.map(u => '<li>' + esc((V.players.find(p => p.id === u.pid) || {}).name || '?') + ': ' + u.score + (u.prijs ? ' · +' + geld(u.prijs) : '') + '</li>').join('') + '</ol>' + (isHost ? '<button data-miniverder>Verder</button>' : '<p>De spelleider gaat zo verder.</p>')
    : '<p>Dit minispel kan op jouw toestel niet geladen worden. Even wachten op de anderen.</p>') + '</div>';
}
document.addEventListener('click', e => { if (e.target.closest('[data-miniverder]') && V && V.mini) doe({ t: 'miniverder', seq: V.mini.seq }); });
setInterval(() => {      // alleen bij de spelleider: tijd om, of de uitslag staat er al een tijd
  if (!isHost || !S || !S.mini || miniKlok.seq !== S.mini.seq) return;
  if (!S.mini.uitslag && Date.now() > miniKlok.eind) { miniKlok.eind = Date.now() + 3000; doe({ t: 'miniklaar', seq: S.mini.seq }); }
  else if (S.mini.uitslag && miniKlok.verder && Date.now() > miniKlok.verder) { miniKlok.verder = Date.now() + 5000; doe({ t: 'miniverder', seq: S.mini.seq }); }
}, 300);

// ---- troeven spelen
// kies: er wordt een doel op het bord gekozen voor een troef. Het paneel onderin toont dan de keuze.
let kies = null, troefKeus = null;
const doelExtra = (id, i) => id === 'uitkoop' ? ' voor ' + geld(uitkoopPrijs(i)) + ' van ' + esc((V.players.find(p => p.id === V.owner[i]) || {}).name || '?') : id === 'losknoop' ? ' van ' + esc((V.players.find(p => p.id === V.owner[i]) || {}).name || '?') : id === 'taxi' ? ', kost ' + geld(koopPrijs(V, i)) : '';
function tekenTroef() {
  const ik = V.players.find(p => p.id === me), hand = mijnTroeven(ik), mijnBeurt = !!ik && V.phase === 'play' && V.players[V.turn].id === me;
  if (!ik || !hand.length) return venster($('#troefModal'), false);
  if (troefKeus == null || troefKeus >= hand.length) troefKeus = 0;
  const id = hand[troefKeus], t = troefInfo(id), mag = magTroefNu(id), doelen = mag && t.doel ? doelenVan(id) : [];
  const wanneer = { voor: 'Speel hem voor je worp.', na: 'Speel hem na je worp.', altijd: 'Speel hem in je eigen beurt.' }[t.wanneer] || '';
  let knop;
  if (!mag) knop = '<div class="hint midden">' + (!mijnBeurt ? wanneer + ' Je bent nu niet aan de beurt.' : V.troefOp ? 'Je hebt deze beurt al een troef gespeeld.' : (t.wanneer === 'voor' && V.stage !== 'roll') || (t.wanneer === 'na' && V.stage !== 'done') ? wanneer : 'Deze troef heeft nu geen doel.') + '</div>';
  else if (t.doel === 'speler') knop = '<div class="vraagkop">Op wie?</div><div class="keuzelijst">' + doelen.map(d => { const p = V.players.find(q => q.id === d); return p ? '<button class="sec" data-speel="' + esc(d) + '">' + pion(p) + esc(p.name) + '</button>' : ''; }).join('') + '</div>';
  else if (t.doel === 'getal') knop = '<div class="vraagkop">Hoeveel wil je gooien?</div><div class="getallen">' + doelen.map(d => { const w = C.vakken[(ik.pos + d) % N]; return '<button class="sec" data-speel="' + d + '" aria-label="' + d + ': ' + esc(w.naam) + '"><b>' + d + '</b>' + pl(w.ico) + '</button>'; }).join('') + '</div><div class="hint midden">Onder elk getal zie je waar je dan uitkomt.</div>';
  else if (t.doel === 'vak') knop = '<button data-kiesvak>Kies een plek op het bord</button>';
  else knop = '<button data-speel="">Speel deze troef</button>';
  $('#troefIn').innerHTML = '<div class="kop">Mijn troeven</div><div class="in">'
    + (hand.length > 1 ? '<div class="troefrij" role="tablist">' + hand.map((x, n) => '<button class="kaartje-troef' + (n === troefKeus ? ' aan' : '') + (magTroefNu(x) ? ' mag' : '') + '" role="tab" aria-selected="' + (n === troefKeus) + '" data-kiestroef="' + n + '">' + pl(troefInfo(x).ico) + '<b>' + kaartNaam(x) + '</b></button>').join('') + '</div>' : '')
    + troefKaart(id, 'midden') + knop + '<button class="sec" data-dicht="troefModal">Bewaren voor later</button></div>';
}
function speelTroef(id, doel) {
  const t = troefInfo(id), a = { t: 'troef', id };
  if (t.doel) a.doel = t.doel === 'speler' ? doel : +doel;
  venster($('#troefModal'), false); stopKiezen(true);
  doe(a);
}
function begintKiezen(id) {
  kies = { id, doelen: doelenVan(id), keus: null };
  venster($('#troefModal'), false);
  if (bord) { bord.kijk('overzicht'); bord.markeer(kies.doelen); }
  teken();
}
function stopKiezen(stil) {
  if (!kies) return;
  kies = null; if (bord) { bord.markeer([]); kijkRust(); }
  if (!stil) teken();
}
// Een tik op een vak, op het 3D-bord of op het platte bord.
function tikVak(i) {
  if (!V || V.phase === 'lobby' || !C.vakken[i]) return;
  if (kies) {
    if (!kies.doelen.includes(i)) { geluid('nee'); return; }
    kies.keus = i; geluid('tik'); tril(12);
    if (bord) bord.markeer([i]);
    return teken();
  }
  geluid('tik'); openVak = i; tekenVak();
}
document.addEventListener('click', e => {
  const q = s => e.target.closest(s);
  let b;
  if ((b = q('[data-troef]'))) { troefKeus = +b.dataset.troef; if (kies) stopKiezen(); if (bezigMetRol) return; tekenTroef(); return venster($('#troefModal'), true); }
  if ((b = q('[data-kiestroef]'))) { troefKeus = +b.dataset.kiestroef; return tekenTroef(); }
  if (q('[data-kiesstop]')) return stopKiezen();
  if ((b = q('[data-doel]'))) return tikVak(+b.dataset.doel);
  if (q('[data-speeltroef]')) { if (kies && kies.keus != null) speelTroef(kies.id, kies.keus); return; }
  const ik = V && V.players.find(p => p.id === me), id = ik && mijnTroeven(ik)[troefKeus];
  if (q('[data-kiesvak]') && id) return begintKiezen(id);
  if ((b = q('[data-speel]')) && id && magTroefNu(id)) speelTroef(id, b.dataset.speel);
});

// ---- veiling: iedereen ziet hetzelfde venster en kan bieden. data-staat zegt wat het van jou vraagt:
// 'bied' (jij kunt bieden), 'leid' (jij hebt het hoogste bod), 'uit' (je hebt gepast) of 'kijk'.
let veilBeeld = { i: null, leider: null, bod: 0, h: '' };
function tekenVeiling(ik, spelend) {
  const au = V.auction, vv = $('#veiling');
  if (!au || !spelend) {
    if (veilBeeld.i != null && spelend) hamerslag(veilBeeld);
    veilBeeld = { i: null, leider: null, bod: 0, h: '' };
    return venster(vv, false);
  }
  const v = C.vakken[au.i], leider = V.players.find(p => p.id === au.leader), was = veilBeeld.i === au.i ? veilBeeld : { i: au.i, leider: null, bod: 0, h: '' };
  const staat = !ik ? 'kijk' : au.leader === me ? 'leid' : ik.bankrupt || au.uit.includes(me) ? 'uit' : 'bied', overboden = was.leider === me && staat !== 'leid' && !!leider;
  let kn = '';
  if (staat === 'uit') kn = '<div class="hint midden">Jij doet niet meer mee. Even wachten tot de anderen klaar zijn.</div>';
  else if (staat === 'leid') kn = '<div class="goedzo">Jij hebt het hoogste bod!<i class="puntjes" aria-hidden="true"><b></b><b></b><b></b></i></div>';
  else if (staat === 'bied') kn = '<div class="rij biedknoppen">' + [10, 50, 100].map(n => '<button data-act="bod" data-n="' + n + '" ' + (au.bid + n > ik.cash ? 'disabled' : '') + ' aria-label="Bied ' + esc(geld(au.bid + n)) + '"><small>+' + n + '</small>' + geld(au.bid + n) + '</button>').join('') + '</div>'
    + '<button class="sec" data-act="veilpas">Ik pas</button>';
  const status = V.players.filter(p => !p.bankrupt).map(p => '<span class="bieder' + (p.id === au.leader ? ' leidt' : au.uit.includes(p.id) ? ' uit' : '') + '">' + pion(p) + esc(p.name) + '</span>').join('');
  const kreet = overboden ? '<b>' + esc(leider.name) + ' gaat eroverheen!</b> Bied je nog?' : staat === 'bied' ? (leider ? '<b>' + esc(leider.name) + '</b> biedt ' + geld(au.bid) + '. Ga jij eroverheen?' : tip('veil', 'Bied wat hij jou waard is. Het hoogste bod wint.') || 'Wie biedt als eerste?') : staat === 'leid' ? 'De anderen mogen er nog overheen.' : '';
  const h = '<div class="venster"><div class="kop" style="' + (v.groep ? '--g:' + C.groepen[v.groep].kleur : '') + '"><span class="kopico">' + pl('🔨') + '</span>Veiling: ' + esc(v.naam) + '</div><div class="in">'
    + '<div class="bodvak"><div class="bodico">' + pl(v.ico) + '</div><div class="bod" role="status"><small>' + (leider ? 'Hoogste bod van ' + esc(leider.name) + (leider.id === me ? ' (jij)' : '') : 'Nog geen bod') + '</small><b>' + geld(au.bid || 0) + '</b></div><div class="waarde"><small>Winkelprijs</small>' + geld(v.prijs) + (ik ? '<small>Jij hebt</small>' + geld(ik.cash) : '') + '</div></div>'
    + '<div class="veilklok"><div class="klokbalk"><i id="veilBalk"></i></div><b id="veilSec" aria-hidden="true"></b></div><div class="hint midden" id="veilTel" role="timer"></div>'
    + (kreet ? '<div class="veilkreet' + (overboden ? ' over' : '') + '">' + kreet + '</div>' : '') + kn + '<div class="bieders">' + status + '</div>'
    + (isHost ? '<button class="stil" data-act="force">Veiling nu afronden (spelleider)</button>' : '') + '</div></div>';
  if (was.h !== h) vv.innerHTML = h; else vv.querySelectorAll('[data-wacht]').forEach(b => { b.disabled = false; delete b.dataset.wacht; });
  vv.dataset.staat = staat;
  if (vv.classList.contains('hidden')) { geluid('hamer'); if (staat === 'bied') tril([60, 40, 60]); fx(vv, 'fx-open', 700); }
  venster(vv, true);
  if (was.h && was.bod !== au.bid) { fx(vv.querySelector('.bod b'), 'fx-tik', 600); if (!overboden) geluid('bod'); }
  if (overboden) { fx(vv.querySelector('.venster'), 'fx-schrik', 500); geluid('overboden'); tril([70, 40, 70]); }
  veilBeeld = { i: au.i, leider: au.leader, bod: au.bid, h };
  veilTik();
}
// De hamer valt: iedereen ziet wie de plek heeft en voor hoeveel (of dat er niemand bood).
function hamerslag(b) {
  const w = V.owner[b.i] != null ? V.players.find(p => p.id === V.owner[b.i]) : null, mij = !!w && w.id === me, naam = kortNaam(C.vakken[b.i]);
  geluid('hamer');
  if (w) roep({ rang: mij ? 2 : 1, soort: mij ? 'plus' : 'info', k: w.k, duur: 1900, tril: mij ? [60, 40, 120] : 0, kop: mij ? 'Verkocht aan jou!' : 'Verkocht aan ' + w.name + '!', sub: naam + ' voor ' + geld(b.leider === w.id ? b.bod : 0), naar: mij ? () => $('#actie [data-bezit]') : () => kasVan(w.id) });
  else roep({ soort: 'info', ico: '🔨', duur: 1500, kop: 'Niemand bood', sub: naam + ' blijft vrij' });
}
const ruilKant = (lijst, bedrag) => lijst.map(i => '<div class="deed" style="--g:' + (C.vakken[i].groep ? C.groepen[C.vakken[i].groep].kleur : '#d5e6e4') + '">' + pl(C.vakken[i].ico) + '<span>' + esc(C.vakken[i].naam) + '</span></div>').join('') + (bedrag ? '<div class="deed geld">' + pl('💰') + '<span>' + geld(bedrag) + '</span></div>' : '') || '<div class="deed leeg">niets</div>';
function tekenRuilVraag(spelend) {
  const tr = V.trade, rv = $('#ruilVraag');
  if (!tr || tr.to !== me || !spelend) return venster(rv, false);
  const van = V.players.find(p => p.id === tr.from) || { name: '?', k: 0 };
  // wat elke kant in de winkel kost, zodat ook een nieuwe speler ziet of het een eerlijke ruil is
  const waard = (l, m) => { const x = l.reduce((t, i) => t + C.vakken[i].prijs, m || 0); return x ? '<small class="waard">samen ' + geld(x) + ' waard</small>' : ''; };
  const h = '<div class="venster"><div class="kop">' + pion(van) + ' ' + esc(van.name) + ' wil met je ruilen</div><div class="in">'
    + '<div class="ruilkanten"><div class="krijgt"><h4>Jij krijgt</h4>' + ruilKant(tr.give, tr.mg) + waard(tr.give, tr.mg) + '</div><div class="geeft"><h4>Jij geeft</h4>' + ruilKant(tr.get, tr.mv) + waard(tr.get, tr.mv) + '</div></div>'
    + '<button data-act="ruilja">Akkoord, ruilen</button><button class="sec" data-act="ruilnee">Nee, bedankt</button></div></div>';
  if (rv.dataset.h !== h) { rv.innerHTML = h; rv.dataset.h = h; } else rv.querySelectorAll('[data-wacht]').forEach(b => { b.disabled = false; delete b.dataset.wacht; });
  if (rv.classList.contains('hidden')) { stopRoep(); geluid('beurt'); tril([60, 40, 60, 40, 60]); lijst('beurt'); fx(rv, 'fx-open', 900); }
  venster(rv, true);
}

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
  // de laatste tellen telt de veilingmeester hardop mee
  const l = V.auction.leader, haast = over <= 5, tekst = over === 0 ? (l ? 'Verkocht!' : 'Niemand…') : !haast ? 'Nog ' + over + (l ? ' tellen, dan is hij verkocht' : ' tellen om te bieden') : over > 2 ? (l ? 'Eenmaal…' : 'Biedt er nog iemand?') : (l ? 'Andermaal…' : 'Echt niemand?');
  const sec = $('#veilSec');
  if (sec && sec.textContent !== String(over)) {
    sec.textContent = over;
    if (haast) { fx(sec, 'fx-tik', 450); if (over > 0 && $('#veiling').dataset.staat !== 'uit') geluid('tiktak'); }
  }
  if ($('#veiling').dataset.haast !== (haast ? '1' : '')) $('#veiling').dataset.haast = haast ? '1' : '';
  if ($('#veilBalk')) { $('#veilBalk').style.transform = 'scaleX(' + Math.min(1, Math.max(0, (veil.eind - Date.now()) / 1000 / veilDuur())).toFixed(3) + ')'; $('#veilBalk').classList.toggle('haast', over <= 5); }
  if (el && el.textContent !== tekst) { el.textContent = tekst; el.classList.toggle('haast', haast); }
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
  for (const id of ['regelsModal', 'logModal', 'kaart', 'vakModal', 'troefModal', 'ruilModal', 'bezitModal', 'plekkenModal', 'nodigModal', 'menuModal']) {
    const el = $('#' + id);
    if (el.classList.contains('hidden')) continue;
    if (id === 'vakModal') openVak = null;
    if (id === 'kaart') kaartNr++;
    if (id === 'nodigModal') { sluitNodig(); return true; }
    venster(el, false); return true;
  }
  if (kies) { stopKiezen(); return true; }
  return false;
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (sluitBovenste()) e.preventDefault(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.vak,#log,.kaart3')) { e.preventDefault(); e.target.click(); return; }
  if (e.key === 'Tab') {   // focus blijft binnen het bovenste venster
    const open = [...document.querySelectorAll('.overlay:not(.hidden):not(.mee)')];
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

// ---------------------------------------------------------------- aandacht
// Alles wat beweegt hoort bij een klein stelsel met een vaste rangorde. Hoe het eruitziet staat in fx.css.
//   roep     een lint dwars over het bord. Rang 3: jij moet iets doen. Rang 2: er gebeurt iets met jou. Rang 1: om te weten.
//   wenk     een zachte kring om de knop die nu van jou is. Zit je een tijd stil, dan wordt hij sterker (tekenWenk).
//   reis     wat je krijgt of kwijtraakt beweegt naar de plek waar je het terugvindt: geld naar de kas, een plek naar Bezit,
//            een troef naar je hand, de gebeurtenis naar de balk bovenin (geldReis en vliegNaar).
//   stempel  een klap op iets dat beslist is: gekocht, verkocht.
//   tikje    wat verandert stuitert even (fx-tik, fx-raak): alleen om te weten.
// Het hangt allemaal los boven het spel en laat elke tik door. Begint er een worp, dan is het meteen weg.
const roepRij = []; let roepNu = null;
// o: { kop, sub, soort ('beurt'|'plus'|'min'|'info'), k (kleurnummer van een speler), ico, html, rang, duur, naar: () => element, geldig: () => bool, klank, tril, lijst }
function roep(o) {
  if (document.hidden) return;
  o = Object.assign({ rang: 1, duur: 1500, soort: 'info', sinds: Date.now() }, o);
  roepRij.push(o); roepRij.sort((a, b) => b.rang - a.rang || a.sinds - b.sinds); roepRij.length = Math.min(3, roepRij.length);
  // even wachten tot alles van deze stand binnen is, zodat het belangrijkste eerst komt
  if (!roep.t) roep.t = setTimeout(() => { roep.t = 0; if (!roepNu) volgendeRoep(); else if (roepRij.length && roepRij[0].rang > roepNu.rang) roepNu.eind(); }, 20);
}
function volgendeRoep() {
  let o;
  do { o = roepRij.shift(); } while (o && (Date.now() - o.sinds > 7000 || (o.geldig && !o.geldig())));
  if (!o) return;
  const el = $('#roep');
  el.innerHTML = o.html || '<div class="lint r-' + o.soort + '"' + (o.k != null ? ' style="--pk:' + KLEUREN[o.k] + '"' : '') + '>' + (o.ico ? '<span class="lico">' + pl(o.ico) + '</span>' : o.k != null ? '<span class="lico"><span class="tk" style="color:' + KLEUREN[o.k] + '">' + PION + '</span></span>' : '')
    + '<span class="ltekst"><b>' + esc(o.kop) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span></div>';
  el.className = '';
  if (o.klank) geluid(o.klank); if (o.tril) tril(o.tril); if (o.lijst) lijst(o.lijst);
  let af = false, t = 0;
  const klaar = () => { if (roepNu && roepNu.eind === eind) { el.className = 'hidden'; el.innerHTML = ''; roepNu = null; volgendeRoep(); } };
  const eind = () => {
    if (af) return; af = true; clearTimeout(t);
    const ms = o.naar ? vliegNaar(el.firstElementChild, o.naar(), 380) : 0;
    if (!ms) el.classList.add('weg');
    setTimeout(klaar, rustigeWens() ? 0 : ms || 220);
  };
  roepNu = { rang: o.rang, eind, stop: () => { af = true; clearTimeout(t); } };
  t = setTimeout(eind, rustigeWens() ? Math.max(2400, o.duur) : o.duur);
}
function stopRoep() { clearTimeout(roep.t); roep.t = 0; roepRij.length = 0; if (roepNu) roepNu.stop(); roepNu = null; const el = $('#roep'); el.className = 'hidden'; el.innerHTML = ''; }
// Laat een element krimpen in de plek waar je het later terugvindt. Geeft terug hoelang dat duurt (0 = het kan niet).
function vliegNaar(el, doel, duur) {
  const a = el && punt(el), b = doel && punt(doel);
  if (!a || !b || rustig() || !el.animate) return 0;
  const dx = b.x - a.x, dy = b.y - a.y;
  el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx * .35 + 'px,' + (dy * .35 - 26) + 'px) scale(.8)', opacity: 1, offset: .4, easing: 'ease-in' }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.12)', opacity: .2 }],
    { duration: duur, easing: 'ease-in-out', fill: 'forwards' });
  setTimeout(() => { if (doel.isConnected) fx(doel, 'fx-raak', 450); }, duur - 40);
  return duur;
}
// De rand van het scherm licht op. Zonder soort: terug naar wat er nu hoort te staan (rood staan, of lang stilgezeten).
function lijst(soort, ms) {
  const el = $('#lijst');
  clearTimeout(lijst.t);
  if (soort) { el.className = 'l-' + soort + ' flits'; lijst.t = setTimeout(() => lijst(), ms || 1300); }
  else { const v = document.body.dataset.vraagt, k = v === 'rood' ? 'l-min adem' : wenk.niveau > 1 && v ? 'l-beurt adem' : 'hidden'; if (el.className !== k) el.className = k; lijst.t = 0; }
}
// De wenk: hoe langer jij niets doet terwijl het spel op je wacht, hoe duidelijker de knop. Niveau 0 zacht, 1 na 9 tellen, 2 na 22 tellen
// (dan ook een belletje en een korte trilling, hoogstens drie keer).
let wenk = { sleutel: '', sinds: 0, niveau: 0, keer: 0, laatst: 0 }, laatsteTik = 0;
function tekenWenk() {
  const b = document.body, v = b.dataset.vraagt || '', nu = Date.now(), sleutel = V ? v + '/' + V.turn + '/' + V.rollSeq + '/' + V.stage : '';
  if (document.hidden) {      // de titel van het tabblad knippert rustig mee als jij aan zet bent
    if (v && V) document.title = tekenWenk.om ? '● ' + VRAAG_TITEL[v] : C.titel;
    tekenWenk.om = !tekenWenk.om; return;
  }
  if (sleutel !== wenk.sleutel) wenk = { sleutel, sinds: nu, niveau: 0, keer: 0, laatst: 0 };
  const open = bovensteVenster(), elders = open && !['veiling', 'ruilVraag'].includes(open.id);
  const stil = nu - Math.max(wenk.sinds, laatsteTik), n = !v || bezigMetRol || elders || v === 'bied' ? 0 : stil > 22000 ? 2 : stil > 9000 ? 1 : 0;
  if (n > 1 && wenk.keer < 3 && nu - wenk.laatst > 20000) { wenk.keer++; wenk.laatst = nu; geluid('wenk'); tril([40, 70, 40]); }
  wenk.niveau = n;
  if (b.dataset.wenk !== String(n)) b.dataset.wenk = n;
  if (!lijst.t) lijst();
}
const VRAAG_TITEL = { gooi: 'Jij mag gooien', koop: 'Kopen of niet?', klaar: 'Jouw beurt', rood: 'Je staat rood', kies: 'Kies een plek', ruil: 'Een ruilvoorstel', bied: 'Er loopt een veiling' };
setInterval(() => { if (V) tekenWenk(); }, 700);
const geraakt = e => {
  laatsteTik = Date.now();
  if (wenk.niveau) tekenWenk();
  if (!(e.target.closest && e.target.closest('#actie [data-act="end"]'))) stopAftel();
};
document.addEventListener('pointerdown', geraakt, { passive: true, capture: true });
document.addEventListener('keydown', geraakt, true);
// Kom je terug op dit scherm terwijl het spel op jou wacht, dan hoor en zie je dat opnieuw.
let wegSinds = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { wegSinds = Date.now(); return; }
  if (!V) return;
  document.title = C.titel;
  if (V.phase !== 'play' || Date.now() - wegSinds < 4000) return;
  setTimeout(() => { if (!bezigMetRol && document.body.dataset.vraagt === 'gooi') beurtRoep(); }, 400);
});
// Het lint "jij bent aan de beurt": het krimpt aan het eind naar de knop die je nodig hebt.
let geroepen = '';
function beurtRoep(begin) {
  const ik = V.players.find(p => p.id === me), nr = beurtNr(), toegift = /gooit nog een keer$/.test(V.log[V.log.length - 1] || '');
  if (!ik) return;
  geroepen = nr;
  if (document.hidden) { geluid('beurt'); tril([90, 60, 90]); return; }
  const weer = V.doubles > 0 || toegift;
  roep({ rang: 3, soort: 'beurt', k: ik.k, duur: weer ? 1000 : begin ? 1900 : 1350, klank: weer ? 'dubbel' : 'beurt', tril: weer ? 40 : [90, 60, 90], lijst: weer ? '' : 'beurt',
    kop: begin ? 'Het spel begint!' : V.doubles > 0 ? 'Dubbel!' : toegift ? 'Toegift!' : 'Jij bent aan de beurt!', sub: begin ? 'Jij mag als eerste gooien' : weer ? 'Gooi nog een keer' : '',
    naar: () => $('#actie .hoofd'), geldig: () => document.body.dataset.vraagt === 'gooi' && beurtNr() === nr });
}
// Een nieuwe troef: groot in beeld en dan naar je hand.
function troefKrijg(id, reden) {
  roep({ rang: 2, duur: 1900, klank: 'troef', tril: [30, 40, 30], naar: () => $('#hand').lastElementChild,
    html: '<div class="krijg"><div class="krijg-kop">' + esc(reden) + '</div><div class="kaartje-troef mag">' + pl(troefInfo(id).ico) + '<b>' + kaartNaam(id) + '</b></div></div>' });
}

// ---------------------------------------------------------------- meldingen, geluid en trillen
// Hoogstens twee meldingen tegelijk. De uitslag ('win') staat altijd alleen: hij haalt de rest weg en houdt nieuwe tegen.
function toast(titel, tekst, soort) {
  const bak = $('#toasts'), win = /\bwin\b/.test(soort || '');
  if (!win && bak.querySelector('.win')) return;
  if (win) bak.textContent = '';
  [...bak.children].forEach(x => { if (x.firstChild.textContent === String(titel)) x.remove(); });
  const el = document.createElement('div');
  el.className = 'toast' + (soort ? ' ' + soort : '');
  el.innerHTML = '<b>' + esc(titel) + '</b>' + (tekst ? '<span>' + esc(tekst) + '</span>' : '');
  while (bak.children.length >= 2) bak.firstChild.remove();
  bak.appendChild(el);
  plaatsMeldingen();
  setTimeout(() => { el.classList.add('weg'); setTimeout(() => el.remove(), 350); }, win ? 6000 : tekst ? 4600 : 2600);
}
// Alle geluiden worden hier gemaakt, er is geen enkel geluidsbestand. Tonen klinken als speelgoed (marimba en belletjes),
// ruis geeft het ratelen van de stenen, het schuiven van kaarten en de klap van de hamer.
let geluidAan = localStorage.jubGeluid !== 'uit', audio = null, ruisBuf = null, uitgang = null;
function geluid(soort) {
  if (!geluidAan || (document.hidden && soort !== 'beurt')) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!audio) {
      audio = new AC();
      uitgang = audio.createDynamicsCompressor(); uitgang.connect(audio.destination);
      ruisBuf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const r = ruisBuf.getChannelData(0); for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
    }
    if (audio.state === 'suspended') audio.resume();
    if (audio.state !== 'running' && (soort === 'stap' || soort === 'tik')) return;
    const nu = audio.currentTime;
    const toon1 = (hz, start, duur, vol, vorm, naar) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = nu + start;
      o.type = vorm || 'sine'; o.frequency.setValueAtTime(hz, t); if (naar) o.frequency.exponentialRampToValueAtTime(naar, t + duur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
      o.connect(g); g.connect(uitgang); o.start(t); o.stop(t + duur + 0.02);
    };
    const bel = (hz, start, vol) => { toon1(hz, start, .5, vol); toon1(hz * 2.76, start, .16, vol * .35); };
    const ruis = (start, duur, vol, hz, q) => {
      const b = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = nu + start;
      b.buffer = ruisBuf; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q || 1;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
      b.connect(f); f.connect(g); g.connect(uitgang); b.start(t, Math.random() * .5, duur + .02);
    };
    switch (soort) {
      case 'tik': toon1(620, 0, .05, .06, 'triangle', 420); break;
      case 'nee': toon1(190, 0, .12, .1, 'triangle', 150); break;
      case 'beurt': bel(660, 0, .15); bel(880, .14, .16); break;
      case 'dubbel': bel(784, 0, .1); bel(784, .1, .1); bel(1047, .2, .13); break;
      case 'wenk': bel(880, 0, .09); bel(1175, .16, .09); break;
      case 'munten': [2093, 2637, 2349, 2794].forEach((hz, n) => toon1(hz, n * .055, .12, .035, 'triangle')); break;
      case 'stempel': ruis(0, .07, .3, 500, .8); toon1(150, 0, .16, .25, 'triangle', 80); [784, 1047].forEach((hz, n) => bel(hz, .12 + n * .09, .1)); break;
      case 'tiktak': toon1(1150, 0, .035, .07, 'triangle', 700); ruis(0, .02, .07, 2600, 2); break;
      case 'overboden': bel(784, 0, .12); bel(587, .12, .13); break;
      case 'opjou': toon1(392, 0, .16, .14, 'triangle'); toon1(311, .15, .16, .14, 'triangle'); toon1(233, .3, .4, .16, 'triangle', 196); break;
      case 'rood': [294, 247].forEach((hz, n) => toon1(hz, n * .22, .24, .15, 'triangle')); toon1(196, .44, .5, .16, 'triangle'); break;
      case 'erbij': toon1(440, 0, .09, .1, 'triangle', 780); bel(1047, .09, .09); break;
      case 'finale': [523, 659, 784, 1047].forEach((hz, n) => bel(hz, n * .1, .13)); [0, .1, .2, .3].forEach(s => ruis(.5 + s, .06, .12, 1400, 1.5)); bel(1319, .95, .15); break;
      case 'trom': for (let n = 0; n < 34; n++) ruis(n * .055, .05, .05 + n * .004, 420 + (n % 2) * 90, 1.2); ruis(1.95, .25, .3, 700, .7); break;
      case 'slot': [784, 659, 523].forEach((hz, n) => bel(hz, n * .17, .11)); bel(659, .56, .1); break;
      case 'plus': bel(988, 0, .1); bel(1319, .07, .12); bel(1568, .14, .08); break;
      case 'min': toon1(330, 0, .16, .15, 'triangle'); toon1(220, .13, .3, .15, 'triangle'); break;
      case 'stap': toon1(500 + Math.random() * 90, 0, .07, .07, 'triangle', 380); ruis(0, .025, .05, 1800); break;
      case 'steen': ruis(0, .05, .2, 1500 + Math.random() * 1200, 2.5); toon1(200 + Math.random() * 140, 0, .05, .05, 'triangle'); break;
      case 'dobbel': [0, .07, .15, .21, .3, .37, .48, .6, .76].forEach((s, n) => { ruis(s, .05, .3 - n * .02, 1500 + (n * 397) % 1300, 2.5); toon1(210 + (n * 53) % 140, s, .05, .05, 'triangle'); }); break;
      case 'vlieg': toon1(280, 0, .55, .08, 'triangle', 980); ruis(0, .45, .05, 1200, .7); break;
      case 'land': toon1(240, 0, .14, .16, 'triangle', 130); ruis(0, .05, .12, 700); break;
      case 'kaart': ruis(0, .16, .16, 3200, .8); break;
      case 'omdraai': ruis(0, .08, .14, 2400, .9); bel(784, .07, .09); break;
      case 'troef': [523, 659, 784, 1047, 1319].forEach((hz, n) => bel(hz, n * .065, .09)); ruis(.3, .5, .03, 6000, .6); break;
      case 'ronde': [392, 523, 659].forEach((hz, n) => bel(hz, n * .13, .14)); bel(784, .44, .16); break;
      case 'mini': [523, 523, 784, 659, 1047].forEach((hz, n) => bel(hz, [0, .12, .24, .4, .52][n], .12)); break;
      case 'hamer': ruis(0, .09, .4, 900, .8); toon1(170, 0, .16, .22, 'triangle', 90); ruis(.24, .09, .35, 900, .8); toon1(170, .24, .16, .2, 'triangle', 90); break;
      case 'bod': bel(740, 0, .11); break;
      case 'slinger': [784, 988, 1175].forEach((hz, n) => bel(hz, n * .06, .08)); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((hz, n) => bel(hz, [0, .14, .28, .42, .62, .74, .88][n], .15)); break;
      default: toon1(700, 0, .08, .08);
    }
  } catch (e) {}
}
const tril = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
function tekenGeluidKnop() {
  document.querySelectorAll('[data-geluid]').forEach(b => { (b.querySelector('span') || b).textContent = geluidAan ? 'Geluid aan' : 'Geluid uit'; b.setAttribute('aria-pressed', geluidAan); });
}
tekenGeluidKnop();
// tikgevoel: elke knop geeft een zacht tikje
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button,a.knop'); if (b && !b.disabled) { geluid('tik'); tril(8); } }, { passive: true });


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
    case 'bonus': return 'Van de bank' + (vak ? ': ' + vak : '');
    case 'koop': return (vak || 'Plek') + ' gekocht';
    case 'veiling': return (vak || 'Plek') + ' gewonnen op de veiling';
    case 'ruil': return 'Ruil met ' + ander;
    case 'afkoop': return 'Afwas afgekocht';
    case 'slinger': return hoofd(C.upgradeNaam) + ' opgehangen' + (vak ? ' bij ' + vak : '');
    case 'verkoop': return vak ? 'Verkoop: ' + vak : 'Verkocht aan de bank';
    case 'mini': return 'Prijs van het minispel';
    case 'troef': return troefInfo('uitkoop').naam + (vak ? ': ' + vak : '');
    case 'gebeurtenis': { const g = gebeurtenisVan(V); return g ? g.naam + (ander ? (plus ? ', van ' : ', aan ') + ander : '') : 'Gebeurtenis'; }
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
  const nu = { mijn: mijnBeurt, cash: ik ? ik.cash : 0, skip: ik ? ik.skip : 0, failliet: ik ? ik.bankrupt : false, beurt: mijnBeurt && V.stage === 'roll' && !V.trade && !V.mini, turn: V.turn, phase: V.phase, rol: V.rollSeq,
    trade: V.trade ? V.trade.from + '>' + V.trade.to : '', weg: V.players.filter(p => p.bankrupt).map(p => p.id).join(), troef: mijnTroeven(ik).length };
  const was = vorigBeeld, tv = document.body.classList.contains('tv'); vorigBeeld = nu;
  const beginNet = !!was && was.phase === 'lobby' && nu.phase === 'play', roepBeurt = nu.beurt && geroepen !== beurtNr();
  // op de tv: groot de naam van wie er aan de beurt komt
  if (tv && nu.phase === 'play' && !V.mini && (!was || beginNet || was.turn !== nu.turn)) roep({ rang: 2, soort: 'beurt', k: cur.k, duur: 1700, klank: 'beurt', kop: (beginNet ? 'Het spel begint!' : cur.name + ' is aan de beurt'), sub: beginNet ? cur.name + ' mag als eerste gooien' : '' });
  if (!was) { if (roepBeurt && !tv) beurtRoep(); return; }
  const pot = (fxLijst && fxLijst.find(e => e.r === 'pot' && e.d > 0));
  if (nu.phase === 'end' && was.phase !== 'end') {}      // tekenEinde viert het feest, na de roffel
  else if (pot || (fxLijst && fxLijst.some(e => e.r === 'veiling'))) { confetti(28); if (pot && bord) { try { bord.feest(); } catch (e) {} } }
  if (fxLijst && fxLijst.some(e => e.r === 'slinger')) geluid('slinger');
  if (!ik) return;
  const overMij = nieuweRegels.filter(t => t.includes(ik.name));
  if (nu.phase !== 'play' || V.mini) return;      // tijdens een minispel vertelt het minispel zelf wie wat wint
  if (beginNet && !roepBeurt && !tv) roep({ rang: 2, soort: 'info', k: cur.k, duur: 1800, klank: 'ronde', kop: 'Het spel begint!', sub: cur.name + ' mag als eerste gooien' });
  const d = nu.cash - was.cash, mijnFx = fxLijst ? fxLijst.filter(e => e.pid === me) : [];
  const klopt = mijnFx.length > 0 && mijnFx.reduce((t, e) => t + e.d, 0) === d;
  const doorstart = overMij.filter(t => t.includes(ik.name + ' maakt een doorstart')).pop();
  const opnieuw = klopt ? mijnFx.some(e => e.r === 'doorstart') : !!doorstart;
  const mijnPot = klopt && mijnFx.find(e => e.r === 'pot' && e.d > 0);
  if (mijnPot) roep({ rang: 2, soort: 'plus', ico: '💝', duur: 2100, klank: 'win', tril: [60, 40, 60, 40, 160], kop: 'De cadeaupot is voor jou!', sub: '+' + geld(mijnPot.d), naar: () => kasVan(me) });
  const netGekocht = klopt && mijnFx.length === 1 && (mijnFx[0].r === 'veiling' || (mijnFx[0].r === 'koop' && !!document.querySelector('.koopkloon.mij')));      // het stempel of het lint zegt het al
  if (d && !nu.failliet && !opnieuw && !netGekocht && !(mijnPot && mijnFx.length === 1)) {
    const waarom = klopt ? fxTekst(mijnFx) : overMij.filter(t => !/ gooit \d| maakt een doorstart/.test(t)).slice(-2).join(' · ');
    toast(d > 0 ? 'Je krijgt ' + geld(d) : 'Je betaalt ' + geld(-d), waarom, 'bon ' + (d > 0 ? 'plus' : 'min'));
    if (!mijnPot) geluid(d > 0 ? 'plus' : 'min'); if (d < 0) tril(140);
  }
  if (nu.cash < 0 && was.cash >= 0 && !nu.failliet) roep({ rang: 3, soort: 'min', ico: '💰', duur: 2200, klank: 'rood', tril: [120, 70, 120, 70, 200], lijst: 'min', kop: 'Je staat ' + geld(-nu.cash) + ' rood', sub: !mijnBeurt ? 'Los het op in je eigen beurt' : C.vakken.some((v, i) => V.owner[i] === me) ? 'Verkoop iets of ruil' : 'Kijk hieronder wat je kunt doen', naar: () => (mijnBeurt ? $('#actie .hoofd') : kasVan(me)) });
  if (nu.troef > was.troef) {
    const dat = t => nieuweRegels.some(x => x.includes(t)), start = mijnFx.some(e => e.r === 'start');
    troefKrijg(mijnTroeven(ik)[nu.troef - 1], beginNet ? 'Je begint met een troef' : start ? 'Langs ' + C.vakken[0].naam + ': een troef' : dat(ik.name + ' is thuis op') ? 'Thuis op je eigen plek: een troef' : dat(ik.name + ' kijkt even bij') ? 'Uit de keukenla: een troef' : 'Een nieuwe troef');
  }
  if (opnieuw) toast('Nieuwe start', doorstart || 'Je begint opnieuw met ' + geld(nu.cash) + '.');
  // kwam het door de troef van een ander, dan stond het net al groot in beeld
  if (nu.skip > was.skip && !nieuweRegels.some(t => t.includes(' speelt ' + troefInfo('corvee').naam + ': ' + ik.name))) roep({ rang: 2, soort: 'min', ico: '🧽', duur: 2000, klank: 'opjou', tril: [80, 50, 80], kop: 'Afwasdienst!', sub: 'Je slaat je volgende beurt over' });
  if (nieuweRegels.some(t => t.startsWith(ik.name + ' staat nog af te wassen'))) roep({ rang: 2, soort: 'info', ico: '🧽', duur: 1900, kop: 'Jij slaat deze beurt over', sub: 'Volgende ronde doe je weer mee' });
  if (nu.failliet && !was.failliet) toast('Je bent failliet', 'Je kijkt verder mee met de anderen.', 'min');
  if (was.trade && !nu.trade) {
    const r = nieuweRegels.filter(t => /^Ruil!|wijst de ruil af|kan niet meer doorgaan/.test(t)).pop(), ja = !!r && r.startsWith('Ruil!'), ander = V.players.find(p => p.id === was.trade.split('>')[1]);
    if (was.trade.split('>').includes(me)) {
      if (ja) roep({ rang: 2, soort: 'plus', ico: '📦', duur: 1900, klank: 'win', tril: [50, 40, 90], kop: 'Ruil gelukt!', sub: 'Je vindt je plekken bij Bezit', naar: () => $('#actie [data-bezit]') });
      else if (r && was.trade.startsWith(me + '>')) roep({ rang: 2, soort: 'info', k: ander ? ander.k : null, duur: 1700, klank: 'nee', tril: 60, kop: (ander ? ander.name : 'De ander') + ' zegt nee', sub: 'De ruil gaat niet door' });
    } else if (ja) toast('Er is geruild', r.replace(/^Ruil! /, ''));
  }
  if (nu.weg !== was.weg && !(nu.failliet && !was.failliet)) {
    const r = nieuweRegels.filter(t => t.includes('is failliet')).pop(); if (r) toast(r);
  }
  if (roepBeurt && !tv) beurtRoep(beginNet);
}

// ---------------------------------------------------------------- ruilen
// Twee kolommen: links wat jij geeft, rechts wat jij krijgt. ruilKeus onthoudt je keuzes terwijl je heen en weer tikt.
let ruilKeus = null;
function tekenRuil(met) {
  const anderen = V.players.filter(p => p.id !== me && !p.bankrupt), ik = V.players.find(p => p.id === me);
  if (!anderen.length) return melding('Er is niemand om mee te ruilen.');
  if (!ruilKeus) ruilKeus = { met: anderen[0].id, geef: new Set(), vraag: new Set(), mg: 0, mv: 0 };
  if (met && met !== ruilKeus.met) { ruilKeus.met = met; ruilKeus.vraag = new Set(); ruilKeus.mv = 0; }
  if (!anderen.some(p => p.id === ruilKeus.met)) ruilKeus.met = anderen[0].id;
  const hij = V.players.find(p => p.id === ruilKeus.met), k = ruilKeus;
  const kolom = (p, soort) => {
    const set = k[soort], bedrag = soort === 'geef' ? k.mg : k.mv, max = Math.max(0, p.cash);
    const rijen = C.vakken.map((v, i) => ruilbaar(V, i, p.id)
      ? '<button class="deed kiesbaar' + (set.has(i) ? ' aan' : '') + '" aria-pressed="' + set.has(i) + '" data-ruilkies="' + soort + '" data-n="' + i + '" style="--g:' + (v.groep ? C.groepen[v.groep].kleur : '#d5e6e4') + '">' + pl(v.ico) + '<span>' + esc(kortNaam(v)) + '</span></button>' : '').join('');
    return (rijen || '<div class="deed leeg">Geen plekken om te ruilen</div>')
      + '<div class="geldkies"><button class="sec" data-ruilgeld="' + soort + '" data-n="-50" aria-label="50 minder" ' + (bedrag <= 0 ? 'disabled' : '') + '>−</button><b>' + geld(bedrag) + '</b><button class="sec" data-ruilgeld="' + soort + '" data-n="50" aria-label="50 meer" ' + (bedrag >= max ? 'disabled' : '') + '>+</button></div>';
  };
  const leeg = !(k.geef.size + k.vraag.size + k.mg + k.mv), scroll = $('#ruilIn').scrollTop;
  $('#ruilIn').innerHTML = '<div class="kop">Ruilen</div><div class="in">'
    + '<div class="keuzelijst">' + anderen.map(p => '<button class="sec' + (p.id === k.met ? ' aan' : '') + '" data-ruilmet="' + esc(p.id) + '" aria-pressed="' + (p.id === k.met) + '">' + pion(p) + esc(p.name) + '</button>').join('') + '</div>'
    + '<div class="ruilkanten"><div><h4>Jij geeft</h4>' + kolom(ik, 'geef') + '</div><div><h4>Jij krijgt van ' + esc(hij.name) + '</h4>' + kolom(hij, 'vraag') + '</div></div>'
    + (leeg ? '<div class="hint midden">Tik aan wat je wilt ruilen. ' + esc(hij.name) + ' zegt daarna ja of nee.</div>' : '')
    + '<button id="bRuilStuur" ' + (leeg ? 'disabled' : '') + '>Stel voor aan ' + esc(hij.name) + '</button><button class="sec" id="bRuilDicht">Annuleren</button></div>';
  $('#ruilIn').scrollTop = scroll;
  venster($('#ruilModal'), true);
}
document.addEventListener('change', e => {
  if (e.target.id === 'lRondes') doe({ t: 'instel', maxRondes: +e.target.value });
});
document.addEventListener('click', e => {
  const q = s => e.target.closest(s);
  let b;
  if (q('#bRuil')) { ruilKeus = null; return tekenRuil(); }
  if (q('#bRuilDicht') || e.target.id === 'ruilModal') return venster($('#ruilModal'), false);
  if ((b = q('[data-ruilmet]'))) return tekenRuil(b.dataset.ruilmet);
  if ((b = q('[data-ruilkies]'))) { const s = ruilKeus[b.dataset.ruilkies], i = +b.dataset.n; if (!s.delete(i)) s.add(i); return tekenRuil(); }
  if ((b = q('[data-ruilgeld]'))) {
    const geef = b.dataset.ruilgeld === 'geef', p = V.players.find(x => x.id === (geef ? me : ruilKeus.met)), w = geef ? 'mg' : 'mv';
    ruilKeus[w] = Math.max(0, Math.min(Math.max(0, p.cash), ruilKeus[w] + +b.dataset.n)); return tekenRuil();
  }
  if (q('#bRuilStuur')) {
    const t = { t: 'ruil', to: ruilKeus.met, give: [...ruilKeus.geef], get: [...ruilKeus.vraag], mg: ruilKeus.mg, mv: ruilKeus.mv };
    if (!(t.give.length + t.get.length + t.mg + t.mv)) return;
    venster($('#ruilModal'), false);
    doe(t);
  }
});

let lobbyGezien = new Set(), lobbyLijst = '';      // wie er al aan tafel zat: alleen een nieuwe speler komt binnenspringen
function tekenLobby(ik) {
  $('#kCode').classList.toggle('hidden', !LOKAAL);
  $('#lobby').classList.toggle('leidt', isHost);      // een gast hoeft hier niets te doen en leest eerst het welkomstwoord
  $('#lCode').textContent = code;
  $('#lAantal').textContent = V.players.length === 1 ? 'Nog 5 plekken aan tafel' : V.players.length + ' aan tafel';
  const erbij = V.players.filter(p => lobbyGezien.size && !lobbyGezien.has(p.id)), nieuwLi = p => (lobbyGezien.has(p.id) ? '' : ' nieuw');
  const lijstje = V.players.map(p =>
    '<li class="' + (p.on ? '' : 'weg') + nieuwLi(p) + '" style="--pk:' + KLEUREN[p.k] + '">' + pion(p) + '<b>' + esc(p.name) + '</b><small>'
    + [p.id === me ? 'jij' : '', p.id === V.host ? 'spelleider' : '', p.on ? '' : 'verbinding kwijt'].filter(Boolean).join(', ') + '</small></li>').join('')
    + (V.players.length < 6 ? '<li class="open" aria-hidden="true"><span class="tk">' + PION + '</span><b>Vrije plek</b></li>' : '');
  if (lobbyLijst !== lijstje.replace(/ nieuw/g, '')) { $('#lSpelers').innerHTML = lijstje; lobbyLijst = lijstje.replace(/ nieuw/g, ''); }
  if (erbij.length) { geluid('erbij'); if (isHost) tril(40); }
  lobbyGezien = new Set(V.players.map(p => p.id));
  let inst = '';
  if ('maxRondes' in V && 'ronde' in V) {
    const m = V.maxRondes, uitleg = m > 0 ? 'Na ' + m + ' rondes wint wie het meeste waard is.' : 'We spelen door tot er nog één speler over is.';
    if (isHost) {
      const keuzes = [...new Set([8, 12, 16, 20, m])].filter(n => n > 0).sort((a, b) => a - b);
      inst = '<label for="lRondes">Hoe lang spelen we?</label><select id="lRondes">'
        + keuzes.map(n => '<option value="' + n + '"' + (n === m ? ' selected' : '') + '>' + n + ' rondes' + (n <= 8 ? ' (kort spel)' : n >= 16 ? ' (lang spel)' : '') + '</option>').join('')
        + '<option value="0"' + (m === 0 ? ' selected' : '') + '>Geen einde: tot er één speler over is</option></select><div class="hint">' + uitleg + '</div>';
    } else inst = '<div class="hint">' + uitleg + '</div>';
  }
  if ($('#lInstel').dataset.h !== inst) { $('#lInstel').innerHTML = inst; $('#lInstel').dataset.h = inst; }
  $('#bStart').classList.toggle('hidden', !isHost);
  $('#bStart').disabled = V.players.length < 2;
  $('#lWacht').textContent = !ik ? 'Het spel zit vol of is al begonnen. Je kunt wel meekijken zodra het loopt.'
    : isHost ? (V.players.length < 2 ? (LOKAAL ? 'Wacht tot er minstens 1 medespeler is.' : (makelaarKlaar ? 'Je bent nog alleen. Laat de anderen de code hierboven scannen.' : 'Je bent nog alleen. Tik op "Nodig een speler uit" en doe dat voor elke speler opnieuw.'))
      : V.players.length >= 6 ? 'De tafel zit vol. Start maar!' : 'Iedereen binnen? Dan kun je beginnen.')
    : 'Je bent binnen! Zodra de spelleider begint, zie je hier het bord.';
}

// ---------------------------------------------------------------- een plek van dichtbij
const aantalVoertuigen = () => C.vakken.filter(v => v.type === 'special').length;
function tekenVak() {
  const i = openVak, v = C.vakken[i], o = V.owner[i], ik = V.players.find(p => p.id === me);
  const cur = V.players[V.turn], mijnBeurt = ik && !ik.bankrupt && cur.id === me && V.phase === 'play' && V.stage !== 'buy' && V.stage !== 'veiling' && !V.mini;
  const hk = keerHuur(V), nuHuur = o != null && v.prijs ? huur(V, i) : 0;
  let r = '';
  if (v.type === 'straat') {
    const l = V.level[i] || 0, vol = o != null && groepVol(V, i);
    r = '<table>' + [['Huur', v.huur, l === 0 && !vol], ['Met de hele kleur', v.huur * 2, l === 0 && vol],
      ...C.upgradeFactor.map((f, n) => [`Met ${n + 1} ${esc(C.upgradeNaam)}${n ? 's' : ''}`, Math.round(v.huur * f), l === n + 1])]
      .map(([a, b, nu]) => `<tr class="${nu && o != null ? 'nu' : ''}"><td>${a}</td><td>${geld(b * hk)}</td></tr>`).join('')
      + `<tr class="los"><td>Prijs per ${esc(C.upgradeNaam)}</td><td>${geld(slingerKost(V, i))}</td></tr></table>`;
  } else if (v.type === 'special') {
    const heb = o != null ? C.vakken.filter((w, j) => w.type === 'special' && V.owner[j] === o).length : 0;
    r = '<table>' + C.specialHuur.slice(0, aantalVoertuigen()).map((h, n) => `<tr class="${heb === n + 1 ? 'nu' : ''}"><td>Huur met ${n + 1} voertuig${n ? 'en' : ''}</td><td>${geld(h * hk)}</td></tr>`).join('') + '</table>';
  } else r = `<p class="uitlegvak">${{
    start: `Elke keer dat je langskomt krijg je ${geld(C.salaris)}${troevenMee().length ? ' en een troef' : ''}.` + (instelling('steun', 200) > 0 ? ` Wie op dat moment het minst waard is, krijgt ${geld(instelling('steun', 200))} extra.` : ''),
    kaart: 'Trek een kaart en kijk wat er gebeurt.',
    belasting: `Stort ${geld(v.bedrag || 0)} in de cadeaupot.`,
    bonus: `Wie hier landt, krijgt ${geld(v.bedrag || 0)} van de bank.`,
    pot: `Wie hier landt, wint de hele cadeaupot. Er zit nu ${geld(V.pot || 0)} in.`,
    afwas: 'Hier sta je als je afwasdienst hebt. Alleen op bezoek? Dan ' + (troevenMee().length ? 'ligt er een troef voor je in de keukenla.' : 'is er niets aan de hand.'),
    naarafwas: 'Direct naar de afwasdienst: je slaat een beurt over (of je koopt hem af voor ' + geld(instelling('afkoop', 50)) + ').' }[v.type] || ''}</p>`;
  let kn = '', kop = '';
  if (v.prijs) {
    const eig = V.players.find(p => p.id === o);
    kop = '<div class="vakstaat">' + (o != null ? (eig ? pion(eig) : '') + '<span>Van <b>' + esc(o === me ? 'jou' : eig ? eig.name : '?') + '</b></span><span class="rechts">huur nu <b>' + geld(nuHuur) + '</b></span>'
      : '<span>Nog vrij</span><span class="rechts">te koop voor <b>' + geld(koopPrijs(V, i)) + '</b></span>') + '</div>';
    if (o === me && mijnBeurt) {
      const l = V.level[i] || 0;
      if (v.type === 'straat' && magSlinger(V, i) && l < 4)
        kn += `<button data-act="upgrade" data-i="${i}" ${ik.cash < slingerKost(V, i) ? 'disabled' : ''}>${esc(hoofd(C.upgradeNaam))} ophangen (${geld(slingerKost(V, i))})</button>`;
      if (!l && !ruilbaar(V, i, me)) kn += '<div class="hint">Verkopen kan pas als de ' + esc(C.upgradeNaam) + 's in deze kleur weg zijn.</div>';
      else kn += `<button class="sec" data-act="sell" data-i="${i}">${l ? esc(hoofd(C.upgradeNaam)) + ' verkopen (+' + geld(slingerPrijs(v) * verkoopDeel(V)) + ')' : 'Verkopen aan de bank (+' + geld(v.prijs * verkoopDeel(V)) + ')'}</button>`;
    }
    if (hk > 1) r += '<div class="hint"><b>Alle huur telt nu ' + hk + ' keer.</b> Dat is in deze bedragen al meegeteld.</div>';
  }
  if (v.prijs && o === me && !kn) kn = '<div class="hint">' + (cur.id === me && V.phase === 'play' ? 'Rond eerst af wat er nu speelt; daarna kun je hier ophangen en verkopen.' : 'Ophangen en verkopen kan alleen in je eigen beurt.') + '</div>';
  $('#vakIn').innerHTML = `<div class="kop groot" style="${v.groep ? '--g:' + C.groepen[v.groep].kleur : ''}"><span class="kopico">${pl(v.ico)}</span>${esc(v.naam)}</div>
    <div class="in">${kop}${r}${kn}<button class="sec" data-sluit>Sluiten</button></div>`;
  venster($('#vakModal'), true);
}

// ---------------------------------------------------------------- bezit en alle plekken
// Overzicht van iemands plekken. Bij jezelf met de knoppen om slingers op te hangen of te verkopen.
let bezitVan = null;
function tekenBezit() {
  const p = V.players.find(q => q.id === (bezitVan || me)); if (!p) return venster($('#bezitModal'), false);
  const mij = p.id === me, cur = V.players[V.turn], mag = mij && cur.id === me && V.phase === 'play' && V.stage !== 'buy' && V.stage !== 'veiling' && !V.mini && !p.bankrupt;
  const alle = C.vakken.map((v, i) => i).filter(i => V.owner[i] === p.id);
  // hebben de kleuren in deze editie een naam, dan staan de plekken per kleur bij elkaar met die naam erboven
  const koppen = groepNamen(), zijn = koppen ? soortenPlek().flatMap(g => alle.filter(i => (C.vakken[i].groep || null) === g)) : alle;
  const rijen = zijn.map((i, n) => {
    const gr = C.vakken[i].groep || null, kop = koppen && (!n || (C.vakken[zijn[n - 1]].groep || null) !== gr) ? groepKop(gr) : '';
    const v = C.vakken[i], l = V.level[i] || 0, g = v.groep ? C.groepen[v.groep] : null, vol = v.type === 'straat' && groepVol(V, i), mag4 = v.type === 'straat' && !!g && magSlinger(V, i);
    let info = 'Huur ' + geld(huur(V, i));
    if (v.type === 'straat') info += l ? ' · ' + l + ' ' + esc(C.upgradeNaam) + (l > 1 ? 's' : '') : vol ? ' · hele kleur, dubbele huur' : mag4 && mij ? ' · klaar voor ' + esc(C.upgradeNaam) + 's' : '';
    let kn = '';
    if (mag) {
      const deel = verkoopDeel(V);
      if (mag4 && l < 4) kn += '<button data-act="upgrade" data-i="' + i + '" ' + (p.cash < slingerKost(V, i) ? 'disabled' : '') + '>+ ' + esc(C.upgradeNaam) + ' (' + geld(slingerKost(V, i)) + ')</button>';
      if (l) kn += '<button class="sec" data-act="sell" data-i="' + i + '">' + esc(hoofd(C.upgradeNaam)) + ' weg (+' + geld(slingerPrijs(v) * deel) + ')</button>';
      else if (ruilbaar(V, i, me)) kn += '<button class="sec" data-act="sell" data-i="' + i + '">Verkopen (+' + geld(v.prijs * deel) + ')</button>';
    }
    return kop + '<div class="bezitrij" style="--g:' + (g ? g.kleur : '#d5e6e4') + '"><button class="deedkop" data-vak="' + i + '" aria-label="Details van ' + esc(v.naam) + '">' + pl(v.ico) + '<span><b>' + esc(v.naam) + '</b><small>' + info + '</small></span>'
      + '<span class="slingers" aria-hidden="true">' + '<i></i>'.repeat(l) + '</span></button>' + (kn ? '<div class="knoppen">' + kn + '</div>' : '') + '</div>';
  }).join('');
  const uitleg = !mij || !zijn.length ? '' : mag ? (p.cash < 0 ? 'Je staat ' + geld(-p.cash) + ' rood. Verkoop tot je boven nul staat.' : slingerUitleg() + ' Dan gaat de huur flink omhoog.')
    : cur.id === me && V.phase === 'play' ? 'Rond eerst af wat er nu speelt; daarna kun je hier ophangen en verkopen.' : 'Ophangen en verkopen kan alleen in je eigen beurt.';
  const scroll = $('#bezitIn').scrollTop, t = mijnTroeven(p).length;
  $('#bezitIn').innerHTML = '<div class="kop">' + (mij ? 'Mijn bezit' : pion(p) + ' ' + esc(p.name)) + '</div><div class="in">'
    + '<div class="cijfers' + (t || troevenMee().length ? '' : ' twee') + '"><div><small>Geld</small><b class="' + (p.cash < 0 ? 'neg' : '') + '">' + geld(p.cash) + '</b></div><div><small>Alles bij elkaar waard</small><b>' + geld(p.bankrupt ? 0 : vermogen(V, p.id)) + '</b></div>' + (t || troevenMee().length ? '<div><small>Troeven</small><b>' + t + '</b></div>' : '') + '</div>'
    + (rijen || '<p class="uitlegvak">' + (mij ? 'Je hebt nog geen plekken. Kom je op een vrije plek, dan mag je hem kopen.' : esc(p.name) + ' heeft nog geen plekken.') + '</p>')
    + (uitleg ? '<div class="hint">' + uitleg + '</div>' : '')
    + '<button class="sec" data-dicht="bezitModal">Sluiten</button></div>';
  $('#bezitIn').scrollTop = scroll;
}
// De namen van de kleuren (in te vullen in de maker). Heeft geen enkele kleur een naam, dan zijn er geen kopjes.
const soortenPlek = () => [...Object.keys(C.groepen), null];
const groepNaam = g => (g ? String((C.groepen[g] || {}).naam || '').trim() : 'Voertuigen');
const groepNamen = () => Object.keys(C.groepen).some(g => groepNaam(g));
const groepKop = g => (groepNamen() && groepNaam(g) ? '<div class="groepkop" role="heading" aria-level="3" style="--g:' + (g ? C.groepen[g].kleur : '#d5e6e4') + '">' + esc(groepNaam(g)) + '</div>' : '');
function tekenPlekken() {
  const scroll = $('#plekkenIn').scrollTop, soorten = soortenPlek();
  $('#plekkenIn').innerHTML = '<div class="kop">Alle plekken</div><div class="in">' + soorten.map(g => {
    const l = C.vakken.map((v, i) => i).filter(i => C.vakken[i].prijs && (C.vakken[i].groep || null) === g);
    return l.length ? '<div class="groepje" style="--g:' + (g ? C.groepen[g].kleur : '#d5e6e4') + '">' + groepKop(g) + l.map(i => {
      const v = C.vakken[i], o = V.players.find(p => p.id === V.owner[i]), n = V.level[i] || 0;
      return '<button class="deedkop" data-vak="' + i + '">' + pl(v.ico) + '<span><b>' + esc(v.naam) + '</b></span><span class="slingers" aria-hidden="true">' + '<i></i>'.repeat(n) + '</span>' + (o ? '<span class="van">' + pion(o) + esc(o.name) + '</span>' : '<span class="van vrij">' + geld(koopPrijs(V, i)) + '</span>') + '</button>';
    }).join('') + '</div>' : '';
  }).join('') + '<button class="sec" data-dicht="plekkenModal">Sluiten</button></div>';
  $('#plekkenIn').scrollTop = scroll;
}
// Het menu: alles wat je maar af en toe nodig hebt.
function tekenMenu() {
  const spelend = !!V && V.phase === 'play', cur = V && V.players[V.turn];
  $('#bStop').classList.toggle('hidden', !(isHost && spelend && 'eind' in V));
  $('#bOver').classList.toggle('hidden', !(isHost && spelend && cur && cur.id !== me && !V.mini));
  if (cur) $('#bOver span').textContent = V.auction ? 'Veiling afronden' : cur.name + ' overslaan';
  $('#menuHint').textContent = [C.titel, VERSIE].join(' · ');
}

// ---------------------------------------------------------------- spelregels
function slingerUitleg() {
  const n = typeof magVersieren === 'function' ? instelling('slingerVanaf', 2) : 0;
  return n > 0 ? 'Heb je ' + n + ' of meer plekken van dezelfde kleur, dan kun je daar ' + esc(C.upgradeNaam) + 's ophangen.' : 'Heb je een hele kleur, dan kun je daar ' + esc(C.upgradeNaam) + 's ophangen.';
}
function tekenRegels() {
  const nieuw = true, rondes = V && 'ronde' in V ? V.maxRondes : nieuw ? instelling('maxRondes', 12) : 0;
  const troeven = troevenMee(), gebeurt = gebeurtenissenMee(), minis = minisMee();      // wat uit staat, komt in de uitleg niet voor
  const up = esc(C.upgradeNaam), start = C.vakken[0], pot = C.vakken.find(v => v.type === 'pot'), afwas = C.vakken.find(v => v.type === 'afwas') || {}, corvee = C.vakken.find(v => v.type === 'naarafwas'),
    bussen = aantalVoertuigen(), bonus = C.vakken.filter(v => v.type === 'bonus'), en = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1] : l.join(''));
  const stukken = [
    ['Doel', rondes > 0 ? 'Koop plekken en vang huur. We spelen ' + rondes + ' rondes. Een ronde is voorbij als iedereen aan de beurt is geweest. Daarna wint wie het meeste waard is: je geld plus wat je plekken en ' + up + 's gekost hebben.' : 'Koop plekken, vang huur en blijf als laatste over. Wie niet meer kan betalen, ligt eruit.'],
    ['Je beurt', 'Gooi de dobbelstenen (tik op de knop of schud je telefoon). Je pion loopt vanzelf. Gooi je dubbel, dan mag je nog een keer. Drie keer dubbel achter elkaar? Dan ga je naar de afwas. Tik op "Beurt klaar" als je niets meer wilt doen. Valt er niets meer te doen, dan geeft het spel de beurt na een paar tellen zelf door; tik op het scherm als je toch nog wilt nadenken.'],
    ['' + esc(start.naam), 'Elke keer dat je langs ' + esc(start.naam) + ' komt, krijg je ' + geld(C.salaris) + (troeven.length ? ' en een troef' : '') + '. Iedereen begint met ' + geld(C.startGeld) + '.' + (nieuw && instelling('steun', 200) > 0 ? ' Wie op dat moment het minst waard is, krijgt ' + geld(instelling('steun', 200)) + ' extra.' : '')],
    ['Kopen', 'Kom je op een plek die nog van niemand is, dan mag je hem kopen. Koop je niet (of heb je te weinig geld), dan wordt de plek geveild.'],
    ['Veiling', 'Iedereen mag bieden, in stappen van ' + (typeof BIEDSTAPPEN === 'undefined' ? [10, 50, 100] : BIEDSTAPPEN).slice(0, -1).join(', ') + ' of ' + (typeof BIEDSTAPPEN === 'undefined' ? 100 : BIEDSTAPPEN[BIEDSTAPPEN.length - 1]) + '. Wie niet meer wil, tikt op "Ik pas". De hoogste bieder krijgt de plek. Biedt niemand, dan blijft de plek vrij. Gebeurt er ' + veilDuur() + ' tellen niets, dan is de veiling voorbij.'],
    ['Huur', 'Kom je op een plek van iemand anders, dan betaal je huur. Dat gaat vanzelf. Heeft iemand alle plekken van één kleur, dan is de huur daar dubbel.' + (!nieuw ? '' : rondes > 0 ? (instelling('finaleHuur', 3) > 1 ? ' In de laatste ronde telt alle huur ' + instelling('finaleHuur', 3) + ' keer: dan kan er nog van alles gebeuren.' : '') : (instelling('duurderPer', 8) > 0 ? ' Het feest wordt steeds duurder: om de ' + instelling('duurderPer', 8) + ' rondes gaat de huur omhoog, naar ' + [1, 2, 3, 4].map(k => keerHuur({ phase: 'play', maxRondes: 0, ronde: 1 + k * instelling('duurderPer', 8) })).join(', ') + ' keer de gewone huur, en zo door.' : ''))],
    ['' + up.charAt(0).toUpperCase() + up.slice(1) + 's', slingerUitleg() + ' Dat doe je in je eigen beurt, hoogstens 4 per plek. De huur wordt dan ' + (C.upgradeFactor || []).join(', ') + ' keer zo hoog bij 1, 2, 3 en 4 ' + up + 's. Ophangen doe je via Bezit of door op het vak te tikken.'],
    // wat er op dit bord niet ligt, hoeft ook niet uitgelegd te worden
    ...(!bussen ? [] : [['Voertuigen', 'De grijze vakken zijn voertuigen. ' + (bussen === 1 ? 'De huur is ' + geld(C.specialHuur[0]) + '.' : 'Hoe meer voertuigen je hebt, hoe hoger de huur: ' + C.specialHuur.slice(0, bussen).map(geld).join(', ') + ' bij ' + en([1, 2, 3, 4].slice(0, bussen)) + ' voertuigen.')]]),
    ['Cadeaupot', 'Boetes en bijdragen gaan in de cadeaupot. Wie op ' + esc(pot ? pot.naam : 'het feestvak') + ' komt, wint alles wat erin zit.'],
    ...(!bonus.length ? [] : [['Geld van de bank', 'Op ' + en([...new Set(bonus.map(v => esc(v.naam) + ' krijg je ' + geld(v.bedrag)))]) + '.']]),
    ['Afwasdienst', 'Kom je op ' + esc(corvee ? corvee.naam : 'het corvee-vak') + ' of trek je een afwaskaart, dan ga je naar ' + esc(afwas.naam || 'de afwas') + ' en sla je één beurt over.' + (nieuw ? ' Je kunt de afwas afkopen voor ' + geld(instelling('afkoop', 50)) + ' in de cadeaupot.' : '') + ' Kom je daar gewoon langs, dan is er niets aan de hand.'],
    ...(!troeven.length ? [] : [['Troeven', 'Iedereen begint met één troef; je kunt er hoogstens ' + (typeof MAX_TROEF === 'number' ? MAX_TROEF : 3) + ' op zak hebben. Je krijgt er een bij als je langs ' + esc(start.naam) + ' komt, thuiskomt op je eigen plek, even bij de afwas kijkt, ' + (minis.length && instelling('miniElke', 2) > 0 ? 'een minispel wint, ' : '') + 'of door een kaart. Je mag één troef per beurt spelen: tik op het kaartje in je hand. Sommige speel je voor je worp, andere erna. Dit zijn ze: ' + troeven.map(id => TROEVEN[id]).map(t => '<b>' + esc(t.naam) + '</b>: ' + esc(t.tekst)).join(' ')]]),
    ...(!gebeurt.length ? [] : [['Gebeurtenissen', 'Vanaf ronde 2 is er ' + (gebeurt.length === 1 ? 'om de ronde' : gebeurt.length < Object.keys(GEBEURTENISSEN).length ? 'bijna elke ronde' : 'elke ronde') + ' iets bijzonders. Je ziet het bij het begin van de ronde en daarna bovenin je scherm.' + ' Dit kan er gebeuren: ' + gebeurt.map(id => GEBEURTENISSEN[id]).map(g => '<b>' + esc(g.naam) + '</b>: ' + esc(g.tekst)).join(' ')]]),
    ...(instelling('miniElke', 2) > 0 && minis.length ? [['Minispelen', (instelling('miniElke', 2) === 1 ? 'Elke ronde ' : 'Om de ' + instelling('miniElke', 2) + ' rondes ') + 'speelt iedereen tegelijk een kort minispel op zijn eigen telefoon. De beste scores krijgen geld' + (troeven.length ? ' en de winnaar ook een troef' : '') + '.']] : []),
    ['Kaarten', 'Op een kaartvak trek je een kaart. Daar staat op wat er gebeurt: geld krijgen, betalen of verplaatsen. De kaarten komen van een geschudde stapel: elke kaart komt één keer voorbij voordat er opnieuw geschud wordt.'],
    ['Ruilen', 'In je eigen beurt kun je een andere speler een ruil voorstellen: plekken en geld. De ander zegt ja of nee. Plekken in een kleur waar ' + up + 's hangen kun je niet ruilen.'],
    ['Rood staan', 'Sta je onder nul, dan moet je eerst ' + up + 's of plekken verkopen (je krijgt ' + (verkoopDeel({ gebeurtenis: null }) === .5 ? 'de helft van de prijs' : 'geld') + ' terug) of ruilen. Lukt dat niet, dan ben je failliet: ' + (nieuw ? 'je plekken gaan naar de speler aan wie je moest betalen (of komen weer vrij). ' + (rondes > 0 ? 'Je ligt er niet uit: je begint opnieuw met ' + geld(instelling('doorstart', 300)) + '.' : 'Je kijkt daarna verder mee.') : 'je plekken komen weer vrij en je kijkt verder mee.')],
    ['Spelleider', 'De spelleider nodigt de spelers uit en start het spel. Is iemand even weg, dan kan de spelleider een beurt overslaan.' + (nieuw ? ' Wie zijn verbinding kwijt is, wordt vanzelf overgeslagen.' : '') + (nieuw ? ' De spelleider kiest ook hoeveel rondes er gespeeld worden en kan het spel eerder stoppen; dan wint wie op dat moment het meeste waard is.' : '')]
  ];
  $('#regelsIn').innerHTML = '<div class="kop">Spelregels</div><div class="in regels">'
    + stukken.map(([k, t]) => '<h4>' + k + '</h4><p>' + t + '</p>').join('')
    + '<button class="sec" data-tips>Laat de tips opnieuw zien</button><button class="sec" data-dicht="regelsModal">Sluiten</button></div>';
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
  if (t === 'sell' && !(V.level[i] || 0)) { const v = C.vakken[i]; return ['Wil je ' + v.naam + ' verkopen voor ' + geld(v.prijs * verkoopDeel(V)) + '? Daarna kan iedereen de plek weer kopen.', 'Ja, verkopen']; }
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
    if (t === 'stop' || (t === 'force' && b.id === 'bOver')) venster($('#menuModal'), false);
    if (!isHost && !stuur) return melding('Er is geen verbinding met de spelleider. Vraag om een nieuwe uitnodiging.');
    if (['roll', 'buy', 'pass', 'end', 'start', 'ruilja', 'ruilnee', 'veilpas', 'bod', 'afkoop', 'stop'].includes(t) && b.isConnected) {
      // even uitzetten tot de nieuwe stand binnen is (die tekent de knoppen opnieuw)
      b.disabled = true; b.dataset.wacht = '1';
      setTimeout(() => { if (b.isConnected && b.dataset.wacht) { b.disabled = false; delete b.dataset.wacht; } }, 2500);
    }
    return doe({ t, i, n });
  }
  if (e.target.closest('[data-geluid]')) {
    geluidAan = !geluidAan; localStorage.jubGeluid = geluidAan ? 'aan' : 'uit'; tekenGeluidKnop();
    if (geluidAan) geluid('plus');
    return;
  }
  if (e.target.closest('#menuKnop')) { tekenMenu(); return venster($('#menuModal'), true); }
  // wat uit het menu komt, vervangt het menu
  if (e.target.closest('#menuModal button') || e.target.id === 'menuModal') venster($('#menuModal'), false);
  if (e.target.closest('[data-regels]')) return tekenRegels();
  if (e.target.closest('[data-tips]')) { tips = {}; try { delete opslag.jubTips; } catch (x) {} venster($('#regelsModal'), false); if (V) teken(); return toast('Tips staan weer aan', 'Je ziet ze in het paneel onderin, op het moment dat je ze nodig hebt.'); }
  if (e.target.closest('[data-log]') || e.target.closest('#log')) { tekenLog(); return venster($('#logModal'), true); }
  if (e.target.closest('[data-plekken]')) { tekenPlekken(); return venster($('#plekkenModal'), true); }
  const bz = e.target.closest('[data-bezit]');
  if (bz) { if (!V) return; bezitVan = bz.dataset.bezit || me; tekenBezit(); return venster($('#bezitModal'), true); }
  const dicht = e.target.closest('[data-dicht]');
  if (dicht) return venster($('#' + dicht.dataset.dicht), false);
  if (['regelsModal', 'logModal', 'bezitModal', 'plekkenModal', 'troefModal'].includes(e.target.id)) return venster(e.target, false);   // tik naast het venster
  if (e.target.closest('[data-sluit]') || e.target.id === 'vakModal') { openVak = null; return venster($('#vakModal'), false); }
  if (e.target.closest('#kaart')) { kaartNr++; return venster($('#kaart'), false); }
  const vak = e.target.closest('.vak,[data-vak]');
  if (vak && V) { if (vak.dataset.vak != null) { openVak = +vak.dataset.vak; tekenVak(); } else tikVak(+vak.dataset.i); }
});
$('#bBord').onclick = () => {
  if (wilPlat()) { delete localStorage.jubBord; tekenBordKeuze(); toast('Het 3D-bord komt eraan'); start3d(); }
  else { localStorage.jubBord = 'plat'; stop3d(); toast('Plat bord', 'Rustiger voor je batterij. Via het menu ga je terug naar 3D.'); }
};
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
const KAMER = /^#k=[A-Za-z0-9]{4,8}$/.test(HASH) ? HASH.slice(3).toUpperCase() : null;
let nodigLink = '', antwLink = '';
const deel = t => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
const kopieer = t => navigator.clipboard.writeText(t).then(() => melding('Gekopieerd!'), () => prompt('Kopieer deze tekst:', t));

$('#bNieuw').onclick = () => {
  const n = naamOk(); if (!n) return;
  schudden(true);
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  startHost(Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''), n);
};
$('#bKijk').onclick = () => { if (!$('#naam').value.trim()) $('#naam').value = 'Tv'; tvStand(true); meedoen(true); };
$('#bJoin').onclick = () => { if (alleenKijken) tvStand(false); meedoen(false); };
$('#bJoinStop').onclick = kamerStop;
async function meedoen(kijken) {
  alleenKijken = kijken;
  const n = naamOk(); if (!n) return;
  schudden(true);
  if (LOKAAL) return startClient($('#code').value.trim().toUpperCase(), n);
  const knop = $('#bJoin');
  if (KAMER) {
    const bezig = aan => { knop.disabled = $('#bKijk').disabled = aan; knop.textContent = aan ? 'Verbinden met de spelleider…' : 'Meedoen'; $('#bJoinStop').classList.toggle('hidden', !aan); };
    bezig(true);
    const ok = await kamerVerbind(KAMER, n);
    bezig(false);
    if (!ok && alleenKijken) { alleenKijken = false; tvStand(false); }
    return;
  }
  knop.disabled = true; knop.textContent = 'Even geduld, je code wordt gemaakt…';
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
  // met de dienst bereikbaar volstaat een code voor iedereen; de twee scans blijven als reserve
  const een = makelaarKlaar && !e.target.closest('[data-tweescans]');
  $('#nStap0').classList.toggle('hidden', !een); $('#nodigStappen').classList.toggle('hidden', een);
  if (een) { [1, 2, 3].forEach(k => $('#nStap' + k).classList.add('hidden')); stopScan(); qrIn('#qrKamer2', kamerLink()); return venster($('#nodigModal'), true); }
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
document.addEventListener('click', e => {
  if (e.target.closest('[data-kamerwa]')) deel(`Doe mee met ${C.titel}! Open deze link, vul je naam in en tik op Meedoen:\n${kamerLink()}`);
  if (e.target.closest('[data-kamerkopie]')) kopieer(kamerLink());
});

function titels() {
  zetSpelers();
  // een heel lang woord in de titel wordt kleiner geschreven in plaats van afgebroken
  document.documentElement.style.setProperty('--woord', Math.max(0.44, Math.min(1, 13 / Math.max(1, ...String(C.titel || '').split(/[\s-]+/).map(w => w.length)))));
  document.title = C.titel;
  ['#hTitel', '#lTitel', '#mTitel'].forEach(s => { $(s).textContent = C.titel; });
  $('#hSub').textContent = $('#mSub').textContent = C.ondertitel;
  $('#hSub').textContent += ' · ' + VERSIE;
  aankleding();
}
// De tafelkleur van de editie (style.css: html[data-tafel]) en het welkomstwoord met de foto van de jubilaris.
function aankleding() {
  const el = document.documentElement, f = C.feest || {}, woord = String(f.begroeting || '').trim(), foto = String(f.foto || '');
  el.dataset.tafel = (C.uiterlijk || {}).tafel || 'turkoois';
  $('meta[name=theme-color]').content = getComputedStyle(el).getPropertyValue('--tafel').trim() || '#0b767d';
  document.querySelectorAll('[data-groet]').forEach(vak => {
    vak.textContent = '';      // alles gaat er als tekst of als plaatje in, nooit als html
    if (foto) { const img = new Image(); img.alt = f.jubilaris ? 'Foto van ' + f.jubilaris : 'Foto van de jubilaris'; img.onerror = () => { img.remove(); vak.classList.add('alleen'); vak.classList.toggle('hidden', !woord); }; img.src = foto; vak.append(img); }
    if (woord) { const p = document.createElement('p'); p.textContent = woord; p.classList.toggle('lang', woord.length > 130); vak.append(p); }
    vak.classList.toggle('alleen', !foto || !woord);
    vak.classList.toggle('hidden', !foto && !woord);
  });
}
// Er ligt een ander bord: alles wat over de oude vakken onthouden was, telt niet meer.
function nieuwBord() {
  getoond.length = 0; bordGetoond = null; posGetoond = {}; openVak = null; ruilKeus = null; koopNu = null;
  if (kies) stopKiezen(true);
  $('#cellen').textContent = '';
}
// speler neemt de editie van de spelleider over
function pasToe(cfg) {
  if (!cfg || !Array.isArray(cfg.vakken) || !cfg.kaarten) return;
  const was = bordTekst();
  zetEditie(cfg);
  if (bordFout.length) melding('Het bord van de spelleider kwam niet goed over. Vraag de spelleider om het spel op beide toestellen te verversen.', true);
  if (was !== bordTekst()) nieuwBord();
  titels();
  // het 3D-bord heeft de namen en plaatjes in zijn vakken staan: bij een andere editie wordt het opnieuw gemaakt
  if (bord && bordVan !== bordTekst()) { const b = bord; bord = null; document.body.classList.remove('d3'); try { b.ruim(); } catch (e) {} $('#tafel').textContent = ''; start3d(); }
}
titels();
// het bord uit de maker klopte niet: zeg het, en speel gewoon op het standaardbord
if (bordFout.length && !KAMER && !UITN) melding('Het bord uit de maker klopt nog niet, dus het gewone bord ligt klaar. ' + bordFout[0].tekst + (bordFout.length > 1 ? ' (en nog ' + (bordFout.length - 1) + ')' : ''), true);
$('#naam').value = localStorage.jubNaam || '';
document.body.classList.toggle('gast', !!(KAMER || UITN));
const naamErin = () => document.body.classList.toggle('naam-ok', !!$('#naam').value.trim());
$('#naam').addEventListener('input', naamErin); naamErin();
$('#naam').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#naam').blur(); if (KAMER || UITN) $('#bJoin').click(); else if (!LOKAAL) $('#bNieuw').click(); } });
if (LOKAAL) { $('#kJoin').classList.remove('hidden'); $('#code').classList.remove('hidden'); $('#lblJoin').textContent = 'Testcode'; $('#code').value = (QS.get('spel') || '').toUpperCase(); }
if (KAMER) { $('#kJoin').classList.remove('hidden'); $('#kNieuw').classList.add('hidden'); }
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

// Demo-stand om schermen te bekijken zonder tweede toestel:
// ?demo=lobby|spel|koop|veiling|ruil|kaart|rood|einde|wacht|kijker|failliet|mini|troef|gespeeld|gebeurtenis
// &bord=24|32|40 legt het voorbeeldbord van die grootte neer.
// Bij mini kan &soort=quiz|kaarsjes|stop|onthoud|ballon (en &uitslag), bij troef &id=een troef, bij gebeurtenis &id=een gebeurtenis.
const DEMO = QS.get('demo');
(function demo() {
  if (!DEMO) return;
  const bn = +QS.get('bord'); if (BORD.GROOTTES.includes(bn) && bn !== N) { zetEditie(Object.assign({}, C, BORD.voorstel(bn), { kaarten: BASIS_EDITIE.kaarten })); titels(); }
  // op een ander bord dan dat van 32 liggen de plekken ergens anders: neem dan de eerste vrije plek van dezelfde soort
  const PL = {}, plekNr = (i, soort = 'straat') => {
    if (PL[i] != null) return PL[i];
    if (N === 32 && C.vakken[i] && C.vakken[i].type === soort) return (PL[i] = i);
    const al = Object.values(PL), start = Math.round(i / 32 * N), rij = C.vakken.map((v, j) => (start + j) % N), goed = rij.find(j => C.vakken[j].type === soort && !al.includes(j));
    return (PL[i] = goed != null ? goed : rij.find(j => C.vakken[j].prijs && !al.includes(j)));
  };
  [1, 3, 4, 6, 7, 10, 12, 22, 27, 29, 31, 9].forEach(i => plekNr(i)); [13, 21, 28].forEach(i => plekNr(i, 'special'));
  isHost = true; code = 'DEMO1'; S = nieuweStand(me); S.code = code;
  ['Anna', 'Bob', 'Chris', 'Dana', 'Emma', 'Freek'].slice(0, Math.max(2, Math.min(6, +QS.get('n') || 4))).forEach((n, i) => S.players.push({ id: i ? 'd' + i : me, name: n, k: i, pos: Math.round([5, 12, 20, 27, 2, 16][i] / 32 * N), cash: [1240, 860, 310, 1975, 640, 1105][i], skip: i === 3 ? 1 : 0, bankrupt: false, on: i !== 2, troef: [['taxi'], ['stuur', 'graai'], ['nogeen'], [], ['feest'], ['corvee']][i] }));
  if (DEMO === 'lobby') return sync();
  S.phase = 'play'; S.pot = 150; S.dice = [3, 5]; S.rollSeq = 6; S.miniSeq = 1;
  [1, 3, 4].map(i => plekNr(i)).forEach((v, n) => { S.owner[v] = me; S.level[v] = [2, 1, 4][n]; });
  [6, 7, 13, 21].map(i => plekNr(i)).forEach(v => { S.owner[v] = 'd1'; }); if (S.players[2]) [10, 12, 22].map(i => plekNr(i)).forEach(v => { S.owner[v] = 'd2'; }); if (S.players[3]) [27, 29, 31, 28].map(i => plekNr(i)).forEach(v => { S.owner[v] = 'd3'; });
  S.log = ['Het spel begint! Anna mag gooien', 'Anna gooit 2 + 3', 'Anna koopt De Bakfiets voor €150', 'Bob gooit 6 + 6 (dubbel!)', 'Bob betaalt €16 huur aan Chris (Het Magazijn)', 'Dana moet naar de afwasdienst en slaat een beurt over'];
  S.stage = DEMO === 'koop' ? 'buy' : DEMO === 'rood' ? 'done' : 'roll';
  const straks = (f, ms) => setTimeout(() => { f(); sync(); }, ms || (window.Bord3D ? 2500 : 900));
  if (DEMO === 'koop') S.players[0].pos = plekNr(9);
  if (DEMO === 'rood') S.players[0].cash = -120;
  if (DEMO === 'veiling') { S.auction = { i: plekNr(9), bid: 60, leader: 'd1', uit: ['d3'] }; S.stage = 'veiling'; }
  if (DEMO === 'ruil') { S.turn = 1; S.trade = { from: 'd1', to: me, give: [plekNr(6)], get: [plekNr(10)], mg: 50, mv: 0 }; S.owner[plekNr(10)] = me; }
  if (DEMO === 'einde') { S.players[0].cash = 4000; S.phase = 'end'; S.winner = 'Anna'; }
  if (DEMO === 'wacht') { S.turn = 1; S.stage = 'buy'; S.players[1].pos = plekNr(9); }
  if (DEMO === 'kijker') { S.players[0].id = 'd0'; [1, 3, 4].map(i => plekNr(i)).forEach(v => { S.owner[v] = 'd0'; }); }
  if (DEMO === 'failliet') { S.players[0].bankrupt = true; S.players[0].cash = 0; [1, 3, 4].map(i => plekNr(i)).forEach(v => { delete S.owner[v]; delete S.level[v]; }); S.turn = 1; }
  if (DEMO === 'mini') {
    const soort = QS.get('soort') || 'kaarsjes', q = (C.quiz || [])[0] || { vraag: 'Hoeveel jaar is een lustrum?', opties: ['Vijf', 'Tien'], goed: 0 };
    S.ronde = 2; S.stage = 'mini';
    S.mini = { seq: 1, soort, seed: 12345, duur: { quiz: 20, kaarsjes: 12, stop: 15, onthoud: 25, ballon: 15 }[soort] || 15, data: soort === 'quiz' ? q : {}, klaar: { d1: 70 }, uitslag: null };
    if (QS.has('uitslag')) { S.players.forEach((p, n) => { S.mini.klaar[p.id] = [90, 70, 40, 15, 60, 5][n]; }); S.mini.uitslag = S.players.map((p, n) => ({ pid: p.id, score: S.mini.klaar[p.id], prijs: [150, 100, 0, 0, 0, 0][n], ...(n ? {} : { troef: 'feest' }) })).sort((a, b) => b.score - a.score); }
  }
  if (DEMO === 'troef') { S.players[0].troef = [...new Set([QS.get('id') || 'stuur', 'slinger', 'corvee'])]; }
  sync();
  if (DEMO === 'kaart') straks(() => { S.card = { seq: ++S.cardSeq, stapel: 'herinnering', i: 0, wie: 'Anna' }; });
  if (DEMO === 'troef') { troefKeus = 0; tekenTroef(); venster($('#troefModal'), true); }
  if (DEMO === 'gespeeld') straks(() => handel(me, { t: 'troef', id: S.players[0].troef[0] = QS.get('id') || 'corvee', doel: QS.get('id') ? troefDoelen(S, me, QS.get('id'))[0] : 'd1' }));
  if (DEMO === 'gebeurtenis') straks(() => { S.ronde = 3; S.gebeurtenis = { id: QS.get('id') || 'rommelmarkt', ronde: 3 }; });
})();

// terugkomen na verversen
(function hervat() {
  if (DEMO) return;
  const rol = sessionStorage.jubRol, c = sessionStorage.jubCode, n = sessionStorage.jubNaam;
  if (!rol || !c || UITN || HASH.startsWith('#a=')) return;
  if (rol === 'host') {
    let oud = null;
    try { oud = JSON.parse(localStorage.getItem('jub-stand-' + c)); } catch (e) {}
    // het bord is intussen in de maker veranderd: op die plek valt niet verder te spelen. De tafel blijft staan, het spel begint opnieuw
    if (oud && pastOpBord(oud)) startHost(c, n, oud);
    else if (oud) { startHost(c, n); melding('Het bord is veranderd, dus het bewaarde spel kan niet verder. Jullie beginnen opnieuw; de anderen komen vanzelf weer aan tafel.', true); }
  } else if (LOKAAL) startClient(c, n);
  else if (rol === 'client' && (!KAMER || KAMER === c)) { alleenKijken = !!sessionStorage.jubKijk; kamerVerbind(c, n, true); }
  schudden(false);
})();

// offline beschikbaar maken (werkt alleen op https of localhost)
if ('serviceWorker' in navigator && !LOKAAL) navigator.serviceWorker.register('sw.js').catch(() => {});
start3d();      // bord3d.js kan al geladen zijn; anders volgt 'bord3d-klaar'
