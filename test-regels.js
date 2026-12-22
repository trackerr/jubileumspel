// Test voor de spelregels. Draaien met:  node test-regels.js
//  1. losse regels: elke regel apart, met vaste dobbelstenen
//  2. potjes met automatische spelers: de spelstand blijft kloppen en elk potje met rondelimiet eindigt
//  3. onzin-acties: willekeurige en kapotte invoer van (on)bekende spelers mag de stand nooit stukmaken
//  4. andere borden: 24, 32 en 40 vakken, willekeurige maar geldige indelingen, ongeldige borden en eigen spelers
// Spelduur meten (tabel per spelersaantal):  node test-regels.js meet
// Andere getallen uitproberen zonder config.js te wijzigen:  JUB_CFG='{"salaris":150}' node test-regels.js meet
// Een ander bord meten (het voorstel uit bordregels.js):      JUB_BORD=40 node test-regels.js meet
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, localStorage: {}, console, Math, JSON, Object, Array, Number, String, Set, Map };
ctx.sync = () => { verstuurd++; };         // in de browser verstuurt dit de stand; hier tellen we alleen
let verstuurd = 0;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/config.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(__dirname + '/bordregels.js', 'utf8'), ctx);
ctx.BORD = ctx.window.BORD;
vm.runInContext(fs.readFileSync(__dirname + '/regels.js', 'utf8') +
  '\nthis.T = { get S() { return S; }, set S(x) { S = x; }, C, handel, nieuweStand, huur, huurKeer, vermogen, verkoopWaarde, magVersieren, groepVol, ruilbaar, schoon, GEBEURTENISSEN, TROEVEN, MAX_TROEF, magTroef, troefDoelen, geefTroef, koopPrijs, slingerKost, uitkoopPrijs, quizVragen, uitBak, nieuweGebeurtenis, startMini, troevenMee, gebeurtenissenMee, minisMee, kaartTekst, get N() { return N; }, zetEditie, bordMerk, pastOpBord, get bordFout() { return bordFout; } };', ctx);
const { T, BORD } = ctx, C = T.C;
if (process.env.JUB_BORD) T.zetEditie(BORD.voorstel(+process.env.JUB_BORD));
let N = T.N;
if (process.env.JUB_CFG) {
  const { huurKeer, ...rest } = JSON.parse(process.env.JUB_CFG);      // huurKeer: alle kale huren zoveel keer
  Object.assign(C, rest);
  if (huurKeer) C.vakken.forEach(v => { if (v.huur) v.huur = Math.round(v.huur * huurKeer); });
}
const MEET = process.argv.includes('meet');
let fouten = 0;
const eis = (ok, tekst) => { if (!ok) { fouten++; if (fouten <= 25) console.log('FOUT:', tekst); } };
// Elke actie in deze test loopt via deze bewaker: wat S.fx over de laatste actie zegt, moet precies kloppen met
// wat er in de kassen veranderd is. Verandert er geld, dan hoort er een nieuw lijstje te zijn; anders blijft het oude staan.
const echteHandel = T.handel;
let fxActies = 0;
T.handel = (pid, a) => {
  const voor = T.S, kas = Object.create(null), seq = voor && voor.fx ? voor.fx.seq : 0;
  if (voor) voor.players.forEach(p => { kas[p.id] = p.cash; });
  echteHandel(pid, a);
  const S = T.S;
  if (!voor || !S || S !== voor) return;                       // 'opnieuw' begint met een schone stand
  const nieuw = S.fx && S.fx.seq !== seq, lijst = nieuw ? S.fx.lijst : [];
  if (nieuw) { fxActies++; eis(S.fx.seq === seq + 1 && lijst.length > 0 && lijst.length <= 20, 'fx: volgnummer en lengte'); }
  lijst.forEach(e => eis(typeof e.r === 'string' && Number.isFinite(e.d) && e.d !== 0 && S.players.some(p => p.id === e.pid)
    && (!('van' in e) || S.players.some(p => p.id === e.van)) && (!('vak' in e) || !!C.vakken[e.vak]), `fx: regel ${JSON.stringify(e)}`));
  if (lijst.length < 20) S.players.forEach(p => {
    if (!(p.id in kas)) return;
    const som = lijst.filter(e => e.pid === p.id).reduce((t, e) => t + e.d, 0);
    eis(som === p.cash - kas[p.id], `fx: ${p.name} ging van ${kas[p.id]} naar ${p.cash} maar het lijstje telt op tot ${som} (actie ${JSON.stringify(a)})`);
  });
};
T.handel.mis = 0;
Object.defineProperty(T.handel, 'mis', { get: () => echteHandel.mis });
Object.defineProperty(T.handel, 'fout', { get: () => echteHandel.fout });
const kies = l => l[Math.floor(Math.random() * l.length)];
const FASES = ['roll', 'buy', 'veiling', 'done', 'mini'];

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
  if (S.zet) eis(S.zet.seq <= S.rollSeq && Number.isInteger(S.zet.van) && Number.isInteger(S.zet.stappen) && S.zet.stappen >= 0 && S.zet.stappen <= 12 && Array.isArray(S.zet.via) && S.zet.via.length <= 7
    && S.zet.via.every(x => (Number.isInteger(x.naar) && !!C.vakken[x.naar]) !== (Number.isInteger(x.stappen) && x.stappen !== 0) && ['kaart', 'afwas'].includes(x.hoe)), `${tag}: pionroute ${JSON.stringify(S.zet)}`);
  S.players.forEach(p => eis(Array.isArray(p.troef) && p.troef.length <= T.MAX_TROEF && p.troef.every(id => T.TROEVEN[id]) && (p.keuze === undefined || (Number.isInteger(p.keuze) && p.keuze >= 2 && p.keuze <= 12)), `${tag}: troeven van ${p.name}: ${JSON.stringify(p.troef)}`));
  if (S.gebeurtenis) eis(!!T.GEBEURTENISSEN[S.gebeurtenis.id] && S.gebeurtenis.ronde === S.ronde && S.ronde >= 2, `${tag}: gebeurtenis ${JSON.stringify(S.gebeurtenis)}`);
  if (S.mini) {
    const m = S.mini;
    eis(m.seq === S.miniSeq && ['quiz', 'kaarsjes', 'stop', 'onthoud', 'ballon'].includes(m.soort) && Number.isInteger(m.seed) && m.duur > 0, `${tag}: minispel ${JSON.stringify(m)}`);
    eis(Object.entries(m.klaar).every(([id, n]) => S.players.some(p => p.id === id) && Number.isInteger(n) && n >= 0 && n <= 100), `${tag}: scores ${JSON.stringify(m.klaar)}`);
    if (m.soort === 'quiz') eis(typeof m.data.vraag === 'string' && m.data.opties.length >= 2 && m.data.opties.length <= 4 && !!m.data.opties[m.data.goed], `${tag}: quizvraag`);
    if (m.uitslag) eis(m.uitslag.length === S.players.filter(p => !p.bankrupt).length && m.uitslag.every((u, n) => u.prijs >= 0 && (!n || m.uitslag[n - 1].score >= u.score)), `${tag}: uitslag`);
    // niemand mag een minispel blokkeren: is iedereen die er is binnen, dan is er een uitslag
    else eis(S.players.some(p => !p.bankrupt && p.on && !(p.id in m.klaar)), `${tag}: minispel wacht op niemand`);
  }
  if (S.auction) eis(Number.isInteger(S.auction.n) && S.auction.rest > 0, `${tag}: teller van de veiling`);
  if (S.phase === 'play') {
    const cur = S.players[S.turn];
    eis(cur && !cur.bankrupt, `${tag}: de speler aan de beurt doet niet mee`);
    eis(FASES.includes(S.stage), `${tag}: beurtfase ${S.stage}`);
    eis(S.players.filter(p => !p.bankrupt).length >= 2, `${tag}: spel loopt door met minder dan twee spelers`);
    eis((S.stage === 'mini') === !!S.mini, `${tag}: minispel en fase lopen niet gelijk`);
    eis((S.stage === 'veiling') === !!S.auction, `${tag}: veiling en veilingfase lopen niet gelijk`);
    if (S.stage === 'buy') eis(S.owner[cur.pos] == null && C.vakken[cur.pos].prijs > 0, `${tag}: koopfase op een vak dat niet te koop is`);
    if (S.auction) eis(S.owner[S.auction.i] == null && Number.isFinite(S.auction.bid) && Array.isArray(S.auction.uit), `${tag}: veiling`);
    if (S.trade) eis(S.trade.from === cur.id && S.players.some(p => p.id === S.trade.to), `${tag}: ruilvoorstel`);
  } else eis(!S.auction && !S.trade && !S.mini, `${tag}: veiling of ruil buiten het spel`);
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

  // rondes tellen en einde op vermogen; in de laatste ronde hogere huur
  S = nieuw(2, 2);
  geef('p1', 3); P(1).cash -= 60;
  const kaal = T.huur(S, 3);
  gooi('p0', 1, 2); eis(P(0).cash === C.startGeld - kaal, 'huur: gewone huur in ronde 1');
  T.handel('p0', { t: 'end' }); eis(T.S.ronde === 1 && T.S.turn === 1, 'ronde: nog ronde 1 bij de tweede speler');
  rustig('p1');
  eis(T.S.ronde === 2 && T.huur(T.S, 3) === C.finaleHuur * kaal, 'ronde 2 is de laatste: hogere huur');
  T.handel('p0', { t: 'instel', maxRondes: 1 }); eis(T.S.maxRondes === 2, 'instel: limiet kan niet voor de huidige ronde komen te liggen');
  rustig('p0'); rustig('p1');
  S = T.S;
  eis(S.phase === 'end' && S.ronde === 2, 'rondelimiet: spel eindigt na de laatste ronde');
  eis(S.winner === 'Speler1' && S.eind[0].w === T.vermogen(S, 'p1') && S.eind[0].w > S.eind[1].w, 'rondelimiet: de rijkste wint (geld + bezit)');
  controleer('rondelimiet');
  T.handel('p0', { t: 'opnieuw' });
  eis(T.S.phase === 'lobby' && T.S.maxRondes === 2 && T.S.ronde === 1 && !Object.keys(T.S.owner).length && P(1).cash === C.startGeld, 'opnieuw: schone lei, zelfde rondelimiet');

  // zonder rondelimiet wordt de huur elke paar rondes een keer hoger, zodat ook dat spel eindigt
  S = nieuw(2, 0); geef('p1', 3);
  const h1 = T.huur(S, 3);
  S.ronde = C.duurderPer; eis(T.huurKeer(S) === 1 && T.huur(S, 3) === h1, 'duurder: de eerste rondes gewone huur');
  S.ronde = C.duurderPer + 1; eis(T.huurKeer(S) === 2 && T.huur(S, 3) === 2 * h1, 'duurder: daarna dubbel');
  S.ronde = 2 * C.duurderPer + 1; eis(T.huur(S, 3) === 4 * h1, 'duurder: en dan vier keer');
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

  // pionroute (S.zet): waar de pion begon, hoeveel vakken hij loopt en welke sprongen daarna komen.
  // Het einde van de route moet altijd het vak zijn waar de speler echt staat.
  const eindVan = z => z.via.reduce((pos, x) => 'naar' in x ? x.naar : ((pos + x.stappen) % N + N) % N, (z.van + z.stappen) % N);
  const metKaart = (stapelNaam, kies2) => {            // legt de gevraagde kaart bovenop en laat p0 op een kaartvak van die stapel landen
    S = nieuw(2, 0); P(0).cash = P(1).cash = 5000;
    const vak = C.vakken.findIndex(v => v.type === 'kaart' && v.stapel === stapelNaam), nr = C.kaarten[stapelNaam].findIndex(kies2);
    S.stapels[stapelNaam] = [nr]; P(0).pos = (vak - 3 + N) % N; gooi('p0', 1, 2);
    return { vak, nr, z: T.S.zet };
  };
  S = nieuw(2, 0); P(0).pos = C.afwasVak - 3; gooi('p0', 1, 2);
  eis(JSON.stringify(S.zet) === JSON.stringify({ seq: 1, pid: 'p0', van: C.afwasVak - 3, stappen: 3, via: [] }), 'route: gewone worp is alleen lopen');
  T.handel('p0', { t: 'end' }); eis(S.zet.seq === 1 && S.zet.pid === 'p0', 'route: blijft staan tot de volgende worp');
  P(1).pos = corvee - 3; gooi('p1', 1, 2);
  eis(S.zet.seq === 2 && S.zet.pid === 'p1' && S.zet.van === corvee - 3 && S.zet.stappen === 3 && JSON.stringify(S.zet.via) === JSON.stringify([{ naar: C.afwasVak, hoe: 'afwas' }]), 'route: corvee-vak geeft een sprong naar de afwas');
  S = nieuw(2, 0); S.doubles = 2; P(0).pos = 5; gooi('p0', 4, 4);
  eis(S.zet.stappen === 0 && S.zet.van === 5 && S.zet.via.length === 1 && S.zet.via[0].naar === C.afwasVak && S.zet.via[0].hoe === 'afwas' && P(0).pos === C.afwasVak, 'route: drie keer dubbel gaat zonder lopen naar de afwas');
  let rt = metKaart('herinnering', k => k.afwas);
  eis(rt.z.stappen === 3 && rt.z.via.length === 1 && rt.z.via[0].hoe === 'afwas' && rt.z.via[0].naar === C.afwasVak && rt.z.via[0].kaart[0] === 'herinnering' && rt.z.via[0].kaart[1] === rt.nr, 'route: afwaskaart');
  rt = metKaart('herinnering', k => k.naar === 16);
  eis(rt.z.via.length === 1 && rt.z.via[0].naar === 16 && rt.z.via[0].hoe === 'kaart' && rt.z.via[0].kaart[1] === rt.nr && P(0).pos === 16, 'route: kaart "ga naar"');
  rt = metKaart('verrassing', k => k.stappen === -2);
  eis(rt.z.via[0].stappen === -2 && rt.z.via[0].hoe === 'kaart' && eindVan(rt.z) === P(0).pos, 'route: kaart "ga terug"');
  rt = metKaart('herinnering', k => k.geld > 0);
  eis(rt.z.via.length === 0 && P(0).pos === rt.vak && S.card.i === rt.nr, 'route: een geldkaart verplaatst niet');
  // een kaart die naar een volgend kaartvak stuurt: de sprongen staan op volgorde
  for (let n = 0; n < 300; n++) {
    S = nieuw(2, 0); P(0).cash = P(1).cash = 5000; P(0).pos = Math.floor(Math.random() * N); T.handel('p0', { t: 'roll' });
    eis(eindVan(S.zet) === P(0).pos, `route: eindigt op ${eindVan(S.zet)} maar de pion staat op ${P(0).pos} (${JSON.stringify(S.zet)})`);
    controleer('route');
  }

  // reden per geldwijziging (S.fx): alleen van de laatste actie
  const fxVan = pid => T.S.fx.lijst.filter(e => e.pid === pid);
  S = nieuw(2, 0); geef('p1', 3);
  gooi('p0', 1, 2);
  eis(S.fx.seq === 1 && S.fx.lijst.length === 2 && JSON.stringify(fxVan('p0')[0]) === JSON.stringify({ pid: 'p0', d: -T.huur(S, 3), r: 'huur', vak: 3, van: 'p1' })
    && fxVan('p1')[0].d === T.huur(S, 3) && fxVan('p1')[0].van === 'p0', 'fx: huur staat bij de betaler en bij de ontvanger');
  T.handel('p0', { t: 'end' }); eis(S.fx.seq === 1, 'fx: een actie zonder geld laat het lijstje staan');
  P(1).pos = 2; gooi('p1', 1, 2);
  if (S.stage === 'buy') { T.handel('p1', { t: 'buy' }); eis(S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'koop' && S.fx.lijst[0].vak === 5 && S.fx.lijst[0].d === -C.vakken[5].prijs, 'fx: kopen'); }
  else eis(false, 'fx: vak 5 hoort te koop te zijn');
  S = nieuw(2, 0); P(0).cash = 500; P(0).pos = N - 2; geef('p1', 1);
  metToeval([0.5 / 6, 1.5 / 6], () => T.handel('p0', { t: 'roll' }));
  eis(fxVan('p0').map(e => e.r).join() === 'start,steun,huur' && fxVan('p0')[0].d === C.salaris && fxVan('p0')[1].d === C.steun, 'fx: Start, steun en huur in een worp staan apart');
  S = nieuw(2, 0); P(0).pos = bel - 3; gooi('p0', 1, 2);
  eis(S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'pot' && S.fx.lijst[0].d === -C.vakken[bel].bedrag && S.fx.lijst[0].vak === bel, 'fx: storten in de cadeaupot');
  const potVak = C.vakken.findIndex(v => v.type === 'pot');
  T.handel('p0', { t: 'end' }); P(1).pos = potVak - 3; gooi('p1', 1, 2);
  eis(fxVan('p1').some(e => e.r === 'pot' && e.d === C.vakken[bel].bedrag), 'fx: de cadeaupot winnen');
  rt = metKaart('herinnering', k => k.iedereen > 0);
  eis(fxVan('p0').some(e => e.r === 'kaart' && e.d > 0 && e.van === 'p1') && fxVan('p1')[0].d < 0 && fxVan('p1')[0].van === 'p0', 'fx: kaart waarbij iedereen betaalt');
  S = nieuw(2, 0); P(0).pos = corvee - 3; gooi('p0', 1, 2); T.handel('p0', { t: 'afkoop' });
  eis(S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'afkoop' && S.fx.lijst[0].d === -C.afkoop, 'fx: afkopen');
  S = nieuw(2, 0); geef('p0', A[0], A[1]); S.stage = 'done';
  T.handel('p0', { t: 'upgrade', i: A[0] }); eis(S.fx.lijst[0].r === 'slinger' && S.fx.lijst[0].vak === A[0], 'fx: slinger ophangen');
  T.handel('p0', { t: 'sell', i: A[0] }); eis(S.fx.lijst[0].r === 'verkoop' && S.fx.lijst[0].d === C.groepen.A.upgrade / 2, 'fx: verkopen');
  T.handel('p0', { t: 'ruil', to: 'p1', give: [A[1]], get: [], mg: 0, mv: 70 }); T.handel('p1', { t: 'ruilja' });
  eis(fxVan('p0')[0].r === 'ruil' && fxVan('p0')[0].d === 70 && fxVan('p0')[0].van === 'p1' && fxVan('p1')[0].d === -70, 'fx: ruilen met geld erbij');
  S = nieuw(2, 10); geef('p1', F[0], F[1]); S.level[F[0]] = 4; P(0).cash = 50; P(0).pos = F[0] - 3; gooi('p0', 1, 2);
  const rood = P(0).cash; T.handel('p0', { t: 'bankrupt' });
  eis(S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'doorstart' && S.fx.lijst[0].d === C.doorstart - rood, 'fx: doorstart');
  const fxSeq = S.fx.seq; T.handel('p0', { t: 'stop' }); T.handel('p0', { t: 'opnieuw' });
  eis(T.S.fx && T.S.fx.seq === fxSeq + 1 && !T.S.fx.lijst.length && T.S.zet === null, 'fx: na een nieuw spel loopt het volgnummer door en is het lijstje leeg');

  // veiling: elke wijziging hoogt het volgnummer op en zet de klok terug; aan het eind staat de koop in het lijstje
  S = nieuw(3, 0); P(0).pos = 16; gooi('p0', 1, 2); T.handel('p0', { t: 'pass' });
  const tijd = C.veilTijd || 20;
  eis(S.auction && S.auction.n === 0 && S.auction.rest === tijd, 'veiling: begint met volgnummer 0 en een volle klok');
  S.auction.rest = 3; T.handel('p1', { t: 'bod', n: 50 });
  eis(S.auction.n === 1 && S.auction.rest === tijd && S.auction.bid === 50, 'veiling: een bod zet de klok terug');
  S.auction.rest = 3; T.handel('p1', { t: 'bod', n: 50 }); T.handel('p1', { t: 'veilpas' }); T.handel('p9', { t: 'bod', n: 10 });
  eis(S.auction.n === 1 && S.auction.rest === 3, 'veiling: een ongeldig bod of pas verandert de klok niet');
  T.handel('p2', { t: 'veilpas' });
  eis(S.auction.n === 2 && S.auction.rest === tijd, 'veiling: passen zet de klok ook terug');
  S.auction.rest = 0; T.handel('p0', { t: 'force' });
  eis(!S.auction && S.owner[19] === 'p1' && S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'veiling' && S.fx.lijst[0].d === -50 && S.fx.lijst[0].vak === 19, 'veiling: afronden door de spelleider geeft de plek aan het hoogste bod');
  S = nieuw(2, 0); P(0).pos = 16; gooi('p0', 1, 2); T.handel('p0', { t: 'pass' }); T.handel('p0', { t: 'force' });
  eis(!S.auction && S.owner[19] == null && S.stage === 'done', 'veiling: zonder bod blijft de plek vrij als de tijd om is');
  S = nieuw(2, 0); P(0).pos = 16; P(0).cash = 15; gooi('p0', 1, 2);
  eis(S.auction && S.auction.uit.length === 0 && S.auction.n === 0, 'veiling: wie te weinig heeft om te kopen kan nog wel meebieden');
  T.handel('p1', { t: 'bod', n: 10 });
  eis(!S.auction && S.owner[19] === 'p1', 'veiling: wie het volgende bod niet kan betalen valt af');
  controleer('veiling');

  // een bewaarde veiling van voor de klok (zonder n en rest) loopt gewoon door
  S = nieuw(3, 0); P(0).pos = 16; gooi('p0', 1, 2); T.handel('p0', { t: 'pass' }); delete S.auction.n; delete S.auction.rest;
  T.handel('p1', { t: 'bod', n: 10 }); eis(S.auction.n === 1 && S.auction.rest === tijd, 'veiling: oude veiling krijgt bij het eerste bod een klok');

  // editie van een andere spelleider: een foto als data-adres mag alleen een echt plaatje zijn
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const fotoNa = foto => T.schoon({ groepen: {}, vakken: [], kaarten: { herinnering: [{ tekst: 'x', foto }] } }).kaarten.herinnering[0].foto;
  eis(fotoNa(pixel) === pixel && fotoNa(pixel.replace('png', 'jpeg')) === pixel.replace('png', 'jpeg') && fotoNa('data:image/webp;base64,AAAA') !== '', 'foto: een plaatje als data-adres blijft staan');
  eis(fotoNa('fotos/taart.jpg') === 'fotos/taart.jpg' && fotoNa('https://voorbeeld.nl/a.png') === 'https://voorbeeld.nl/a.png', 'foto: een gewoon adres blijft staan');
  ['data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,AAAA" onerror="alert(1)', 'data:image/png,ruw', ' DATA:text/html,hoi', 'data:image/png;base64,', 'data:image/png;base64,AA AA', 5, null, { a: 1 }]
    .forEach(f => eis(fotoNa(f) === '', `foto: ${JSON.stringify(f)} hoort leeg te worden`));
  eis(T.schoon({ groepen: {}, vakken: [], kaarten: { a: [null, 'x', { tekst: 'zonder foto' }], b: 'geen lijst' } }).kaarten.a[2].foto === undefined, 'foto: kaarten zonder foto en kapotte lijsten blijven heel');

  // spelleider stopt het spel
  S = nieuw(3, 0); P(2).cash += 1;
  T.handel('p1', { t: 'stop' }); eis(S.phase === 'play', 'stop: alleen de spelleider');
  T.handel('p0', { t: 'stop' }); eis(S.phase === 'end' && S.winner === 'Speler2', 'stop: de rijkste van dat moment wint');
  controleer('stop');

  // een bewaard spel van een oudere versie (zonder de nieuwe velden) speelt gewoon verder
  S = nieuw(2, 5);
  ['ronde', 'maxRondes', 'stapels', 'eind', 'zet', 'fx'].forEach(k => { delete S[k]; });
  P(0).pos = kv - 3; gooi('p0', 1, 2);
  eis(T.S.rollSeq === 1 && T.S.maxRondes === 0 && T.S.ronde === 1, 'oud spel: ontbrekende velden worden aangevuld, zonder rondelimiet');
  controleer('oud spel');
}

// ---------------------------------------------------------------- nieuw in v19: gebeurtenissen, troeven, minispelen, quiz
function nieuweTests() {
  const A = eersteVan('A'), F = eersteVan(Object.keys(C.groepen).pop()), M = C.miniPrijs;      // de goedkoopste en de duurste kleur
  let S;
  const troef = (pid, id, doel) => T.handel(pid, { t: 'troef', id, doel });
  const metTroef = (n, ...ids) => { S = nieuw(n, 12); P(0).troef = ids; return S; };
  const gebeurt = (id, ronde = 3) => { S.ronde = ronde; S.gebeurtenis = { id, ronde }; };
  const straatNa = i => { P(0).pos = (i - 3 + N) % N; gooi('p0', 1, 2); };       // p0 landt op vak i

  // tabellen: alles wat het scherm nodig heeft is er, met een plaatje dat bestaat
  const beeld = [...fs.readFileSync(__dirname + '/maker-kern.js', 'utf8').matchAll(/'([^' ]+)': '([a-z-]+)'/g)].filter(m => fs.existsSync(__dirname + '/img/vak/' + m[2] + '.webp')).map(m => m[1]);
  [T.GEBEURTENISSEN, T.TROEVEN].forEach(tab => {
    eis(Object.keys(tab).length >= 8 && Object.keys(tab).length <= 10, 'tabel: 8 tot 10 regels');
    Object.entries(tab).forEach(([id, x]) => eis(x.naam && x.tekst && x.tekst.length <= 90 && beeld.includes(x.ico), `tabel: ${id} heeft naam, korte tekst en bekend plaatje`));
  });
  Object.values(T.TROEVEN).forEach(x => eis(['voor', 'na', 'altijd'].includes(x.wanneer) && [null, 'speler', 'vak', 'getal'].includes(x.doel), 'troef: wanneer en doel'));

  // troeven: iedereen begint met een, hoogstens drie op zak, een per beurt en alleen op het goede moment
  S = nieuw(4, 12);
  eis(S.players.every(p => p.troef.length === 1), 'troef: iedereen begint met een');
  for (let n = 0; n < 5; n++) T.geefTroef(P(0));
  eis(P(0).troef.length === 3 && new Set(P(0).troef).size === 3, 'troef: hoogstens drie, geen dubbele');
  metTroef(3, 'stuur', 'vrijkaart', 'nogeen');
  eis(T.magTroef(S, 'p0', 'stuur') && !T.magTroef(S, 'p0', 'nogeen') && !T.magTroef(S, 'p1', 'stuur') && !T.magTroef(S, 'p0', 'taxi') && !T.magTroef(S, 'p0', '__proto__') && !T.magTroef(S, 'p9', 'stuur'), 'magTroef: beurt, moment en bezit');
  ['7', 1, 13, 2.5, null, undefined, NaN, [7]].forEach(d => { troef('p0', 'stuur', d); eis(P(0).troef.length === 3 && !P(0).keuze, `stuur: doel ${JSON.stringify(d)} wordt geweigerd`); });
  P(0).pos = C.afwasVak - 5; troef('p0', 'stuur', 5); eis(P(0).keuze === 5 && P(0).troef.length === 2, 'stuur: gekozen');
  troef('p0', 'vrijkaart'); eis(!P(0).vrij, 'troef: hoogstens een per beurt');
  T.handel('p0', { t: 'roll' }); eis(S.dice[0] + S.dice[1] === 5 && P(0).pos === C.afwasVak && !P(0).keuze, 'stuur: de worp is precies het gekozen aantal');
  troef('p0', 'nogeen'); eis(S.stage === 'done', 'troef: ook na de worp niet nog een tweede');
  T.handel('p0', { t: 'end' }); eis(!S.troefOp, 'troef: de volgende mag weer');
  for (let g = 2; g <= 12; g++) { metTroef(2, 'stuur'); troef('p0', 'stuur', g); T.handel('p0', { t: 'roll' }); eis(S.dice[0] + S.dice[1] === g && (g === 2 || g === 12 || S.dice[0] !== S.dice[1]) && S.dice.every(d => d >= 1 && d <= 6), `stuur: ${g}`); }

  metTroef(2, 'vrijkaart'); geef('p1', F[0]); troef('p0', 'vrijkaart'); straatNa(F[0]);
  eis(P(0).cash === C.startGeld && P(1).cash === C.startGeld && !P(0).vrij, 'vrijkaartje: een keer geen huur');
  S.turn = 0; S.stage = 'roll'; straatNa(F[0]); eis(P(0).cash < C.startGeld, 'vrijkaartje: daarna weer wel');

  metTroef(2, 'nogeen'); P(0).pos = C.afwasVak - 3; gooi('p0', 1, 2); eis(S.stage === 'done' && T.magTroef(S, 'p0', 'nogeen'), 'toegift: na je worp');
  troef('p0', 'nogeen'); eis(S.stage === 'roll' && S.turn === 0, 'toegift: nog een worp');
  metTroef(2, 'nogeen', 'taxi'); P(0).skip = 1; S.stage = 'done'; eis(!T.magTroef(S, 'p0', 'nogeen') && !T.magTroef(S, 'p0', 'taxi'), 'toegift en partybus: niet vanuit de afwas');

  metTroef(2, 'taxi'); geef('p1', F[0]); P(0).pos = C.afwasVak - 3; gooi('p0', 1, 2);
  const seq = S.rollSeq; troef('p0', 'taxi', F[0]); eis(P(0).pos === C.afwasVak, 'partybus: niet naar een bezette plek');
  troef('p0', 'taxi', 0); eis(P(0).pos === C.afwasVak, 'partybus: niet naar Start');
  troef('p0', 'taxi', F[1]); eis(P(0).pos === F[1] && S.stage === 'buy' && S.rollSeq === seq && S.zet.via[S.zet.via.length - 1].naar === F[1], 'partybus: naar een vrije plek, die te koop is');
  controleer('partybus'); T.handel('p0', { t: 'buy' }); eis(S.owner[F[1]] === 'p0' && S.stage === 'done', 'partybus: kopen');

  metTroef(3, 'feest'); geef('p0', F[0]); S.stage = 'done'; const kaal = T.huur(S, F[0]); troef('p0', 'feest');
  eis(T.huur(S, F[0]) === 2 * kaal, 'feest thuis: dubbele huur'); T.handel('p0', { t: 'end' });
  eis(T.huur(S, F[0]) === 2 * kaal, 'feest thuis: ook in de beurt van een ander'); rustig('p1'); rustig('p2');
  eis(S.turn === 0 && T.huur(S, F[0]) === kaal, 'feest thuis: stopt bij je eigen beurt');

  metTroef(2, 'slinger'); eis(!T.magTroef(S, 'p0', 'slinger'), 'gratis slinger: niet zonder plek om te versieren');
  geef('p0', A[0], A[1]); S.level[A[0]] = 4; eis(JSON.stringify(T.troefDoelen(S, 'p0', 'slinger')) === JSON.stringify([A[1]]), 'gratis slinger: niet boven de vier');
  troef('p0', 'slinger', A[1]); eis(S.level[A[1]] === 1 && P(0).cash === C.startGeld, 'gratis slinger: hangt en kost niets');
  metTroef(2, 'losknoop'); geef('p1', A[0], A[1]); S.level[A[0]] = 1; troef('p0', 'losknoop', A[1]); eis(P(0).troef.length === 1, 'losgeknoopt: alleen waar iets hangt');
  troef('p0', 'losknoop', A[0]); eis(!(A[0] in S.level), 'losgeknoopt: slinger weg');
  metTroef(3, 'corvee'); troef('p0', 'corvee', 'p0'); troef('p0', 'corvee', 'zomaar'); eis(P(0).troef.length === 1, 'afwasbriefje: alleen een ander');
  troef('p0', 'corvee', 'p1'); eis(P(1).skip === 1, 'afwasbriefje: een beurt afwassen'); rustig('p0'); eis(S.turn === 2, 'afwasbriefje: beurt overgeslagen');
  metTroef(2, 'graai'); P(1).troef = []; eis(!T.magTroef(S, 'p0', 'graai'), 'greep: niet als niemand iets heeft');
  P(1).troef = ['taxi']; troef('p0', 'graai', 'p1'); eis(P(0).troef.join() === 'taxi' && !P(1).troef.length, 'greep: troef wisselt van tas');
  metTroef(2, 'uitkoop'); geef('p1', A[0], A[1], F[0]); S.level[A[0]] = 1; const kost = T.uitkoopPrijs(F[0]);
  eis(JSON.stringify(T.troefDoelen(S, 'p0', 'uitkoop')) === JSON.stringify([F[0]]), 'handdruk: niet in een kleur met slingers');
  P(0).cash = kost - 1; eis(!T.magTroef(S, 'p0', 'uitkoop'), 'handdruk: je moet het kunnen betalen'); P(0).cash = 1500;
  troef('p0', 'uitkoop', F[0]); eis(S.owner[F[0]] === 'p0' && P(0).cash === 1500 - kost && P(1).cash === C.startGeld + kost, 'handdruk: plek tegen geld');
  metTroef(2, 'corvee'); P(0).cash = -5; eis(!T.magTroef(S, 'p0', 'corvee'), 'troef: niet met schuld');
  controleer('troeven');

  S = nieuw(2, 12); gebeurt('jackpot'); S.pot = 100; { const b = C.vakken.findIndex(v => v.type === 'belasting'); P(0).pos = b - 4; gooi('p0', 2, 2); }
  eis(P(0).cash === C.startGeld && S.pot === C.potStart + 100, 'fx: pot winnen en meteen weer storten geeft geen regel van nul');

  // troeven verdienen
  metTroef(2); P(0).pos = N - 2; gooi('p0', 1, 2); eis(P(0).troef.length === 1, 'troef: langs Start');
  metTroef(2); geef('p0', F[0]); straatNa(F[0]); eis(P(0).troef.length === 1, 'troef: thuiskomen');
  metTroef(2); straatNa(C.afwasVak); eis(P(0).troef.length === 1, 'troef: op bezoek bij de afwas');
  metTroef(2); { const kv = C.vakken.findIndex((v, i) => i > 3 && v.type === 'kaart'), st = C.vakken[kv].stapel; S.stapels[st] = [C.kaarten[st].findIndex(k => k.troef)]; straatNa(kv); eis(P(0).troef.length === 1, 'troef: via een kaart'); }

  // gebeurtenissen
  S = nieuw(3, 12); gebeurt('rommelmarkt'); straatNa(F[0]);
  T.handel('p0', { t: 'buy' }); eis(P(0).cash === C.startGeld - Math.ceil(C.vakken[F[0]].prijs / 2), 'rommelmarkt: plek voor de helft');
  geef('p0', A[0], A[1]); P(0).cash = 1000; T.handel('p0', { t: 'upgrade', i: A[0] }); eis(P(0).cash === 1000 - Math.ceil(C.groepen.A.upgrade / 2), 'rommelmarkt: slinger voor de helft');
  S = nieuw(3, 12); gebeurt('openhuis'); geef('p1', F[0]); straatNa(F[0]); eis(T.huur(S, F[0]) === 0 && P(0).cash === C.startGeld + 50 && P(1).cash === C.startGeld + 50, 'open huis: allebei geld erbij');
  S = nieuw(3, 12); geef('p1', F[0]); const h = T.huur(S, F[0]); gebeurt('drukte'); eis(T.huur(S, F[0]) === 2 * h, 'volle bak: dubbele huur');
  S = nieuw(3, 12); gebeurt('veildag'); straatNa(F[0]); eis(S.stage === 'veiling' && S.auction.i === F[0], 'veilingdag: meteen veilen'); controleer('veilingdag');
  S = nieuw(3, 12); gebeurt('ruilbeurs');
  for (let n = 0; n < 2; n++) { T.handel('p0', { t: 'ruil', to: 'p1', give: [], get: [], mg: 10, mv: 0 }); T.handel('p1', { t: 'ruilja' }); }
  eis(P(0).cash === C.startGeld + 100 - 20 && P(1).cash === C.startGeld + 100 + 20, 'ruilbeurs: alleen de eerste ruil levert iets op');
  S = nieuw(3, 12); gebeurt('jackpot'); S.pot = 300; P(0).pos = C.afwasVak - 4; gooi('p0', 2, 2); eis(P(0).cash === C.startGeld + 300 && S.pot === C.potStart, 'jackpot: dubbel wint de pot en de pot wordt weer gevuld');
  S = nieuw(3, 12); geef('p0', A[0]); gebeurt('taxatie'); S.stage = 'done'; const waard = T.verkoopWaarde(S, 'p0'); T.handel('p0', { t: 'sell', i: A[0] }); eis(waard === C.vakken[A[0]].prijs && P(0).cash === C.startGeld + waard, 'taxatiedag: volle prijs');
  // directe effecten, via een vaste loting
  const direct = id => { S.ronde = 3; S.schud.geb = [id]; const voor = S.fx; T.nieuweGebeurtenis(); S.fx = voor; };
  S = nieuw(3, 12); S.players.forEach(p => { p.troef = []; }); direct('cadeautjes'); eis(S.players.every(p => p.troef.length === 1), 'cadeauregen: iedereen een troef');
  S = nieuw(3, 12); P(1).cash = 2000; direct('rondje'); eis(P(1).cash === 1800 && P(0).cash === C.startGeld + 100, 'rondje: de rijkste trakteert');
  S = nieuw(3, 12); S.players.forEach(p => { p.cash = 0; }); P(1).cash = 50; direct('rondje'); eis(P(1).cash === 0 && P(2).cash === 25, 'rondje: niemand komt in de schuld');
  S = nieuw(3, 12); S.players.forEach((p, n) => { p.pos = n * 5; }); direct('stoelendans'); eis(S.players.map(p => p.pos).join() === '5,10,0', 'stoelendans: plekken schuiven door');
  S = nieuw(3, 12); const pot = S.pot; direct('jackpot'); eis(S.pot === pot + 100, 'jackpot: geld erbij in de pot');
  // vanaf ronde 2 elke ronde een andere; nooit twee keer dezelfde achter elkaar, en de finale houdt haar eigen huur
  for (let n = 0; n < 40; n++) {
    S = nieuw(2, 30); geef('p0', ...A, F[0]); let vorig = null; const eerste = [];
    eis(!S.gebeurtenis, 'gebeurtenis: niet in ronde 1');
    for (S.ronde = 2; S.ronde <= 30; S.ronde++) { T.nieuweGebeurtenis(); const id = S.gebeurtenis && S.gebeurtenis.id; eis(id && id !== vorig, `gebeurtenis: na ${vorig} komt ${id}`); vorig = id; if (eerste.length < 10) eerste.push(id); }
    eis(new Set(eerste).size === 10, 'gebeurtenis: eerst komt alles een keer voorbij'); eis(!['drukte', 'openhuis'].includes(vorig), 'gebeurtenis: finale zonder andere huurregel');
  }

  // minispel: begint elke tweede ronde, iedereen een keer, en alleen de spelleider sluit af
  const naarMini = n => { S = nieuw(n, 12); S.gebeurtenis = null; T.startMini(); };
  S = nieuw(2, 12); rustig('p0'); eis(!S.mini, 'mini: niet midden in een ronde'); rustig('p1');
  eis(S.ronde === 2 && S.mini && S.stage === 'mini' && S.mini.uitslag === null, 'mini: aan het begin van ronde 2'); controleer('mini');
  const rs = S.rollSeq; T.handel('p0', { t: 'roll' }); eis(S.rollSeq === rs, 'mini: niemand kan gooien');
  naarMini(4); let m = S.mini;
  [101, -1, 1.5, '50', null, NaN, Infinity, [5], undefined].forEach(score => T.handel('p1', { t: 'mini', seq: m.seq, score }));
  T.handel('p1', { t: 'mini', seq: m.seq + 1, score: 5 }); T.handel('p1', { t: 'mini', score: 5 }); T.handel('p9', { t: 'mini', seq: m.seq, score: 5 }); T.handel('__proto__', { t: 'mini', seq: m.seq, score: 5 });
  eis(!Object.keys(m.klaar).length, 'mini: foute scores tellen niet');
  T.handel('p1', { t: 'mini', seq: m.seq, score: 80 }); T.handel('p1', { t: 'mini', seq: m.seq, score: 100 }); eis(m.klaar.p1 === 80, 'mini: een keer inleveren');
  T.handel('p1', { t: 'miniklaar', seq: m.seq }); T.handel('p0', { t: 'miniverder', seq: m.seq }); T.handel('p0', { t: 'miniklaar', seq: 99 }); eis(S.mini === m && !m.uitslag, 'mini: afsluiten kan alleen de spelleider, en pas als het zover is');
  P(3).cash = 100; const kas = S.players.map(p => p.cash); S.players.forEach(p => { p.troef = []; });
  T.handel('p2', { t: 'mini', seq: m.seq, score: 80 }); T.handel('p3', { t: 'mini', seq: m.seq, score: 90 }); T.handel('p0', { t: 'mini', seq: m.seq, score: 0 });
  eis(m.uitslag && m.uitslag.map(u => u.pid).join() === 'p3,p1,p2,p0', 'mini: uitslag zodra iedereen binnen is');
  eis(P(3).cash === kas[3] + 2 * M[0] && P(1).cash === kas[1] + M[1] && P(2).cash === kas[2] + M[1] && P(0).cash === kas[0], 'mini: prijzen, gelijke score gelijk, hekkensluiter dubbel');
  eis(P(3).troef.length === 1 && m.uitslag[0].troef === P(3).troef[0] && !P(1).troef.length && S.fx.lijst.every(e => e.r === 'mini'), 'mini: de winnaar krijgt een troef'); controleer('mini-uitslag');
  T.handel('p1', { t: 'miniverder', seq: m.seq }); eis(S.mini, 'mini: verder is voor de spelleider');
  T.handel('p0', { t: 'miniverder', seq: m.seq }); eis(!S.mini && S.stage === 'roll', 'mini: de beurt gaat door');
  naarMini(3); m = S.mini; T.handel('p0', { t: 'miniklaar', seq: m.seq }); eis(m.uitslag.length === 3 && m.uitslag.every(u => u.score === 0 && u.prijs === 0), 'mini: tijd om, niemand iets ingeleverd');
  // wie weg is blokkeert niets: niet voor, niet tijdens, en ook niet als het zijn beurt is
  naarMini(4); m = S.mini; T.handel('p0', { t: 'weg' }); T.handel('p1', { t: 'mini', seq: m.seq, score: 10 }); T.handel('p2', { t: 'mini', seq: m.seq, score: 20 }); eis(!m.uitslag, 'mini: wacht nog op p3');
  T.handel('p3', { t: 'weg' }); eis(m.uitslag && S.turn === 0, 'mini: wie weggaat houdt de uitslag niet op'); controleer('mini-weg');
  T.handel('p0', { t: 'miniverder', seq: m.seq }); eis(!S.mini && S.turn === 1, 'mini: daarna slaat de beurt de afwezige over');
  naarMini(3); T.handel('p1', { t: 'force' }); eis(!S.mini.uitslag, 'mini: force is voor de spelleider'); T.handel('p0', { t: 'force' }); eis(!!S.mini.uitslag, 'mini: force rondt af'); T.handel('p0', { t: 'force' }); eis(!S.mini && S.stage === 'roll' && S.turn === 0, 'mini: en gaat verder');
  naarMini(3); const ms = S.miniSeq; T.handel('p0', { t: 'stop' }); controleer('mini-stop'); T.handel('p0', { t: 'opnieuw' }); eis(T.S.miniSeq === ms && !T.S.mini, 'mini: volgnummer loopt door in een nieuw spel');
  S = nieuw(2, 0); C.miniElke = 0; rustig('p0'); rustig('p1'); eis(!S.mini, 'mini: uit te zetten met miniElke 0'); C.miniElke = 2;

  // quiz: vragen uit de editie, anders uit kaarten met 'van', anders een ander spel
  const schoneQuiz = quiz => T.schoon({ groepen: {}, vakken: [], kaarten: {}, quiz }).quiz;
  eis(!('quiz' in T.schoon({ groepen: {}, vakken: [], kaarten: {} })), 'quiz: een oude editie krijgt geen leeg veld');
  [null, 'x', 5, {}, [null], [5], [{}], [{ vraag: 'a', opties: ['x'], goed: 0 }], [{ vraag: '', opties: ['x', 'y'], goed: 0 }], [{ vraag: 'a', opties: ['x', 'y'], goed: 2 }], [{ vraag: 'a', opties: ['x', 'y'], goed: null }], [{ vraag: 'a', opties: ['x', 'y'], goed: 0.5 }], [{ vraag: 'a', opties: ['x', ' '], goed: 1 }], [{ vraag: 'a', opties: 'xy', goed: 0 }], [{ vraag: 'a', opties: ['x', 'x'], goed: 0 }]]
    .forEach(q => eis(JSON.stringify(schoneQuiz(q)) === '[]', `quiz: ${JSON.stringify(q)} hoort weg te vallen`));
  eis(JSON.stringify(schoneQuiz([{ vraag: '<b>Wie?</b>', opties: ['', 'Jan', '<i>Piet'], goed: '2' }])) === JSON.stringify([{ vraag: '<b>Wie?</b>', opties: ['Jan', '<i>Piet'], goed: 1 }]), 'quiz: tekst blijft letterlijk, lege antwoorden weg, goede antwoord blijft goed');
  const lang = schoneQuiz([{ vraag: 'v'.repeat(999), opties: ['a'.repeat(999), 'b', 'c', 'd', 'e'], goed: 1 }])[0]; eis(lang.vraag.length === 160 && lang.opties[0].length === 60 && lang.opties.length === 4, 'quiz: ingekort');
  eis(C.quiz.length >= 8 && schoneQuiz(C.quiz).length === C.quiz.length, 'quiz: de standaardvragen kloppen allemaal');
  const quiz = C.quiz, kaarten = C.kaarten, soorten = () => { const uit = new Set(); for (let n = 0; n < 30; n++) { S = nieuw(2, 12); for (let k = 0; k < 6; k++) { T.startMini(); uit.add(S.mini.soort); controleer('quiz'); if (S.mini.soort === 'quiz') eis(vragenGoed(S.mini.data), 'quiz: goede antwoord blijft goed na husselen'); } } return uit; };
  let vragenGoed = d => { const q = quiz.find(x => x.vraag === d.vraag); return q.opties[q.goed] === d.opties[d.goed]; };
  eis(soorten().size === 5, 'mini: alle soorten komen voorbij');
  delete C.quiz; eis(!T.quizVragen().length && !soorten().has('quiz'), 'quiz: zonder vragen een ander minispel');
  C.kaarten = { herinnering: [{ tekst: 'lift', van: 'Ria' }, { tekst: 'sloot', van: 'Jan' }, { tekst: 'zonder' }, { tekst: 'taart', van: 'ria ' }], verrassing: kaarten.verrassing };
  vragenGoed = d => d.vraag.startsWith('Wie vertelde') && d.opties[d.goed] === (d.vraag.includes('sloot') ? 'Jan' : 'Ria') && d.opties.length === 2;
  eis(T.quizVragen().length === 3 && soorten().has('quiz'), 'quiz: vragen uit ingestuurde verhalen');
  C.kaarten.herinnering = [{ tekst: 'lift', van: 'Ria' }]; eis(!T.quizVragen().length, 'quiz: met maar een inzender valt er niets te raden');
  C.quiz = quiz; C.kaarten = kaarten;

  // een bewaard spel van v18, zonder al deze velden, speelt verder
  S = nieuw(3, 12); ['gebeurtenis', 'mini', 'miniSeq', 'troefOp', 'schud'].forEach(k => { delete S[k]; }); S.players.forEach(p => { delete p.troef; });
  rustig('p0'); rustig('p1'); rustig('p2'); eis(T.S.ronde === 2 && T.S.gebeurtenis && T.S.mini && T.S.mini.seq === 1, 'oud spel: gaat verder met gebeurtenissen en minispelen'); controleer('oud spel v18');
}

// ---------------------------------------------------------------- wat er in de maker uitgezet of aangekleed kan worden
const metEditie = (velden, fn) => {
  const oud = {}; Object.keys(velden).forEach(k => { oud[k] = k in C ? { w: C[k] } : null; if (velden[k] === undefined) delete C[k]; else C[k] = velden[k]; });
  try { return fn(); } finally { Object.keys(oud).forEach(k => { if (oud[k]) C[k] = oud[k].w; else delete C[k]; }); }
};
function editieTests() {
  let S;
  const kaal = { groepen: {}, vakken: [], kaarten: {} }, sch = x => T.schoon({ ...kaal, ...x });
  const TR = Object.keys(T.TROEVEN), GB = Object.keys(T.GEBEURTENISSEN), MS = ['quiz', 'kaarsjes', 'stop', 'onthoud', 'ballon'];
  const VELDEN = ['uiterlijk', 'feest', 'minispellen', 'troevenUit', 'gebeurtenissenUit'];

  // schoonmaken: een oude editie krijgt er niets bij, onzin valt terug op de standaard, goede keuzes blijven staan
  eis(VELDEN.every(k => !(k in sch({}))), 'editie: een oude editie krijgt geen lege velden');
  const FOTO = 'data:image/jpeg;base64,/9j/AAAA', ONZIN = [null, undefined, 5, NaN, true, 'x', [], {}, [null], [5, {}, ['stuur']], '__proto__', '<img src=x onerror=alert(1)>', { tafel: 5 }, { tafel: 'constructor' }, { tafel: ['pruim'] }, { begroeting: {}, foto: {} }, { foto: 'javascript:alert(1)' }, { foto: 'data:text/html;base64,AAAA' }, { foto: 'data:image/svg+xml;base64,AAAA' }, { foto: 'https://ergens.nl/x.jpg' }, { foto: FOTO + '" onerror="x' }];
  ONZIN.forEach(x => VELDEN.forEach(k => {
    const r = sch({ [k]: x }), w = r[k], wat = `editie: ${k} met ${JSON.stringify(x)}`;
    if (k === 'uiterlijk') eis(w.tafel === 'turkoois', wat + ' hoort turkoois te zijn');
    else if (k === 'feest') eis(w.begroeting === '' && w.foto === '', wat + ' hoort leeg te zijn');
    else eis(Array.isArray(w) && w.every(i => typeof i === 'string' && /^\w+$/.test(i)), wat + ' hoort een lijst met namen te zijn');
    metEditie({ [k]: w }, () => { eis(T.minisMee().length === 5, wat + ': alle minispelen'); eis(k !== 'troevenUit' || T.troevenMee().length === TR.length, wat + ': alle troeven'); eis(k !== 'gebeurtenissenUit' || T.gebeurtenissenMee().length === GB.length, wat + ': alle gebeurtenissen'); });
    // ook als er onzin in de editie zelf staat (zonder schoonmaken) mag er niets stukgaan
    metEditie({ [k]: x }, () => { S = nieuw(3, 12); rustig('p0'); rustig('p1'); rustig('p2'); controleer(wat); });
  }));
  ['turkoois', 'nachtblauw', 'bosgroen', 'pruim'].forEach(t => eis(sch({ uiterlijk: { tafel: t, palet: 'tuinfeest' } }).uiterlijk.tafel === t, `editie: tafelkleur ${t} blijft staan`));
  const f = sch({ feest: { jubilaris: 'Ria', begroeting: '  <b>Welkom</b> ' + 'x'.repeat(400), foto: FOTO } }).feest;
  eis(f.begroeting.startsWith('<b>Welkom</b> x') && f.begroeting.length === 240 && f.foto === FOTO && f.jubilaris === 'Ria', 'editie: begroeting blijft letterlijk staan (ook < en >) en is ingekort, foto en naam blijven');
  eis(JSON.stringify(sch({ minispellen: ['stop', 'stop', 'bestaatniet', 'quiz'] }).minispellen) === '["stop","quiz"]', 'editie: alleen bestaande minispelen, zonder dubbele');
  eis(T.minisMee([]).join() === MS.slice(1).join() && T.troevenMee().length === 10 && T.gebeurtenissenMee().length === 10, 'editie: zonder keuzes doet alles mee');

  // minispelen los uit te zetten
  const speelMinis = n => { const uit = new Set(); S = nieuw(2, 12); for (let k = 0; k < n; k++) { S.mini = null; S.stage = 'roll'; T.startMini(); uit.add(S.mini ? S.mini.soort : 'geen'); controleer('minispelen kiezen'); } return [...uit].sort().join(); };
  MS.forEach(x => {
    eis(metEditie({ minispellen: MS.filter(y => y !== x) }, () => speelMinis(40)) === MS.filter(y => y !== x).sort().join(), `mini: ${x} staat uit, de rest komt voorbij`);
    eis(metEditie({ minispellen: [x] }, () => speelMinis(8)) === x, `mini: alleen ${x}`);
  });
  eis(metEditie({ minispellen: [] }, () => speelMinis(40)) === [...MS].sort().join(), 'mini: een lege lijst betekent alles');
  metEditie({ minispellen: ['quiz'], quiz: [] }, () => {
    eis(!T.minisMee().length, 'mini: alleen een quiz zonder vragen is niets');
    S = nieuw(2, 12); rustig('p0'); rustig('p1'); eis(S.ronde === 2 && !S.mini && S.stage === 'roll' && S.turn === 0 && S.miniSeq === 0, 'mini: niets te spelen, dan gaat de beurt gewoon door'); controleer('geen minispel');
    gooi('p0', 1, 2); eis(S.rollSeq === 3, 'mini: en er kan gewoon gegooid worden');
  });
  // midden in een spel een andere keuze: wat er nog in de loting zat, telt niet meer mee
  S = nieuw(2, 12); T.startMini(); S.schud.mini = ['stop', 'ballon']; metEditie({ minispellen: ['kaarsjes'] }, () => { S.mini = null; T.startMini(); eis(S.mini.soort === 'kaarsjes', 'mini: oude loting met uitgezette spelen'); });

  // troeven los uit te zetten
  const deel = n => { const uit = new Set(); for (let k = 0; k < n; k++) { S = nieuw(6, 12); S.players.forEach(p => { while (T.geefTroef(p)) { /* tas vullen */ } p.troef.forEach(t => uit.add(t)); }); controleer('troeven kiezen'); } return [...uit].sort(); };
  TR.forEach(x => eis(metEditie({ troevenUit: [x] }, () => deel(25)).join() === TR.filter(y => y !== x).sort().join(), `troef: ${x} staat uit, de rest komt voorbij`));
  metEditie({ troevenUit: TR.filter(x => x !== 'feest' && x !== 'slinger') }, () => {
    S = nieuw(4, 12); eis(S.players.every(p => p.troef.length === 1 && ['feest', 'slinger'].includes(p.troef[0])), 'troef: is er geen startroef over, dan begint iedereen met een andere');
    T.geefTroef(P(0)); eis(T.geefTroef(P(0)) === undefined && P(0).troef.length === 2, 'troef: wie alles al heeft, krijgt er geen meer bij'); controleer('twee troeven');
  });
  metEditie({ troevenUit: TR.filter(x => x !== 'taxi') }, () => { S = nieuw(2, 12); C.vakken.forEach((v, i) => { if (v.prijs > 0) S.owner[i] = 'p1'; }); P(0).troef = []; eis(T.geefTroef(P(0)) === undefined && !P(0).troef.length, 'troef: alleen de bus en geen vrije plek meer, dan niets'); });

  // geen enkele troef: niemand krijgt er een, en alles wat er een zou geven doet iets zinnigs
  metEditie({ troevenUit: TR }, () => {
    const leeg = wat => { eis(S.players.every(p => !p.troef.length), `zonder troeven: ${wat} geeft er toch een`); eis(!S.log.some(t => /troef/i.test(t)), `zonder troeven: ${wat} heeft het over een troef: ${S.log.filter(t => /troef/i.test(t))}`); controleer('zonder troeven: ' + wat); };
    S = nieuw(4, 12); leeg('de start');
    P(0).pos = N - 2; gooi('p0', 1, 2); eis(P(0).cash >= C.startGeld + C.salaris - 100, 'zonder troeven: Start geeft nog salaris'); leeg('Start');
    S = nieuw(4, 12); P(0).pos = C.afwasVak - 3; gooi('p0', 1, 2); eis(P(0).cash === C.startGeld && S.stage === 'done', 'zonder troeven: de keuken'); leeg('de keuken');
    const [st, i] = Object.entries(C.kaarten).map(([s, l]) => [s, l.findIndex(k => k.troef)]).find(x => x[1] >= 0), vak = C.vakken.findIndex(v => v.stapel === st);
    S = nieuw(4, 12); S.stapels[st] = [i]; P(0).pos = (vak - 3 + N) % N; const voor = P(0).pos > vak ? C.salaris : 0; gooi('p0', 1, 2);
    eis(P(0).cash >= C.startGeld + voor + 50 && S.fx.lijst.some(e => e.pid === 'p0' && e.r === 'kaart' && e.d === 50), 'zonder troeven: de kaart geeft een klein bedrag'); leeg('een kaart');
    eis(!/troef/.test(T.kaartTekst(C.kaarten[st][i])) && T.kaartTekst(C.kaarten[st][i]).includes('50'), 'zonder troeven: de kaart zegt wat je krijgt');
    S = nieuw(4, 12); T.startMini(); S.players.forEach((p, n) => T.handel(p.id, { t: 'mini', seq: S.mini.seq, score: 10 * (n + 1) })); eis(S.mini.uitslag && S.mini.uitslag[0].prijs > 0 && !S.mini.uitslag.some(u => 'troef' in u), 'zonder troeven: de winnaar krijgt alleen geld'); leeg('een minispel');
    eis(!T.gebeurtenissenMee().includes('cadeautjes'), 'zonder troeven: geen cadeauregen');
    S = nieuw(3, 40); for (S.ronde = 2; S.ronde < 40; S.ronde++) { T.nieuweGebeurtenis(); eis(!S.gebeurtenis || S.gebeurtenis.id !== 'cadeautjes', 'zonder troeven: toch cadeauregen'); } S.ronde = 2; S.gebeurtenis = null; leeg('gebeurtenissen');
  });
  eis(T.kaartTekst({ tekst: 'Je krijgt een troef.', troef: true }) === 'Je krijgt een troef.' && T.kaartTekst(null) === '' && T.kaartTekst({}) === '', 'kaarttekst: met troeven blijft hij zoals hij is');

  // gebeurtenissen los uit te zetten
  const jaar = () => { const uit = new Set(); let vorig = ''; S = nieuw(3, 60); geef('p0', ...eersteVan('A'), eersteVan('F')[0]); for (S.ronde = 2; S.ronde < 45; S.ronde++) { T.nieuweGebeurtenis(); const id = S.gebeurtenis ? S.gebeurtenis.id : 'geen'; eis(id === 'geen' || id !== vorig, `gebeurtenis: ${id} twee rondes achter elkaar`); uit.add(vorig = id); } return [...uit].sort().join(); };
  GB.forEach(x => {
    eis(metEditie({ gebeurtenissenUit: [x] }, jaar) === GB.filter(y => y !== x).sort().join(), `gebeurtenis: ${x} staat uit, de rest komt voorbij`);
    const alleen = metEditie({ gebeurtenissenUit: GB.filter(y => y !== x) }, jaar); eis(alleen === ['geen', x].sort().join(), `gebeurtenis: alleen ${x}, om de ronde (kwam: ${alleen})`);
  });
  eis(metEditie({ gebeurtenissenUit: GB }, jaar) === 'geen' && metEditie({ gebeurtenissen: false }, jaar) === 'geen', 'gebeurtenissen: allemaal uit');
  metEditie({ gebeurtenissenUit: GB }, () => { S = nieuw(2, 12); rustig('p0'); rustig('p1'); eis(S.ronde === 2 && !S.gebeurtenis && S.stage === 'mini', 'gebeurtenissen: uit, dan gaat de ronde gewoon door'); controleer('geen gebeurtenissen'); });

  // de namen in de teksten volgen de editie
  eis(T.TROEVEN.slinger.naam === 'Gratis slinger' && T.TROEVEN.losknoop.tekst === 'Haal een slinger weg bij een ander.' && T.TROEVEN.uitkoop.tekst === 'Koop een plek van een ander voor anderhalf keer de prijs, ook als die niet wil.', 'teksten: standaard zoals ze waren');
  metEditie({ upgradeNaam: 'lampion', uitkoopKeer: 2 }, () => {
    eis(T.TROEVEN.slinger.naam === 'Gratis lampion' && T.TROEVEN.slinger.tekst.includes('een lampion op') && T.TROEVEN.losknoop.tekst.includes('een lampion weg'), 'teksten: troeven met de eigen versiering');
    eis(T.GEBEURTENISSEN.rommelmarkt.tekst.includes('lampions') && T.GEBEURTENISSEN.taxatie.tekst.includes('lampions'), 'teksten: gebeurtenissen met de eigen versiering');
    eis(![...Object.values(T.TROEVEN), ...Object.values(T.GEBEURTENISSEN)].some(t => /slinger/i.test(t.naam + t.tekst)) && T.TROEVEN.uitkoop.tekst.includes('twee keer de prijs'), 'teksten: nergens meer slinger, en de goede uitkoopprijs');
    S = nieuw(2, 12); geef('p1', ...eersteVan('A')); S.level[eersteVan('A')[0]] = 2; P(0).troef = ['losknoop']; T.handel('p0', { t: 'troef', id: 'losknoop', doel: eersteVan('A')[0] }); eis(S.log.some(t => t.includes('een lampion minder bij')) && !S.log.some(t => /slinger/.test(t)), 'teksten: het logboek ook');
  });
  [[1, 'voor de gewone prijs,'], [1.25, 'voor 1,25 keer de prijs,'], [3, 'voor drie keer de prijs,'], [undefined, 'voor anderhalf keer de prijs,']].forEach(([k, t]) => metEditie({ uitkoopKeer: k }, () => eis(T.TROEVEN.uitkoop.tekst.includes(t), `teksten: uitkoop ${k} keer: ${T.TROEVEN.uitkoop.tekst}`)));

  // begroeting en foto horen bij de editie, niet bij de stand die bij elke zet verstuurd wordt
  metEditie({ feest: { begroeting: 'WELKOMTEKST'.repeat(20), foto: 'data:image/jpeg;base64,' + 'A'.repeat(200000) } }, () => { S = nieuw(6, 12); rustig('p0'); controleer('grote foto'); eis(!/WELKOMTEKST|base64/.test(JSON.stringify(S)), 'foto en begroeting gaan niet mee met de stand'); });
}
// Hele potjes met onderdelen uit: alles uit, alleen nog een beetje, en willekeurige keuzes. Elk potje moet uitgespeeld worden
// en wat uit staat mag nergens opduiken.
function keuzePotjes(aantal) {
  const TR = Object.keys(T.TROEVEN), GB = Object.keys(T.GEBEURTENISSEN), MS = ['quiz', 'kaarsjes', 'stop', 'onthoud', 'ballon'], wat = l => l.filter(() => Math.random() < 0.6);
  let minis = 0, troeven = 0;
  for (let n = 0; n < aantal && fouten <= 5; n++) {
    const v = n < 5 ? { troevenUit: TR, gebeurtenissenUit: GB, minispellen: ['quiz'], quiz: [] } : { troevenUit: wat(TR), gebeurtenissenUit: wat(GB), minispellen: wat(MS), ...(n % 3 ? {} : { quiz: [] }) };
    metEditie(v, () => {
      const mee = T.minisMee(), x = potje(2 + n % 5, 'keuze ' + n, n % 4 ? 12 : 0, () => {
        const S = T.S, wie = 'keuzepotje ' + n + ' ' + JSON.stringify(v).slice(0, 200);
        eis(S.players.every(p => p.troef.every(t => !v.troevenUit.includes(t))), wie + ': een uitgezette troef');
        eis(!S.gebeurtenis || !v.gebeurtenissenUit.includes(S.gebeurtenis.id), wie + ': een uitgezette gebeurtenis');
        eis(!S.mini || mee.includes(S.mini.soort), wie + ': een uitgezet minispel');
        if (n < 5) eis(!S.mini && !S.gebeurtenis && !S.log.some(t => /troef|minispel/i.test(t)), wie + ': alles staat uit');
      });
      eis(x.uitgespeeld, `keuzepotje ${n}: niet uitgespeeld`); minis += x.minis; troeven += x.troeven;
    });
  }
  eis(minis > 0 && troeven > 0, 'keuzepotjes: wat aan staat wordt gespeeld');
  return aantal;
}

// ---------------------------------------------------------------- 2. potjes met automatische spelers
// De automaat speelt ongeveer zoals een mens: koopt meestal, hangt slingers op als er geld over is,
// probeert af en toe een tweede plek van een kleur te kopen van een ander en verkoopt alleen bij schuld.
function botZet(nr, tel) {
  const S = T.S, c = S.players[S.turn], r = Math.random();
  if (S.mini) {
    const m = S.mini; tel.minis = (tel.minis || 0) + 1;
    if (m.uitslag) return T.handel('p0', { t: 'miniverder', seq: m.seq });
    const q = S.players.find(x => !x.bankrupt && x.on && !(x.id in m.klaar));
    return T.handel(...(q && r < 0.9 ? [q.id, { t: 'mini', seq: m.seq, score: Math.floor(Math.random() * 101) }] : ['p0', { t: 'miniklaar', seq: m.seq }]));
  }
  S.players.forEach(p => { if (p.skip && Math.random() < 0.3) T.handel(p.id, { t: 'afkoop' }); });
  const mogelijk = c.troef.filter(id => T.magTroef(S, c.id, id));
  if (mogelijk.length && Math.random() < 0.5) {
    const id = kies(mogelijk), n = c.troef.length, doel = T.TROEVEN[id].doel ? kies(T.troefDoelen(S, c.id, id)) : undefined;
    T.handel(c.id, { t: 'troef', id, doel }); tel.troeven = (tel.troeven || 0) + 1;
    eis(S.troefOp && (id === 'graai' || c.troef.length <= n), `potje ${nr}: troef ${id} met doel ${doel} hoort te mogen`);
    return;
  }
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
function potje(aantal, nr, maxRondes, kijk) {
  nieuw(aantal, maxRondes);
  const tel = { aantal, zetten: 0, beurten: 0, veilingen: 0, ruilen: 0, failliet: 0, troeven: 0, minis: 0 };
  let vorige = -1;
  while (T.S.phase === 'play' && tel.zetten < 30000 && fouten <= 5) {
    tel.zetten++;
    if (T.S.turn !== vorige) { tel.beurten++; vorige = T.S.turn; }
    botZet(nr, tel);
    if (kijk) kijk();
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
const ACTIES = ['join', 'weg', 'instel', 'start', 'roll', 'buy', 'pass', 'bod', 'veilpas', 'upgrade', 'sell', 'afkoop', 'end', 'ruil', 'ruilja', 'ruilnee', 'bankrupt', 'force', 'stop', 'opnieuw', 'troef', 'troef', 'mini', 'miniklaar', 'miniverder'];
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
  if (Math.random() < 0.8) a.id = Math.random() < 0.8 ? kies(Object.keys(T.TROEVEN)) : kies(ROMMEL);
  if (Math.random() < 0.8) a.doel = Math.random() < 0.5 ? vak() : Math.random() < 0.6 ? 'p' + Math.floor(Math.random() * 7) : kies(ROMMEL);
  if (Math.random() < 0.8) a.seq = Math.random() < 0.7 ? T.S.miniSeq : kies(ROMMEL);
  if (Math.random() < 0.8) a.score = Math.random() < 0.7 ? Math.floor(Math.random() * 120) - 10 : kies(ROMMEL);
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

// ---------------------------------------------------------------- 4. andere borden en eigen spelers
// Speelt fn op een andere editie en legt daarna het gewone bord weer neer.
function metBord(editie, fn) {
  T.zetEditie(editie); N = T.N;
  try { return fn(); } finally { T.zetEditie({}); N = T.N; }
}
const kopie = x => JSON.parse(JSON.stringify(x)), heelTussen = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
// Een willekeurig bord dat precies binnen de grenzen valt: van alles zo weinig of zoveel als er mag, in elke volgorde.
function willekeurigBord(n) {
  const G = BORD.grenzen(n), vrij = n - 4, groepen = {}, sl = 'ABCDEFGH'.split('');
  for (let poging = 0; poging < 500; poging++) {
    const kaart = heelTussen(2, G.kaartvakken.max), bus = heelTussen(0, G.voertuigen.max), geldv = heelTussen(0, G.geldvakken.max), straten = vrij - kaart - bus - geldv;
    if (straten < G.straten.min || straten > 32) continue;
    const nGroep = heelTussen(Math.max(3, Math.ceil(straten / 4)), Math.min(8, Math.floor(straten / 2))); if (!(nGroep >= 3 && nGroep <= 8)) continue;
    const per = Array(nGroep).fill(2); for (let k = straten - 2 * nGroep; k > 0;) { const g = heelTussen(0, nGroep - 1); if (per[g] < 4) { per[g]++; k--; } }
    const l = [];
    per.forEach((k, g) => { groepen[sl[g]] = { kleur: BORD.PALET[g].kleur, upgrade: heelTussen(1, 5) * 50 }; for (let j = 0; j < k; j++) l.push({ type: 'straat', groep: sl[g], naam: 'Plek ' + sl[g] + j, ico: '🏠', prijs: heelTussen(1, 50) * 10, huur: heelTussen(0, 80) }); });
    for (let k = 0; k < bus; k++) l.push({ type: 'special', naam: 'Bus ' + k, ico: '🚌', prijs: 150 });
    for (let k = 0; k < kaart; k++) l.push({ type: 'kaart', stapel: k === 0 ? 'herinnering' : k === 1 ? 'verrassing' : kies(BORD.STAPELS), naam: 'Kaart', ico: '🎁' });
    for (let k = 0; k < geldv; k++) l.push(Math.random() < 0.5 ? { type: 'belasting', naam: 'Betalen', ico: '💝', bedrag: heelTussen(0, 30) * 10 } : { type: 'bonus', naam: 'Krijgen', ico: '💰', bedrag: heelTussen(0, 30) * 10 });
    for (let i = l.length - 1; i > 0; i--) { const j = heelTussen(0, i); [l[i], l[j]] = [l[j], l[i]]; }
    const hoek = BORD.hoeken(n);
    return { vakken: Array.from({ length: n }, (x, i) => { const h = hoek.find(q => q.i === i); return h ? { type: h.type, naam: h.naam, ico: h.ico } : l.shift(); }), groepen };
  }
  throw new Error('geen bord gevonden');
}
function bordTests() {
  // het voorstel bij 32 is precies het bord uit config.js, en elk voorstel is geldig
  eis(JSON.stringify(BORD.voorstel(32).vakken) === JSON.stringify(C.vakken) && JSON.stringify(BORD.voorstel(32).groepen) === JSON.stringify(C.groepen), 'bord: het voorstel van 32 is het gewone bord');
  eis(BORD.voorstel(28) === null, 'bord: geen voorstel voor een grootte die niet bestaat');
  BORD.GROOTTES.forEach(n => {
    const b = BORD.voorstel(n);
    eis(b.vakken.length === n && !BORD.controleer(b.vakken, b.groepen).length, `bord: voorstel ${n} is geldig: ${JSON.stringify(BORD.controleer(b.vakken, b.groepen))}`);
    metBord(b, () => {
      eis(N === n && T.N === n && C.vakken.length === n && !T.bordFout.length && C.afwasVak === n / 4 && C.vakken[n / 4].type === 'afwas', `bord ${n}: ligt er`);
      eis(C.startGeld === b.startGeld && C.salaris === b.salaris && C.maxRondes === b.maxRondes, `bord ${n}: getallen uit het voorstel`);
      // de kaarten uit config.js wijzen op elk bord naar dezelfde hoek
      Object.values(C.kaarten).flat().filter(k => k.naar != null).forEach(k => eis(C.vakken[k.naar] && (n === 32 || ['start', 'pot'].includes(C.vakken[k.naar].type)), `bord ${n}: kaart "${k.tekst}" gaat naar vak ${k.naar}`));
      if (n !== 32) nieuweTests();
    });
  });
  eis(N === 32 && C.vakken.length === 32 && !T.bordFout.length, 'bord: daarna ligt het gewone bord er weer');

  // het nieuwe vak waar je geld krijgt
  const b40 = BORD.voorstel(40), bon = b40.vakken.findIndex(v => v.type === 'bonus');
  metBord({ ...b40, gebeurtenissen: false, miniElke: 0 }, () => {
    const S = nieuw(2, 0); P(0).pos = bon - 3; gooi('p0', 1, 2);
    eis(P(0).cash === C.startGeld + C.vakken[bon].bedrag && S.stage === 'done' && S.fx.lijst.length === 1 && S.fx.lijst[0].r === 'bonus' && S.fx.lijst[0].vak === bon, 'bonus: je krijgt het bedrag van de bank');
    controleer('bonus');
  });
  // een kaart die naar zijn eigen kaartvak stuurt, mag het spel niet laten vastlopen
  metBord({ kaarten: { herinnering: [{ tekst: 'rondje', naar: 2 }], verrassing: [{ tekst: 'terug', stappen: -9 }] }, gebeurtenissen: false, miniElke: 0 }, () => {
    for (let k = 0; k < 20; k++) { const S = nieuw(2, 0); P(0).pos = 31; gooi('p0', 1, 2); eis(P(0).pos === 2 && S.zet.via.length <= 4 && !T.handel.mis, 'kaart: naar zichzelf stopt na een paar keer'); controleer('kaart naar kaart'); }
  });

  // willekeurige maar geldige indelingen: elk potje loopt af, met en zonder rondelimiet
  let potjes = 0, grootst = 0;
  BORD.GROOTTES.forEach(n => {
    for (let k = 0; k < (MEET ? 60 : 20) && fouten <= 5; k++) {
      const b = willekeurigBord(n), mis = BORD.controleer(b.vakken, b.groepen);
      eis(!mis.length, `willekeurig bord ${n}: ${JSON.stringify(mis)}`);
      metBord(b, () => {
        eis(!T.bordFout.length && N === n, `willekeurig bord ${n}: ligt er`);
        const x = potje(2 + k % 5, `bord ${n}/${k}`, k % 4 ? 12 : 0, () => { grootst = Math.max(grootst, JSON.stringify(T.S).length); });
        eis(x.uitgespeeld && (k % 4 === 0 || x.rondes <= 12), `willekeurig bord ${n}/${k}: niet uitgespeeld na ${x.rondes} rondes`); potjes++;
      });
    }
  });

  // ook met de langste namen, lange kaartteksten en een vol bord van 40 blijft de rondgestuurde stand klein
  let vol = 0; const L = BORD.voorstel(40), lang = (t, n) => (t + ' ').repeat(n).slice(0, n); L.vakken.forEach((v, i) => { v.naam = lang('Plek met een hele lange naam ' + i, 90); });
  metBord({ ...L, kaarten: { herinnering: [{ tekst: lang('Weet je nog', 600), geld: 10 }, { tekst: lang('Allemaal betalen', 600), iedereen: 5 }], verrassing: [{ tekst: lang('Verrassing!', 600), stappen: 1 }] } }, () => {
    for (let k = 0; k < 6; k++) {
      nieuw(6, 20); T.S.players.forEach((p, i) => { p.name = lang('Naam' + i, 16).replace(/ /g, 'x'); });
      C.vakken.forEach((v, i) => { if (v.prijs) { T.S.owner[i] = 'p' + i % 6; } });
      for (let z = 0; z < 700 && T.S.phase === 'play' && fouten <= 5; z++) { botZet('vol bord', { veilingen: 0, ruilen: 0, failliet: 0 }); vol = Math.max(vol, JSON.stringify(T.S).length); if (z % 10 === 0) controleer('vol bord van 40'); }
    }
  });
  eis(vol < 8000, `de stand met lange teksten is te groot: ${vol} tekens`);

  // wat er mist wordt aangevuld, wat er staat blijft staan
  const kaal = BORD.voorstel(24); kaal.vakken.forEach(v => { if (v.type === 'straat') { delete v.prijs; delete v.huur; } if (v.bedrag) delete v.bedrag; }); delete kaal.vakken[1].naam; kaal.vakken[3].prijs = 'abc'; kaal.vakken[4].prijs = 170;
  metBord(kaal, () => { eis(!T.bordFout.length && C.vakken.every(v => v.naam && (v.type !== 'straat' || (v.prijs > 0 && v.huur > 0)) && (v.type !== 'belasting' || v.bedrag === 100)) && C.vakken[4].prijs === 170, 'bord: ontbrekende prijzen, bedragen en namen worden ingevuld'); eis(potje(4, 'kaal bord', 8).uitgespeeld, 'kaal bord: uitgespeeld'); });

  // ongeldige borden: een duidelijke zin per fout, en het spel legt het gewone bord neer en houdt de rest van de editie
  const met = (n, f) => { const b = BORD.voorstel(n); f(b.vakken, b); return b; }, plekken = v => v.map((x, i) => i).filter(i => v[i].type === 'straat');
  const KAPOT = [
    ['geen lijst', { vakken: 'x' }], ['null', { vakken: null }], ['leeg', { vakken: [] }], ['28 vakken', met(32, v => v.splice(28))], ['33 vakken', met(32, v => v.push({ type: 'pot', naam: 'x' }))],
    ['lege plaats', met(32, v => { v[5] = null; })], ['getal', met(32, v => { v[5] = 7; })], ['onbekende soort', met(24, v => { v[2].type = 'gevangenis'; })], ['soort uit het prototype', met(24, v => { v[2].type = 'constructor'; })],
    ['geen soort', met(40, v => { delete v[9].type; })], ['verkeerde hoek', met(40, v => { v[10] = { type: 'kaart', stapel: 'verrassing', naam: 'x' }; })], ['hoek ertussen', met(32, v => { v[2] = { type: 'pot', naam: 'x' }; })],
    ['straat zonder kleur', met(32, v => { delete v[1].groep; })], ['onbekende kleur', met(32, v => { v[1].groep = 'Z'; })], ['kleur uit het prototype', met(32, v => { v[1].groep = 'toString'; })], ['geen kleuren', met(32, (v, b) => { delete b.groepen; b.groepen = null; })],
    ['een plek van een kleur', met(24, v => { v[1].groep = 'B'; v[3].groep = 'C'; })], ['vijf van een kleur', met(40, v => { plekken(v).slice(0, 5).forEach(i => { v[i].groep = 'A'; }); })],
    ['twee kleuren', met(24, v => { plekken(v).forEach((i, k) => { if (k < 8) v[i].groep = k < 4 ? 'A' : 'B'; else v[i] = { type: 'special', naam: 'x', prijs: 100 }; }); })],
    ['te weinig plekken', met(40, v => { plekken(v).slice(4).forEach(i => { v[i] = { type: 'kaart', stapel: 'verrassing', naam: 'x' }; }); })], ['te veel voertuigen', met(32, v => { v[2] = { type: 'special', naam: 'x', prijs: 150 }; })],
    ['geen herinnering', met(24, v => { v.forEach(x => { if (x.type === 'kaart') x.stapel = 'verrassing'; }); })], ['stapel onbekend', met(24, v => { v[2].stapel = 'iets'; })], ['te veel geldvakken', met(24, v => { [1, 3, 5].forEach(i => { v[i] = { type: 'bonus', naam: 'x', bedrag: 10 }; }); })]
  ];
  KAPOT.forEach(([wat, b]) => {
    const l = BORD.controleer(b.vakken, b.groepen), n = Array.isArray(b.vakken) ? b.vakken.length : 0;
    eis(l.length > 0 && l.every(f => /^[A-Z].{15,200}\.$/.test(f.tekst) && !/undefined|null|NaN|object/.test(f.tekst) && (f.vak === undefined || (f.vak >= 0 && f.vak < n))), `ongeldig bord (${wat}): ${JSON.stringify(l)}`);
    const e = { ...kopie(b), titel: 'Eigen titel', startGeld: 900, kaarten: { herinnering: [{ tekst: 'pot', naar: n / 2 }, { tekst: 'plek', naar: 3 }, { tekst: 'geld', geld: 5 }], verrassing: [{ tekst: 'plek', naar: 5 }] } };
    metBord(e, () => {
      eis(T.bordFout.length > 0 && N === 32 && JSON.stringify(C.vakken) === JSON.stringify(BORD.voorstel(32).vakken), `ongeldig bord (${wat}): het gewone bord ligt er`);
      eis(C.titel === 'Eigen titel' && C.startGeld === 900, `ongeldig bord (${wat}): de rest van de editie blijft`);
      const h = C.kaarten.herinnering; eis(!h.some(k => k.tekst === 'plek') && h.some(k => k.geld === 5) && C.kaarten.verrassing.length > 0 && C.kaarten.verrassing.every(k => k.tekst !== 'plek'), `ongeldig bord (${wat}): kaarten naar een verdwenen vak vallen af`);
      if ([24, 32, 40].includes(n)) eis(h.some(k => k.tekst === 'pot' && k.naar === 16), `ongeldig bord (${wat}): een kaart naar een hoek gaat mee`);
      eis(potje(3, 'na ongeldig bord: ' + wat, 6).uitgespeeld, `ongeldig bord (${wat}): het spel is gewoon te spelen`);
    });
  });
  // complete onzin als editie: er blijft altijd iets speelbaars over
  [null, 5, 'x', [], [1], { groepen: 5 }, { groepen: { A: null, B: 5, C: [] } }, { kaarten: 'x' }, { kaarten: [] }, { kaarten: { herinnering: 5, verrassing: [null] } }, { munt: '<img src=x onerror=alert(1)>', titel: 5, upgradeNaam: {} }, { startGeld: 'veel', salaris: null }, { upgradeFactor: 'x', specialHuur: [1] }, JSON.parse('{"__proto__":{"vakken":[]},"constructor":5}'), { vakken: BORD.voorstel(24).vakken }]
    .forEach(e => metBord(e, () => {
      eis(!BORD.controleer(C.vakken, C.groepen).length && typeof C.titel === 'string' && !/[<>&"']/.test(C.munt) && Number.isFinite(C.startGeld) && Object.getPrototypeOf(C) === Object.getPrototypeOf(BORD.voorstel(24)) , `onzin-editie ${JSON.stringify(e)}: blijft speelbaar`);
      eis(potje(3, 'onzin-editie ' + JSON.stringify(e).slice(0, 60), 6).uitgespeeld, `onzin-editie ${JSON.stringify(e).slice(0, 60)}: uitgespeeld`);
    }));
  // een bewaard spel gaat alleen verder op het bord waar het op begon
  const oud = kopie(nieuw(3, 12)); eis(T.pastOpBord(oud), 'bewaard spel: past op hetzelfde bord'); delete oud.bord; eis(T.pastOpBord(oud), 'bewaard spel van voor deze versie: hoort bij het gewone bord');
  metBord(BORD.voorstel(24), () => { eis(!T.pastOpBord(oud), 'bewaard spel: past niet op een ander bord'); eis(T.pastOpBord(kopie(nieuw(2, 5))), 'bewaard spel: wel op zijn eigen bord van 24'); });
  [null, {}, { players: 5 }, { players: [null] }, { players: [{ pos: 99 }] }].forEach(x => eis(!T.pastOpBord(x), `bewaard spel: ${JSON.stringify(x)} wordt geweigerd`));

  // eigen spelers: altijd zes, leesbaar en uit elkaar te houden; wat goed is blijft
  metBord({}, () => eis(!('spelers' in C), 'spelers: zonder het veld blijft alles zoals het was'));
  const goed = ['petrol', 'framboos', 'bruin', 'olijf', 'indigo', 'rood'].map((naam, k) => ({ kleur: BORD.SPELERKLEUREN.find(q => q.naam === naam).kleur, pion: BORD.PIONNEN[6 + k].id }));
  metBord({ spelers: goed }, () => eis(JSON.stringify(C.spelers) === JSON.stringify(goed), 'spelers: goede keuzes blijven precies staan'));
  [5, 'x', null, {}, [], [null], [5, 'x'], Array(9).fill({ kleur: '#ffffff', pion: '<img>' }), [{ kleur: 'red', pion: 'kroon' }], Array(6).fill({ kleur: '#c0182f', pion: 'kroon' })].forEach(l => metBord({ spelers: l }, () => {
    if (!Array.isArray(l) || !l.length) return eis(!('spelers' in C), `spelers ${JSON.stringify(l)}: geen lijst telt niet mee`);
    const s = C.spelers; eis(s.length === 6 && s.every((a, i) => /^#[0-9a-f]{6}$/.test(a.kleur) && BORD.contrastWit(a.kleur) >= 4.5 && BORD.PIONNEN.some(p => p.id === a.pion) && s.every((b, j) => i === j || BORD.afstand(a.kleur, b.kleur) >= 8)), `spelers ${JSON.stringify(l).slice(0, 60)}: ${JSON.stringify(s)}`);
  }));
  BORD.PIONNEN.forEach(p => eis(/^<svg viewBox="0 0 24 24" aria-hidden="true">(<path d="[MmLlHhVvCcSsAaZz0-9 .-]+" fill="currentColor"\/>)+<\/svg>$/.test(BORD.pionSvg(p.id)), `pion ${p.id}: een gewone tekening`));
  return { potjes, grootst, vol, kapot: KAPOT.length };
}

// ---------------------------------------------------------------- uitvoeren
// de losse basisregels los van gebeurtenissen en minispelen; die hebben hun eigen tests
const aan = { gebeurtenissen: C.gebeurtenissen, miniElke: C.miniElke, potStart: C.potStart };
Object.assign(C, { gebeurtenissen: false, miniElke: 0, potStart: 0 });
if (!process.env.JUB_BORD) regelTests();
Object.assign(C, aan);
let borden = null;
if (!process.env.JUB_CFG && !process.env.JUB_BORD) { nieuweTests(); editieTests(); borden = bordTests(); }
if (process.argv.includes('los')) { console.log(fouten ? fouten + ' FOUTEN' : 'Losse regels: in orde'); process.exit(fouten ? 1 : 0); }
console.log(fouten ? 'Losse regels: FOUTEN' : 'Losse regels: in orde');
const std = C.maxRondes, metLimiet = reeks(MEET ? 500 : 60, std), zonder = reeks(MEET ? 500 : 40, 0);
eis(metLimiet.every(x => x.uitgespeeld && x.rondes <= std), `een potje met ${std} rondes is niet binnen die rondes geeindigd`);
eis(metLimiet.every(x => x.failliet === x.door), 'met rondelimiet ligt niemand uit het spel: elk faillissement is een doorstart');
eis(zonder.every(x => x.uitgespeeld && x.rondes <= 150), 'een potje zonder rondelimiet eindigt niet (de oplopende huur moet daarvoor zorgen)');
tabel(metLimiet, `${metLimiet.length} potjes met de standaard rondelimiet (${std} rondes):`);
tabel(zonder, `${zonder.length} potjes zonder rondelimiet (doorspelen tot er een speler over is):`);
const alle = [...metLimiet, ...zonder], gem = k => Math.round(alle.reduce((s, x) => s + x[k], 0) / alle.length);
console.log(`Gemiddeld per potje: ${gem('zetten')} acties, ${gem('veilingen')} veilingen, ${gem('ruilen')} ruilvoorstellen, ${gem('troeven')} troeven`);
eis(gem('troeven') > 3 && gem('minis') > 3, 'potjes: troeven en minispelen worden gespeeld');
if (!process.env.JUB_CFG) console.log(`Keuzepotjes: ${keuzePotjes(30)} potjes met troeven, gebeurtenissen en minispelen uit; allemaal uitgespeeld`);
if (borden) console.log(`Andere borden: ${borden.potjes} potjes op willekeurige indelingen van 24, 32 en 40 vakken uitgespeeld, ${borden.kapot} ongeldige borden netjes opgevangen; grootste stand ${borden.grootst} tekens, met de langste namen ${borden.vol}`);
const rm = rommelTest(MEET ? 60 : 25);
eis(rm.gegooid > 500, 'onzin-test: het spel kwam niet op gang');
console.log(`Onzin-test: ${rm.acties} willekeurige en kapotte acties tussen ${rm.gegooid} worpen door; de stand bleef geldig`);
eis(verstuurd > 0, 'sync() wordt nooit aangeroepen');
eis(fxActies > 1000, 'fx: er zijn te weinig geldwijzigingen gecontroleerd');
console.log(fouten ? `${fouten} FOUTEN` : 'Alles in orde');
process.exit(fouten ? 1 : 0);
