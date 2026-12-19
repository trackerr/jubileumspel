'use strict';
// Jubileumspel - de host houdt de spelstand bij, de andere spelers sturen acties en krijgen de stand terug.
const VERSIE = 'v10';
// Een editie (titel, vakken, kaarten) komt uit de maker of van de spelleider. Tekst wordt ontdaan van
// html-tekens en kleuren worden gecontroleerd, zodat een editie nooit code kan bevatten.
function schoon(c) {
  const w = x => typeof x === 'string' ? x.replace(/[<>]/g, '')
    : Array.isArray(x) ? x.map(w)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k.replace(/[^\w]/g, ''), w(v)])) : x;
  const r = w(c);
  Object.values(r.groepen || {}).forEach(g => { if (!/^#[0-9a-fA-F]{3,8}$/.test(g.kleur)) g.kleur = '#888888'; g.upgrade = +g.upgrade || 50; });
  (r.vakken || []).forEach(v => { if ('prijs' in v) v.prijs = Math.max(0, +v.prijs || 0); if ('huur' in v) v.huur = Math.max(0, +v.huur || 0); if ('bedrag' in v) v.bedrag = Math.max(0, +v.bedrag || 0); });
  return r;
}
(function laadEditie() {
  const basis = window.SPEL;
  try {
    const e = JSON.parse(localStorage.jubEditie || 'null');
    if (e && Array.isArray(e.vakken) && e.vakken.length === basis.vakken.length) Object.assign(basis, e);
  } catch (e) {}
  window.SPEL = schoon(basis);
})();
const C = window.SPEL;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const geld = n => (n < 0 ? '-' : '') + C.munt + Math.abs(n);
const rnd = () => 1 + Math.floor(Math.random() * 6);
const PREFIX = 'jubileumspel-v1-';
const QS = new URLSearchParams(location.search);
const LOKAAL = QS.has('lokaal');           // testmodus: tabbladen in dezelfde browser, zonder internet
const KLEUREN = ['#e63946', '#2a9d8f', '#f4a261', '#4895ef', '#b5179e', '#8ac926'];
const PIONNEN = ['🎈', '🎂', '🥂', '🎁', '🎉', '🌟'];
const VLAK = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const N = C.vakken.length;

const opslag = LOKAAL ? sessionStorage : localStorage;   // vast id per apparaat, zodat je na opnieuw verbinden je plek terugkrijgt
const me = opslag.jubId || (opslag.jubId = Math.random().toString(36).slice(2, 10));
let S = null;          // spelstand (alleen bij de host)
let V = null;          // wat dit apparaat laat zien
let isHost = false, code = '', stuur = null, zendAllen = () => {};
let gezien = { rol: 0, kaart: 0 }, openVak = null, bezigMetRol = false;

// ---------------------------------------------------------------- spelregels (host)
function nieuweStand() {
  return { phase: 'lobby', host: me, players: [], owner: {}, level: {}, turn: 0, stage: 'roll', again: false,
    doubles: 0, dice: [1, 1], pot: 0, trade: null, log: [], card: null, rollSeq: 0, cardSeq: 0, winner: null };
}
const log = t => { S.log.push(t); if (S.log.length > 30) S.log.shift(); };
const actief = () => S.players.filter(p => !p.bankrupt);
const speler = id => S.players.find(p => p.id === id);

function groepVol(st, i) {
  const g = C.vakken[i].groep, o = st.owner[i];
  return o != null && C.vakken.every((v, j) => v.groep !== g || st.owner[j] === o);
}
// een plek mag alleen geruild worden als er in die kleur geen slingers hangen
function ruilbaar(st, i, pid) {
  const v = C.vakken[i];
  return !!v && st.owner[i] === pid && !(v.groep && C.vakken.some((w, j) => w.groep === v.groep && (st.level[j] || 0) > 0));
}
function ruilGeldig(t) {
  const a = speler(t.from), b = speler(t.to);
  return a && b && !a.bankrupt && !b.bankrupt && t.give.every(i => ruilbaar(S, i, a.id)) && t.get.every(i => ruilbaar(S, i, b.id))
    && t.mg <= Math.max(a.cash, 0) && t.mv <= Math.max(b.cash, 0);
}
const ruilTekst = (lijst, bedrag) => [...lijst.map(i => C.vakken[i].naam), ...(bedrag ? [geld(bedrag)] : [])].join(', ') || 'niets';
function huur(st, i) {
  const v = C.vakken[i], o = st.owner[i];
  if (v.type === 'special') {
    const n = C.vakken.filter((w, j) => w.type === 'special' && st.owner[j] === o).length;
    return C.specialHuur[n - 1];
  }
  const l = st.level[i] || 0;
  if (l > 0) return v.huur * C.upgradeFactor[l - 1];
  return groepVol(st, i) ? v.huur * 2 : v.huur;
}

function naarAfwas(p) {
  p.pos = C.afwasVak; p.skip = 1; S.again = false; S.doubles = 0;
  log(`${p.name} moet naar de afwasdienst en slaat een beurt over`);
}
function salaris(p) { p.cash += C.salaris; log(`${p.name} komt langs Start: +${geld(C.salaris)}`); }
function stap(p, n, diep) {
  const np = ((p.pos + n) % N + N) % N;
  if (n > 0 && np < p.pos) salaris(p);
  p.pos = np; land(p, diep);
}
function ganaar(p, i, diep) {
  if (i < p.pos) salaris(p);
  p.pos = i; land(p, diep);
}
function land(p, diep = 0) {
  const i = p.pos, v = C.vakken[i];
  if (v.type === 'straat' || v.type === 'special') {
    const o = S.owner[i];
    if (o == null) {
      if (p.cash >= v.prijs) S.stage = 'buy';
      else log(`${p.name} staat op ${v.naam} maar heeft te weinig geld`);
    } else if (o !== p.id) {
      const r = huur(S, i), e = speler(o);
      p.cash -= r; e.cash += r;
      log(`${p.name} betaalt ${geld(r)} huur aan ${e.name} (${v.naam})`);
    } else log(`${p.name} is thuis op ${v.naam}`);
  } else if (v.type === 'kaart') trek(p, v.stapel, diep);
  else if (v.type === 'belasting') {
    p.cash -= v.bedrag; S.pot += v.bedrag;
    log(`${p.name} stort ${geld(v.bedrag)} in de cadeaupot`);
  } else if (v.type === 'pot') {
    if (S.pot > 0) { log(`${p.name} wint de cadeaupot: +${geld(S.pot)}!`); p.cash += S.pot; S.pot = 0; }
    else log(`${p.name} viert feest in ${v.naam}`);
  } else if (v.type === 'naarafwas') naarAfwas(p);
  else if (v.type === 'afwas') log(`${p.name} kijkt even bij de afwas`);
}
function trek(p, stapel, diep) {
  const set = C.kaarten[stapel], i = Math.floor(Math.random() * set.length), k = set[i];
  S.card = { seq: ++S.cardSeq, stapel, i, wie: p.name };
  log(`${p.name} trekt een kaart: ${k.tekst}`);
  if (k.geld) { p.cash += k.geld; if (k.geld < 0) S.pot -= k.geld; }
  if (k.iedereen) actief().forEach(q => { if (q !== p) { q.cash -= k.iedereen; p.cash += k.iedereen; } });
  if (k.afwas) naarAfwas(p);
  else if (k.naar != null) ganaar(p, k.naar, diep + 1);
  else if (k.stappen && diep < 3) stap(p, k.stappen, diep + 1);
}
function rondAf(p) { S.stage = S.again && !p.bankrupt ? 'roll' : 'done'; }
function volgende() {
  S.doubles = 0; S.again = false; S.trade = null;
  for (let n = 0; n < 50; n++) {
    S.turn = (S.turn + 1) % S.players.length;
    const q = S.players[S.turn];
    if (q.bankrupt) continue;
    if (q.skip > 0) { q.skip--; log(`${q.name} staat nog af te wassen en slaat over`); continue; }
    break;
  }
  S.stage = 'roll';
}

function handel(pid, a) {
  if (!a || !S) return;
  const p = speler(pid), cur = S.players[S.turn];
  const mijn = p && S.phase === 'play' && cur && cur.id === pid && !p.bankrupt;
  switch (a.t) {
    case 'join': {
      const naam = String(a.name || '').trim().slice(0, 16) || 'Speler';
      if (p) { p.on = true; if (S.phase === 'lobby') p.name = naam; }
      else if (S.phase === 'lobby' && S.players.length < 6) {
        const k = [0, 1, 2, 3, 4, 5].find(n => !S.players.some(q => q.k === n));
        S.players.push({ id: pid, name: naam, k, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false, on: true });
      }
      break;
    }
    case 'weg': if (p) p.on = false; break;
    case 'start':
      if (pid !== S.host || S.phase !== 'lobby' || S.players.length < 2) return;
      S.phase = 'play'; S.turn = 0; S.stage = 'roll';
      log(`Het spel begint! ${S.players[0].name} mag gooien`);
      break;
    case 'roll': {
      if (!mijn || S.stage !== 'roll' || S.trade) return;
      const d1 = rnd(), d2 = rnd(), dubbel = d1 === d2;
      S.dice = [d1, d2]; S.rollSeq++;
      S.doubles = dubbel ? S.doubles + 1 : 0;
      log(`${p.name} gooit ${d1} + ${d2}${dubbel ? ' (dubbel!)' : ''}`);
      S.stage = 'x';
      if (S.doubles === 3) { log('Drie keer dubbel...'); naarAfwas(p); }
      else { S.again = dubbel; stap(p, d1 + d2, 0); }
      if (S.stage !== 'buy') rondAf(p);
      break;
    }
    case 'buy': {
      if (!mijn || S.stage !== 'buy') return;
      const v = C.vakken[p.pos];
      if (S.owner[p.pos] == null && p.cash >= v.prijs) {
        p.cash -= v.prijs; S.owner[p.pos] = p.id;
        log(`${p.name} koopt ${v.naam} voor ${geld(v.prijs)}`);
      }
      rondAf(p);
      break;
    }
    case 'pass': if (!mijn || S.stage !== 'buy') return; rondAf(p); break;
    case 'upgrade': {
      const i = a.i, v = C.vakken[i];
      if (!mijn || S.stage === 'buy' || !v || v.type !== 'straat' || S.owner[i] !== pid || !groepVol(S, i)) return;
      const kost = C.groepen[v.groep].upgrade, l = S.level[i] || 0;
      if (l >= 4 || p.cash < kost) return;
      p.cash -= kost; S.level[i] = l + 1;
      log(`${p.name} hangt een ${C.upgradeNaam} op bij ${v.naam}`);
      break;
    }
    case 'sell': {
      const i = a.i, v = C.vakken[i];
      if (!mijn || S.stage === 'buy' || !v || S.owner[i] !== pid) return;
      const l = S.level[i] || 0;
      if (l > 0) { S.level[i] = l - 1; p.cash += C.groepen[v.groep].upgrade / 2; log(`${p.name} haalt een ${C.upgradeNaam} weg bij ${v.naam}`); }
      else {
        if (v.groep && C.vakken.some((w, j) => w.groep === v.groep && (S.level[j] || 0) > 0)) return;
        delete S.owner[i]; p.cash += v.prijs / 2;
        log(`${p.name} verkoopt ${v.naam} terug voor ${geld(v.prijs / 2)}`);
      }
      break;
    }
    case 'end': if (!mijn || S.stage !== 'done' || p.cash < 0 || S.trade) return; volgende(); break;
    case 'ruil': {
      if (!mijn || S.stage === 'buy' || S.trade) return;
      const lijst = x => [...new Set(Array.isArray(x) ? x : [])].filter(Number.isInteger);
      const bedrag = x => Math.max(0, Math.floor(Number(x) || 0));
      const t = { from: pid, to: a.to, give: lijst(a.give), get: lijst(a.get), mg: bedrag(a.mg), mv: bedrag(a.mv) };
      if (t.to === pid || !ruilGeldig(t) || !(t.give.length + t.get.length + t.mg + t.mv)) return;
      S.trade = t;
      log(`${p.name} stelt ${speler(t.to).name} een ruil voor`);
      break;
    }
    case 'ruilja': {
      const t = S.trade;
      if (!t || t.to !== pid) return;
      if (!ruilGeldig(t)) { S.trade = null; log('De ruil kan niet meer doorgaan'); break; }
      const van = speler(t.from);
      t.give.forEach(i => { S.owner[i] = p.id; });
      t.get.forEach(i => { S.owner[i] = van.id; });
      van.cash += t.mv - t.mg; p.cash += t.mg - t.mv;
      log(`Ruil! ${van.name} geeft ${ruilTekst(t.give, t.mg)} en krijgt ${ruilTekst(t.get, t.mv)} van ${p.name}`);
      S.trade = null;
      break;
    }
    case 'ruilnee': {
      const t = S.trade;
      if (!t || (pid !== t.to && pid !== t.from)) return;
      log(pid === t.to ? `${p.name} wijst de ruil af` : `${p.name} trekt het ruilvoorstel in`);
      S.trade = null;
      break;
    }
    case 'bankrupt': {
      if (!mijn) return;
      Object.keys(S.owner).forEach(i => { if (S.owner[i] === pid) { delete S.owner[i]; delete S.level[i]; } });
      p.bankrupt = true; p.cash = 0; S.trade = null;
      log(`${p.name} is failliet en ligt uit het spel`);
      const over = actief();
      if (over.length === 1) { S.phase = 'end'; S.winner = over[0].name; log(`${over[0].name} wint het spel!`); }
      else volgende();
      break;
    }
    case 'force':
      if (pid !== S.host || S.phase !== 'play') return;
      log(`De beurt van ${cur.name} wordt overgeslagen`); volgende();
      break;
    case 'opnieuw':
      if (pid !== S.host || S.phase !== 'end') return;
      { const pl = S.players; S = nieuweStand();
        S.players = pl.map(q => ({ ...q, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false })); }
      break;
    default: return;
  }
  sync();
}
function sync() {
  try { localStorage.setItem('jub-stand-' + code, JSON.stringify(S)); } catch (e) {}
  const st = JSON.parse(JSON.stringify(S));
  zendAllen(st);
  ontvang(st);
}

// ---------------------------------------------------------------- verbinding
function melding(t, blijf) {
  const el = $('#status');
  if (!t) return el.classList.add('hidden');
  el.textContent = t; el.classList.remove('hidden');
  clearTimeout(melding.t);
  if (!blijf) melding.t = setTimeout(() => el.classList.add('hidden'), 5000);
}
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
const alleVerbindingen = [];
function bewaak(pc, isOpen) {
  alleVerbindingen.push(pc);
  const t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000), verloop = [];
  let gemeld = false, klaar = false;
  const toon = () => {
    if (klaar) return;
    const el = $('#diag');
    if (isOpen()) { klaar = true; el.classList.add('hidden'); return; }
    const dtls = pc.sctp && pc.sctp.transport ? pc.sctp.transport.state : '-';
    el.textContent = `${VERSIE} ${verloop.join(' ')} | nu: ice ${pc.iceConnectionState}, dtls ${dtls}, ${sec()}s`;
    el.classList.remove('hidden');
  };
  pc.addEventListener('iceconnectionstatechange', () => {
    verloop.push(pc.iceConnectionState + '@' + sec());
    if (pc.iceConnectionState === 'failed' && !gemeld && !isOpen()) {
      gemeld = true;
      const l = pc.localDescription, r = pc.remoteDescription;
      melding(`Verbinden lukt niet. Maak een foto van dit scherm. [dit toestel: ${l ? adressen(l.sdp) : '-'} | ander: ${r ? adressen(r.sdp) : '-'}]`, true);
    }
    toon();
  });
  pc.addEventListener('connectionstatechange', toon);
  setInterval(toon, 1000);
  pc.bewaakStart = () => {};
}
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
  isHost = true; code = c; S = oud || nieuweStand(); S.host = me; S.code = c;
  if (oud) S.players.forEach(p => { p.on = p.id === me; });
  onthoud('host', naam);
  if (LOKAAL) {
    const ch = new BroadcastChannel(PREFIX + code);
    ch.onmessage = e => { if (e.data.naar !== 'host') return; if (e.data.a && e.data.a.t === 'join') ch.postMessage({ naar: 'allen', cfg: C }); handel(e.data.pid, e.data.a); };
    zendAllen = st => ch.postMessage({ naar: 'allen', state: st });
  } else {
    zendAllen = st => { const t = JSON.stringify({ state: st }); conns.forEach(k => { if (k.dc.readyState === 'open') k.dc.send(t); }); };
    window.addEventListener('storage', e => { if (e.key === 'jubAntwoord') haalAntwoord(); });
    document.addEventListener('visibilitychange', haalAntwoord);
    if (oud && oud.players.length > 1) melding('Spel hersteld. Nodig de andere spelers opnieuw uit om ze terug te verbinden.', true);
  }
  handel(me, { t: 'join', name: naam });
}
// Nieuwe Android- en Chrome-versies laten een site pas met toestellen op het lokale netwerk praten
// na toestemming. Zonder die toestemming komt de verbinding stil niet tot stand, dus we vragen er zelf om.
async function lokaalNetwerk() {
  if (LOKAAL || !navigator.permissions) return true;
  let st = null;
  for (const n of ['local-network', 'local-network-access']) { try { st = await navigator.permissions.query({ name: n }); break; } catch (e) {} }
  if (!st || st.state === 'granted') return true;
  const uitleg = 'Chrome mag nog niet met toestellen op je wifi praten. Tik links van het webadres op het instellingen-icoon, kies Machtigingen en sta "Lokaal netwerk" toe. Sta daarna ook de Android-vraag toe.';
  if (st.state === 'denied') { melding(uitleg, true); return false; }
  melding('Tik op "Toestaan" als je browser vraagt om toegang tot het lokale netwerk. Dat is nodig om de andere spelers te bereiken.', true);
  const ac = new AbortController();
  const gewijzigd = new Promise(r => { st.onchange = r; });
  // een verzoek naar een lokaal adres laat de browser de toestemmingsvraag tonen
  const poging = fetch('http://192.168.0.1:9/', { mode: 'no-cors', targetAddressSpace: 'local', signal: ac.signal }).catch(() => {});
  await Promise.race([gewijzigd, poging.then(() => new Promise(r => setTimeout(r, 1500))), new Promise(r => setTimeout(r, 60000))]);
  ac.abort();
  if (st.state === 'granted') { melding(''); return true; }
  melding(uitleg, true);
  return false;
}
// Met cameratoestemming geeft de browser het echte wifi-adres vrij in plaats van een schuilnaam
// die veel routers niet doorgeven. De spelleider heeft de camera toch nodig om het antwoord te scannen.
async function metCamera(werk) {
  let str = null, voorbij = false;
  const vraag = navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ video: true }).then(x => { if (voorbij) x.getTracks().forEach(t => t.stop()); else str = x; }).catch(() => {}) : Promise.resolve();
  await Promise.race([vraag, new Promise(r => setTimeout(r, 10000))]);   // niet eindeloos wachten als er geen antwoord komt
  try { return await werk(); } finally { voorbij = true; if (str) str.getTracks().forEach(t => t.stop()); }
}
async function nodigUit() {
  const id = Math.random().toString(36).slice(2, 6);
  const pc = new RTCPeerConnection(ICE), dc = pc.createDataChannel('spel'), k = { pc, dc, pid: null };
  dc.onopen = () => { conns.push(k); delete wachtend[id]; stopScan(); melding(''); $('#nodigModal').classList.add('hidden'); melding('Speler verbonden!'); };
  dc.onmessage = e => {
    const m = JSON.parse(e.data); k.pid = m.pid;
    if (m.a && m.a.t === 'join') dc.send(JSON.stringify({ cfg: C }));   // de editie van de spelleider geldt voor iedereen
    handel(m.pid, m.a);
  };
  dc.onclose = () => { const n = conns.indexOf(k); if (n >= 0) conns.splice(n, 1); if (k.pid) handel(k.pid, { t: 'weg' }); };
  bewaak(pc, () => dc.readyState === 'open');
  await pc.setLocalDescription(await pc.createOffer());
  await iceKlaar(pc);
  wachtend[id] = pc;
  return BASIS + '#u=' + await pak({ i: id, s: pc.localDescription.sdp });
}
async function neemAntwoord(tekst) {
  try {
    const m = tekst.match(/#a=([\w-]+)/), o = await uitpak(m ? m[1] : tekst), pc = wachtend[o.i];
    if (!pc) return melding('Dit antwoord hoort niet bij een open uitnodiging. Maak een nieuwe uitnodiging.');
    if (pc.beantwoord) return;
    pc.beantwoord = true;
    await pc.setRemoteDescription({ type: 'answer', sdp: o.s });
    melding('Verbinden...', true); pc.bewaakStart();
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
  bewaak(pc, () => kanaal && kanaal.readyState === 'open');
  pc.ondatachannel = e => {
    const dc = kanaal = e.channel;
    stuur = a => { if (dc.readyState === 'open') dc.send(JSON.stringify({ pid: me, a })); };
    const open = () => stuur({ t: 'join', name: naam });
    dc.onopen = open; if (dc.readyState === 'open') open();
    dc.onmessage = ev => { const m = JSON.parse(ev.data); if (m.cfg) pasToe(m.cfg); if (m.state) ontvang(m.state); };
    dc.onclose = () => melding('Verbinding verbroken. Vraag de spelleider om een nieuwe uitnodiging.', true);
  };
  await pc.setRemoteDescription({ type: 'offer', sdp: o.s });
  // De speler wacht passief: de spelleider begint de beveiligde verbinding pas als hij het antwoord heeft.
  // Anders probeert de speler het al tijdens het scannen en geeft hij op voordat de spelleider klaar is.
  const antw = await pc.createAnswer();
  await pc.setLocalDescription({ type: 'answer', sdp: antw.sdp.replace(/a=setup:active/g, 'a=setup:passive') });
  await iceKlaar(pc);
  return BASIS + '#a=' + await pak({ i: o.i, s: pc.localDescription.sdp });
}
function startClient(c, naam) {   // alleen voor de testmodus (?lokaal)
  isHost = false; code = c; onthoud('client', naam);
  const ch = new BroadcastChannel(PREFIX + code);
  ch.onmessage = e => { if (e.data.naar !== 'allen') return; if (e.data.cfg) pasToe(e.data.cfg); if (e.data.state) ontvang(e.data.state); };
  stuur = a => ch.postMessage({ naar: 'host', pid: me, a });
  stuur({ t: 'join', name: naam });
}
const doe = a => (isHost ? handel(me, a) : stuur && stuur(a));

// ---------------------------------------------------------------- weergave
function toon(id) { ['home', 'lobby', 'game'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id)); }

function ontvang(st) {
  const eerste = !V;
  V = st; if (st.code) code = st.code;
  if (eerste) { gezien = { rol: st.rollSeq, kaart: st.cardSeq }; melding(''); }
  if (st.phase === 'play' && st.rollSeq > gezien.rol) {
    gezien.rol = st.rollSeq; bezigMetRol = true;
    rolAnimatie(st.dice).then(() => { bezigMetRol = false; teken(); toonKaart(); });
  } else if (!bezigMetRol) { teken(); toonKaart(); }
}

function rolAnimatie(d) {
  return new Promise(klaar => {
    const box = $('#dobbel'), el = box.children;
    box.classList.add('rol');
    if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120]);
    let n = 0;
    const t = setInterval(() => {
      el[0].textContent = VLAK[rnd() - 1]; el[1].textContent = VLAK[rnd() - 1];
      if (++n >= 10) {
        clearInterval(t); box.classList.remove('rol');
        el[0].textContent = VLAK[d[0] - 1]; el[1].textContent = VLAK[d[1] - 1];
        setTimeout(klaar, 450);
      }
    }, 90);
  });
}

function toonKaart() {
  if (!V.card || V.card.seq <= gezien.kaart) return;
  gezien.kaart = V.card.seq;
  const k = C.kaarten[V.card.stapel][V.card.i], el = $('#kaart');
  const beeld = k.video ? `<video src="${esc(k.video)}" autoplay muted loop playsinline></video>`
    : k.foto ? `<img src="${esc(k.foto)}" alt="" style="max-width:100%;max-height:50%;border-radius:12px">`
    : `<div class="kanim a-${esc(k.anim || 'stuiter')}">${k.ico || '🎉'}</div>`;
  el.innerHTML = `<div class="kaartin ${esc(V.card.stapel)}"><div class="kstapel">${esc(V.card.stapel)} voor ${esc(V.card.wie)}</div>
    ${beeld}<p>${esc(k.tekst)}</p><small>${k.van ? 'Ingestuurd door ' + esc(k.van) + ' · ' : ''}tik om te sluiten</small></div>`;
  el.classList.remove('hidden');
  clearTimeout(toonKaart.t);
  toonKaart.t = setTimeout(() => el.classList.add('hidden'), 8000);
}

function plek(i) {
  const z = N / 4;
  if (i <= z) return [z + 1, z + 1 - i];
  if (i <= 2 * z) return [z + 1 - (i - z), 1];
  if (i <= 3 * z) return [1, 1 + (i - 2 * z)];
  return [1 + (i - 3 * z), z + 1];
}
const kleurVan = id => { const p = V.players.find(q => q.id === id); return p ? KLEUREN[p.k] : '#888'; };

function teken() {
  if (!V) return;
  const ik = V.players.find(p => p.id === me);
  if (V.phase === 'lobby') { toon('lobby'); document.querySelectorAll('.nodig').forEach(b => b.classList.toggle('hidden', !isHost || LOKAAL)); return tekenLobby(ik); }
  toon('game');
  document.querySelectorAll('.nodig').forEach(b => b.classList.toggle('hidden', !isHost || LOKAAL));
  const cur = V.players[V.turn];
  // bord
  $('#cellen').innerHTML = C.vakken.map((v, i) => {
    const [r, c] = plek(i), o = V.owner[i], l = V.level[i] || 0;
    const toks = V.players.filter(p => p.pos === i && !p.bankrupt)
      .map(p => `<span class="tok" style="background:${KLEUREN[p.k]}">${PIONNEN[p.k]}</span>`).join('');
    return `<div class="vak t-${v.type}${i % (N / 4) === 0 ? ' hoek' : ''}${o != null ? ' bezit' : ''}${cur && cur.pos === i && V.phase === 'play' ? ' hier' : ''}"
      data-i="${i}" style="grid-row:${r};grid-column:${c};${v.groep ? '--g:' + C.groepen[v.groep].kleur + ';' : ''}${o != null ? '--o:' + kleurVan(o) : ''}">
      ${v.groep ? '<div class="strip"></div>' : ''}${l ? `<div class="lvl">${'●'.repeat(l)}</div>` : ''}
      <div class="ico">${v.ico}</div><div class="nm">${esc(v.naam)}</div>${v.prijs ? `<div class="pr">${geld(v.prijs)}</div>` : ''}
      <div class="toks">${toks}</div></div>`;
  }).join('');
  if (!bezigMetRol) { $('#dobbel').children[0].textContent = VLAK[V.dice[0] - 1]; $('#dobbel').children[1].textContent = VLAK[V.dice[1] - 1]; }
  $('#pot').textContent = V.pot ? `Cadeaupot: ${geld(V.pot)}` : '';
  $('#log').innerHTML = V.log.slice(-6).reverse().map(t => `<div>${esc(t)}</div>`).join('');
  // spelers
  $('#spelers').innerHTML = V.players.map((p, n) => {
    const bezit = Object.values(V.owner).filter(o => o === p.id).length;
    const extra = p.bankrupt ? 'failliet' : !p.on ? 'offline' : p.skip ? 'afwasdienst' : `${bezit} ${bezit === 1 ? 'plek' : 'plekken'}`;
    return `<div class="sp${n === V.turn && V.phase === 'play' ? ' aan' : ''}${p.bankrupt || !p.on ? ' weg' : ''}">
      <div class="tk" style="background:${KLEUREN[p.k]}">${PIONNEN[p.k]}</div>
      <div class="n">${esc(p.name)}${p.id === me ? ' (jij)' : ''}<small>${extra}</small></div>
      <div class="c${p.cash < 0 ? ' neg' : ''}">${geld(p.cash)}</div></div>`;
  }).join('');
  // actiebalk
  let h = '';
  if (V.phase === 'end') {
    h = `<div class="beurt">🏆 <b>${esc(V.winner)}</b> wint het spel!</div>` + (isHost ? '<button data-act="opnieuw">Nog een keer</button>' : '');
  } else if (!ik) h = `<div class="beurt">Je kijkt mee. ${esc(cur.name)} is aan de beurt.</div>`;
  else if (cur.id !== me) {
    h = `<div class="beurt"><b>${esc(cur.name)}</b> is aan de beurt${cur.on ? '' : ' (offline)'}</div>`;
    if (isHost) h += '<button class="sec" data-act="force">Beurt overslaan</button>';
  } else if (V.trade) {
    h = `<div class="beurt">Wachten op antwoord van <b>${esc((V.players.find(p => p.id === V.trade.to) || {}).name || '?')}</b> op je ruilvoorstel</div><button class="sec" data-act="ruilnee">Voorstel intrekken</button>`;
  } else if (V.stage === 'roll') {
    h = `<div class="beurt"><b>Jij bent aan de beurt!</b></div><button data-act="roll">🎲 Gooi (of schud je telefoon)</button>${RUILKNOP}`;
  } else if (V.stage === 'buy') {
    const v = C.vakken[ik.pos];
    h = `<div class="beurt">${v.ico} <b>${esc(v.naam)}</b> is nog vrij</div>
      <button data-act="buy">Koop voor ${geld(v.prijs)}</button><button class="sec" data-act="pass">Niet kopen</button>`;
  } else if (ik.cash < 0) {
    h = `<div class="beurt">Je staat ${geld(-ik.cash)} rood. Tik op je eigen vakken om te verkopen.</div>${RUILKNOP}<button class="rood" data-act="bankrupt">Ik geef op (failliet)</button>`;
  } else h = `<div class="beurt">Klaar? Je kunt eerst nog slingers ophangen of ruilen.</div><button data-act="end">Beurt klaar</button>${RUILKNOP}`;
  $('#actie').innerHTML = h;
  // ruilvoorstel voor mij?
  const tr = V.trade, rv = $('#ruilVraag');
  if (tr && tr.to === me && V.phase === 'play') {
    const van = (V.players.find(p => p.id === tr.from) || {}).name || '?';
    rv.innerHTML = `<div class="venster"><div class="kop">🤝 Ruilvoorstel van ${esc(van)}</div><div class="in">
      <div><b>Jij krijgt:</b> ${esc(ruilTekst(tr.give, tr.mg))}</div><div><b>Jij geeft:</b> ${esc(ruilTekst(tr.get, tr.mv))}</div>
      <button data-act="ruilja">Akkoord</button><button class="sec" data-act="ruilnee">Nee, bedankt</button></div></div>`;
    rv.classList.remove('hidden');
  } else rv.classList.add('hidden');
  if (!(ik && cur.id === me && V.phase === 'play') || V.trade) $('#ruilModal').classList.add('hidden');
  if (openVak != null) tekenVak();
}

const RUILKNOP = '<button class="sec" id="bRuil">🤝 Ruilen</button>';
function tekenRuil(met) {
  const anderen = V.players.filter(p => p.id !== me && !p.bankrupt);
  if (!anderen.length) return;
  met = anderen.some(p => p.id === met) ? met : anderen[0].id;
  const rij = (pid, soort) => C.vakken.map((v, i) => ruilbaar(V, i, pid)
    ? `<label class="ri"><input type="checkbox" data-${soort}="${i}"><span style="width:.9em;height:.9em;border-radius:50%;background:${v.groep ? C.groepen[v.groep].kleur : '#999'}"></span>${v.ico} ${esc(v.naam)}</label>` : '').join('')
    || '<div class="ri" style="opacity:.6">Geen plekken om te ruilen</div>';
  $('#ruilIn').innerHTML = `<div class="kop">🤝 Ruilen</div><div class="in">
    <label style="color:#14213d">Met wie?<select id="ruilMet">${anderen.map(p => `<option value="${p.id}" ${p.id === met ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <h4>Jij geeft</h4>${rij(me, 'geef')}
    <label style="color:#14213d">Geld erbij (${C.munt})<input type="number" id="ruilMg" min="0" step="10" inputmode="numeric" placeholder="0"></label>
    <h4>Jij vraagt</h4>${rij(met, 'vraag')}
    <label style="color:#14213d">Geld erbij (${C.munt})<input type="number" id="ruilMv" min="0" step="10" inputmode="numeric" placeholder="0"></label>
    <button id="bRuilStuur">Stel voor</button><button class="sec" id="bRuilDicht">Annuleren</button></div>`;
  $('#ruilModal').classList.remove('hidden');
}
document.addEventListener('change', e => { if (e.target.id === 'ruilMet') tekenRuil(e.target.value); });
document.addEventListener('click', e => {
  if (e.target.closest('#bRuil')) return tekenRuil();
  if (e.target.closest('#bRuilDicht')) return $('#ruilModal').classList.add('hidden');
  if (e.target.closest('#bRuilStuur')) {
    const kies = s => [...document.querySelectorAll(`#ruilIn [data-${s}]:checked`)].map(x => +x.dataset[s]);
    const t = { t: 'ruil', to: $('#ruilMet').value, give: kies('geef'), get: kies('vraag'), mg: +$('#ruilMg').value || 0, mv: +$('#ruilMv').value || 0 };
    if (!(t.give.length + t.get.length + t.mg + t.mv)) return melding('Kies eerst wat je wilt ruilen.');
    const ik = V.players.find(p => p.id === me), hij = V.players.find(p => p.id === t.to);
    if (t.mg > Math.max(ik.cash, 0) || t.mv > Math.max(hij.cash, 0)) return melding('Zoveel geld is er niet.');
    $('#ruilModal').classList.add('hidden');
    doe(t);
  }
});
function tekenLobby(ik) {
  $('#kCode').classList.toggle('hidden', !LOKAAL);
  $('#lCode').textContent = code;
  $('#lSpelers').innerHTML = V.players.map(p =>
    `<li><span class="tok" style="background:${KLEUREN[p.k]};width:30px;height:30px;font-size:1rem">${PIONNEN[p.k]}</span>
     ${esc(p.name)}${p.id === V.host ? ' 👑' : ''}${p.id === me ? ' (jij)' : ''}</li>`).join('');
  $('#bStart').classList.toggle('hidden', !isHost);
  $('#bStart').disabled = V.players.length < 2;
  $('#lWacht').textContent = !ik ? 'Het spel zit vol of is al begonnen.'
    : isHost ? (V.players.length < 2 ? 'Wacht tot er minstens 1 medespeler is.' : 'Iedereen binnen? Start maar!')
    : 'Wachten tot de spelleider start...';
}

function tekenVak() {
  const i = openVak, v = C.vakken[i], o = V.owner[i], ik = V.players.find(p => p.id === me);
  const cur = V.players[V.turn], mijnBeurt = ik && cur.id === me && V.phase === 'play' && V.stage !== 'buy';
  let r = '';
  if (v.type === 'straat') {
    const l = V.level[i] || 0, g = C.groepen[v.groep];
    r = '<table>' + [['Huur', v.huur, l === 0 && !(o != null && groepVol(V, i))], ['Met hele kleur', v.huur * 2, l === 0 && o != null && groepVol(V, i)],
      ...C.upgradeFactor.map((f, n) => [`Met ${n + 1} ${C.upgradeNaam}${n ? 's' : ''}`, v.huur * f, l === n + 1])]
      .map(([a, b, nu]) => `<tr class="${nu && o != null ? 'nu' : ''}"><td>${a}</td><td>${geld(b)}</td></tr>`).join('') +
      `<tr><td>Prijs per ${C.upgradeNaam}</td><td>${geld(g.upgrade)}</td></tr></table>`;
  } else if (v.type === 'special') {
    r = '<table>' + C.specialHuur.map((h, n) => `<tr><td>Huur met ${n + 1} voertuig${n ? 'en' : ''}</td><td>${geld(h)}</td></tr>`).join('') + '</table>';
  } else r = `<div>${{
    start: `Elke keer dat je langskomt krijg je ${geld(C.salaris)}.`,
    kaart: 'Trek een kaart en kijk wat er gebeurt.',
    belasting: `Stort ${geld(v.bedrag || 0)} in de cadeaupot.`,
    pot: 'Wie hier landt, wint de hele cadeaupot.',
    afwas: 'Hier sta je als je afwasdienst hebt. Alleen op bezoek? Niets aan de hand.',
    naarafwas: 'Direct naar de afwasdienst: je slaat een beurt over.' }[v.type] || ''}</div>`;
  let kn = '';
  if (v.prijs) {
    r = `<div>${o != null ? 'Eigenaar: <b>' + esc((V.players.find(p => p.id === o) || {}).name || '?') + '</b>' : 'Nog te koop voor <b>' + geld(v.prijs) + '</b>'}</div>` + r;
    if (o === me && mijnBeurt) {
      const l = V.level[i] || 0;
      if (v.type === 'straat' && groepVol(V, i) && l < 4)
        kn += `<button data-act="upgrade" data-i="${i}" ${ik.cash < C.groepen[v.groep].upgrade ? 'disabled' : ''}>${C.upgradeNaam} ophangen (${geld(C.groepen[v.groep].upgrade)})</button>`;
      kn += `<button class="sec" data-act="sell" data-i="${i}">${l ? C.upgradeNaam + ' verkopen (+' + geld(C.groepen[v.groep].upgrade / 2) + ')' : 'Verkopen aan de bank (+' + geld(v.prijs / 2) + ')'}</button>`;
    }
  }
  $('#vakIn').innerHTML = `<div class="kop" style="${v.groep ? 'background:' + C.groepen[v.groep].kleur : ''}">${v.ico} ${esc(v.naam)}</div>
    <div class="in">${r}${kn}<button class="sec" data-sluit>Sluiten</button></div>`;
  $('#vakModal').classList.remove('hidden');
}

// ---------------------------------------------------------------- schudden
let schudAan = false;
function schudden(vraag) {
  if (schudAan || !window.DeviceMotionEvent) return;
  const luister = () => {
    schudAan = true; $('#bSchud').classList.add('hidden');
    let vorige = null, tikken = 0, eerste = 0, pauze = 0;
    window.addEventListener('devicemotion', e => {
      const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      const nu = Date.now();
      if (vorige) {
        const d = Math.abs(a.x - vorige.x) + Math.abs(a.y - vorige.y) + Math.abs(a.z - vorige.z);
        if (d > 22) {
          if (nu - eerste > 900) { eerste = nu; tikken = 0; }
          if (++tikken >= 3 && nu > pauze) {
            pauze = nu + 2000; tikken = 0;
            const cur = V && V.players[V.turn];
            if (V && V.phase === 'play' && cur.id === me && V.stage === 'roll' && !bezigMetRol) doe({ t: 'roll' });
          }
        }
      }
      vorige = { x: a.x, y: a.y, z: a.z };
    });
  };
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    if (vraag) DeviceMotionEvent.requestPermission().then(r => { if (r === 'granted') luister(); }).catch(() => {});
  } else luister();
}

// ---------------------------------------------------------------- knoppen en start
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b) {
    const t = b.dataset.act;
    if (t === 'bankrupt' && !confirm('Weet je zeker dat je opgeeft?')) return;
    if (t === 'roll') schudden(true);
    return doe({ t, i: b.dataset.i != null ? +b.dataset.i : undefined });
  }
  if (e.target.closest('[data-sluit]') || e.target.id === 'vakModal') { openVak = null; return $('#vakModal').classList.add('hidden'); }
  if (e.target.closest('#kaart')) return $('#kaart').classList.add('hidden');
  const vak = e.target.closest('.vak');
  if (vak) { openVak = +vak.dataset.i; tekenVak(); }
});
function naamOk() {
  const n = $('#naam').value.trim();
  if (!n) { melding('Vul eerst je naam in.'); $('#naam').focus(); return null; }
  localStorage.jubNaam = n; return n;
}
function qrIn(sel, tekst) {
  try { const q = qrcode(0, 'L'); q.addData(tekst); q.make(); $(sel).innerHTML = q.createSvgTag({ cellSize: 2, margin: 4, scalable: true }); }
  catch (e) { $(sel).innerHTML = ''; }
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
$('#bJoin').onclick = async () => {
  const n = naamOk(); if (!n) return;
  schudden(true);
  if (LOKAAL) return startClient($('#code').value.trim().toUpperCase(), n);
  await lokaalNetwerk();
  try {
    antwLink = await beantwoord(UITN, n);
    $('#kJoin').classList.add('hidden'); $('#kNaam').classList.add('hidden'); $('#kAntw').classList.remove('hidden');
    qrIn('#qrAntw', antwLink);
  } catch (e) { melding('Deze uitnodiging is niet compleet. Vraag de spelleider om een nieuwe.', true); }
};
$('#bAntwWa').onclick = () => deel(`Mijn antwoord voor ${C.titel}, tik erop om me toe te laten:\n${antwLink}`);
$('#bAntwKopie').onclick = () => kopieer(antwLink);
document.addEventListener('click', async e => {
  if (e.target.closest('[data-sluitnodig]')) { stopScan(); return $('#nodigModal').classList.add('hidden'); }
  if (!e.target.closest('.nodig')) return;
  $('#qr').innerHTML = 'Uitnodiging maken...'; $('#antwIn').value = '';
  $('#nodigModal').classList.remove('hidden');
  await lokaalNetwerk();
  nodigLink = await metCamera(nodigUit);
  qrIn('#qr', nodigLink);
});
$('#bScan').onclick = scan;
$('#bVerbind').onclick = () => { const t = $('#antwIn').value.trim(); if (t) neemAntwoord(t); };
$('#bSchud').onclick = () => schudden(true);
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
$('#naam').value = localStorage.jubNaam || '';
if (LOKAAL) { $('#kJoin').classList.remove('hidden'); $('#code').classList.remove('hidden'); $('#lblJoin').textContent = 'Testcode'; $('#code').value = (QS.get('spel') || '').toUpperCase(); }
if (UITN) { $('#kJoin').classList.remove('hidden'); $('#kNieuw').classList.add('hidden'); }
if (HASH.startsWith('#a=')) {   // antwoordlink geopend op het toestel van de spelleider: geef door aan het speltabblad
  localStorage.jubAntwoord = HASH;
  ['#kNaam', '#kNieuw'].forEach(x => $(x).classList.add('hidden')); $('#kDoor').classList.remove('hidden');
}
if (!window.DeviceMotionEvent) $('#bSchud').classList.add('hidden');

// terugkomen na verversen
(function hervat() {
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
