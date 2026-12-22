'use strict';
// Jubileumspel - spelregels. De spelleider (host) houdt de spelstand S bij; andere spelers sturen acties
// naar handel(). Dit bestand raakt het scherm niet aan en is los te testen (zie test-regels.js).
const VERSIE = 'v25';
// Een editie (titel, vakken, kaarten) komt uit de maker of van de spelleider. Hier wordt hij nagekeken: wat niet klopt valt
// terug op de standaard, zodat er altijd iets speelbaars overblijft. Tekst blijft precies zoals hij is ingevuld, ook < en >;
// het scherm zet hem altijd als tekst neer (esc() of textContent), dus een editie kan nooit code uitvoeren.
const FOTO_DATA = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/;
const TAFELKLEUREN = ['turkoois', 'nachtblauw', 'bosgroen', 'pruim'], MINI_SOORTEN = ['quiz', 'kaarsjes', 'stop', 'onthoud', 'ballon'];
const isVak = x => !!x && typeof x === 'object' && !Array.isArray(x), kopie = x => JSON.parse(JSON.stringify(x));
const isGetal = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(+x);
const NAAMLANG = 60;      // langer past nergens, en de namen staan ook in de rondgestuurde spelstand
function schoon(c) {
  const w = x => Array.isArray(x) ? x.map(w)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k.replace(/[^\w]/g, ''), w(v)]).filter(([k]) => k && !['__proto__', 'constructor', 'prototype'].includes(k))) : x;
  const r = w(isVak(c) ? c : {});
  // teksten en getallen die het spel overal gebruikt; staat er iets anders, dan telt het veld niet mee
  ['titel', 'ondertitel', 'upgradeNaam', 'munt'].forEach(k => { if (k in r && typeof r[k] !== 'string') { if (typeof r[k] === 'number') r[k] = String(r[k]); else delete r[k]; } });
  if ('munt' in r) r.munt = r.munt.replace(/[<>&"'`]/g, '').slice(0, 6);      // staat overal vlak voor een getal
  ['startGeld', 'salaris'].forEach(k => { if (k in r) { if (isGetal(r[k])) r[k] = Math.max(0, Math.round(+r[k])); else delete r[k]; } });
  ['upgradeFactor', 'specialHuur'].forEach(k => { if (k in r && !(Array.isArray(r[k]) && r[k].length >= 4 && r[k].every(isGetal))) delete r[k]; else if (k in r) r[k] = r[k].slice(0, 4).map(Number); });
  if ('groepen' in r) {
    if (!isVak(r.groepen)) r.groepen = {};
    Object.entries(r.groepen).forEach(([k, g]) => { if (!isVak(g)) { delete r.groepen[k]; return; } if (!/^#[0-9a-fA-F]{3,8}$/.test(g.kleur)) g.kleur = '#888888'; g.upgrade = +g.upgrade || 50; if ('naam' in g && typeof g.naam !== 'string') g.naam = ''; });
  }
  // een foto in een kaart mag een plaatje in de editie zelf zijn (data:), maar dan alleen een echt plaatje
  if ('kaarten' in r && !isVak(r.kaarten)) delete r.kaarten;
  Object.values(r.kaarten || {}).forEach(l => { if (Array.isArray(l)) l.forEach(k => { if (k && typeof k === 'object' && 'foto' in k && (typeof k.foto !== 'string' || (/^\s*data:/i.test(k.foto) && !FOTO_DATA.test(k.foto)))) k.foto = ''; }); });
  if (Array.isArray(r.vakken)) r.vakken.forEach(v => {
    if (!isVak(v)) return;
    ['prijs', 'huur', 'bedrag'].forEach(k => { if (k in v) { if (isGetal(v[k])) v[k] = Math.max(0, +v[k]); else delete v[k]; } });
    ['naam', 'kort', 'ico'].forEach(k => { if (k in v) { if (typeof v[k] === 'number') v[k] = String(v[k]); if (typeof v[k] !== 'string') delete v[k]; else v[k] = v[k].slice(0, NAAMLANG); } });
  });
  if ('quiz' in r) r.quiz = schoneQuiz(r.quiz);
  // aankleding en keuzes van de maker; wat er niet in staat blijft weg, wat niet klopt valt terug op de standaard
  const vak = x => isVak(x) ? x : {};
  if ('uiterlijk' in r) { r.uiterlijk = vak(r.uiterlijk); if (!TAFELKLEUREN.includes(r.uiterlijk.tafel)) r.uiterlijk.tafel = 'turkoois'; }
  if ('feest' in r) {
    const f = r.feest = vak(r.feest);
    f.begroeting = typeof f.begroeting === 'string' ? f.begroeting.trim().slice(0, 240) : '';
    f.foto = typeof f.foto === 'string' && FOTO_DATA.test(f.foto) ? f.foto : '';
  }
  ['minispellen', 'troevenUit', 'gebeurtenissenUit'].forEach(k => {
    if (k in r) r[k] = [...new Set(Array.isArray(r[k]) ? r[k].filter(x => typeof x === 'string' && /^\w{1,20}$/.test(x) && (k !== 'minispellen' || MINI_SOORTEN.includes(x))) : [])].slice(0, 30);
  });
  // pionnen en spelerskleuren: zes bruikbare spelers, of niets (dan is alles zoals het altijd was)
  if ('spelers' in r) { if (Array.isArray(r.spelers) && r.spelers.length) r.spelers = BORD.spelers(r.spelers).lijst; else delete r.spelers; }
  return r;
}
// Quizvragen: alleen complete vragen met 2 tot 4 antwoorden blijven over, ingekort zodat ze op een telefoon passen.
function schoneQuiz(l) {
  const kort = (x, n) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '').trim().slice(0, n);
  return (Array.isArray(l) ? l.slice(0, 100) : []).map(q => {
    if (!q || typeof q !== 'object' || !Array.isArray(q.opties)) return null;
    const goed = q.goed == null || q.goed === '' ? NaN : +q.goed, juist = Number.isInteger(goed) ? kort(q.opties[goed], 60) : '';
    const opties = [...new Set(q.opties.slice(0, 4).map(o => kort(o, 60)).filter(Boolean))], vraag = kort(q.vraag, 160);
    return vraag && opties.length >= 2 && opties.includes(juist) ? { vraag, opties, goed: opties.indexOf(juist) } : null;
  }).filter(Boolean);
}
// Kaarten met 'naar' wijzen naar een vaknummer. Komt er een ander bord onder te liggen, dan gaat een kaart naar een hoek mee
// naar dezelfde hoek; een kaart naar een gewoon vak zou ergens anders uitkomen en valt af.
function kaartenNaarBord(kaarten, n1, n2) {
  const uit = {};
  Object.entries(kaarten || {}).forEach(([naam, l]) => {
    uit[naam] = !Array.isArray(l) ? l : l.map(k => {
      if (!k || k.naar == null) return k;
      const hoek = BORD.GROOTTES.includes(n1) && isGetal(k.naar) && +k.naar >= 0 && +k.naar < n1 && +k.naar % (n1 / 4) === 0;
      return hoek ? Object.assign({}, k, { naar: +k.naar / n1 * n2 }) : null;
    }).filter((k, i) => k || !l[i]);
  });
  return uit;
}
// Van een aangeleverde editie iets speelbaars maken, op de basis van config.js. fout = wat er mis is met het bord (leeg = goed);
// dan ligt het standaardbord er, met zijn eigen kleuren, en blijft de rest van de editie gewoon staan.
function maakEditie(e, basis) {
  const eigen = schoon(e), r = Object.assign({}, kopie(basis), eigen), st = () => (BORD.controleer(basis.vakken, basis.groepen).length ? BORD.voorstel(32) : kopie(basis));
  const fout = BORD.controleer(r.vakken, r.groepen), n1 = Array.isArray(r.vakken) ? r.vakken.length : 0;
  if (fout.length) { const s = st(); r.vakken = s.vakken; r.groepen = s.groepen; }
  const n = r.vakken.length, heel = l => Array.isArray(l) && l.some(isVak);
  if (!isVak(r.kaarten)) r.kaarten = {};
  if (eigen.kaarten) { if (fout.length) r.kaarten = kaartenNaarBord(r.kaarten, n1, n); }
  else if (basis.vakken.length !== n) r.kaarten = kaartenNaarBord(r.kaarten, basis.vakken.length, n);      // eigen bord, maar de kaarten van het gewone spel
  BORD.STAPELS.forEach(k => { if (!heel(r.kaarten[k])) r.kaarten[k] = kaartenNaarBord(basis.kaarten, basis.vakken.length, n)[k] || []; });
  BORD.vulAan(r.vakken, r.groepen);
  r.afwasVak = r.vakken.findIndex(v => v.type === 'afwas');
  return { editie: r, fout };
}
const BASIS_EDITIE = schoon(window.SPEL);      // zoals hij in config.js staat
let bordFout = [];                             // waarom het bord van de editie niet gebruikt kon worden; het scherm meldt het
(function laadEditie() {
  let e = null;
  try { e = JSON.parse(localStorage.jubEditie || 'null'); } catch (x) {}
  const r = maakEditie(isVak(e) ? e : {}, BASIS_EDITIE);
  window.SPEL = r.editie; bordFout = r.fout;
})();
const C = window.SPEL;
const geld = n => (n < 0 ? '-' : '') + C.munt + Math.abs(n);
const rnd = () => 1 + Math.floor(Math.random() * 6);
let N = C.vakken.length;
// Een gast krijgt de editie van de spelleider pas binnen als het spel al loopt: C houdt zijn plek, de inhoud wordt vervangen.
function zetEditie(e) {
  const r = maakEditie(e, BASIS_EDITIE);
  Object.keys(C).forEach(k => { delete C[k]; });
  Object.assign(C, r.editie); N = C.vakken.length; bordFout = r.fout;
}
// Kort merkteken van de indeling. Het gaat mee in de spelstand, zodat een bewaard spel nooit op een ander bord verder gaat.
const merkVan = vakken => { let h = 7; vakken.forEach(v => { const t = v.type + (v.groep || ''); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; }); return vakken.length + '-' + h.toString(36); };
const bordMerk = () => merkVan(C.vakken);
// Een bewaarde stand van voor deze regel heeft geen merkteken: die hoort bij het gewone bord van 32.
const pastOpBord = st => !!st && Array.isArray(st.players) && (st.bord || merkVan(BORD.voorstel(32).vakken)) === bordMerk() && st.players.every(p => p && Number.isInteger(p.pos) && p.pos >= 0 && p.pos < N);
let S = null;          // spelstand (alleen bij de host)

// ---------------------------------------------------------------- spelregels (host)
// Getallen uit de editie, met een standaard voor edities die van voor deze regel zijn.
const getal = (k, d) => Number.isFinite(+C[k]) && C[k] !== '' && C[k] != null ? +C[k] : d;
function nieuweStand(hostId) {
  return { phase: 'lobby', host: hostId, bord: bordMerk(), players: [], owner: {}, level: {}, turn: 0, stage: 'roll', again: false,
    doubles: 0, dice: [1, 1], trade: null, auction: null, log: [], card: null, rollSeq: 0, cardSeq: 0, winner: null,
    pot: Math.max(0, getal('potStart', 100)), gebeurtenis: null, mini: null, miniSeq: 0, troefOp: false, schud: {},
    ronde: 1, maxRondes: Math.max(0, Math.floor(getal('maxRondes', 12))), stapels: {}, eind: null, zet: null, fx: null };
}
// Het logboek reist mee in de spelstand en die moet klein blijven, ook met lange namen: oude regels gaan er dan eerder af.
const kortAf = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const log = t => { S.log.push(kortAf(t, 300)); while (S.log.length > 30 || (S.log.length > 8 && S.log.reduce((n, x) => n + x.length, 0) > 3500)) S.log.shift(); };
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

// Hoe de versiering in deze editie heet. De teksten hieronder worden steeds opnieuw gemaakt (get), want een gast
// krijgt de editie pas binnen als dit bestand al geladen is.
const sier = () => String(C.upgradeNaam || 'slinger');
// ---- gebeurtenissen: vanaf ronde 2 geldt elke ronde een andere (S.gebeurtenis = { id, ronde }).
const GEBEURTENISSEN = {
  rommelmarkt: { naam: 'Rommelmarkt', get tekst() { return `Vrije plekken en ${sier()}s kosten deze ronde de helft.`; }, ico: '🎟️' },
  openhuis:    { naam: 'Open huis', tekst: 'Niemand betaalt huur: gast en eigenaar krijgen allebei 50.', ico: '🏠' },
  drukte:      { naam: 'Volle bak', tekst: 'Alle huur telt deze ronde dubbel.', ico: '🎶' },
  veildag:     { naam: 'Veilingdag', tekst: 'Elke vrije plek waar iemand op komt, gaat meteen onder de hamer.', ico: '🔨' },
  ruilbeurs:   { naam: 'Ruilbeurs', tekst: 'De eerste ruil van deze ronde levert beide ruilers 100 op.', ico: '📦' },
  jackpot:     { naam: 'Jackpot', tekst: 'Er gaat 100 extra in de cadeaupot; wie dubbel gooit, wint de hele pot.', ico: '💰' },
  cadeautjes:  { naam: 'Cadeauregen', tekst: 'Iedereen krijgt meteen een troef.', ico: '🎁' },
  rondje:      { naam: 'Rondje van de rijkste', tekst: 'Wie het meeste waard is, geeft alle anderen 100.', ico: '🥂' },
  stoelendans: { naam: 'Stoelendans', tekst: 'Alle spelers schuiven een pion door: je staat nu op de plek van een ander.', ico: '🪑' },
  taxatie:     { naam: 'Taxatiedag', get tekst() { return `De bank betaalt de volle prijs voor plekken en ${sier()}s die je verkoopt.`; }, ico: '🔑' }
};
// ---- troeven: hoogstens 3 op zak, hoogstens 1 per beurt spelen.
// wanneer: 'voor' (voor je worp) | 'na' (na je worp) | 'altijd' (allebei). doel: null | 'speler' | 'vak' | 'getal' (2-12)
const TROEVEN = {
  stuur:     { naam: 'Geluksdobbelstenen', tekst: 'Kies zelf hoeveel ogen je straks gooit.', ico: '🎲', wanneer: 'voor', doel: 'getal' },
  vrijkaart: { naam: 'Vrijkaartje', tekst: 'De eerstvolgende huur hoef je niet te betalen.', ico: '🎟️', wanneer: 'voor', doel: null },
  nogeen:    { naam: 'Toegift', tekst: 'Gooi na je worp nog een keer.', ico: '🎤', wanneer: 'na', doel: null },
  taxi:      { naam: 'Partybus', tekst: 'Rijd na je worp naar een vrije plek naar keuze, die je mag kopen.', ico: '🚌', wanneer: 'na', doel: 'vak' },
  feest:     { naam: 'Feest bij jou thuis', tekst: 'Tot je volgende beurt krijg je dubbele huur.', ico: '💃', wanneer: 'na', doel: null },
  slinger:   { get naam() { return 'Gratis ' + sier(); }, get tekst() { return `Hang gratis een ${sier()} op waar jij mag versieren.`; }, ico: '✨', wanneer: 'altijd', doel: 'vak' },
  losknoop:  { naam: 'Losgeknoopt', get tekst() { return `Haal een ${sier()} weg bij een ander.`; }, ico: '🛠️', wanneer: 'altijd', doel: 'vak' },
  corvee:    { naam: 'Afwasbriefje', tekst: 'Een ander moet een beurt afwassen, of het afkopen.', ico: '🧽', wanneer: 'altijd', doel: 'speler' },
  graai:     { naam: 'Greep in de tas', tekst: 'Pak een willekeurige troef van een ander.', ico: '🎭', wanneer: 'altijd', doel: 'speler' },
  uitkoop:   { naam: 'Gouden handdruk', get tekst() { return `Koop een plek van een ander voor ${uitkoopTekst()}, ook als die niet wil.`; }, ico: '🏆', wanneer: 'altijd', doel: 'vak' }
};
const MAX_TROEF = 3;
const uitkoopTekst = () => { const k = getal('uitkoopKeer', 1.5); return k === 1 ? 'de gewone prijs' : ({ 1.5: 'anderhalf', 2: 'twee', 3: 'drie', 4: 'vier', 5: 'vijf' }[k] || String(k).replace('.', ',')) + ' keer de prijs'; };
const heeft = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// ---- wat doet er mee in deze editie? Alles, behalve wat in de maker is uitgezet.
const staatUit = (veld, id) => Array.isArray(C[veld]) && C[veld].includes(id);
const troevenMee = () => Object.keys(TROEVEN).filter(id => !staatUit('troevenUit', id));
const gebeurtenissenMee = () => C.gebeurtenissen === false ? [] : Object.keys(GEBEURTENISSEN).filter(id => !staatUit('gebeurtenissenUit', id) && (id !== 'cadeautjes' || troevenMee().length > 0));
// een lege lijst betekent: alles mag. De quiz valt af als er geen vragen zijn; blijft er niets over, dan zijn er geen minispelen
function minisMee(vragen = quizVragen()) {
  const k = MINI_SOORTEN.filter(x => Array.isArray(C.minispellen) && C.minispellen.includes(x));
  return (k.length ? k : MINI_SOORTEN).filter(x => x !== 'quiz' || vragen.length > 0);
}
// Doet geen enkele troef mee, dan levert een kaart die een troef zou geven dit bedrag op; de kaart zegt dat dan ook.
const TROEF_GELD = 50;
const kaartTekst = k => { const t = String((k && k.tekst) || ''); return k && k.troef && !troevenMee().length ? t.replace(/\been troef(kaart)?\b/i, geld(TROEF_GELD)) : t; };
const bezig = (st, id) => !!st.gebeurtenis && st.gebeurtenis.id === id;
// Prijzen die voor dit moment gelden; het scherm hoort deze te tonen in plaats van de prijs uit de config.
const koopPrijs = (st, i) => bezig(st, 'rommelmarkt') ? Math.ceil(C.vakken[i].prijs / 2) : C.vakken[i].prijs;
const slingerKost = (st, i) => bezig(st, 'rommelmarkt') ? Math.ceil(slingerPrijs(C.vakken[i]) / 2) : slingerPrijs(C.vakken[i]);
const verkoopDeel = st => bezig(st, 'taxatie') ? 1 : 0.5;
const uitkoopPrijs = i => Math.ceil(C.vakken[i].prijs * getal('uitkoopKeer', 1.5));
// Waar mag deze troef op gericht worden: speler-id's, vaknummers of getallen; [] als er geen doel is.
function troefDoelen(st, pid, id) {
  const p = st.players.find(q => q.id === pid);
  if (!p || typeof id !== 'string' || !heeft(TROEVEN, id)) return [];
  const vak = f => C.vakken.map((v, i) => i).filter(f), ander = i => st.owner[i] != null && st.owner[i] !== pid;
  const spelers = f => st.players.filter(q => q.id !== pid && !q.bankrupt && f(q)).map(q => q.id);
  switch (id) {
    case 'stuur': return [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    case 'taxi': return vak(i => C.vakken[i].prijs > 0 && st.owner[i] == null && i !== p.pos);
    case 'slinger': return vak(i => st.owner[i] === pid && magVersieren(st, i) && (st.level[i] || 0) < 4);
    case 'losknoop': return vak(i => ander(i) && st.level[i] > 0);
    case 'corvee': return spelers(q => q.on && !(q.skip > 0));
    case 'graai': return spelers(q => (q.troef || []).length > 0);
    case 'uitkoop': return vak(i => ander(i) && ruilbaar(st, i, st.owner[i]) && uitkoopPrijs(i) <= p.cash);
    default: return [];
  }
}
function magTroef(st, pid, id) {
  const p = st.players.find(q => q.id === pid), cur = st.players[st.turn];
  if (!p || typeof id !== 'string' || !heeft(TROEVEN, id) || !(p.troef || []).includes(id)) return false;
  if (st.phase !== 'play' || cur !== p || p.bankrupt || p.cash < 0 || st.troefOp || st.mini || st.auction || st.trade) return false;
  const w = TROEVEN[id].wanneer;
  if (!(st.stage === 'roll' && w !== 'na') && !(st.stage === 'done' && w !== 'voor')) return false;
  if (id === 'vrijkaart' && p.vrij) return false;
  if ((id === 'nogeen' || id === 'taxi') && p.skip > 0) return false;      // wie moet afwassen, kan niet weg
  return !TROEVEN[id].doel || troefDoelen(st, pid, id).length > 0;
}
// Geeft een willekeurige troef die de speler nog niet heeft (undefined als de tas vol is of er geen troef meer over is).
// begin: liefst een troef die meteen bruikbaar is.
function geefTroef(p, begin) {
  if (!Array.isArray(p.troef)) p.troef = [];
  if (p.troef.length >= MAX_TROEF) return;
  let keus = troevenMee().filter(id => !p.troef.includes(id));
  if (begin) { const nu = keus.filter(id => ['stuur', 'vrijkaart', 'nogeen', 'taxi', 'corvee', 'graai'].includes(id)); if (nu.length) keus = nu; }
  else if (!C.vakken.some((v, i) => v.prijs > 0 && S.owner[i] == null)) keus = keus.filter(id => id !== 'taxi');
  if (!keus.length) return;
  const id = keus[Math.floor(Math.random() * keus.length)];
  p.troef.push(id);
  return id;
}
const troefLog = (p, waarom) => { const id = geefTroef(p); if (id) log(`${p.name} krijgt een troef${waarom}: ${TROEVEN[id].naam}`); };
// Loting zonder herhaling: elke mogelijkheid komt een keer voorbij voordat er opnieuw geschud wordt.
function uitBak(naam, alle, mag = () => true) {
  let l = Array.isArray(S.schud[naam]) ? S.schud[naam].filter(x => alle.includes(x)) : [];
  if (!l.some(mag)) {
    const laatste = S.schud[naam + 'Laatst'];
    l = [...alle];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    const ok = l.filter(mag);
    if (!ok.length) return undefined;
    if (ok[0] === laatste) { const n = l.findIndex(x => mag(x) && x !== laatste); if (n >= 0) l.unshift(l.splice(n, 1)[0]); }
  }
  const x = l.splice(l.findIndex(mag), 1)[0];
  S.schud[naam] = l; S.schud[naam + 'Laatst'] = x;
  return x;
}
function nieuweGebeurtenis() {
  const vorige = S.gebeurtenis && S.gebeurtenis.id;
  S.gebeurtenis = null;
  const mogelijk = gebeurtenissenMee();
  if (S.ronde < 2 || !mogelijk.length) return;
  const vrij = C.vakken.filter((v, i) => v.prijs > 0 && S.owner[i] == null).length, bezet = Object.keys(S.owner).length;
  const finale = S.maxRondes > 0 && S.ronde >= S.maxRondes;
  // alleen wat op dit moment iets uitmaakt; de finale heeft al dubbele huur. Nooit twee rondes achter elkaar dezelfde:
  // staat er weinig aan, dan is er ook wel eens een ronde zonder
  const id = uitBak('geb', mogelijk, x => x === vorige ? false : x === 'veildag' ? vrij >= 5 : x === 'openhuis' || x === 'drukte' ? bezet >= 4 && !finale
    : x === 'taxatie' || x === 'ruilbeurs' ? bezet >= 4 : true);
  if (!id) return;
  S.gebeurtenis = { id, ronde: S.ronde };
  log(`${GEBEURTENISSEN[id].naam}! ${GEBEURTENISSEN[id].tekst}`);
  const mee = actief();
  if (id === 'cadeautjes') mee.forEach(q => geefTroef(q));
  if (id === 'jackpot') S.pot += 100;
  if (id === 'stoelendans') { const pos = mee.map(q => q.pos); mee.forEach((q, n) => { q.pos = pos[(n + 1) % pos.length]; }); }
  if (id === 'rondje') {
    const rijk = mee.reduce((a, b) => vermogen(S, b.id) > vermogen(S, a.id) ? b : a), per = Math.min(100, Math.floor(Math.max(0, rijk.cash) / (mee.length - 1)));
    if (per > 0) { mee.forEach(q => { if (q !== rijk) betaal(rijk, per, q, 'gebeurtenis'); }); log(`${rijk.name} trakteert: ${geld(per)} voor elke andere speler`); }
  }
}

// ---- minispelen: iedereen speelt tegelijk op het eigen toestel; de spelleider telt de scores (0-100).
const MINI_DUUR = { quiz: 20, kaarsjes: 15, stop: 15, onthoud: 25, ballon: 15 };
// Alle quizvragen: die uit de editie, plus vragen bij ingestuurde kaarten ("Wie vertelde dit verhaal?").
function quizVragen() {
  const eigen = Array.isArray(C.quiz) ? C.quiz : [], namen = new Map(), uit = [...eigen], kaarten = Object.values(C.kaarten || {}).flat().filter(k => k && typeof k.van === 'string' && k.van.trim() && k.tekst);
  kaarten.forEach(k => { const n = k.van.trim(); if (!namen.has(n.toLowerCase())) namen.set(n.toLowerCase(), n); });
  if (namen.size >= 2) kaarten.forEach(k => {
    const goed = namen.get(k.van.trim().toLowerCase()), rest = [...namen.values()].filter(n => n !== goed);
    while (rest.length > 3) rest.splice(Math.floor(Math.random() * rest.length), 1);
    const verhaal = String(k.tekst);
    uit.push({ vraag: `Wie vertelde dit verhaal? "${verhaal.length > 130 ? verhaal.slice(0, 129) + '…' : verhaal}"`, opties: [goed, ...rest], goed: 0 });
  });
  return uit;
}
function startMini() {
  // de quiz zit er twee keer in, zodat de eigen vragen vaker langskomen; is er niets te spelen, dan gaat de beurt gewoon door
  const vragen = quizVragen(), mee = minisMee(vragen), lot = uitBak('mini', ['quiz', 'kaarsjes', 'stop', 'quiz2', 'onthoud', 'ballon'].filter(x => mee.includes(x.replace('2', ''))));
  if (!lot) return;
  const soort = lot.replace('2', '');
  let data = {};
  if (soort === 'quiz') {
    const q = vragen[uitBak('quiz', vragen.map((x, i) => i))], opties = [...q.opties];
    for (let i = opties.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opties[i], opties[j]] = [opties[j], opties[i]]; }
    data = { vraag: q.vraag, opties, goed: opties.indexOf(q.opties[q.goed]) };
  }
  S.miniSeq++;
  S.mini = { seq: S.miniSeq, soort, seed: Math.floor(Math.random() * 1e9), duur: MINI_DUUR[soort], data, klaar: {}, uitslag: null };
  S.stage = 'mini';
  log('Tijd voor een minispel: iedereen doet mee!');
  checkMini();      // is er op dit moment niemand, dan staat de uitslag er meteen
}
// Is iedereen die er is binnen, dan volgt de uitslag. Wie weg is, houdt niets op.
function checkMini() {
  const m = S.mini;
  if (m && !m.uitslag && actief().every(q => !q.on || heeft(m.klaar, q.id))) eindeMini();
}
// Prijzen voor de bovenste helft (gelijke score = zelfde plaats en prijs); de winnaar krijgt ook een troef.
// Wie op dat moment het minst waard is (de hekkensluiter), krijgt een dubbele prijs.
function eindeMini() {
  const m = S.mini, prijzen = (Array.isArray(C.miniPrijs) ? C.miniPrijs : [150, 100, 50]).map(x => Math.max(0, +x || 0));
  const l = actief().map(q => ({ p: q, score: heeft(m.klaar, q.id) ? m.klaar[q.id] : 0 })).sort((a, b) => b.score - a.score);
  const waard = l.map(x => vermogen(S, x.p.id)), minst = Math.min(...waard), laatste = waard.filter(x => x === minst).length === 1 ? l[waard.indexOf(minst)].p : null;
  const plaatsen = Math.max(1, Math.floor(l.length / 2));
  m.uitslag = l.map(({ p, score }) => {
    const plaats = l.findIndex(x => x.score === score), r = { pid: p.id, score, prijs: score > 0 && plaats < plaatsen ? (prijzen[plaats] || 0) * (p === laatste ? 2 : 1) : 0 };
    boek(p, r.prijs, 'mini');
    if (score > 0 && plaats === 0) { const id = geefTroef(p); if (id) r.troef = id; }
    return r;
  });
  const top = l.filter(x => x.score > 0 && x.score === l[0].score).map(x => x.p.name);
  log(top.length ? `${top.join(' en ')} ${top.length > 1 ? 'winnen' : 'wint'} het minispel` : 'Niemand scoort in het minispel');
}
function verderNaMini() { S.mini = null; S.stage = 'roll'; }

// Huur wordt duurder naarmate het feest vordert, zodat elk spel naar een einde toe werkt:
// met rondelimiet telt alle huur in de laatste ronde extra (finaleHuur) (een finale waarin nog van alles kan),
// zonder limiet wordt de huur elke paar rondes (duurderPer) hoger, en steeds sneller.
function huurKeer(st) {
  if (st.phase !== 'play') return 1;
  if (st.maxRondes > 0) return st.ronde >= st.maxRondes ? getal('finaleHuur', 2) : 1;      // 'Volle bak' komt er in huur() nog bij
  const stap = getal('duurderPer', 10);
  const k = stap > 0 ? Math.floor((st.ronde - 1) / stap) : 0;
  return 1 + k * (k + 1) / 2;      // 1, 2, 4, 7, 11... keer: elke stap komt er meer bij, anders houdt het geld uit minispelen het spel eindeloos gaande
}
function huur(st, i) {
  if (bezig(st, 'openhuis')) return 0;
  const v = C.vakken[i], o = st.owner[i], e = st.players.find(q => q.id === o), x = huurKeer(st) * (bezig(st, 'drukte') ? 2 : 1) * (e && e.feest ? 2 : 1);
  if (v.type === 'special') {
    const n = C.vakken.filter((w, j) => w.type === 'special' && st.owner[j] === o).length;
    return (C.specialHuur[Math.min(n, C.specialHuur.length) - 1] || 0) * x;
  }
  const l = st.level[i] || 0;
  if (l > 0) return Math.round(v.huur * (C.upgradeFactor[l - 1] || 1)) * x;
  return (groepVol(st, i) ? v.huur * 2 : v.huur) * x;
}
// Wat iemand waard is: geld plus de koopprijs van plekken en slingers. Hiermee wordt de eindstand bepaald.
function vermogen(st, pid) {
  const p = st.players.find(q => q.id === pid);
  return p ? vakkenVan(st, pid).reduce((s, i) => s + C.vakken[i].prijs + (st.level[i] || 0) * slingerPrijs(C.vakken[i]), p.cash) : 0;
}
// Wat iemand maximaal kan ophalen door alles aan de bank te verkopen (het scherm kan hiermee zeggen of een schuld nog te redden is).
function verkoopWaarde(st, pid) {
  return vakkenVan(st, pid).reduce((s, i) => s + (C.vakken[i].prijs + (st.level[i] || 0) * slingerPrijs(C.vakken[i])) * verkoopDeel(st), 0);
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
// r: start | steun | huur | kaart | pot | bonus | koop | veiling | ruil | afkoop | slinger | verkoop | doorstart | failliet | mini | troef | gebeurtenis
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
  p.pos = Math.max(0, C.vakken.findIndex(v => v.type === 'afwas')); p.skip = 1; S.again = false; S.doubles = 0;
  sprong({ naar: p.pos, hoe: 'afwas' });
  log(`${p.name} moet naar de afwasdienst en slaat een beurt over`);
}
function salaris(p) {
  // de hekkensluiter krijgt een steuntje in de rug, zodat achterlopen niet meteen einde verhaal is
  const steun = getal('steun', 100), rest = actief().filter(q => q !== p);
  const laatste = steun > 0 && rest.length > 0 && rest.every(q => vermogen(S, q.id) > vermogen(S, p.id));
  boek(p, C.salaris, 'start'); if (laatste) boek(p, steun, 'steun');
  log(`${p.name} komt langs ${C.vakken[0].naam}: +${geld(C.salaris)}${laatste ? ` en ${geld(steun)} steun voor de hekkensluiter` : ''}`);
  troefLog(p, '');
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
// De pot wordt na een winnaar opnieuw gevuld, zodat de feestzaal altijd de moeite waard is.
function winPot(p, vak) { boek(p, S.pot, 'pot', vak == null ? {} : { vak }); S.pot = Math.max(0, getal('potStart', 100)); }
function land(p, diep = 0) {
  const i = p.pos, v = C.vakken[i];
  if (v.type === 'straat' || v.type === 'special') {
    const o = S.owner[i];
    if (o == null) {
      if (bezig(S, 'veildag')) startVeiling(p, i);
      else if (p.cash >= koopPrijs(S, i)) S.stage = 'buy';
      else { log(`${p.name} heeft te weinig geld voor ${v.naam}`); startVeiling(p, i); }
    } else if (o !== p.id) {
      const r = huur(S, i), e = speler(o);
      if (bezig(S, 'openhuis')) {
        boek(p, 50, 'gebeurtenis'); boek(e, 50, 'gebeurtenis');
        log(`Open huis bij ${v.naam}: ${p.name} en ${e.name} krijgen allebei ${geld(50)}`);
      } else if (p.vrij) {
        delete p.vrij; log(`${p.name} gebruikt het vrijkaartje: geen huur bij ${v.naam}`);
      } else {
        betaal(p, r, e, 'huur', i);
        log(`${p.name} betaalt ${geld(r)} huur aan ${e.name} (${v.naam})`);
      }
    } else { log(`${p.name} is thuis op ${v.naam}`); troefLog(p, ''); }
  } else if (v.type === 'kaart') trek(p, v.stapel, diep);
  else if (v.type === 'belasting') {
    betaal(p, v.bedrag, null, 'pot', i); S.pot += v.bedrag;
    log(`${p.name} stort ${geld(v.bedrag)} in de cadeaupot`);
  } else if (v.type === 'bonus') {
    boek(p, v.bedrag, 'bonus', { vak: i });
    log(`${p.name} krijgt ${geld(v.bedrag)} (${v.naam})`);
  } else if (v.type === 'pot') {
    if (S.pot > 0) { log(`${p.name} wint de cadeaupot: +${geld(S.pot)}!`); winPot(p, i); }
    else log(`${p.name} viert feest in ${v.naam}`);
  } else if (v.type === 'naarafwas') naarAfwas(p);
  else if (v.type === 'afwas') { log(`${p.name} kijkt even bij de afwas`); troefLog(p, ' uit de keukenla'); }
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
  log(`${p.name} trekt een kaart: ${kortAf(kaartTekst(k), 200)}`);
  if (bedrag > 0) boek(p, bedrag, 'kaart');
  if (bedrag < 0) { betaal(p, -bedrag, null, 'kaart'); S.pot -= bedrag; }
  if (rondje) actief().forEach(q => { if (q !== p) { if (rondje > 0) betaal(q, rondje, p, 'kaart'); else betaal(p, -rondje, q, 'kaart'); } });
  if (k.troef) { if (troevenMee().length) troefLog(p, ''); else boek(p, TROEF_GELD, 'kaart'); }
  // de sprong onthoudt welke kaart hem veroorzaakte, zodat het scherm die kaart kan tonen voordat de pion verder gaat
  const kaart = [stapel, i];
  if (k.afwas) { naarAfwas(p); if (S.zet && S.zet.via.length) S.zet.via[S.zet.via.length - 1].kaart = kaart; }
  else if (k.naar != null) {
    // een kaart die naar een kaartvak stuurt mag, maar niet eindeloos
    if (Number.isInteger(+k.naar) && C.vakken[+k.naar] && (diep < 3 || C.vakken[+k.naar].type !== 'kaart')) { sprong({ naar: +k.naar, hoe: 'kaart', kaart }); ganaar(p, +k.naar, diep + 1); } }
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
  S.phase = 'end'; S.stage = 'done'; S.trade = null; S.mini = null; S.gebeurtenis = null; S.auction = null; S.again = false;
  S.winner = S.eind[0].name;
  if (tekst) log(tekst);
  log(`${S.winner} wint het spel${S.eind[0].uit ? '' : ` met ${geld(S.eind[0].w)}`}!`);
}
// Zet de beurt door. Geeft true terug als het spel daarbij is afgelopen (rondelimiet bereikt).
function volgende() {
  S.doubles = 0; S.again = false; S.trade = null; S.auction = null; S.troefOp = false;
  const rondeVoor = S.ronde;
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
      nieuweGebeurtenis();
    }
    const q = S.players[S.turn];
    if (q.bankrupt) continue;
    delete q.feest;                      // 'Feest bij jou thuis' loopt tot je volgende beurt, ook als je die overslaat
    if (q.skip > 0) { q.skip--; log(`${q.name} staat nog af te wassen en slaat over`); continue; }
    // wie er even niet is, houdt het spel niet op (zolang er nog minstens twee spelers wel zijn)
    if (!q.on && erbij >= 2) { log(`${q.name} is er even niet en slaat over`); continue; }
    break;
  }
  S.stage = 'roll';
  const elke = Math.floor(getal('miniElke', 2));
  if (elke > 0 && S.ronde > rondeVoor && S.ronde % elke === 0) startMini();
  return false;
}
function verkoop(p, i) {
  const v = C.vakken[i], l = S.level[i] || 0;
  if (!v || S.owner[i] !== p.id) return false;
  if (l > 0) {
    if (l > 1) S.level[i] = l - 1; else delete S.level[i];
    boek(p, slingerPrijs(v) * verkoopDeel(S), 'verkoop', { vak: i }); log(`${p.name} haalt een ${C.upgradeNaam} weg bij ${v.naam}`);
  } else {
    if (!ruilbaar(S, i, p.id)) return false;
    delete S.owner[i]; boek(p, v.prijs * verkoopDeel(S), 'verkoop', { vak: i });
    log(`${p.name} verkoopt ${v.naam} terug voor ${geld(v.prijs * verkoopDeel(S))}`);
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
    p.bankrupt = true; p.troef = []; boek(p, -p.cash, 'failliet');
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
  const mijn = !!p && S.phase === 'play' && !!cur && cur.id === pid && !p.bankrupt && !S.mini;
  const baas = pid === S.host;
  switch (a.t) {
    case 'join': {
      const naam = (typeof a.name === 'string' ? a.name : '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Speler';
      if (p) { p.on = true; if (S.phase === 'lobby') p.name = naam; }
      else if (S.phase === 'lobby' && S.players.length < 6 && !(pid in {})) {
        const k = [0, 1, 2, 3, 4, 5].find(n => !S.players.some(q => q.k === n));
        S.players.push({ id: pid, name: naam, k, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false, on: true, troef: [] });
      }
      return true;      // ook een toeschouwer krijgt zo de stand toegestuurd
    }
    case 'weg':
      if (!p || !p.on) return false;
      p.on = false; checkVeiling(); checkMini();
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
      S.players.forEach(q => { q.troef = []; geefTroef(q, true); });
      log(`Het spel begint! ${S.maxRondes > 0 ? `We spelen ${S.maxRondes} rondes; daarna wint de rijkste. ` : ''}${S.players[0].name} mag gooien`);
      return true;
    case 'roll': {
      if (!mijn || S.stage !== 'roll' || S.trade) return false;
      let d1 = rnd(), d2 = rnd();
      if (p.keuze) {      // Geluksdobbelstenen: het gekozen aantal, liefst zonder dubbel (2 en 12 kunnen niet anders)
        const k = [1, 2, 3, 4, 5, 6].filter(a => p.keuze - a >= 1 && p.keuze - a <= 6), los = k.filter(a => a * 2 !== p.keuze), l = los.length ? los : k;
        d1 = l[Math.floor(Math.random() * l.length)]; d2 = p.keuze - d1; delete p.keuze;
      }
      const dubbel = d1 === d2;
      S.dice = [d1, d2]; S.rollSeq++;
      S.doubles = dubbel ? S.doubles + 1 : 0;
      log(`${p.name} gooit ${d1} + ${d2}${dubbel ? ' (dubbel!)' : ''}`);
      if (dubbel && bezig(S, 'jackpot') && S.pot > 0) { log(`Jackpot! ${p.name} wint de cadeaupot: +${geld(S.pot)}`); winPot(p); }
      S.stage = 'x';
      S.zet = { seq: S.rollSeq, pid, van: p.pos, stappen: S.doubles === 3 ? 0 : d1 + d2, via: [] };
      if (S.doubles === 3) { log('Drie keer dubbel...'); naarAfwas(p); }
      else { S.again = dubbel; stap(p, d1 + d2, 0); }
      if (S.stage !== 'buy' && S.stage !== 'veiling') rondAf(p);
      return true;
    }
    case 'buy': {
      if (!mijn || S.stage !== 'buy') return false;
      const v = C.vakken[p.pos], kost = koopPrijs(S, p.pos);
      if (S.owner[p.pos] == null && p.cash >= kost) {
        boek(p, -kost, 'koop', { vak: p.pos }); S.owner[p.pos] = p.id;
        log(`${p.name} koopt ${v.naam} voor ${geld(kost)}`);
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
      const kost = slingerKost(S, i), l = S.level[i] || 0;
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
    case 'troef': {
      const id = a.id, d = a.doel;
      if (!mijn || !magTroef(S, pid, id)) return false;
      const T = TROEVEN[id], q = T.doel === 'speler' && typeof d === 'string' ? speler(d) : null;
      if (T.doel && !troefDoelen(S, pid, id).includes(d)) return false;
      p.troef.splice(p.troef.indexOf(id), 1); S.troefOp = true;
      const zeg = t => log(`${p.name} speelt ${T.naam}${t}`);
      if (id === 'stuur') { p.keuze = d; zeg(`: de stenen vallen op ${d}`); }
      else if (id === 'vrijkaart') { p.vrij = true; zeg(': de volgende huur is gratis'); }
      else if (id === 'nogeen') { S.stage = 'roll'; zeg(' en gooit nog een keer'); }
      else if (id === 'feest') { p.feest = true; zeg(': dubbele huur tot de volgende beurt'); }
      else if (id === 'slinger') { S.level[d] = (S.level[d] || 0) + 1; zeg(` bij ${C.vakken[d].naam}`); }
      else if (id === 'losknoop') { if (S.level[d] > 1) S.level[d]--; else delete S.level[d]; zeg(`: een ${sier()} minder bij ${C.vakken[d].naam}`); }
      else if (id === 'corvee') { q.skip = 1; zeg(`: ${q.name} moet afwassen`); }
      else if (id === 'graai') { const x = q.troef.splice(Math.floor(Math.random() * q.troef.length), 1)[0]; p.troef.push(x); zeg(` en pakt ${TROEVEN[x] ? TROEVEN[x].naam : 'een troef'} van ${q.name}`); }
      else if (id === 'uitkoop') {
        const e = speler(S.owner[d]), kost = uitkoopPrijs(d);
        betaal(p, kost, e, 'troef', d); S.owner[d] = pid; zeg(`: ${C.vakken[d].naam} gaat voor ${geld(kost)} over van ${e.name}`);
      } else if (id === 'taxi') {
        // de sprong komt achter de route van de laatste worp (zelfde volgnummer); langs Start telt niet mee
        zeg(` en rijdt naar ${C.vakken[d].naam}`);
        S.stage = 'x'; if (S.zet && S.zet.pid === pid) sprong({ naar: d, hoe: 'kaart' });
        p.pos = d; land(p);
        if (S.stage !== 'buy' && S.stage !== 'veiling') rondAf(p);
      }
      return true;
    }
    // minispel: iedereen levert een keer een score in; alleen de spelleider sluit af en gaat verder
    case 'mini': {
      const m = S.mini, n = a.score;
      if (!m || m.uitslag || a.seq !== m.seq || !p || p.bankrupt || heeft(m.klaar, pid) || !Number.isInteger(n) || n < 0 || n > 100) return false;
      m.klaar[pid] = n; checkMini();
      return true;
    }
    case 'miniklaar':
      if (!baas || !S.mini || S.mini.uitslag || a.seq !== S.mini.seq) return false;
      eindeMini();
      return true;
    case 'miniverder':
      if (!baas || !S.mini || !S.mini.uitslag || a.seq !== S.mini.seq) return false;
      verderNaMini();
      return true;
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
      if (bezig(S, 'ruilbeurs') && !S.gebeurtenis.klaar) {
        S.gebeurtenis.klaar = true; boek(van, 100, 'gebeurtenis'); boek(p, 100, 'gebeurtenis');
        log(`Eerste ruil van de beurs: ${van.name} en ${p.name} krijgen allebei ${geld(100)}`);
      }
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
      if (S.mini) { if (S.mini.uitslag) verderNaMini(); else eindeMini(); }
      else if (S.auction) eindeVeiling();   // spelleider rondt een vastgelopen veiling af
      else dwing(cur);
      return true;
    // de spelleider stopt het spel nu en laat de kas opmaken (het eten staat klaar)
    case 'stop':
      if (!baas || S.phase !== 'play') return false;
      eindeSpel('De spelleider stopt het spel: de kas wordt opgemaakt');
      return true;
    case 'opnieuw':
      if (!baas || S.phase !== 'end') return false;
      { const oud = S; S = nieuweStand(oud.host); if (oud.code != null) S.code = oud.code; S.maxRondes = oud.maxRondes; S.miniSeq = oud.miniSeq;
        if (oud.fx) S.fx = { seq: oud.fx.seq + 1, lijst: [] };      // het volgnummer loopt door, zodat geen toestel een melding overslaat
        S.players = oud.players.map(q => ({ id: q.id, name: q.name, k: q.k, pos: 0, cash: C.startGeld, skip: 0, bankrupt: false, on: q.on, troef: [] })); }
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
  S.players.forEach(p => { if (!Array.isArray(p.troef)) p.troef = []; });
  const terug = JSON.stringify(S);
  fxNu = [];
  try {
    if (!voerUit(pid, a)) return;
    // de speler aan de beurt is weg: het spel loopt door zolang er nog minstens twee spelers zijn
    const cur = S.players[S.turn];
    if (S.phase === 'play' && !S.auction && !S.mini && cur && !cur.on && actief().filter(q => q.on).length >= 2) dwing(cur);
    fxNu = fxNu.filter(e => e.d);        // pot gewonnen en meteen weer gestort in een worp: per saldo niets
    if (fxNu.length) S.fx = { seq: ((S.fx && S.fx.seq) || 0) + 1, lijst: fxNu.slice(0, 20) };
  } catch (e) { S = JSON.parse(terug); handel.mis = (handel.mis || 0) + 1; handel.fout = e; return; }
  sync();
}
