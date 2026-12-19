'use strict';
// Jubileumspel - spelregels. De spelleider (host) houdt de spelstand S bij; andere spelers sturen acties
// naar handel(). Dit bestand raakt het scherm niet aan en is los te testen (zie test-regels.js).
const VERSIE = 'v16';
// Een editie (titel, vakken, kaarten) komt uit de maker of van de spelleider. Tekst wordt ontdaan van
// html-tekens en kleuren worden gecontroleerd, zodat een editie nooit code kan bevatten.
const FOTO_DATA = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
function schoon(c) {
  const w = x => typeof x === 'string' ? x.replace(/[<>]/g, '')
    : Array.isArray(x) ? x.map(w)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k.replace(/[^\w]/g, ''), w(v)])) : x;
  const r = w(c);
  Object.values(r.groepen || {}).forEach(g => { if (!/^#[0-9a-fA-F]{3,8}$/.test(g.kleur)) g.kleur = '#888888'; g.upgrade = +g.upgrade || 50; });
  // een foto in een kaart mag een plaatje in de editie zelf zijn (data:), maar dan alleen een echt plaatje
  Object.values(r.kaarten || {}).forEach(l => { if (Array.isArray(l)) l.forEach(k => { if (k && typeof k === 'object' && 'foto' in k && (typeof k.foto !== 'string' || (/^\s*data:/i.test(k.foto) && !FOTO_DATA.test(k.foto)))) k.foto = ''; }); });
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
const geld = n => (n < 0 ? '-' : '') + C.munt + Math.abs(n);
const rnd = () => 1 + Math.floor(Math.random() * 6);
const N = C.vakken.length;
let S = null;          // spelstand (alleen bij de host)

// ---------------------------------------------------------------- spelregels (host)
// Getallen uit de editie, met een standaard voor edities die van voor deze regel zijn.
const getal = (k, d) => Number.isFinite(+C[k]) && C[k] !== '' && C[k] != null ? +C[k] : d;
function nieuweStand(hostId) {
  return { phase: 'lobby', host: hostId, players: [], owner: {}, level: {}, turn: 0, stage: 'roll', again: false,
    doubles: 0, dice: [1, 1], pot: 0, trade: null, auction: null, log: [], card: null, rollSeq: 0, cardSeq: 0, winner: null,
    ronde: 1, maxRondes: Math.max(0, Math.floor(getal('maxRondes', 12))), stapels: {}, eind: null, zet: null, fx: null };
}
const log = t => { S.log.push(t); if (S.log.length > 30) S.log.shift(); };
const actief = () => S.players.filter(p => !p.bankrupt);
const speler = id => S.players.find(p => p.id === id);
const vakkenVan = (st, pid) => C.vakken.map((v, i) => i).filter(i => st.owner[i] === pid);
const slingerPrijs = v => (C.groepen[v.groep] || {}).upgrade || 0;
const slingersInKleur = (st, i, pid) => C.vakken.some((w, j) => w.groep === C.vakken[i].groep && st.owner[j] === pid && (st.level[j] || 0) > 0);

function groepVol(st, i) {
  const g = C.vakken[i].groep, o = st.owner[i];
  return o != null && C.vakken.every((v, j) => v.groep !== g || st.owner[j] === o);
}
// Slingers ophangen mag al met twee plekken van een kleur: in een kort spel krijgt bijna niemand er drie,
// en zo blijft de derde plek iets om over te onderhandelen. De hele kleur verdubbelt nog steeds de kale huur.
function magVersieren(st, i) {
  const v = C.vakken[i], o = st.owner[i];
  return !!v && v.type === 'straat' && o != null && !!C.groepen[v.groep]
    && C.vakken.filter((w, j) => w.groep === v.groep && st.owner[j] === o).length >= Math.min(getal('slingerVanaf', 2), C.vakken.filter(w => w.groep === v.groep).length);
}
// een plek mag alleen geruild of verkocht worden als de eigenaar in die kleur geen slingers heeft hangen
function ruilbaar(st, i, pid) {
  const v = C.vakken[i];
  return !!v && st.owner[i] === pid && !(v.groep && slingersInKleur(st, i, pid));
}
function ruilGeldig(t) {
  const a = speler(t.from), b = speler(t.to);
  return a && b && !a.bankrupt && !b.bankrupt && t.give.every(i => ruilbaar(S, i, a.id)) && t.get.every(i => ruilbaar(S, i, b.id))
    && t.mg <= Math.max(a.cash, 0) && t.mv <= Math.max(b.cash, 0);
}
const ruilTekst = (lijst, bedrag) => [...lijst.map(i => C.vakken[i].naam), ...(bedrag ? [geld(bedrag)] : [])].join(', ') || 'niets';
// Huur wordt duurder naarmate het feest vordert, zodat elk spel naar een einde toe werkt:
// met rondelimiet telt alle huur in de laatste ronde dubbel (een finale waarin nog van alles kan),
// zonder limiet komt er elke tien rondes een keer de gewone huur bij (ronde 11-20 dubbel, 21-30 driedubbel...).
function huurKeer(st) {
  if (st.phase !== 'play') return 1;
  if (st.maxRondes > 0) return st.ronde >= st.maxRondes ? getal('finaleHuur', 2) : 1;
  const stap = getal('duurderPer', 10);
  return stap > 0 ? 1 + Math.floor((st.ronde - 1) / stap) : 1;
}
function huur(st, i) {
  const v = C.vakken[i], o = st.owner[i], x = huurKeer(st);
  if (v.type === 'special') {
    const n = C.vakken.filter((w, j) => w.type === 'special' && st.owner[j] === o).length;
    return (C.specialHuur[Math.min(n, C.specialHuur.length) - 1] || 0) * x;
  }
  const l = st.level[i] || 0;
  if (l > 0) return v.huur * (C.upgradeFactor[l - 1] || 1) * x;
  return (groepVol(st, i) ? v.huur * 2 : v.huur) * x;
}
// Wat iemand waard is: geld plus de koopprijs van plekken en slingers. Hiermee wordt de eindstand bepaald.
function vermogen(st, pid) {
  const p = st.players.find(q => q.id === pid);
  return p ? vakkenVan(st, pid).reduce((s, i) => s + C.vakken[i].prijs + (st.level[i] || 0) * slingerPrijs(C.vakken[i]), p.cash) : 0;
}
// Wat iemand maximaal kan ophalen door alles aan de bank te verkopen (het scherm kan hiermee zeggen of een schuld nog te redden is).
function verkoopWaarde(st, pid) {
  return vakkenVan(st, pid).reduce((s, i) => s + C.vakken[i].prijs / 2 + (st.level[i] || 0) * slingerPrijs(C.vakken[i]) / 2, 0);
}
// Betalen aan een speler of (aan = null) aan de bank. Wie daardoor rood komt te staan, onthoudt aan wie:
// bij een faillissement gaan de plekken naar die speler in plaats van terug naar de bank.
function betaal(p, bedrag, aan, r, vak) {
  const x = vak == null ? {} : { vak };
  boek(p, -bedrag, r, aan ? { ...x, van: aan.id } : x); if (aan) boek(aan, bedrag, r, { ...x, van: p.id });
  if (p.cash < 0) p.schuld = aan ? aan.id : null;
}
// Elke geldwijziging loopt via boek(): het bedrag gaat erbij of eraf en de reden wordt genoteerd. Na de actie staat
// het lijstje in S.fx (alleen van de laatste actie), zodat elk toestel kan vertellen waarom iemands geld veranderde.
// r: start | steun | huur | kaart | pot | koop | veiling | ruil | afkoop | slinger | verkoop | doorstart | failliet
let fxNu = [];
function boek(p, d, r, extra) {
  if (!d) return;
  p.cash += d;
  const e = Object.assign({ pid: p.id, d, r }, extra);
  const al = fxNu.find(x => x.pid === e.pid && x.r === r && x.van === e.van);      // zelfde reden: optellen
  if (al) { al.d += d; if (al.vak !== e.vak) delete al.vak; } else fxNu.push(e);
}
// De route van de pion bij een worp (S.zet): eerst 'stappen' vakken lopen vanaf 'van', daarna de sprongen in 'via'.
const sprong = o => { if (S.zet) S.zet.via.push(o); };
const veilTijd = () => Math.max(5, Math.floor(getal('veilTijd', 20)));

function naarAfwas(p) {
  p.pos = Number.isInteger(C.afwasVak) && C.vakken[C.afwasVak] ? C.afwasVak : 0; p.skip = 1; S.again = false; S.doubles = 0;
  sprong({ naar: p.pos, hoe: 'afwas' });
  log(`${p.name} moet naar de afwasdienst en slaat een beurt over`);
}
function salaris(p) {
  // de hekkensluiter krijgt een steuntje in de rug, zodat achterlopen niet meteen einde verhaal is
  const steun = getal('steun', 100), rest = actief().filter(q => q !== p);
  const laatste = steun > 0 && rest.length > 0 && rest.every(q => vermogen(S, q.id) > vermogen(S, p.id));
  boek(p, C.salaris, 'start'); if (laatste) boek(p, steun, 'steun');
  log(`${p.name} komt langs Start: +${geld(C.salaris)}${laatste ? ` en ${geld(steun)} steun voor de hekkensluiter` : ''}`);
}
function stap(p, n, diep) {
  const np = ((p.pos + n) % N + N) % N;
  if (n > 0 && np < p.pos) salaris(p);
  p.pos = np; land(p, diep);
}
function ganaar(p, i, diep) {
  if (!Number.isInteger(i) || !C.vakken[i]) return;      // een kaart uit een eigen editie kan naar een vak wijzen dat niet bestaat
  if (i < p.pos) salaris(p);
  p.pos = i; land(p, diep);
}
function land(p, diep = 0) {
  const i = p.pos, v = C.vakken[i];
  if (v.type === 'straat' || v.type === 'special') {
    const o = S.owner[i];
    if (o == null) {
      if (p.cash >= v.prijs) S.stage = 'buy';
      else { log(`${p.name} heeft te weinig geld voor ${v.naam}`); startVeiling(p, i); }
    } else if (o !== p.id) {
      const r = huur(S, i), e = speler(o);
      betaal(p, r, e, 'huur', i);
      log(`${p.name} betaalt ${geld(r)} huur aan ${e.name} (${v.naam})`);
    } else log(`${p.name} is thuis op ${v.naam}`);
  } else if (v.type === 'kaart') trek(p, v.stapel, diep);
  else if (v.type === 'belasting') {
    betaal(p, v.bedrag, null, 'pot', i); S.pot += v.bedrag;
    log(`${p.name} stort ${geld(v.bedrag)} in de cadeaupot`);
  } else if (v.type === 'pot') {
    if (S.pot > 0) { log(`${p.name} wint de cadeaupot: +${geld(S.pot)}!`); boek(p, S.pot, 'pot', { vak: i }); S.pot = 0; }
    else log(`${p.name} viert feest in ${v.naam}`);
  } else if (v.type === 'naarafwas') naarAfwas(p);
  else if (v.type === 'afwas') log(`${p.name} kijkt even bij de afwas`);
}
// Kaarten komen van een geschudde stapel: elke kaart komt een keer voorbij voordat er opnieuw geschud wordt,
// en na het schudden ligt nooit dezelfde kaart bovenop als de vorige keer.
function pakKaart(stapel, aantal) {
  let st = S.stapels[stapel];
  if (!Array.isArray(st) || !st.length || st.some(i => !(i >= 0 && i < aantal))) {
    st = Array.from({ length: aantal }, (x, i) => i);
    for (let i = aantal - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st[i], st[j]] = [st[j], st[i]]; }
    const top = st.length - 1;
    if (top > 0 && S.card && S.card.stapel === stapel && S.card.i === st[top]) [st[0], st[top]] = [st[top], st[0]];
    S.stapels[stapel] = st;
  }
  return st.pop();
}
function trek(p, stapel, diep) {
  const set = C.kaarten[stapel];
  if (!Array.isArray(set) || !set.length) return;
  const i = pakKaart(stapel, set.length), k = set[i] || {}, bedrag = +k.geld || 0, rondje = +k.iedereen || 0, stappen = Math.trunc(+k.stappen || 0);
  S.card = { seq: ++S.cardSeq, stapel, i, wie: p.name };
  log(`${p.name} trekt een kaart: ${k.tekst}`);
  if (bedrag > 0) boek(p, bedrag, 'kaart');
  if (bedrag < 0) { betaal(p, -bedrag, null, 'kaart'); S.pot -= bedrag; }
  if (rondje) actief().forEach(q => { if (q !== p) { if (rondje > 0) betaal(q, rondje, p, 'kaart'); else betaal(p, -rondje, q, 'kaart'); } });
  // de sprong onthoudt welke kaart hem veroorzaakte, zodat het scherm die kaart kan tonen voordat de pion verder gaat
  const kaart = [stapel, i];
  if (k.afwas) { naarAfwas(p); if (S.zet && S.zet.via.length) S.zet.via[S.zet.via.length - 1].kaart = kaart; }
  else if (k.naar != null) { if (Number.isInteger(+k.naar) && C.vakken[+k.naar]) { sprong({ naar: +k.naar, hoe: 'kaart', kaart }); ganaar(p, +k.naar, diep + 1); } }
  else if (stappen && diep < 3) { sprong({ stappen, hoe: 'kaart', kaart }); stap(p, stappen, diep + 1); }
}
// ---- veiling: wie een vrije plek niet koopt, laat hem veilen onder alle spelers
const BIEDSTAPPEN = [10, 50, 100];
function startVeiling(p, i) {
  if (!actief().some(q => q.cash >= BIEDSTAPPEN[0])) { log(`Niemand kan bieden op ${C.vakken[i].naam}`); return; }
  // n telt elke wijziging van de veiling (bod, pas, afvaller); rest is het aantal tellen dat er dan weer op de klok staat
  S.auction = { i, bid: 0, leader: null, uit: [], n: 0, rest: veilTijd() };
  S.stage = 'veiling';
  log(`${C.vakken[i].naam} wordt geveild`);
  checkVeiling();
}
function veilWijzig(v) { v.n = (v.n || 0) + 1; v.rest = veilTijd(); }
function checkVeiling() {
  const v = S.auction; if (!v) return;
  // wie het volgende bod niet kan betalen of er niet is, valt vanzelf af
  actief().forEach(q => { if (q.id !== v.leader && (q.cash < v.bid + BIEDSTAPPEN[0] || !q.on) && !v.uit.includes(q.id)) { v.uit.push(q.id); veilWijzig(v); } });
  const over = actief().filter(q => !v.uit.includes(q.id));
  if (v.leader ? over.every(q => q.id === v.leader) : over.length === 0) eindeVeiling();
}
function eindeVeiling() {
  const v = S.auction; if (!v) return;
  const naam = C.vakken[v.i].naam, w = v.leader && speler(v.leader);
  if (w && !w.bankrupt && S.owner[v.i] == null) { boek(w, -v.bid, 'veiling', { vak: v.i }); S.owner[v.i] = w.id; log(`${w.name} wint de veiling: ${naam} voor ${geld(v.bid)}`); }
  else log(`Niemand biedt op ${naam}; de plek blijft vrij`);
  S.auction = null;
  rondAf(S.players[S.turn]);
}
function rondAf(p) { S.stage = S.again && !p.bankrupt ? 'roll' : 'done'; }

// ---- einde van het spel: de eindstand op vermogen. Wie nog meedoet staat boven wie failliet is.
function eindeSpel(tekst) {
  S.eind = S.players.map(p => ({ id: p.id, name: p.name, w: p.bankrupt ? 0 : vermogen(S, p.id), uit: p.bankrupt }))
    .sort((a, b) => a.uit - b.uit || b.w - a.w);
  S.phase = 'end'; S.stage = 'done'; S.trade = null; S.auction = null; S.again = false;
  S.winner = S.eind[0].name;
  if (tekst) log(tekst);
  log(`${S.winner} wint het spel${S.eind[0].uit ? '' : ` met ${geld(S.eind[0].w)}`}!`);
}
// Zet de beurt door. Geeft true terug als het spel daarbij is afgelopen (rondelimiet bereikt).
function volgende() {
  S.doubles = 0; S.again = false; S.trade = null; S.auction = null;
  const n = S.players.length, erbij = actief().filter(q => q.on).length;
  for (let k = 0; k < 3 * n; k++) {
    S.turn = (S.turn + 1) % n;
    if (S.turn === 0) {
      const duurVoor = huurKeer(S);
      S.ronde++;
      if (S.maxRondes > 0 && S.ronde > S.maxRondes) { S.ronde = S.maxRondes; eindeSpel(`De ${S.maxRondes} rondes zitten erop: de kas wordt opgemaakt`); return true; }
      const keer = huurKeer(S);
      if (S.maxRondes > 0) log(S.ronde === S.maxRondes ? `Laatste ronde!${keer > 1 ? ` Alle huur telt nu ${keer} keer` : ''}` : `Ronde ${S.ronde} van ${S.maxRondes}`);
      else if (keer !== duurVoor) log(`Ronde ${S.ronde}: het feest wordt duurder, alle huur telt nu ${keer} keer`);
    }
    const q = S.players[S.turn];
    if (q.bankrupt) continue;
    if (q.skip > 0) { q.skip--; log(`${q.name} staat nog af te wassen en slaat over`); continue; }
    // wie er even niet is, houdt het spel niet op (zolang er nog minstens twee spelers wel zijn)
    if (!q.on && erbij >= 2) { log(`${q.name} is er even niet en slaat over`); continue; }
    break;
  }
  S.stage = 'roll';
  return false;
}
function verkoop(p, i) {
  const v = C.vakken[i], l = S.level[i] || 0;
  if (!v || S.owner[i] !== p.id) return false;
  if (l > 0) {
    if (l > 1) S.level[i] = l - 1; else delete S.level[i];
    boek(p, slingerPrijs(v) / 2, 'verkoop', { vak: i }); log(`${p.name} haalt een ${C.upgradeNaam} weg bij ${v.naam}`);
  } else {
    if (!ruilbaar(S, i, p.id)) return false;
    delete S.owner[i]; boek(p, v.prijs / 2, 'verkoop', { vak: i });
    log(`${p.name} verkoopt ${v.naam} terug voor ${geld(v.prijs / 2)}`);
  }
  return true;
}
// Lost een schuld af door te verkopen: eerst slingers, dan de goedkoopste plekken. Geeft terug of het gelukt is.
function ruimOp(p) {
  for (let n = 0; p.cash < 0 && n < 200; n++) {
    const mijn = vakkenVan(S, p.id), i = mijn.find(j => S.level[j] > 0) ?? mijn.sort((a, b) => C.vakken[a].prijs - C.vakken[b].prijs)[0];
    if (i == null || !verkoop(p, i)) break;
  }
  return p.cash >= 0;
}
// Failliet: de plekken gaan naar de speler aan wie je het geld schuldig bent, anders terug naar de bank.
// In een spel met rondelimiet lig je er niet uit: je maakt een doorstart met een klein bedrag, zodat niemand
// de rest van het feest hoeft toe te kijken. Zonder limiet (of wie zelf opgeeft zonder schuld) ligt uit het spel.
function failliet(p) {
  const e = p.cash < 0 && p.schuld != null ? speler(p.schuld) : null, erft = e && !e.bankrupt && e !== p ? e : null;
  const mijn = vakkenVan(S, p.id), door = p.cash < 0 && S.maxRondes > 0;
  mijn.forEach(i => { delete S.level[i]; if (erft) S.owner[i] = erft.id; else delete S.owner[i]; });
  S.trade = null; delete p.schuld;
  const waar = mijn.length ? (erft ? `; de plekken gaan naar ${erft.name}` : '; de plekken zijn weer vrij') : '';
  if (door) {
    boek(p, getal('doorstart', 300) - p.cash, 'doorstart'); p.door = (p.door || 0) + 1;
    log(`${p.name} kan niet meer betalen${waar}. ${p.name} maakt een doorstart met ${geld(p.cash)}`);
  } else {
    p.bankrupt = true; boek(p, -p.cash, 'failliet');
    log(`${p.name} is failliet en ligt uit het spel${waar}`);
  }
  if (actief().length <= 1) eindeSpel(); else volgende();
}
// Beurt afdwingen (spelleider, of vanzelf als de speler aan de beurt weg is): een schuld wordt eerst afgelost.
function dwing(cur) {
  if (cur.cash < 0 && !ruimOp(cur)) return failliet(cur);
  log(`De beurt van ${cur.name} wordt overgeslagen`); volgende();
}

// Voert een actie uit. Geeft true terug als de stand veranderd is en verstuurd moet worden.
function voerUit(pid, a) {
  const p = speler(pid), cur = S.players[S.turn];
  const mijn = !!p && S.phase === 'play' && !!cur && cur.id === pid && !p.bankrupt;
  const baas = pid === S.host;
  switch (a.t) {
    case 'join': {
      const naam = (typeof a.name === 'string' ? a.name : '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Speler';
      if (p) { p.on = true; if (S.phase === 'lobby') p.name = naam; }
      else if (S.phase === 'lobby' && S.players.length < 6) {
        const k = [0, 1, 2, 3, 4, 5].find(n => !S.players.some(q => q.k === n));
        S.players.push({ id: pid, name: naam, k, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false, on: true });
      }
      return true;      // ook een toeschouwer krijgt zo de stand toegestuurd
    }
    case 'weg':
      if (!p || !p.on) return false;
      p.on = false; checkVeiling();
      return true;
    // de spelleider kiest het aantal rondes (0 = doorspelen tot er een speler over is); mag ook tijdens het spel
    case 'instel': {
      const n = a.maxRondes;
      if (!baas || S.phase === 'end' || !Number.isInteger(n) || n < 0 || n > 99 || n === S.maxRondes) return false;
      if (S.phase === 'play' && n > 0 && n < S.ronde) return false;
      S.maxRondes = n;
      if (S.phase === 'play') log(n ? `De spelleider zet het einde op ronde ${n} (nu ronde ${S.ronde})` : 'De spelleider haalt de rondelimiet weg: doorspelen tot er een speler over is');
      return true;
    }
    case 'start':
      if (!baas || S.phase !== 'lobby' || S.players.length < 2) return false;
      S.phase = 'play'; S.turn = 0; S.stage = 'roll'; S.ronde = 1;
      log(`Het spel begint! ${S.maxRondes > 0 ? `We spelen ${S.maxRondes} rondes; daarna wint de rijkste. ` : ''}${S.players[0].name} mag gooien`);
      return true;
    case 'roll': {
      if (!mijn || S.stage !== 'roll' || S.trade) return false;
      const d1 = rnd(), d2 = rnd(), dubbel = d1 === d2;
      S.dice = [d1, d2]; S.rollSeq++;
      S.doubles = dubbel ? S.doubles + 1 : 0;
      log(`${p.name} gooit ${d1} + ${d2}${dubbel ? ' (dubbel!)' : ''}`);
      S.stage = 'x';
      S.zet = { seq: S.rollSeq, pid, van: p.pos, stappen: S.doubles === 3 ? 0 : d1 + d2, via: [] };
      if (S.doubles === 3) { log('Drie keer dubbel...'); naarAfwas(p); }
      else { S.again = dubbel; stap(p, d1 + d2, 0); }
      if (S.stage !== 'buy' && S.stage !== 'veiling') rondAf(p);
      return true;
    }
    case 'buy': {
      if (!mijn || S.stage !== 'buy') return false;
      const v = C.vakken[p.pos];
      if (S.owner[p.pos] == null && p.cash >= v.prijs) {
        boek(p, -v.prijs, 'koop', { vak: p.pos }); S.owner[p.pos] = p.id;
        log(`${p.name} koopt ${v.naam} voor ${geld(v.prijs)}`);
      }
      rondAf(p);
      return true;
    }
    case 'pass':
      if (!mijn || S.stage !== 'buy') return false;
      S.stage = 'x';
      log(`${p.name} koopt ${C.vakken[p.pos].naam} niet`);
      startVeiling(p, p.pos);
      if (S.stage !== 'veiling') rondAf(p);
      return true;
    case 'bod': {
      const v = S.auction, n = a.n;
      if (!v || !p || p.bankrupt || v.uit.includes(pid) || v.leader === pid || !BIEDSTAPPEN.includes(n) || v.bid + n > p.cash) return false;
      v.bid += n; v.leader = pid; veilWijzig(v);
      log(`${p.name} biedt ${geld(v.bid)}`);
      checkVeiling();
      return true;
    }
    case 'veilpas': {
      const v = S.auction;
      if (!v || !p || p.bankrupt || v.leader === pid || v.uit.includes(pid)) return false;
      v.uit.push(pid); veilWijzig(v);
      checkVeiling();
      return true;
    }
    case 'upgrade': {
      const i = a.i, v = C.vakken[i];
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || !Number.isInteger(i) || !v || S.owner[i] !== pid || !magVersieren(S, i)) return false;
      const kost = slingerPrijs(v), l = S.level[i] || 0;
      if (l >= 4 || p.cash < kost) return false;
      boek(p, -kost, 'slinger', { vak: i }); S.level[i] = l + 1;
      log(`${p.name} hangt een ${C.upgradeNaam} op bij ${v.naam}`);
      return true;
    }
    case 'sell':
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || !Number.isInteger(a.i)) return false;
      return verkoop(p, a.i);
    // afwasdienst afkopen: wie moet afwassen kan zich vrijkopen met een bijdrage aan de cadeaupot
    case 'afkoop': {
      const kost = getal('afkoop', 50);
      if (!p || S.phase !== 'play' || p.bankrupt || !(p.skip > 0) || p.cash < kost) return false;
      boek(p, -kost, 'afkoop'); S.pot += kost; p.skip = 0;
      log(`${p.name} koopt de afwas af: ${geld(kost)} in de cadeaupot`);
      return true;
    }
    case 'end': if (!mijn || S.stage !== 'done' || p.cash < 0 || S.trade) return false; delete p.schuld; volgende(); return true;
    case 'ruil': {
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || S.trade) return false;
      const lijst = x => [...new Set(Array.isArray(x) ? x.slice(0, N) : [])].filter(Number.isInteger);
      const bedrag = x => Math.max(0, Math.floor(Number(x) || 0));
      const t = { from: pid, to: a.to, give: lijst(a.give), get: lijst(a.get), mg: bedrag(a.mg), mv: bedrag(a.mv) };
      if (typeof t.to !== 'string' || t.to === pid || !ruilGeldig(t) || !(t.give.length + t.get.length + t.mg + t.mv)) return false;
      S.trade = t;
      log(`${p.name} stelt ${speler(t.to).name} een ruil voor`);
      return true;
    }
    case 'ruilja': {
      const t = S.trade;
      if (!t || t.to !== pid || S.phase !== 'play') return false;
      if (!ruilGeldig(t)) { S.trade = null; log('De ruil kan niet meer doorgaan'); return true; }
      const van = speler(t.from);
      t.give.forEach(i => { S.owner[i] = p.id; });
      t.get.forEach(i => { S.owner[i] = van.id; });
      boek(van, t.mv - t.mg, 'ruil', { van: p.id }); boek(p, t.mg - t.mv, 'ruil', { van: van.id });
      log(`Ruil! ${van.name} geeft ${ruilTekst(t.give, t.mg)} en krijgt ${ruilTekst(t.get, t.mv)} van ${p.name}`);
      S.trade = null;
      return true;
    }
    case 'ruilnee': {
      const t = S.trade;
      if (!t || !p || (pid !== t.to && pid !== t.from)) return false;
      log(pid === t.to ? `${p.name} wijst de ruil af` : `${p.name} trekt het ruilvoorstel in`);
      S.trade = null;
      return true;
    }
    case 'bankrupt':
      if (!mijn || S.auction) return false;
      failliet(p);
      return true;
    case 'force':
      if (!baas || S.phase !== 'play') return false;
      if (S.auction) eindeVeiling();   // spelleider rondt een vastgelopen veiling af
      else dwing(cur);
      return true;
    // de spelleider stopt het spel nu en laat de kas opmaken (het eten staat klaar)
    case 'stop':
      if (!baas || S.phase !== 'play') return false;
      eindeSpel('De spelleider stopt het spel: de kas wordt opgemaakt');
      return true;
    case 'opnieuw':
      if (!baas || S.phase !== 'end') return false;
      { const oud = S; S = nieuweStand(oud.host); if (oud.code != null) S.code = oud.code; S.maxRondes = oud.maxRondes;
        if (oud.fx) S.fx = { seq: oud.fx.seq + 1, lijst: [] };      // het volgnummer loopt door, zodat geen toestel een melding overslaat
        S.players = oud.players.map(q => ({ id: q.id, name: q.name, k: q.k, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false, on: q.on })); }
      return true;
    default: return false;
  }
}
// Acties komen van andere toestellen: alles wat niet klopt wordt genegeerd. Gaat er toch iets mis, dan wordt
// de stand van voor de actie teruggezet, zodat er nooit een half uitgevoerde actie naar de spelers gaat.
function handel(pid, a) {
  if (!S || !a || typeof a !== 'object' || typeof a.t !== 'string' || typeof pid !== 'string' || !pid || pid.length > 40) return;
  // een bewaard spel van een oudere versie mist de nieuwere velden; dat speelt verder zonder rondelimiet
  if (!('ronde' in S)) S.maxRondes = 0;
  const leeg = nieuweStand(S.host);
  Object.keys(leeg).forEach(k => { if (!(k in S)) S[k] = leeg[k]; });
  const terug = JSON.stringify(S);
  fxNu = [];
  try {
    if (!voerUit(pid, a)) return;
    // de speler aan de beurt is weg: het spel loopt door zolang er nog minstens twee spelers zijn
    const cur = S.players[S.turn];
    if (S.phase === 'play' && !S.auction && cur && !cur.on && actief().filter(q => q.on).length >= 2) dwing(cur);
    if (fxNu.length) S.fx = { seq: ((S.fx && S.fx.seq) || 0) + 1, lijst: fxNu.slice(0, 20) };
  } catch (e) { S = JSON.parse(terug); handel.mis = (handel.mis || 0) + 1; handel.fout = e; return; }
  sync();
}
