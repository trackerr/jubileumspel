// Test voor de spelregels. Draaien met:  node test-regels.js
//  1. losse regels: elke regel apart, met vaste dobbelstenen
//  2. potjes met automatische spelers: de spelstand blijft kloppen en elk potje met rondelimiet eindigt
//  3. onzin-acties: willekeurige en kapotte invoer van (on)bekende spelers mag de stand nooit stukmaken
// Spelduur meten (tabel per spelersaantal):  node test-regels.js meet
// Andere getallen uitproberen zonder config.js te wijzigen:  JUB_CFG='{"salaris":150}' node test-regels.js meet
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, localStorage: {}, console, Math, JSON, Object, Array, Number, String, Set };
ctx.sync = () => { verstuurd++; };         // in de browser verstuurt dit de stand; hier tellen we alleen
let verstuurd = 0;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/config.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(__dirname + '/regels.js', 'utf8') +
  '\nthis.T = { get S() { return S; }, set S(x) { S = x; }, C, handel, nieuweStand, huur, huurKeer, vermogen, verkoopWaarde, magVersieren, groepVol, ruilbaar };', ctx);
const { T } = ctx, C = T.C, N = C.vakken.length;
if (process.env.JUB_CFG) {
  const { huurKeer, ...rest } = JSON.parse(process.env.JUB_CFG);      // huurKeer: alle kale huren zoveel keer
  Object.assign(C, rest);
  if (huurKeer) C.vakken.forEach(v => { if (v.huur) v.huur = Math.round(v.huur * huurKeer); });
}
const MEET = process.argv.includes('meet');
let fouten = 0;
const eis = (ok, tekst) => { if (!ok) { fouten++; if (fouten <= 25) console.log('FOUT:', tekst); } };
const kies = l => l[Math.floor(Math.random() * l.length)];
const FASES = ['roll', 'buy', 'veiling', 'done'];

// ---------------------------------------------------------------- de spelstand moet altijd kloppen
function zuiver(x, pad) {                   // alleen gewone waarden: de stand gaat als JSON naar de andere toestellen
  if (x === null || typeof x === 'string' || typeof x === 'boolean') return true;
  if (typeof x === 'number') return Number.isFinite(x) || (eis(false, `${pad} is geen gewoon getal`), false);
  if (typeof x !== 'object') return eis(false, `${pad} is ${typeof x}`), false;
  return Object.entries(x).every(([k, v]) => zuiver(v, pad + '.' + k));
}
function controleer(tag) {
  const S = T.S;
  eis(zuiver(S, 'S'), `${tag}: de stand is niet als JSON te versturen`);
  eis(JSON.stringify(S).length < 8000, `${tag}: de stand is te groot (${JSON.stringify(S).length} tekens)`);
  eis(['lobby', 'play', 'end'].includes(S.phase), `${tag}: fase ${S.phase}`);
  eis(S.players.length <= 6 && new Set(S.players.map(p => p.id)).size === S.players.length, `${tag}: spelerslijst`);
  S.players.forEach(p => {
    eis(typeof p.id === 'string' && typeof p.name === 'string' && p.name.length <= 16 && !/[<>]/.test(p.name), `${tag}: naam of id van een speler`);
    eis(Number.isFinite(p.cash), `${tag}: geld van ${p.name} is geen getal`);
    eis(Number.isInteger(p.pos) && p.pos >= 0 && p.pos < N, `${tag}: positie van ${p.name}`);
    eis(p.skip === 0 || p.skip === 1, `${tag}: afwasbeurten van ${p.name}`);
  });
  Object.entries(S.owner).forEach(([i, o]) => {
    const e = S.players.find(p => p.id === o);
    eis(e && !e.bankrupt, `${tag}: vak ${i} is van een speler die niet (meer) meedoet`);
    eis(C.vakken[i] && C.vakken[i].prijs > 0, `${tag}: vak ${i} kan geen eigenaar hebben`);
  });
  Object.entries(S.level).forEach(([i, l]) => eis(Number.isInteger(l) && l >= 1 && l <= 4 && S.owner[i] != null && T.magVersieren(S, +i), `${tag}: slingers op vak ${i}`));
  eis(Number.isFinite(S.pot) && S.pot >= 0, `${tag}: cadeaupot`);
  eis(Number.isInteger(S.ronde) && S.ronde >= 1 && Number.isInteger(S.maxRondes) && S.maxRondes >= 0, `${tag}: rondeteller`);
  eis(!S.maxRondes || S.ronde <= S.maxRondes, `${tag}: ronde ${S.ronde} voorbij de limiet van ${S.maxRondes}`);
  Object.entries(S.stapels).forEach(([n, st]) => eis(Array.isArray(st) && new Set(st).size === st.length && st.every(i => C.kaarten[n][i]), `${tag}: kaartstapel ${n}`));
  eis(S.log.length <= 30 && S.log.every(t => typeof t === 'string' && !/undefined|NaN|\[object/.test(t)), `${tag}: logregel "${S.log[S.log.length - 1]}"`);
  if (S.phase === 'play') {
    const cur = S.players[S.turn];
    eis(cur && !cur.bankrupt, `${tag}: de speler aan de beurt doet niet mee`);
    eis(FASES.includes(S.stage), `${tag}: beurtfase ${S.stage}`);
    eis(S.players.filter(p => !p.bankrupt).length >= 2, `${tag}: spel loopt door met minder dan twee spelers`);
    eis((S.stage === 'veiling') === !!S.auction, `${tag}: veiling en veilingfase lopen niet gelijk`);
    if (S.stage === 'buy') eis(S.owner[cur.pos] == null && C.vakken[cur.pos].prijs > 0, `${tag}: koopfase op een vak dat niet te koop is`);
    if (S.auction) eis(S.owner[S.auction.i] == null && Number.isFinite(S.auction.bid) && Array.isArray(S.auction.uit), `${tag}: veiling`);
    if (S.trade) eis(S.trade.from === cur.id && S.players.some(p => p.id === S.trade.to), `${tag}: ruilvoorstel`);
  } else eis(!S.auction && !S.trade, `${tag}: veiling of ruil buiten het spel`);
  if (S.phase === 'end') {
    eis(typeof S.winner === 'string' && Array.isArray(S.eind) && S.eind.length === S.players.length && S.eind[0].name === S.winner, `${tag}: eindstand`);
    eis(S.eind.every((e, n) => !n || S.eind[n - 1].uit < e.uit || (S.eind[n - 1].uit === e.uit && S.eind[n - 1].w >= e.w)), `${tag}: eindstand staat niet op volgorde`);
  }
  eis(!T.handel.mis, `${tag}: een actie liep vast (${T.handel.fout && T.handel.fout.stack})`);
}

// ---------------------------------------------------------------- hulpjes
function nieuw(aantal, maxRondes) {
  T.S = T.nieuweStand('p0');
  for (let i = 0; i < aantal; i++) T.handel('p' + i, { t: 'join', name: 'Speler' + i });
  if (maxRondes != null) T.handel('p0', { t: 'instel', maxRondes });
  T.handel('p0', { t: 'start' });
  return T.S;
}
// vaste uitkomsten voor Math.random zolang fn loopt (dobbelstenen: gooi(3, 4))
function metToeval(rij, fn) {
  const echt = Math.random; let n = 0;
  Math.random = () => rij[n++ % rij.length];
  try { return fn(); } finally { Math.random = echt; }
}
const gooi = (pid, d1, d2) => metToeval([(d1 - 0.5) / 6, (d2 - 0.5) / 6, 0.5], () => T.handel(pid, { t: 'roll' }));
const P = n => T.S.players[n];
// een beurt waarin niets gebeurt: op bezoek bij de afwas
const rustig = pid => { T.S.players.find(p => p.id === pid).pos = C.afwasVak - 3; gooi(pid, 1, 2); T.handel(pid, { t: 'end' }); };
const vakkenVan = pid => Object.keys(T.S.owner).filter(i => T.S.owner[i] === pid).map(Number);
const geef = (pid, ...vakken) => vakken.forEach(i => { T.S.owner[i] = pid; });
const eersteVan = g => C.vakken.map((v, i) => i).filter(i => C.vakken[i].groep === g);

// ---------------------------------------------------------------- 1. losse regels
function regelTests() {
  let S;
  const A = eersteVan('A'), F = eersteVan('F');

  // lobby: alleen de spelleider stelt het aantal rondes in
  T.S = T.nieuweStand('p0');
  T.handel('p0', { t: 'join', name: '  <b>Anna</b> met een veel te lange naam ' }); T.handel('p1', { t: 'join', name: 'Bob' });
  eis(T.S.maxRondes === C.maxRondes && T.S.ronde === 1, 'lobby: standaard rondelimiet uit config');
  eis(P(0).name.length <= 16 && !/[<>]/.test(P(0).name), 'lobby: naam wordt ingekort en ontdaan van html');
  T.handel('p1', { t: 'instel', maxRondes: 3 }); eis(T.S.maxRondes === C.maxRondes, 'instel: een gewone speler mag de rondes niet kiezen');
  T.handel('p0', { t: 'instel', maxRondes: 2.5 }); T.handel('p0', { t: 'instel', maxRondes: -1 }); T.handel('p0', { t: 'instel', maxRondes: '8' });
  eis(T.S.maxRondes === C.maxRondes, 'instel: alleen hele getallen vanaf 0');
  T.handel('p0', { t: 'instel', maxRondes: 3 }); eis(T.S.maxRondes === 3, 'instel: spelleider kiest 3 rondes');
  T.handel('p1', { t: 'start' }); eis(T.S.phase === 'lobby', 'start: alleen de spelleider');
  T.handel('p0', { t: 'start' }); eis(T.S.phase === 'play', 'start');
  controleer('lobby');

  // rondes tellen en einde op vermogen; in de laatste ronde dubbele huur
  S = nieuw(2, 2);
  geef('p1', 3); P(1).cash -= 60;
  const kaal = T.huur(S, 3);
  gooi('p0', 1, 2); eis(P(0).cash === C.startGeld - kaal, 'huur: gewone huur in ronde 1');
  T.handel('p0', { t: 'end' }); eis(T.S.ronde === 1 && T.S.turn === 1, 'ronde: nog ronde 1 bij de tweede speler');
  rustig('p1');
  eis(T.S.ronde === 2 && T.huur(T.S, 3) === 2 * kaal, 'ronde 2 is de laatste: dubbele huur');
  T.handel('p0', { t: 'instel', maxRondes: 1 }); eis(T.S.maxRondes === 2, 'instel: limiet kan niet voor de huidige ronde komen te liggen');
  rustig('p0'); rustig('p1');
  S = T.S;
  eis(S.phase === 'end' && S.ronde === 2, 'rondelimiet: spel eindigt na de laatste ronde');
  eis(S.winner === 'Speler1' && S.eind[0].w === T.vermogen(S, 'p1') && S.eind[0].w > S.eind[1].w, 'rondelimiet: de rijkste wint (geld + bezit)');
  controleer('rondelimiet');
  T.handel('p0', { t: 'opnieuw' });
  eis(T.S.phase === 'lobby' && T.S.maxRondes === 2 && T.S.ronde === 1 && !Object.keys(T.S.owner).length && P(1).cash === C.startGeld, 'opnieuw: schone lei, zelfde rondelimiet');

  // zonder rondelimiet wordt de huur elke tien rondes een keer hoger, zodat ook dat spel eindigt
  S = nieuw(2, 0); geef('p1', 3);
  const h1 = T.huur(S, 3);
  S.ronde = C.duurderPer; eis(T.huurKeer(S) === 1 && T.huur(S, 3) === h1, 'duurder: de eerste tien rondes gewone huur');
  S.ronde = C.duurderPer + 1; eis(T.huurKeer(S) === 2 && T.huur(S, 3) === 2 * h1, 'duurder: daarna dubbel');
  S.ronde = 2 * C.duurderPer + 1; eis(T.huur(S, 3) === 3 * h1, 'duurder: en dan driedubbel');
  S.maxRondes = 99; eis(T.huurKeer(S) === 1, 'duurder: niet in een spel met rondelimiet');

  S = nieuw(2, 0);
  geef('p0', A[0], A[1]); S.level[A[0]] = 2;
  eis(T.vermogen(S, 'p0') === C.startGeld + C.vakken[A[0]].prijs + C.vakken[A[1]].prijs + 2 * C.groepen.A.upgrade, 'vermogen: geld + plekken + slingers');
  eis(T.verkoopWaarde(S, 'p0') === (C.vakken[A[0]].prijs + C.vakken[A[1]].prijs) / 2 + C.groepen.A.upgrade, 'verkoopwaarde: de helft van alles');

  // slingers: vanaf twee plekken van een kleur; verkopen en ruilen kan pas als de eigen slingers weg zijn
  S = nieuw(3, 0);
  geef('p0', A[0]); geef('p2', A[2]);
  S.stage = 'done';
  T.handel('p0', { t: 'upgrade', i: A[0] }); eis(!S.level[A[0]], 'slinger: niet met maar een plek van de kleur');
  geef('p0', A[1]);
  T.handel('p0', { t: 'upgrade', i: A[0] }); eis(S.level[A[0]] === 1 && P(0).cash === C.startGeld - C.groepen.A.upgrade, 'slinger: wel met twee plekken');
  T.handel('p0', { t: 'upgrade', i: String(A[0]) }); eis(S.level[A[0]] === 1, 'slinger: vaknummer moet een getal zijn');
  T.handel('p0', { t: 'sell', i: A[1] }); eis(S.owner[A[1]] === 'p0', 'verkopen: niet zolang er eigen slingers in de kleur hangen');
  eis(!T.ruilbaar(S, A[1], 'p0') && T.ruilbaar(S, A[2], 'p2'), 'ruilen: de derde eigenaar zit niet vast aan andermans slingers');
  T.handel('p0', { t: 'ruil', to: 'p2', give: [], get: [A[2]], mg: 100, mv: 0 }); T.handel('p2', { t: 'ruilja' });
  eis(S.owner[A[2]] === 'p0' && P(2).cash === C.startGeld + 100 && T.groepVol(S, A[0]), 'ruilen: plek tegen geld');
  T.handel('p0', { t: 'sell', i: A[0] }); eis(!S.level[A[0]] && S.owner[A[0]] === 'p0', 'verkopen: eerst gaat de slinger weg');
  T.handel('p0', { t: 'sell', i: A[0] }); eis(S.owner[A[0]] == null, 'verkopen: daarna de plek');
  controleer('slingers');

  // failliet door huur: de plekken gaan naar de schuldeiser (zonder slingers); zonder rondelimiet lig je eruit
  S = nieuw(3, 0);
  geef('p1', F[0], F[1]); S.level[F[0]] = 4; geef('p0', A[0], A[1]); S.level[A[0]] = 1;
  P(0).cash = 50; P(0).pos = F[0] - 3;
  gooi('p0', 1, 2);
  eis(P(0).cash < 0 && P(0).schuld === 'p1', 'schuld: onthouden aan wie');
  T.handel('p0', { t: 'end' }); eis(T.S.turn === 0, 'schuld: je beurt kan niet klaar zolang je rood staat');
  T.handel('p0', { t: 'bankrupt' });
  eis(P(0).bankrupt && S.owner[A[0]] === 'p1' && S.owner[A[1]] === 'p1' && !S.level[A[0]] && S.level[F[0]] === 4, 'failliet: plekken naar de schuldeiser, slingers opgeruimd');
  eis(S.phase === 'play' && S.turn === 1, 'failliet: de volgende is aan de beurt');
  controleer('failliet');
  // failliet door de bank (belasting): plekken worden weer vrij; de laatste speler wint
  const bel = C.vakken.findIndex(v => v.type === 'belasting');
  P(1).cash = 10; P(1).pos = bel - 3; gooi('p1', 1, 2);
  eis(P(1).cash < 0 && P(1).schuld == null, 'schuld aan de bank');
  T.handel('p1', { t: 'bankrupt' });
  eis(!Object.keys(S.owner).length && S.phase === 'end' && S.winner === 'Speler2' && S.eind[2].uit, 'failliet aan de bank: plekken vrij, laatste speler wint');
  controleer('knock-out');

  // met rondelimiet: geen uitschakeling maar een doorstart
  S = nieuw(2, 10);
  geef('p1', F[0], F[1]); S.level[F[0]] = 4; geef('p0', A[0]);
  P(0).cash = 50; P(0).pos = F[0] - 3; gooi('p0', 1, 2);
  T.handel('p0', { t: 'bankrupt' });
  eis(!P(0).bankrupt && P(0).cash === C.doorstart && P(0).door === 1 && S.owner[A[0]] === 'p1' && S.phase === 'play' && S.turn === 1, 'doorstart: blijft meedoen met een klein bedrag');
  controleer('doorstart');

  // spelleider dwingt een beurt af: een schuld wordt eerst afgelost door te verkopen
  S = nieuw(3, 10);
  geef('p1', A[0], A[1], F[0]); S.level[A[0]] = 2; P(1).cash = -100; S.turn = 1; S.stage = 'done';
  T.handel('p2', { t: 'force' }); eis(S.turn === 1, 'force: alleen de spelleider');
  T.handel('p0', { t: 'force' });
  eis(P(1).cash >= 0 && S.turn === 2 && !P(1).door && S.owner[F[0]] === 'p1', 'force: verkoopt net genoeg (slingers en goedkoopste plekken eerst)');
  controleer('force');

  // wie weg is houdt het spel niet op
  S = nieuw(3, 0);
  T.handel('p1', { t: 'weg' });
  rustig('p0');
  eis(S.turn === 2, 'weg: een speler die er niet is wordt overgeslagen');
  T.handel('p2', { t: 'weg' });
  eis(S.turn === 2 && S.stage === 'roll', 'weg: met maar een speler over wacht het spel');
  T.handel('p1', { t: 'join', name: 'x' });
  eis(P(1).on && P(1).name === 'Speler1' && S.turn === 0, 'terug: naam blijft; de beurt van wie nog weg is gaat door');
  T.handel('p2', { t: 'join' });
  P(0).pos = 16; gooi('p0', 1, 2); T.handel('p0', { t: 'pass' });
  eis(S.stage === 'veiling', 'veiling start');
  T.handel('p1', { t: 'bod', n: 10 }); T.handel('p0', { t: 'veilpas' }); T.handel('p2', { t: 'weg' });
  eis(!S.auction && S.owner[P(0).pos] === 'p1', 'veiling: wie weg is valt af, zodat de veiling niet blijft hangen');
  controleer('weg');

  // afwasdienst afkopen
  S = nieuw(2, 0);
  const corvee = C.vakken.findIndex(v => v.type === 'naarafwas');
  P(0).pos = corvee - 3; gooi('p0', 1, 2);
  eis(P(0).skip === 1 && P(0).pos === C.afwasVak, 'afwas: beurt overslaan');
  T.handel('p1', { t: 'afkoop' }); eis(S.pot === 0, 'afkoop: alleen wie moet afwassen');
  T.handel('p0', { t: 'afkoop' });
  eis(P(0).skip === 0 && S.pot === C.afkoop && P(0).cash === C.startGeld - C.afkoop, 'afkoop: geld in de cadeaupot, geen beurt overslaan');
  controleer('afkoop');

  // hekkensluiter krijgt steun bij Start
  S = nieuw(2, 0);
  P(0).cash = 500; P(0).pos = N - 2;
  metToeval([0.5 / 6, 1.5 / 6], () => T.handel('p0', { t: 'roll' }));      // 1 + 2: over Start naar vak 1
  eis(P(0).pos === 1 && P(0).cash === 500 + C.salaris + C.steun, 'steun: de armste krijgt extra bij Start');
  S = nieuw(2, 0); P(0).pos = N - 2; P(1).cash = 500;
  metToeval([0.5 / 6, 1.5 / 6], () => T.handel('p0', { t: 'roll' }));
  eis(P(0).cash === C.startGeld + C.salaris, 'steun: de rijkste niet');

  // kaarten: elke kaart een keer voor er opnieuw geschud wordt, en nooit twee keer dezelfde achter elkaar
  S = nieuw(2, 0);
  const kv = C.vakken.findIndex(v => v.type === 'kaart'), stapel = C.vakken[kv].stapel, aantal = C.kaarten[stapel].length, gezien = [];
  for (let n = 0; n < aantal * 6; n++) {
    S.players.forEach(p => { p.cash = 5000; p.skip = 0; }); S.turn = 0; S.stage = 'roll'; S.doubles = 0; S.auction = null;
    P(0).pos = (kv - 3 + N) % N;
    const seq = S.cardSeq;
    metToeval([0.5 / 6, 1.5 / 6, Math.random(), Math.random(), Math.random(), Math.random(), Math.random(), Math.random(), Math.random()], () => T.handel('p0', { t: 'roll' }));
    eis(S.cardSeq > seq, 'kaart: landen op een kaartvak trekt een kaart');
    if (S.card.stapel === stapel) gezien.push(S.card.i);
    controleer('kaarten');
  }
  eis(gezien.every((i, n) => !n || gezien[n - 1] !== i), 'kaarten: nooit twee keer dezelfde achter elkaar');
  eis(new Set(gezien.slice(0, aantal)).size === aantal, 'kaarten: de hele stapel komt voorbij voor er opnieuw geschud wordt');

  // spelleider stopt het spel
  S = nieuw(3, 0); P(2).cash += 1;
  T.handel('p1', { t: 'stop' }); eis(S.phase === 'play', 'stop: alleen de spelleider');
  T.handel('p0', { t: 'stop' }); eis(S.phase === 'end' && S.winner === 'Speler2', 'stop: de rijkste van dat moment wint');
  controleer('stop');

  // een bewaard spel van een oudere versie (zonder de nieuwe velden) speelt gewoon verder
  S = nieuw(2, 5);
  ['ronde', 'maxRondes', 'stapels', 'eind'].forEach(k => { delete S[k]; });
  P(0).pos = kv - 3; gooi('p0', 1, 2);
  eis(T.S.rollSeq === 1 && T.S.maxRondes === 0 && T.S.ronde === 1, 'oud spel: ontbrekende velden worden aangevuld, zonder rondelimiet');
  controleer('oud spel');
}

// ---------------------------------------------------------------- 2. potjes met automatische spelers
// De automaat speelt ongeveer zoals een mens: koopt meestal, hangt slingers op als er geld over is,
// probeert af en toe een tweede plek van een kleur te kopen van een ander en verkoopt alleen bij schuld.
function botZet(nr, tel) {
  const S = T.S, c = S.players[S.turn], r = Math.random();
  S.players.forEach(p => { if (p.skip && Math.random() < 0.3) T.handel(p.id, { t: 'afkoop' }); });
  if (S.stage === 'roll') {
    if (r < 0.15 && !S.trade) {
      const wil = Object.keys(S.owner).map(Number).find(i => S.owner[i] !== c.id && C.vakken[i].groep && T.ruilbaar(S, i, S.owner[i])
        && vakkenVan(c.id).some(j => C.vakken[j].groep === C.vakken[i].groep) && c.cash > C.vakken[i].prijs * 2);
      if (wil != null) {
        T.handel(c.id, { t: 'ruil', to: S.owner[wil], give: [], get: [wil], mg: Math.round(C.vakken[wil].prijs * 1.5), mv: 0 });
        if (T.S.trade) { tel.ruilen++; T.handel(T.S.trade.to, { t: Math.random() < 0.5 ? 'ruilja' : 'ruilnee' }); }
      }
    }
    T.handel(c.id, { t: 'roll' });
  } else if (S.stage === 'buy') T.handel(c.id, { t: r < 0.85 ? 'buy' : 'pass' });
  else if (S.stage === 'veiling') {
    tel.veilingen++;
    const grens = {};
    for (let n = 0; T.S.auction && n < 300; n++) {
      const a = T.S.auction, k = T.S.players.filter(q => !q.bankrupt && !a.uit.includes(q.id) && q.id !== a.leader);
      if (!k.length) { T.handel('p0', { t: 'force' }); break; }
      const q = kies(k);
      grens[q.id] = grens[q.id] || C.vakken[a.i].prijs * (0.3 + Math.random());
      T.handel(q.id, a.bid < grens[q.id] ? { t: 'bod', n: kies([10, 50, 100]) } : { t: 'veilpas' });
    }
    eis(!T.S.auction, `potje ${nr}: veiling eindigt niet`);
  } else if (c.cash < 0) {
    // schuld: verkoop tot het weer klopt; lukt dat niet, dan failliet
    for (let n = 0; c.cash < 0 && n < 100; n++) {
      const voor = c.cash;
      vakkenVan(c.id).sort((a, b) => (S.level[b] || 0) - (S.level[a] || 0) || C.vakken[a].prijs - C.vakken[b].prijs).some(i => (T.handel(c.id, { t: 'sell', i }), c.cash !== voor));
      if (c.cash === voor) break;
    }
    if (c.cash < 0) { tel.failliet++; T.handel(c.id, { t: 'bankrupt' }); } else T.handel(c.id, { t: 'end' });
  } else {
    vakkenVan(c.id).filter(i => T.magVersieren(S, i)).sort((a, b) => C.vakken[b].prijs - C.vakken[a].prijs).forEach(i => {
      while ((S.level[i] || 0) < 4 && c.cash - C.groepen[C.vakken[i].groep].upgrade >= 250 && Math.random() < 0.8) T.handel(c.id, { t: 'upgrade', i });
    });
    T.handel(c.id, { t: 'end' });
  }
}
function potje(aantal, nr, maxRondes) {
  nieuw(aantal, maxRondes);
  const tel = { aantal, zetten: 0, beurten: 0, veilingen: 0, ruilen: 0, failliet: 0 };
  let vorige = -1;
  while (T.S.phase === 'play' && tel.zetten < 30000 && fouten <= 5) {
    tel.zetten++;
    if (T.S.turn !== vorige) { tel.beurten++; vorige = T.S.turn; }
    botZet(nr, tel);
    if (!MEET || tel.zetten % 25 === 0) controleer(`potje ${nr} (${aantal} spelers) zet ${tel.zetten}`);      // bij meten telt snelheid
  }
  const S = T.S;
  return { ...tel, rondes: S.ronde, uitgespeeld: S.phase === 'end', slingers: Object.values(S.level).reduce((s, l) => s + l, 0),
    vrij: C.vakken.filter((v, i) => v.prijs && S.owner[i] == null).length, door: S.players.reduce((s, p) => s + (p.door || 0), 0),
    kloof: S.eind ? S.eind[0].w - S.eind.filter(e => !e.uit).pop().w : 0 };
}
function reeks(aantalPotjes, maxRondes) {
  const uit = [];
  for (let n = 0; n < aantalPotjes && fouten <= 5; n++) uit.push(potje(2 + n % 5, n, maxRondes));
  return uit;
}
function tabel(uit, titel) {
  const med = (l, q = 0.5) => l.length ? Math.round([...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))]) : '-';
  console.log(titel);
  for (let a = 2; a <= 6; a++) {
    const k = uit.filter(x => x.aantal === a), af = k.filter(x => x.uitgespeeld);
    console.log(`  ${a} spelers: ${af.length}/${k.length} uitgespeeld | rondes mediaan ${med(af.map(x => x.rondes))}, 9 op de 10 binnen ${med(af.map(x => x.rondes), 0.9)}, langste ${med(af.map(x => x.rondes), 1)}`
      + ` | beurten mediaan ${med(af.map(x => x.beurten))} | slingers ${med(k.map(x => x.slingers))}, vrije plekken ${med(k.map(x => x.vrij))}, faillissementen ${med(k.map(x => x.failliet + x.door), 0.9)} (9/10), verschil eerste-laatste ${med(af.map(x => x.kloof))}`);
  }
}

// ---------------------------------------------------------------- 3. onzin-acties
const ROMMEL = [undefined, null, 0, -1, 1, 3, 1.5, NaN, Infinity, -Infinity, 1e9, '', 'x', '5', '__proto__', 'constructor', 'toString', [], {}, [1, 2], [-1, 99, 'a', null, 1.5],
  { t: 'roll' }, true, false, 31, 32, 'p0', 'p1', 'A'.repeat(500), '<img src=x onerror=alert(1)>'];
const ACTIES = ['join', 'weg', 'instel', 'start', 'roll', 'buy', 'pass', 'bod', 'veilpas', 'upgrade', 'sell', 'afkoop', 'end', 'ruil', 'ruilja', 'ruilnee', 'bankrupt', 'force', 'stop', 'opnieuw'];
function rommelActie() {
  const r = Math.random();
  if (r < 0.04) return kies(ROMMEL);
  const vak = () => Math.random() < 0.7 ? Math.floor(Math.random() * N) : kies(ROMMEL);
  const lijst = () => Math.random() < 0.7 ? Array.from({ length: Math.floor(Math.random() * 3) }, vak) : kies(ROMMEL);
  const bedrag = () => Math.random() < 0.7 ? Math.floor(Math.random() * 300) : kies(ROMMEL);
  const a = { t: Math.random() < 0.95 ? kies(ACTIES) : kies(ROMMEL) };
  if (Math.random() < 0.8) a.i = vak();
  if (Math.random() < 0.8) a.n = Math.random() < 0.7 ? kies([10, 50, 100]) : kies(ROMMEL);
  if (Math.random() < 0.8) a.to = Math.random() < 0.7 ? 'p' + Math.floor(Math.random() * 7) : kies(ROMMEL);
  if (Math.random() < 0.8) { a.give = lijst(); a.get = lijst(); a.mg = bedrag(); a.mv = bedrag(); }
  if (Math.random() < 0.5) a.name = kies(ROMMEL);
  if (Math.random() < 0.5) a.maxRondes = Math.random() < 0.6 ? Math.floor(Math.random() * 30) : kies(ROMMEL);
  // einde-acties van de spelleider komen minder vaak door, anders komt geen potje op gang
  if ((a.t === 'stop' || a.t === 'opnieuw') && Math.random() < 0.9) a.t = 'end';
  return a;
}
function rommelTest(rondes) {
  const tel = { veilingen: 0, ruilen: 0, failliet: 0 };
  let acties = 0, gegooid = 0, klaar = 0;
  for (let n = 0; n < rondes && fouten <= 5; n++) {
    T.S = T.nieuweStand('p0'); T.S.code = 'TEST1';
    const aantal = 2 + n % 5;
    for (let i = 0; i < aantal; i++) T.handel('p' + i, { t: 'join', name: 'Speler' + i });
    for (let z = 0; z < 4000 && fouten <= 5; z++) {
      const r = Math.random(), voor = T.S.rollSeq;
      try {
        if (T.S.phase === 'lobby' && r < 0.2) T.handel('p0', { t: 'start' });
        else if (T.S.phase === 'play' && r < 0.45) botZet('rommel', tel);           // gewone zetten, zodat het spel ook vordert
        else { acties++; T.handel(Math.random() < 0.85 ? 'p' + Math.floor(Math.random() * 7) : kies(ROMMEL), rommelActie()); }
      } catch (e) { eis(false, `onzin-actie laat handel() vastlopen: ${e.stack}`); }
      if (T.S.rollSeq > voor) gegooid++;
      if (T.S.phase === 'end') klaar++;
      controleer(`onzin ${n}/${z}`);
    }
  }
  return { acties, gegooid, klaar };
}

// ---------------------------------------------------------------- uitvoeren
regelTests();
console.log(fouten ? 'Losse regels: FOUTEN' : 'Losse regels: in orde');
const std = C.maxRondes, metLimiet = reeks(MEET ? 500 : 60, std), zonder = reeks(MEET ? 500 : 40, 0);
eis(metLimiet.every(x => x.uitgespeeld && x.rondes <= std), `een potje met ${std} rondes is niet binnen die rondes geeindigd`);
eis(metLimiet.every(x => x.failliet === x.door), 'met rondelimiet ligt niemand uit het spel: elk faillissement is een doorstart');
eis(zonder.every(x => x.uitgespeeld && x.rondes <= 150), 'een potje zonder rondelimiet eindigt niet (de oplopende huur moet daarvoor zorgen)');
tabel(metLimiet, `${metLimiet.length} potjes met de standaard rondelimiet (${std} rondes):`);
tabel(zonder, `${zonder.length} potjes zonder rondelimiet (doorspelen tot er een speler over is):`);
const alle = [...metLimiet, ...zonder], gem = k => Math.round(alle.reduce((s, x) => s + x[k], 0) / alle.length);
console.log(`Gemiddeld per potje: ${gem('zetten')} acties, ${gem('veilingen')} veilingen, ${gem('ruilen')} ruilvoorstellen`);
const rm = rommelTest(MEET ? 60 : 25);
eis(rm.gegooid > 500, 'onzin-test: het spel kwam niet op gang');
console.log(`Onzin-test: ${rm.acties} willekeurige en kapotte acties tussen ${rm.gegooid} worpen door; de stand bleef geldig`);
eis(verstuurd > 0, 'sync() wordt nooit aangeroepen');
console.log(fouten ? `${fouten} FOUTEN` : 'Alles in orde');
process.exit(fouten ? 1 : 0);
