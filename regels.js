'use strict';
// Jubileumspel - spelregels. De spelleider (host) houdt de spelstand S bij; andere spelers sturen acties
// naar handel(). Dit bestand raakt het scherm niet aan en is los te testen (zie test-regels.js).
const VERSIE = 'v11';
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
const geld = n => (n < 0 ? '-' : '') + C.munt + Math.abs(n);
const rnd = () => 1 + Math.floor(Math.random() * 6);
const N = C.vakken.length;
let S = null;          // spelstand (alleen bij de host)

// ---------------------------------------------------------------- spelregels (host)
function nieuweStand(hostId) {
  return { phase: 'lobby', host: hostId, players: [], owner: {}, level: {}, turn: 0, stage: 'roll', again: false,
    doubles: 0, dice: [1, 1], pot: 0, trade: null, auction: null, log: [], card: null, rollSeq: 0, cardSeq: 0, winner: null };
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
      else { log(`${p.name} heeft te weinig geld voor ${v.naam}`); startVeiling(p, i); }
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
// ---- veiling: wie een vrije plek niet koopt, laat hem veilen onder alle spelers
const BIEDSTAPPEN = [10, 50, 100];
function startVeiling(p, i) {
  if (!actief().some(q => q.cash >= BIEDSTAPPEN[0])) { log(`Niemand kan bieden op ${C.vakken[i].naam}`); return; }
  S.auction = { i, bid: 0, leader: null, uit: [] };
  S.stage = 'veiling';
  log(`${C.vakken[i].naam} wordt geveild`);
  checkVeiling();
}
function checkVeiling() {
  const v = S.auction; if (!v) return;
  // wie het volgende bod niet kan betalen, valt vanzelf af
  actief().forEach(q => { if (q.id !== v.leader && q.cash < v.bid + BIEDSTAPPEN[0] && !v.uit.includes(q.id)) v.uit.push(q.id); });
  const over = actief().filter(q => !v.uit.includes(q.id));
  if (v.leader ? over.every(q => q.id === v.leader) : over.length === 0) eindeVeiling();
}
function eindeVeiling() {
  const v = S.auction; if (!v) return;
  const naam = C.vakken[v.i].naam, w = v.leader && speler(v.leader);
  if (w && !w.bankrupt && S.owner[v.i] == null) { w.cash -= v.bid; S.owner[v.i] = w.id; log(`${w.name} wint de veiling: ${naam} voor ${geld(v.bid)}`); }
  else log(`Niemand biedt op ${naam}; de plek blijft vrij`);
  S.auction = null;
  rondAf(S.players[S.turn]);
}
function rondAf(p) { S.stage = S.again && !p.bankrupt ? 'roll' : 'done'; }
function volgende() {
  S.doubles = 0; S.again = false; S.trade = null; S.auction = null;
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
      if (S.stage !== 'buy' && S.stage !== 'veiling') rondAf(p);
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
    case 'pass':
      if (!mijn || S.stage !== 'buy') return;
      S.stage = 'x';
      log(`${p.name} koopt ${C.vakken[p.pos].naam} niet`);
      startVeiling(p, p.pos);
      if (S.stage !== 'veiling') rondAf(p);
      break;
    case 'bod': {
      const v = S.auction, n = +a.n;
      if (!v || !p || p.bankrupt || v.uit.includes(pid) || v.leader === pid || !BIEDSTAPPEN.includes(n) || v.bid + n > p.cash) return;
      v.bid += n; v.leader = pid;
      log(`${p.name} biedt ${geld(v.bid)}`);
      checkVeiling();
      break;
    }
    case 'veilpas': {
      const v = S.auction;
      if (!v || !p || v.leader === pid || v.uit.includes(pid)) return;
      v.uit.push(pid);
      checkVeiling();
      break;
    }
    case 'upgrade': {
      const i = a.i, v = C.vakken[i];
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || !v || v.type !== 'straat' || S.owner[i] !== pid || !groepVol(S, i)) return;
      const kost = C.groepen[v.groep].upgrade, l = S.level[i] || 0;
      if (l >= 4 || p.cash < kost) return;
      p.cash -= kost; S.level[i] = l + 1;
      log(`${p.name} hangt een ${C.upgradeNaam} op bij ${v.naam}`);
      break;
    }
    case 'sell': {
      const i = a.i, v = C.vakken[i];
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || !v || S.owner[i] !== pid) return;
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
      if (!mijn || S.stage === 'buy' || S.stage === 'veiling' || S.trade) return;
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
      if (!mijn || S.auction) return;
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
      if (S.auction) { eindeVeiling(); break; }   // spelleider rondt een vastgelopen veiling af
      log(`De beurt van ${cur.name} wordt overgeslagen`); volgende();
      break;
    case 'opnieuw':
      if (pid !== S.host || S.phase !== 'end') return;
      { const pl = S.players, oudeCode = S.code; S = nieuweStand(S.host); S.code = oudeCode;
        S.players = pl.map(q => ({ ...q, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false })); }
      break;
    default: return;
  }
  sync();
}
