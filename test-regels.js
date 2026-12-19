// Test voor de spelregels: speelt een aantal potjes met automatische spelers en controleert de spelstand.
// Draaien met:  node test-regels.js
const fs = require('fs'), vm = require('vm');
const ctx = { window: {}, localStorage: {}, console, Math, JSON, Object, Array, Number, String, Set };
ctx.sync = () => {};                       // in de browser verstuurt dit de stand; hier niet nodig
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/config.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(__dirname + '/regels.js', 'utf8') + '\nthis.T = { get S() { return S; }, set S(x) { S = x; }, C, handel, nieuweStand };', ctx);
const { T } = ctx, C = T.C;
let fouten = 0;
const eis = (ok, tekst) => { if (!ok) { fouten++; console.log('FOUT:', tekst); } };

function controleer(tag) {
  const S = T.S;
  S.players.forEach(p => { eis(Number.isFinite(p.cash), `${tag}: geld van ${p.name} is geen getal`); eis(p.pos >= 0 && p.pos < C.vakken.length, `${tag}: positie van ${p.name}`); });
  Object.entries(S.owner).forEach(([i, o]) => { const e = S.players.find(p => p.id === o); eis(e && !e.bankrupt, `${tag}: vak ${i} is van een speler die niet (meer) meedoet`); eis(C.vakken[i].prijs > 0, `${tag}: vak ${i} kan geen eigenaar hebben`); });
  Object.entries(S.level).forEach(([i, l]) => eis(l >= 0 && l <= 4 && (l === 0 || S.owner[i] != null), `${tag}: slingers op vak ${i}`));
  eis(Number.isFinite(S.pot) && S.pot >= 0, `${tag}: cadeaupot`);
  if (S.auction) eis(S.stage === 'veiling', `${tag}: veiling zonder veilingfase`);
}

function potje(aantal, nr) {
  T.S = T.nieuweStand('p0');
  for (let i = 0; i < aantal; i++) T.handel('p' + i, { t: 'join', name: 'Speler' + i });
  T.handel('p0', { t: 'start' });
  let zetten = 0, veilingen = 0, ruilen = 0;
  while (T.S.phase === 'play' && zetten < 20000) {
    zetten++;
    const S = T.S, c = S.players[S.turn], r = Math.random();
    if (S.stage === 'roll') {
      if (r < 0.03 && !S.trade) {   // af en toe een ruilvoorstel
        const ander = S.players.find(q => q !== c && !q.bankrupt), mijn = Object.keys(S.owner).filter(i => S.owner[i] === c.id).map(Number);
        T.handel(c.id, { t: 'ruil', to: ander.id, give: mijn.slice(0, 1), get: [], mg: 0, mv: 10 });
        if (T.S.trade) { ruilen++; T.handel(ander.id, { t: Math.random() < 0.5 ? 'ruilja' : 'ruilnee' }); }
      }
      T.handel(c.id, { t: 'roll' });
    } else if (S.stage === 'buy') T.handel(c.id, { t: r < 0.6 ? 'buy' : 'pass' });
    else if (S.stage === 'veiling') {
      veilingen++;
      let n = 0;
      while (T.S.auction && n++ < 200) {
        const a = T.S.auction, k = T.S.players.filter(q => !q.bankrupt && !a.uit.includes(q.id) && q.id !== a.leader);
        if (!k.length) { T.handel('p0', { t: 'force' }); break; }
        const q = k[Math.floor(Math.random() * k.length)];
        T.handel(q.id, Math.random() < 0.5 && a.bid < 300 ? { t: 'bod', n: [10, 50, 100][Math.floor(Math.random() * 3)] } : { t: 'veilpas' });
      }
      eis(!T.S.auction, `potje ${nr}: veiling eindigt niet`);
    } else {
      Object.keys(S.owner).forEach(i => { if (S.owner[i] === c.id && C.vakken[i].type === 'straat' && Math.random() < 0.7) T.handel(c.id, { t: 'upgrade', i: +i }); });
      if (c.cash < 0) {
        const voor = c.cash;
        Object.keys(S.owner).filter(i => S.owner[i] === c.id).forEach(i => T.handel(c.id, { t: 'sell', i: +i }));
        if (c.cash === voor) T.handel(c.id, { t: 'bankrupt' });
      } else T.handel(c.id, { t: 'end' });
    }
    controleer(`potje ${nr} zet ${zetten}`);
    if (fouten > 5) return;
  }
  return { zetten, veilingen, ruilen, uitgespeeld: T.S.phase === 'end' && !!T.S.winner };
}

const uit = [];
for (let n = 0; n < 40 && fouten <= 5; n++) uit.push(potje(2 + n % 5, n));
const klaar = uit.filter(Boolean), gem = k => Math.round(klaar.reduce((s, x) => s + x[k], 0) / klaar.length);
console.log(`${klaar.length} potjes gespeeld; gemiddeld ${gem('zetten')} zetten, ${gem('veilingen')} veilingen, ${gem('ruilen')} ruilen per potje`);
console.log(`${klaar.filter(x => x.uitgespeeld).length} van de ${klaar.length} potjes hadden binnen 20000 zetten een winnaar (maat voor de spelduur, geen fout)`);
console.log(fouten ? `${fouten} FOUTEN` : 'Alles in orde');
process.exit(fouten ? 1 : 0);
