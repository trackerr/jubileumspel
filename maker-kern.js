'use strict';
/* De kern van de Maker: het spel dat iemand samenstelt bewaren, wijzigen, ongedaan maken en tonen.
   Onderdelen (Het bord, Kaarten, ...) melden zich aan met Maker.onderdeel({...}) en gebruiken de bouwstenen hieronder.
   Twee dingen worden bewaard op het toestel:
   - jubEditie: het spel zelf. Een net, compleet gegevensblok; game.js leest het in en stuurt het naar de spelers.
   - jubMaker:  wat alleen de maker aangaat (ingestuurde verhalen, welke onderdelen klaar zijn). Gaat nooit naar spelers. */
window.Maker = (() => {
const VORM = 2;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// kopie met gedeelde teksten: een foto (lange tekst) kost bij ongedaan maken dus geen extra geheugen
const kloon = o => Array.isArray(o) ? o.map(kloon) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, kloon(v)])) : o;
const BASIS = kloon(window.SPEL), STAPELS = ['herinnering', 'verrassing'];
if (BASIS.veilTijd == null) BASIS.veilTijd = 20;      // staat niet in config.js; het spel rekent dan ook met 20 seconden

// Wat je los aan en uit kunt zetten, met uitleg in gewone taal. De id's en namen zijn die van regels.js (minispellen: minispel.js);
// dat bestand kan hier niet geladen worden. Verandert daar een id of een naam, pas hem hier dan ook aan.
// naam en uitleg mogen een functie zijn: dan lopen het versierwoord, het geldteken en de bedragen mee met het spel.
const upNaam = e => String(e.upgradeNaam || '').trim() || 'slinger';
const KEUZES = {
  minispellen: [
    { id: 'quiz', ico: '🎤', naam: 'Feestquiz', uitleg: 'Een vraag, en wie het snelst goed tikt krijgt de meeste punten.' },
    { id: 'kaarsjes', ico: '🎂', naam: 'Kaarsjes uit!', uitleg: 'Tik alle kaarsjes uit. Sommige gaan stiekem weer aan.' },
    { id: 'stop', ico: '⏰', naam: 'Stop de wijzer', uitleg: 'Stop de wijzer precies op de ster, drie keer en steeds sneller.' },
    { id: 'onthoud', ico: '🎁', naam: 'Onthoud het feest', uitleg: 'Kijk welke plaatjes oplichten en tik ze in dezelfde volgorde na.' },
    { id: 'ballon', ico: '🎈', naam: 'Pomp de ballon', uitleg: 'Hoe groter hoe beter, maar knapt hij, dan krijg je niets.' }],
  troeven: [
    { id: 'stuur', ico: '🎲', naam: 'Geluksdobbelstenen', uitleg: 'Je kiest zelf hoeveel je straks gooit.' },
    { id: 'vrijkaart', ico: '🎟️', naam: 'Vrijkaartje', uitleg: 'De eerstvolgende huur hoef je niet te betalen.' },
    { id: 'nogeen', ico: '🎤', naam: 'Toegift', uitleg: 'Na je worp mag je nog een keer gooien.' },
    { id: 'taxi', ico: '🚌', naam: 'Partybus', uitleg: 'Na je worp rijd je naar een plek die nog vrij is. Jij kiest welke, en je mag hem kopen.' },
    { id: 'feest', ico: '💃', naam: 'Feest bij jou thuis', uitleg: 'Tot je weer aan de beurt bent, krijg je dubbele huur.' },
    { id: 'slinger', ico: '🎏', naam: e => `Gratis ${upNaam(e)}`, uitleg: e => `Je hangt gratis een ${upNaam(e)} op bij een van je plekken.` },
    { id: 'losknoop', plaag: true, ico: '🛠️', naam: 'Losgeknoopt', uitleg: e => `Je haalt een ${upNaam(e)} weg bij een ander.` },
    { id: 'corvee', plaag: true, ico: '🧽', naam: 'Afwasbriefje', uitleg: 'Een ander moet een beurt afwassen, of betaalt om eronderuit te komen.' },
    { id: 'graai', plaag: true, ico: '🎭', naam: 'Greep in de tas', uitleg: 'Je pakt een troef van een ander, zonder te zien welke.' },
    { id: 'uitkoop', plaag: true, ico: '🏆', naam: 'Gouden handdruk', uitleg: 'Je koopt een plek van een ander, ook als die niet wil. Wat dat kost, stel je hieronder in.' }],
  gebeurtenissen: [
    { id: 'rommelmarkt', ico: '🎟️', naam: 'Rommelmarkt', uitleg: e => `Vrije plekken en ${upNaam(e)}s kosten deze ronde de helft.` },
    { id: 'openhuis', ico: '🏠', naam: 'Open huis', uitleg: e => `Niemand betaalt huur: gast en eigenaar krijgen allebei ${e.munt}50.` },
    { id: 'drukte', ico: '🎶', naam: 'Volle bak', uitleg: 'Alle huur is deze ronde dubbel.' },
    { id: 'veildag', ico: '🔨', naam: 'Veilingdag', uitleg: 'Elke vrije plek waar iemand op komt, wordt meteen geveild.' },
    { id: 'ruilbeurs', ico: '📦', naam: 'Ruilbeurs', uitleg: e => `Wie het eerst samen ruilt, krijgt allebei ${e.munt}100.` },
    { id: 'jackpot', ico: '💰', naam: 'Jackpot', uitleg: e => `Er komt ${e.munt}100 bij in de cadeaupot, en wie dubbel gooit wint de hele pot.` },
    { id: 'cadeautjes', ico: '🎁', naam: 'Cadeauregen', uitleg: 'Iedereen krijgt meteen een troef.' },
    { id: 'rondje', ico: '🥂', naam: 'Rondje van de rijkste', uitleg: e => `Wie het meeste waard is, geeft alle anderen ${e.munt}100.` },
    { id: 'stoelendans', ico: '🪑', naam: 'Stoelendans', uitleg: 'Alle pionnen schuiven door: je staat ineens op de plek van een ander.' },
    { id: 'taxatie', ico: '🔑', naam: 'Taxatiedag', uitleg: e => `De bank betaalt de volle prijs voor plekken en ${upNaam(e)}s die je verkoopt.` }]
};
const KEUZEVELD = { minispellen: ['minispellen', false], troeven: ['troevenUit', true], gebeurtenissen: ['gebeurtenissenUit', true] };      // [veld, true = in het veld staat wat UIT is]
// welke id's doen er mee? Een ontbrekend of leeg veld betekent: alles
function keuzeAan(soort, e = E) {
  const [k, uit] = KEUZEVELD[soort], alle = KEUZES[soort].map(x => x.id), l = Array.isArray(e[k]) ? e[k] : [];
  return !l.length ? alle : alle.filter(id => l.includes(id) !== uit);
}
// schrijft de keuze weg; staat alles aan, dan verdwijnt het veld (dat is de standaard)
function zetKeuze(soort, aan, e = E) {
  const [k, uit] = KEUZEVELD[soort], alle = KEUZES[soort].map(x => x.id), l = alle.filter(id => aan.includes(id) !== uit);
  if (alle.every(id => aan.includes(id)) || !l.length) delete e[k]; else e[k] = l;
}

// Plaatjes die het spel kent (zelfde lijst als in game.js) en hoe ze in de kiezer heten
const BEELD = { '🚀': 'start', '🪜': 'zolder', '📸': 'herinnering', '🔧': 'garage', '🗄️': 'kantoortje', '🚲': 'bakfiets', '☕': 'koffie', '🥪': 'kantine',
  '🧽': 'afwas', '⛱️': 'terras', '🛠️': 'werkplaats', '🎁': 'verrassing', '📦': 'magazijn', '🚌': 'partybus', '✨': 'showroom', '💝': 'cadeaupot',
  '🥳': 'feestzaal', '🪑': 'vergaderzaal', '📚': 'bibliotheek', '🎨': 'atelier', '⛴️': 'boot', '🌿': 'daktuin', '🎪': 'paviljoen', '🍽️': 'corvee',
  '🔭': 'sterrenwacht', '🎭': 'theater', '🎈': 'ballon', '💃': 'balzaal', '🏆': 'plein', '🎂': 'p-taart', '🥂': 'feestzaal', '🎉': 'p-knaller',
  '🌟': 'p-ster', '🔨': 'hamer', '💰': 'geld', '🌭': 'worst', '🎤': 'microfoon', '🎟️': 'lot', '🎆': 'vuurwerk', '🎶': 'dans', '🎲': 'dobbel',
  '🍰': 'taart', '🔑': 'sleutel', '❤️': 'hart', '🏠': 'huis', '⏰': 'klok', '🎏': 'slinger' };
const BEELDNAAM = { start: 'Raket', zolder: 'Zolder', herinnering: 'Fototoestel', garage: 'Garage', kantoortje: 'Kantoortje', bakfiets: 'Bakfiets', koffie: 'Koffie', kantine: 'Kantine',
  afwas: 'Afwas', terras: 'Terras', werkplaats: 'Werkplaats', verrassing: 'Cadeau', magazijn: 'Magazijn', partybus: 'Bus', showroom: 'Showroom', cadeaupot: 'Cadeaupot', feestzaal: 'Feestzaal',
  vergaderzaal: 'Vergadertafel', bibliotheek: 'Boeken', atelier: 'Atelier', boot: 'Boot', daktuin: 'Tuin', paviljoen: 'Tent', corvee: 'Corvee', sterrenwacht: 'Sterrenwacht', theater: 'Theater',
  ballon: 'Luchtballon', balzaal: 'Balzaal', plein: 'Beker', 'p-taart': 'Feesttaart', 'p-knaller': 'Knaller', 'p-ster': 'Ster', hamer: 'Hamer', geld: 'Geld', worst: 'Barbecue', microfoon: 'Microfoon',
  lot: 'Lot', vuurwerk: 'Vuurwerk', dans: 'Muziek', dobbel: 'Dobbelsteen', taart: 'Taartpunt', sleutel: 'Sleutel', hart: 'Hart', huis: 'Huis', klok: 'Klok', slinger: 'Slinger' };

const G = (min, max, stap) => ({ min, max, stap });
const GRENZEN = { startGeld: G(100, 20000, 50), salaris: G(0, 2000, 10), maxRondes: G(0, 60, 1), finaleHuur: G(1, 10, 1), duurderPer: G(0, 50, 1), doorstart: G(50, 5000, 50), steun: G(0, 2000, 10),
  afkoop: G(0, 1000, 10), potStart: G(0, 5000, 50), uitkoopKeer: G(1, 5, 0.25), slingerVanaf: G(1, 3, 1), miniElke: G(0, 10, 1), veilTijd: G(10, 60, 5), miniPrijs: G(0, 2000, 10), upgradeFactor: G(1, 50, 0.5),
  specialHuur: G(0, 2000, 5), prijs: G(10, 5000, 10), huur: G(0, 2000, 1), bedrag: G(0, 2000, 10), upgrade: G(10, 2000, 10) };
const GETALLEN = ['startGeld', 'salaris', 'maxRondes', 'finaleHuur', 'duurderPer', 'doorstart', 'steun', 'afkoop', 'potStart', 'uitkoopKeer', 'slingerVanaf', 'miniElke', 'veilTijd'];
const RIJEN = { miniPrijs: 3, upgradeFactor: 4, specialHuur: 4 };
const ANIMS = { stuiter: 'Stuiteren', draai: 'Draaien', zweef: 'Zweven', tril: 'Trillen', groei: 'Groeien' };
const SOORT = { start: 'Start', straat: 'Plek', kaart: 'Kaartvak', special: 'Voertuig', afwas: 'Hoek', belasting: 'Betaalvak', bonus: 'Krijgvak', pot: 'Hoek', naarafwas: 'Hoek' };
const FOTO_OK = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX = { titel: 40, ondertitel: 60, munt: 3, upgradeNaam: 16, vakNaam: 28, vakKort: 16, groepNaam: 20, kaart: 240, van: 40, vraag: 160, antwoord: 60, quiz: 60, stapel: 80, jubilaris: 30, begroeting: 240 };

// ---------------------------------------------------------------- beginspel per gelegenheid
// Alleen namen en plaatjes van plekken; alles wat hier niet staat, komt uit config.js.
const jaarTekst = j => String(j).replace('.', ',');
const GELEGENHEDEN = {
  werk: { naam: 'Werkjubileum', ico: '🌟', jaren: 'Hoeveel jaar in dienst?', wie: 'de jubilaris', vb: 25, onder: j => j ? `${jaarTekst(j)} jaar bij de zaak!` : 'Een jubileum om te vieren!', vakken: {} },
  huwelijk: { naam: 'Huwelijksfeest', ico: '❤️', jaren: 'Hoeveel jaar getrouwd?', wie: 'het bruidspaar', titel: 'Het Trouwspel', vb: 12.5, onder: j => j ? `${jaarTekst(j)} jaar getrouwd!` : 'Een feest vol liefde!', vakken: {
    1: ['De Eerste Ontmoeting', '❤️', 'Ontmoeting'], 3: ['Het Afspraakje', '☕'], 4: ['De Dansavond', '🎶'], 6: ['Het Eerste Huisje', '🏠'], 7: ['De Keukentafel', '🥪'], 9: ['Het Balkon', '⛱️'],
    10: ['De Kluszolder', '🪜'], 12: ['De Schuur', '🛠️'], 14: ['De Garage', '🔧'], 17: ['Het Gemeentehuis', '🪑'], 19: ['De Fotomuur', '📸'], 20: ['De Hobbykamer', '🎨'],
    22: ['De Achtertuin', '🌿'], 23: ['De Camping', '🎪'], 25: ['De Sterrennacht', '🔭'], 31: ['De Feestlocatie', '🏆'] } },
  verjaardag: { naam: 'Verjaardag', ico: '🎂', jaren: 'Hoe oud wordt de jarige?', wie: 'de jarige', titel: 'Het Verjaardagsspel', vb: 60, onder: j => j ? `${jaarTekst(j)} jaar jong!` : 'Lang zal je leven!', vakken: {
    1: ['Het Geboortehuis', '🏠'], 3: ['De Speelzolder', '🪜'], 4: ['Het Schoolplein', '🎲'], 6: ['De Snackbar', '🌭'], 7: ['De Koffiehoek', '☕'], 10: ['De Fietsenschuur', '🔧'],
    12: ['De Klushoek', '🛠️'], 14: ['De Kledingkast', '✨'], 17: ['De Keukentafel', '🪑'], 19: ['De Leeshoek', '📚'], 20: ['De Hobbykamer', '🎨'], 22: ['De Achtertuin', '🌿'], 23: ['De Camping', '🎪'],
    27: ['Het Podium', '🎤'], 29: ['De Dansvloer', '💃'], 31: ['Het Feestplein', '🏆'] } },
  pensioen: { naam: 'Pensioen', ico: '⏰', jaren: 'Hoeveel jaar gewerkt?', wie: 'de pensionado', titel: 'Het Pensioenspel', vb: 40, onder: j => j ? `Na ${jaarTekst(j)} jaar welverdiend!` : 'Welverdiend genieten!', vakken: {
    1: ['De Eerste Werkdag', '⏰'], 22: ['De Moestuin', '🌿'], 23: ['De Camperplek', '🎪'], 29: ['De Dansles', '💃'], 31: ['Het Vrijheidsplein', '🏆'] } },
  anders: { naam: 'Iets anders', ico: '🎉', jaren: '', wie: 'de hoofdpersoon', titel: 'Het Feestspel', onder: () => 'Een feest om te onthouden!', vakken: {} }
};
// standaardkaarten die niet bij elke gelegenheid passen: [uit config.js, wat er dan komt te staan]
const KAART_ANDERS = {
  huwelijk: [['Een oud-collega belt', 'Een oude vriend belt'], ['Jubileumbonus!', 'Er zit een envelop tussen de cadeaus!']],
  verjaardag: [['Een oud-collega belt', 'Een oude vriend belt'], ['Jubileumbonus!', 'Verjaardagsgeld!']],
  pensioen: [['Jubileumbonus!', 'Afscheidsbonus!']],
  anders: [['Een oud-collega belt', 'Een oude vriend belt'], ['Jubileumbonus!', 'Een meevaller!']]
};
// en quizvragen die over een huwelijk gaan (de antwoorden kloppen bij allebei)
const VRAAG_ANDERS = [['Hoeveel jaar getrouwd ben je bij een zilveren bruiloft?', 'Na hoeveel jaar vier je een zilveren jubileum?'], ['Welk jubileum vier je na 60 jaar huwelijk?', 'Welk jubileum hoort bij 60 jaar?']];
// ---------------------------------------------------------------- het bord: maten, kleuren en standaardvakken
// bordregels.js (van het spel) legt vast welke borden kunnen; hier komt erbij hoe de standaardvakken bij elke gelegenheid heten.
const BORD = window.BORD, MATEN = BORD.GROOTTES, LETTERS = BORD.PALET.map(p => p.sleutel);
const basisGroep = g => BASIS.groepen[g] || BORD.PALET.find(p => p.sleutel === g) || BORD.PALET[0];
const VOORSTEL = {}; const voorstel = n => VOORSTEL[n] || (VOORSTEL[n] = BORD.voorstel(MATEN.includes(n) ? n : BASIS.vakken.length));
// namen voor als iemand een kleur groter maakt of een nieuwe kleur begint
const MEER_PLEKKEN = { A: [['De Huurkamer', '🏠']], B: [['De Taartensalon', '🍰']], C: [['De Timmerhoek', '🔨']], D: [['De Muziekkamer', '🎶']], E: [['Het Barbecueveld', '🌭'], ['De Kampvuurplek', '✨']], F: [['Het Vuurwerkveld', '🎆'], ['De Prijzenkast', '🏆']],
  G: [['De Dobbeltafel', '🎲'], ['Het Fotohoekje', '📸'], ['De Loterijkraam', '🎟️'], ['De Schatkamer', '🔑']], H: [['Het Zomerhuis', '⛱️'], ['Het Uitkijkpunt', '🔭'], ['De Rozentuin', '🌿'], ['De Buffetzaal', '🍽️']] };
const MEER_VAKKEN = [{ type: 'belasting', naam: 'Rondje voor iedereen', ico: '🥂', bedrag: 100 }, { type: 'belasting', naam: 'Kapotte vaas', ico: '🌿', bedrag: 60 }, { type: 'belasting', naam: 'Taxi naar huis', ico: '🚌', bedrag: 80 }, { type: 'belasting', naam: 'Nieuwe feestkleding', ico: '✨', bedrag: 120 }, { type: 'belasting', naam: 'Zoekgeraakte jas', ico: '🔑', bedrag: 50 },
  { type: 'bonus', naam: 'Meevaller', ico: '💰', bedrag: 100 }, { type: 'bonus', naam: 'Gewonnen lot', ico: '🎟️', bedrag: 80 }, { type: 'bonus', naam: 'Envelop met inhoud', ico: '🎁', bedrag: 120 }, { type: 'bonus', naam: 'Statiegeld', ico: '🌟', bedrag: 60 }, { type: 'bonus', naam: 'Teruggevonden geld', ico: '🔑', bedrag: 50 }];
const SPECIAAL = [['De Bakfiets', '🚲'], ['De Partybus', '🚌'], ['De Rondvaartboot', '⛴️'], ['De Luchtballon', '🎈']].map(([naam, ico]) => ({ type: 'special', naam, ico, prijs: 150 }));
// waar hoort een vak bij? Vakken met dezelfde sleutel putten uit dezelfde voorraad standaardnamen
const soortSleutel = v => v.type === 'straat' ? v.groep : v.type === 'kaart' ? v.stapel : v.type;
const rond10 = n => Math.max(10, Math.round(n / 10) * 10);
const VOORRAAD = {};
// alle standaardvakken voor een gelegenheid, per soort: eerst die van een bord van deze maat, dan de rest. id = de naam in het gewone spel
function voorraad(gel, n) {
  const sl = gel + n; if (VOORRAAD[sl]) return VOORRAAD[sl];
  const uit = {}, al = new Set(), anders = {};
  Object.entries((GELEGENHEDEN[gel] || GELEGENHEDEN.anders).vakken).forEach(([i, x]) => { anders[BASIS.vakken[i].naam] = x; });
  const erbij = v => {
    const k = soortSleutel(v); if (v.type !== 'kaart' && al.has(v.naam) || v.type === 'kaart' && uit[k]) return; al.add(v.naam);
    const x = Object.assign(kloon(v), { id: v.naam }), a = anders[v.naam]; if (a) { x.naam = a[0]; x.ico = a[1]; if (a[2]) x.kort = a[2]; else delete x.kort; }
    (uit[k] = uit[k] || []).push(x);
  };
  [n, ...MATEN.filter(m => m !== n)].forEach(m => voorstel(m).vakken.forEach(erbij)); BASIS.vakken.forEach(erbij); SPECIAAL.forEach(erbij); MEER_VAKKEN.forEach(erbij);
  LETTERS.forEach(g => MEER_PLEKKEN[g].forEach(([naam, ico]) => { const l = uit[g] && uit[g].length > 1 ? uit[g] : voorstel(40).vakken.filter(v => v.groep === g), prijs = rond10((l[l.length - 1].prijs + l[l.length - 2].prijs) / 2); erbij({ type: 'straat', groep: g, naam, ico, prijs, huur: Math.max(1, Math.round(prijs * .15)) }); }));
  return VOORRAAD[sl] = uit;
}
const vlak = (gel, n) => Object.values(voorraad(gel, n)).flat();
// staat hier nog een naam van het spel zelf? Dan is het nog niet "van jou"
const isStdNaam = (naam, e = E) => vlak(GELEGENHEDEN[e.feest.gelegenheid] ? e.feest.gelegenheid : 'anders', e.vakken.length).some(v => v.naam === String(naam).trim());
// Wat zou er op elk vak staan als je er zelf niets aan had veranderd? Vakken die hun standaardnaam nog hebben, houden die;
// de andere krijgen van hun soort de standaardnamen die nog over zijn. Zo klopt het ook na wisselen of een andere indeling.
let laatsteStd = null;
function stdBord(e = E) {
  const n = e.vakken.length, gel = GELEGENHEDEN[e.feest.gelegenheid] ? e.feest.gelegenheid : 'anders', sl = gel + '|' + e.vakken.map(v => soortSleutel(v) + ':' + v.naam).join('|');
  if (laatsteStd && laatsteStd.sl === sl) return laatsteStd.uit;
  const vr = voorraad(gel, n), uit = [], per = {}, plekken_ = Object.values(vr).flat().filter(x => x.type === 'straat'), bezet = new Set(e.vakken.map(v => v.naam)), vergeven = new Set();
  e.vakken.forEach((v, i) => { const k = soortSleutel(v); (per[k] = per[k] || []).push(i); });
  const vast = {};      // eerst de vakken die hun standaardnaam nog hebben; van twee met dezelfde naam telt de eerste
  e.vakken.forEach((v, i) => { const x = (vr[soortSleutel(v)] || []).find(y => y.naam === v.naam); if (x && !vergeven.has(x.naam)) { vast[i] = x; if (v.type !== 'kaart') vergeven.add(x.naam); } });
  Object.entries(per).forEach(([k, l_]) => {
    const l = vr[k] || []; if (!l.length) return l_.forEach(i => { uit[i] = kloon(e.vakken[i]); });
    const in_ = l_.map(i => vast[i]), over = l.filter(x => !in_.includes(x)); let r = 0;
    l_.forEach(i => {
      if (vast[i] || e.vakken[i].type === 'kaart') { uit[i] = kloon(vast[i] || l[0]); return; }
      const y = over[r++] || l[l.length - 1], elders = e.vakken[i].type === 'straat' && !vergeven.has(e.vakken[i].naam) && plekken_.find(x => x.naam === e.vakken[i].naam);
      // een standaardplek die een andere kleur kreeg, houdt zijn naam maar krijgt de prijs van die kleur
      const x = elders || (!bezet.has(y.naam) && !vergeven.has(y.naam) ? y : [...over, ...(y.type === 'straat' ? plekken_ : [])].find(z => !bezet.has(z.naam) && !vergeven.has(z.naam)) || y);
      vergeven.add(x.naam); uit[i] = kloon(y); uit[i].naam = x.naam; uit[i].ico = x.ico; if (x.kort) uit[i].kort = x.kort; else delete uit[i].kort;
    });
  });
  uit.forEach(x => { delete x.id; });
  laatsteStd = { sl, uit }; return uit;
}
// staat er nog een standaardnaam, dan is dit dezelfde plek zoals hij bij een andere gelegenheid heet
function naamBij(v, van, naar_, n) {
  const x = vlak(van, n).find(y => y.type === v.type && y.naam === v.naam && y.ico === v.ico && (y.kort || '') === (v.kort || '')); if (!x) return null;
  const y = vlak(naar_, n).find(z => z.id === x.id); return y && (y.naam !== v.naam || y.ico !== v.ico || (y.kort || '') !== (v.kort || '')) ? y : null;
}
const vakReg = t => new RegExp('(?:\\b(?:de|het|een) )?' + String(t).replace(/^(De|Het|Een) /, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
const inZin = n => n === 'Afwasdienst' ? 'de afwasdienst' : String(n).replace(/^(De|Het|Een) /, m => m.toLowerCase());      // voor in een lopende zin
const cacheStd = {};
// het spel zoals iemand het krijgt voor deze gelegenheid en deze bordgrootte: hiermee vergelijken we wat al "van jou" is
function standaard(gel, n = BASIS.vakken.length) {
  gel = GELEGENHEDEN[gel] ? gel : 'anders'; if (!MATEN.includes(n)) n = BASIS.vakken.length;
  if (cacheStd[gel + n]) return cacheStd[gel + n];
  const o = kloon(BASIS), vs = voorstel(n), gewoon = n === BASIS.vakken.length;
  if (!gewoon) { o.vakken = kloon(vs.vakken); o.groepen = kloon(vs.groepen); ['startGeld', 'salaris', 'maxRondes'].forEach(k => { if (vs[k] != null) o[k] = vs[k]; }); delete o.afwasVak; }
  o.feest = { gelegenheid: gel };
  // een kaart die naar een plek stuurt, gaat op elk bord naar dezelfde plek; is die er niet, dan naar een die erop lijkt
  if (!gewoon) STAPELS.forEach(s => o.kaarten[s].forEach(k => { if (k.naar == null) return; const was = BASIS.vakken[k.naar], i = lijktOp(was, o.vakken); if (o.vakken[i].naam !== was.naam) k.tekst = k.tekst.replace(vakReg(was.naam), inZin(o.vakken[i].naam)); k.naar = i; }));
  o.vakken.forEach(v => { const y = naamBij(v, 'anders', gel, n); if (y) { v.naam = y.naam; v.ico = y.ico; if (y.kort) v.kort = y.kort; else delete v.kort; } });
  STAPELS.forEach(s => o.kaarten[s].forEach(k => (KAART_ANDERS[gel] || []).forEach(([a, b]) => { k.tekst = k.tekst.replace(a, b); })));
  if (gel !== 'huwelijk') (o.quiz || []).forEach(q => VRAAG_ANDERS.forEach(([a, b]) => { if (q.vraag === a) q.vraag = b; }));
  o.ondertitel = ondertitelVoor(o.feest); o.titel = titelVoor(o.feest);
  return cacheStd[gel + n] = controleer(o, false).editie;
}
// welk vak lijkt het meest op dit vak? Zelfde naam, anders zelfde soort hoek, zelfde kleur, zelfde soort, en anders Start. Nooit een kaartvak.
function lijktOp(was, vakken) {
  const zoek = f => vakken.findIndex(f), i = [v => v.naam === was.naam && v.type === was.type, v => v.type === was.type && !['straat', 'special', 'kaart', 'belasting', 'bonus'].includes(v.type), v => was.groep && v.groep === was.groep,
    v => was.type !== 'kaart' && v.type === was.type && (was.type !== 'straat' || v.prijs >= was.prijs), v => was.type !== 'kaart' && v.type === was.type].map(zoek).find(x => x >= 0);
  return i == null ? 0 : i;
}
function titelVoor(f) { const n = String(f.jubilaris || '').trim(); return !n ? (GELEGENHEDEN[f.gelegenheid] || GELEGENHEDEN.anders).titel || BASIS.titel : (/ /.test(n) || n.length > 24 ? `Het spel van ${n}` : `Het ${n}-spel`).slice(0, MAX.titel); }
const ondertitelVoor = f => (GELEGENHEDEN[f.gelegenheid] || GELEGENHEDEN.anders).onder(f.jaren || 0).slice(0, MAX.ondertitel);

// ---------------------------------------------------------------- controleren: maakt van oude of onbekende invoer een nette editie
// streng = fouten melden (openen van een bestand of tekst); anders stil herstellen (eigen opslag).
function controleer(o, streng) {
  const fout = [], meld = t => { if (fout.length < 12) fout.push(t); };
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { fout: ['Dit is geen spel uit de maker. Kopieer de hele tekst, van het eerste { tot en met het laatste }.'] };
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const tekst = (x, max, std, wat) => { if (x == null) return std; if (typeof x !== 'string' && typeof x !== 'number') { meld(`${wat} is geen tekst.`); return std; } return String(x).slice(0, max); };
  const plaatje = (x, std, wat) => { const t = tekst(x, 8, std, wat); return /[<>"'&]/.test(t) ? std : t; };
  const getal = (x, std, wat, g) => {
    if (x == null) return std;
    if (typeof x === 'string' && x.trim() !== '') x = +x;
    if (typeof x !== 'number' || !Number.isFinite(x)) { meld(`${wat} moet een getal zijn.`); return std; }
    if (g) x = Math.min(g.max, Math.max(g.min, x));
    return g && g.stap % 1 ? Math.round(x * 100) / 100 : Math.round(x);
  };
  const foto = (x, wat) => { if (typeof x !== 'string' || !x) return ''; if (!x.startsWith('data:')) return /[<>"'\s]/.test(x) ? '' : x.slice(0, 300); if (FOTO_OK.test(x)) return x; meld(`${wat} is beschadigd.`); return ''; };

  const e = { vorm: VORM, titel: tekst(o.titel, MAX.titel, BASIS.titel, 'De titel'), ondertitel: tekst(o.ondertitel, MAX.ondertitel, BASIS.ondertitel, 'De ondertitel'),
    munt: tekst(o.munt, MAX.munt, BASIS.munt, 'Het muntteken').replace(/[<>&"'`]/g, ''), upgradeNaam: tekst(o.upgradeNaam, MAX.upgradeNaam, BASIS.upgradeNaam, 'De naam van de slinger').trim() || BASIS.upgradeNaam };
  const f = obj(o.feest), u = obj(o.uiterlijk), org = obj(o.organisator);
  e.feest = { jubilaris: tekst(f.jubilaris, MAX.jubilaris, '', 'De naam van de jubilaris'), gelegenheid: GELEGENHEDEN[f.gelegenheid] ? f.gelegenheid : 'anders', jaren: getal(f.jaren, 0, 'Het aantal jaren', G(0, 150, 0.5)),
    datum: /^\d{4}-\d\d-\d\d$/.test(f.datum) ? f.datum : '', begroeting: tekst(f.begroeting, MAX.begroeting, '', 'De begroeting'), foto: foto(f.foto, 'De foto van de jubilaris') };
  // "25 jaar samen!" uit config.js is alleen een invulling: hoort er een andere gelegenheid bij, dan komt daar de passende regel
  if (GELEGENHEDEN[f.gelegenheid] && (o.ondertitel == null || (o.vorm !== VORM && e.ondertitel === BASIS.ondertitel && f.gelegenheid !== 'huwelijk'))) e.ondertitel = ondertitelVoor(e.feest);
  const woord = (x, std) => typeof x === 'string' && x !== 'undefined' && /^[a-z]{1,20}$/.test(x) ? x : std;
  e.uiterlijk = { palet: woord(u.palet, 'tuinfeest'), tafel: ['turkoois', 'nachtblauw', 'bosgroen', 'pruim'].includes(u.tafel) ? u.tafel : 'turkoois' };
  e.organisator = { whatsapp: tekst(org.whatsapp, 20, '', 'Het WhatsApp-nummer').replace(/\D/g, ''), email: tekst(org.email, 80, '', 'Het e-mailadres').trim() };
  GETALLEN.forEach(k => { e[k] = getal(o[k], BASIS[k], `Het getal "${k}"`, GRENZEN[k]); });
  e.gebeurtenissen = o.gebeurtenissen == null ? BASIS.gebeurtenissen !== false : o.gebeurtenissen !== false;
  Object.entries(RIJEN).forEach(([k, n]) => { const r = Array.isArray(o[k]) ? o[k] : BASIS[k]; e[k] = Array.from({ length: n }, (_, i) => getal(r[i], BASIS[k][i], `Het getal "${k}"`, GRENZEN[k])); });
  Object.keys(KEUZES).forEach(s => { if (Array.isArray(o[KEUZEVELD[s][0]])) zetKeuze(s, keuzeAan(s, o), e); });
  if (!keuzeAan('gebeurtenissen', e).length) { e.gebeurtenissen = false; delete e.gebeurtenissenUit; }

  if (!Array.isArray(o.vakken)) return { fout: ['De vakken van het bord ontbreken. Waarschijnlijk is de tekst niet helemaal gekopieerd.'] };
  const N = o.vakken.length;
  if (!MATEN.includes(N)) return { fout: [`Er horen ${MATEN.slice(0, -1).join(', ')} of ${MATEN[MATEN.length - 1]} vakken in te zitten, maar hier staan er ${N} in. Waarschijnlijk is de tekst niet helemaal gekopieerd.`] };
  // Eerst van elk vak de soort (en kleur of stapel). Een bord dat zo niet speelbaar is, blijft gewoon staan: Het bord zegt dan wat eraan mankeert.
  const hoek = Object.fromEntries(BORD.hoeken(N).map(x => [x.i, x.type])), vs = voorstel(N).vakken, TUSSEN = ['straat', 'special', 'kaart', 'belasting', 'bonus'];
  const ruw = o.vakken.map((v, i) => {
    if (!v || typeof v !== 'object') { meld(`Vak ${i + 1} is leeg of kapot.`); v = {}; }
    if (hoek[i] ? v.type !== hoek[i] : !TUSSEN.includes(v.type)) { if (v.type) meld(`Vak ${i + 1} is van een soort die daar niet kan staan.`); return kloon(vs[i]); }
    const x = { type: v.type, naam: v.naam };
    if (v.type === 'straat') x.groep = LETTERS.includes(v.groep) ? v.groep : LETTERS[0]; if (v.type === 'kaart') x.stapel = STAPELS.includes(v.stapel) ? v.stapel : STAPELS[0];
    return x;
  });
  e.groepen = {};      // de volgorde van de velden blijft zoals die was: een deellink hangt daarvan af
  const std = stdBord({ vakken: ruw, feest: e.feest }), VELD = { straat: ['prijs', 'huur'], special: ['prijs'], belasting: ['bedrag'], bonus: ['bedrag'] };
  e.vakken = ruw.map((r, i) => {
    const v = o.vakken[i] && o.vakken[i].type === r.type ? o.vakken[i] : r, b = std[i], wie = `vak ${i + 1}`, n = { type: r.type };
    if (r.groep) n.groep = r.groep;
    if (r.stapel) n.stapel = r.stapel;
    n.naam = tekst(v.naam, MAX.vakNaam, b.naam, `De naam van ${wie}`); n.ico = plaatje(v.ico, b.ico, `Het plaatje van ${wie}`);
    const kort = tekst(v.kort, MAX.vakKort, '', `De korte naam van ${wie}`).trim(); if (kort) n.kort = kort;
    (VELD[r.type] || []).forEach(k => { n[k] = getal(v[k], b[k] == null ? 100 : b[k], `Een bedrag bij ${wie}`, GRENZEN[k]); });
    return n;
  });
  // de zes gewone kleuren staan er altijd in, de zevende en achtste alleen als het bord ze gebruikt
  LETTERS.filter(k => BASIS.groepen[k] || e.vakken.some(v => v.groep === k)).forEach(k => { const b = basisGroep(k), g = obj(obj(o.groepen)[k]); e.groepen[k] = { kleur: /^#[0-9a-fA-F]{6}$/.test(g.kleur) ? g.kleur : b.kleur, upgrade: getal(g.upgrade, b.upgrade, 'De slingerprijs', GRENZEN.upgrade), naam: tekst(g.naam, MAX.groepNaam, BASIS.groepen[k] ? b.naam || '' : '', 'De naam van een kleur') }; });
  // eigen pionnen en spelerskleuren; ontbreekt het veld, dan zijn het die van het spel
  const sp = netteSpelers(o.spelers); if (sp) e.spelers = sp;

  if (!o.kaarten || typeof o.kaarten !== 'object') return { fout: ['De kaarten ontbreken. Waarschijnlijk is de tekst niet helemaal gekopieerd.'] };
  e.kaarten = {};
  STAPELS.forEach(s => {
    const l = o.kaarten[s];
    if (!Array.isArray(l) || !l.length) { if (streng) meld(`De stapel ${s} is leeg of ontbreekt.`); e.kaarten[s] = kloon(BASIS.kaarten[s]); return; }
    e.kaarten[s] = l.slice(0, MAX.stapel).map((k, i) => {
      const wie = `kaart ${i + 1} van ${s}`;
      if (!k || typeof k !== 'object') { meld(`K${wie.slice(1)} is leeg of kapot.`); return { tekst: '', ico: '🎉', anim: 'stuiter' }; }
      const n = { tekst: tekst(k.tekst, MAX.kaart, '', `De tekst van ${wie}`), ico: plaatje(k.ico, '🎉', `Het plaatje van ${wie}`), anim: ANIMS[k.anim] ? k.anim : 'stuiter' };
      const van = tekst(k.van, MAX.van, '', `De naam bij ${wie}`); if (van) n.van = van;
      const ft = foto(k.foto, `De foto bij ${wie}`); if (ft) n.foto = ft;
      if (typeof k.video === 'string' && k.video && !/[<>"'\s]/.test(k.video)) n.video = k.video.slice(0, 300);
      const ef = k.afwas ? 'afwas' : k.troef ? 'troef' : k.naar != null ? 'naar' : ['stappen', 'iedereen', 'geld'].find(x => x in k);
      if (ef === 'afwas' || ef === 'troef') n[ef] = true;
      else if (ef === 'naar') n.naar = getal(k.naar, 0, `Het vak bij ${wie}`, G(0, N - 1, 1));
      else if (ef) n[ef] = getal(k[ef], 0, `Het getal bij ${wie}`, ef === 'stappen' ? G(1 - N, N - 1, 1) : G(-5000, 5000, 1));
      return n;
    });
  });
  if (o.quiz != null && !Array.isArray(o.quiz)) meld('De quizvragen zijn beschadigd.');
  e.quiz = (Array.isArray(o.quiz) ? o.quiz : BASIS.quiz || []).slice(0, MAX.quiz).map((q, i) => {
    if (!q || typeof q !== 'object' || !Array.isArray(q.opties)) { meld(`Quizvraag ${i + 1} is leeg of kapot.`); return { vraag: '', opties: ['', ''], goed: 0 }; }
    const opties = q.opties.slice(0, 4).map(x => tekst(x, MAX.antwoord, '', `Een antwoord bij quizvraag ${i + 1}`)); while (opties.length < 2) opties.push('');
    let goed = getal(q.goed, 0, `Het goede antwoord bij quizvraag ${i + 1}`); if (goed < 0 || goed >= opties.length) goed = 0;
    return { vraag: tekst(q.vraag, MAX.vraag, '', `Quizvraag ${i + 1}`), opties, goed };
  });
  return streng && fout.length ? { fout } : { editie: e };
}

// zes spelers met een geldige kleur en pion; null als het precies die van het spel zelf zijn
function netteSpelers(l) {
  if (!Array.isArray(l)) return null; const ids_ = BORD.PIONNEN.map(p => p.id);
  const uit = BORD.SPELERS.map((s, i) => { const x = l[i] && typeof l[i] === 'object' ? l[i] : {}; return { kleur: /^#[0-9a-fA-F]{6}$/.test(x.kleur) ? x.kleur.toLowerCase() : s.kleur, pion: ids_.includes(x.pion) ? x.pion : s.pion }; });
  return uit.every((x, i) => x.kleur === BORD.SPELERS[i].kleur.toLowerCase() && x.pion === BORD.SPELERS[i].pion) ? null : uit;
}

// ---------------------------------------------------------------- bewaren
let E = null, W = null, bewaard = 'ja', laatstBewaard = '', tBewaar = 0, laadmelding = '';
const nieuwWerk = () => ({ gestart: false, inzendingen: [], klaar: {}, halve: {}, reserve: [], naarWeg: {} });
function lees(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function laad() {
  let o = null, w = null;
  const ruw = lees('jubEditie');
  try { o = JSON.parse(ruw || 'null'); } catch (e) { laadmelding = 'Je bewaarde spel was beschadigd. We hebben een kopie apart gezet en beginnen met het standaardspel.'; }
  try { w = JSON.parse(lees('jubMaker') || 'null'); } catch (e) {}
  W = Object.assign(nieuwWerk(), w && typeof w === 'object' && !Array.isArray(w) ? w : {});
  if (!Array.isArray(W.inzendingen)) W.inzendingen = [];
  ['klaar', 'halve', 'naarWeg'].forEach(k => { if (!W[k] || typeof W[k] !== 'object' || Array.isArray(W[k])) W[k] = {}; });
  W.reserve = (Array.isArray(W.reserve) ? W.reserve : []).filter(v => v && typeof v === 'object' && typeof v.naam === 'string' && ['straat', 'special', 'belasting', 'bonus'].includes(v.type)).slice(0, 40);      // vakken met een eigen naam die nu niet op het bord passen
  const r = o ? controleer(Object.assign(kloon(BASIS), { ondertitel: null }, o), false) : null;
  if (ruw && !(r && r.editie)) { try { localStorage.setItem('jubEditieKapot', ruw); } catch (e) {} if (!laadmelding) laadmelding = 'Je bewaarde spel past niet meer bij dit spel. We hebben een kopie apart gezet en beginnen met het standaardspel.'; }
  E = r && r.editie ? r.editie : kloon(standaard('anders'));
  W.gestart = !!(r && r.editie);                             // al een spel (ook uit de vorige maker): geen startvragen
  // telefoonnummer en e-mailadres van de maker staan niet in het spel zelf, want dat gaat naar alle spelers
  if (W.organisator && typeof W.organisator === 'object' && !E.organisator.whatsapp && !E.organisator.email) E.organisator = { whatsapp: String(W.organisator.whatsapp || '').replace(/\D/g, '').slice(0, 20), email: String(W.organisator.email || '').slice(0, 80) };
  // kaarten zonder tekst gaan niet naar het spel; hier komen ze weer terug op hun plek
  STAPELS.forEach(s => (Array.isArray(W.halve[s]) ? W.halve[s] : []).forEach(([i, k]) => { if (k && typeof k === 'object' && E.kaarten[s].length < MAX.stapel) E.kaarten[s].splice(Math.min(i, E.kaarten[s].length), 0, Object.assign({ tekst: '', ico: '🎉', anim: 'stuiter' }, k)); }));
  W.halve = {};
  laatstBewaard = ruw || '';
}
// het spel zoals het naar het spel en naar anderen gaat: zonder lege kaarten en zonder de contactgegevens van de maker
function speelversie(e = E) {
  const s = Object.assign({}, e, { organisator: { whatsapp: '', email: '' }, kaarten: {} });
  STAPELS.forEach(st => { const vol = e.kaarten[st].filter(k => String(k.tekst).trim()); s.kaarten[st] = vol.length ? vol : kloon(BASIS.kaarten[st]); });
  return s;
}
function bewaar() {
  clearTimeout(tBewaar); tBewaar = 0;
  const w = Object.assign({}, W, { halve: {}, organisator: E.organisator });
  STAPELS.forEach(s => { const l = E.kaarten[s].map((k, i) => [i, k]).filter(([, k]) => !String(k.tekst).trim()); if (l.length && l.length < E.kaarten[s].length) w.halve[s] = l; });
  try {
    const t = JSON.stringify(speelversie());
    if (W.gestart) { localStorage.setItem('jubEditie', t); laatstBewaard = t; }
    localStorage.setItem('jubMaker', JSON.stringify(w));
    bewaard = 'ja';
  } catch (e) { bewaard = 'fout'; }
  toonBewaard();
  return bewaard === 'ja';
}
function straksBewaren() { if (bewaard !== 'fout') bewaard = 'bezig'; toonBewaard(); clearTimeout(tBewaar); tBewaar = setTimeout(bewaar, 500); }
addEventListener('pagehide', () => { if (tBewaar) bewaar(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && tBewaar) bewaar(); });
addEventListener('beforeunload', e => { if (tBewaar) bewaar(); if (bewaard === 'fout') { e.preventDefault(); e.returnValue = ''; } });
// in een ander tabblad gewijzigd: neem dat over, anders overschrijven de tabbladen elkaar
addEventListener('storage', e => {
  if (e.key !== 'jubEditie' || !e.newValue || e.newValue === laatstBewaard || tBewaar) return;
  laad(); terug.length = verder.length = 0; toonAlles(); melding('Je spel is in een ander venster gewijzigd. Die versie staat nu hier.');
});

// ---------------------------------------------------------------- wijzigen en ongedaan maken
const terug = [], verder = [], MAX_TERUG = 80;
const momentopname = naam => ({ naam, e: kloon(E), w: kloon(W), route: route.id + (route.sub ? '/' + route.sub : ''), t: Date.now(), pad: null });
function onthoud(naam, pad) {
  const l = terug[terug.length - 1];
  if (pad && l && l.pad === pad && Date.now() - l.t < 3000) { l.t = Date.now(); verder.length = 0; return; }
  terug.push(Object.assign(momentopname(naam), { pad })); if (terug.length > MAX_TERUG) terug.shift(); verder.length = 0;
}
const haal = pad => String(pad).split('.').reduce((o, k) => o == null ? o : o[k], E);
const WEG_ALS_LEEG = /\.(kort|van|foto|video)$/;
function zet(pad, w) {
  const d = String(pad).split('.'), k = d.pop();
  if (haal(pad) === w) return;
  onthoud('Laatste wijziging', pad);
  const o = d.reduce((x, s) => x[s] == null ? (x[s] = {}) : x[s], E);
  if (w === undefined || (WEG_ALS_LEEG.test(pad) && pad !== 'feest.foto' && !String(w).trim())) delete o[k]; else o[k] = w;
  naWijziging(pad);
}
// meer waarden in een stap, zonder hertekenen (typen in de naam past ook de titel aan); de andere velden op het scherm lopen mee
function zetSamen(w) {
  const paden = Object.keys(w); onthoud('Laatste wijziging', paden[0]);
  paden.forEach(p => { const d = p.split('.'), k = d.pop(); const o = d.reduce((x, s) => x[s], E); if (w[p] === undefined) delete o[k]; else o[k] = w[p]; });
  paden.slice(1).forEach(p => { const i = inhoudEl && inhoudEl.querySelector(`[data-pad="${CSS.escape(p)}"]`); if (i && 'value' in i && i !== document.activeElement) i.value = w[p] ?? ''; });
  naWijziging(paden[0]);
}
function doe(naam, fn, o = {}) {
  onthoud(naam);
  let r; try { r = fn(E, W); } catch (x) { const s = terug.pop(); E = s.e; W = s.w; toonAlles(); melding('Dat lukte niet. Er is niets veranderd.', { soort: 'fout' }); console.error(x); return; }
  straksBewaren(); toonAlles();
  if (o.melding) melding(typeof o.melding === 'string' ? o.melding : naam, { knop: 'Ongedaan maken', doe: ongedaan });
  return r;
}
const doeWerk = (naam, fn, o) => typeof naam === 'function' ? doe('Laatste wijziging', (e, w) => naam(w), fn) : doe(naam, (e, w) => fn(w), o);
function wissel(van, naar_) {
  const s = van.pop(); if (!s) return false;
  naar_.push(Object.assign(momentopname(s.naam), { route: s.route }));
  E = s.e; W = s.w; straksBewaren();
  const nu = route.id + (route.sub ? '/' + route.sub : '');
  if (s.route !== nu && ids().includes(s.route.split('/')[0])) naar(s.route); 
  toonAlles();
  return s;
}
function ongedaan() { const s = wissel(terug, verder); melding(s ? 'Ongedaan gemaakt: ' + s.naam.charAt(0).toLowerCase() + s.naam.slice(1) : 'Er is niets om ongedaan te maken.', s ? { knop: 'Toch wel', doe: opnieuw } : {}); }
function opnieuw() { const s = wissel(verder, terug); if (s) melding('Weer teruggezet.'); }

let tVers = 0;
function naWijziging(pad) {
  straksBewaren();
  const o = onderdelen[route.id];
  if (o && o.naWijziging) probeer(o, () => o.naWijziging(inhoudEl, api, route.sub, pad));
  clearTimeout(tVers); tVers = setTimeout(() => { toonStand(); toonVoorbeeld(); }, 180);
}

// ---------------------------------------------------------------- bouwstenen
const $ = s => document.querySelector(s);
function h(soort, attrs, ...kids) {
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  const m = /^([a-z0-9]*)(.*)$/i.exec(soort), el = document.createElement(m[1] || 'div');
  (m[2].match(/[.#][^.#]+/g) || []).forEach(x => { if (x[0] === '.') el.classList.add(x.slice(1)); else el.id = x.slice(1); });
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class' || k === 'klas') el.classList.add(...String(v).split(/\s+/).filter(Boolean));
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([a, b]) => { if (a.startsWith('--')) el.style.setProperty(a, b); else el.style[a] = b; });
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'htmlFor') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  });
  const erbij = x => { if (x == null || x === false || x === true) return; if (Array.isArray(x)) x.forEach(erbij); else el.append(x instanceof Node ? x : String(x)); };
  kids.forEach(erbij);
  return el;
}
let teller = 0; const uniek = v => v + (++teller);
function pl(e, naam) {
  const b = BEELD[e], los = () => h('span.pl.emoji', { 'aria-hidden': naam ? null : 'true' }, e || ''); if (!b) return los();
  // lukt laden niet, dan nog een keer proberen en anders de emoji zelf laten zien
  let nog = 1; const src = 'img/vak/' + b + '.webp';
  const i = h('img.pl', { src, alt: naam || '', draggable: 'false', loading: 'lazy', onerror: () => { if (nog-- > 0) setTimeout(() => { i.src = src + '?2'; }, 800); else i.replaceWith(los()); } });
  return i;
}
// kleine lijntekeningen voor knoppen
const LIJN = { terug: 'M15 5l-7 7 7 7', verder: 'M9 5l7 7-7 7', ongedaan: 'M9 6L4 11l5 5M4.500 11H14a5.500 5.500 0 0 1 0 11h-2', opnieuw: 'M15 6l5 5-5 5M19.500 11H10a5.500 5.500 0 0 0 0 11h2', oog: 'M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  kruis: 'M6 6l12 12M18 6L6 18', vink: 'M5 12.500l4.500 4.500L19 7.500', let: 'M12 3.500v11M12 19.700v.6', greep: 'M5 9h14M5 15h14', min: 'M6 12h12', plus: 'M6 12h12M12 6v12', op: 'M6 14l6-6 6 6', neer: 'M6 10l6 6 6-6' };
function lijn(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'lijn'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', LIJN[n] || ''); s.append(p); return s; }
const uitleg = (...t) => h('p.uitleg', ...t);
const blok = (kop, onder, ...kids) => h('section.blok', kop ? h('h2', kop) : null, onder ? uitleg(onder) : null, ...kids);
const uitklap = (kop, ...kids) => h('details.uitklap', h('summary', kop, lijn('neer')), h('div.uitklap-in', ...kids));
const rij = (...kids) => h('div.rij', ...kids);
const let_ = (t, soort = 'let') => h('div.let.let-' + soort, { role: soort === 'fout' ? 'alert' : null }, lijn(soort === 'goed' ? 'vink' : 'let'), h('div', t));
const knop = (t, fn, soort = 'sec', attrs) => h('button.knop.k-' + soort, Object.assign({ type: 'button', onclick: fn }, attrs), t);

const bron = o => o.pad != null ? { lees: () => haal(o.pad), schrijf: v => zet(o.pad, v) } : { lees: () => o.waarde, schrijf: v => { o.waarde = v; if (o.zet) o.zet(v); } };
function omhulsel(o, id, invoer, extra) {
  const f = h('div.veld-fout', { id: id + 'f', 'aria-live': 'polite' }), hulp = o.hulp ? h('div.veld-hulp', { id: id + 'h' }, o.hulp) : null;
  const el = h('div.veld', o.label ? h('label', { htmlFor: id }, o.label) : null, hulp, invoer, extra, f);
  el.fout = t => { f.textContent = t || ''; el.classList.toggle('mis', !!t); const i = el.querySelector('#' + id); if (i) { if (t) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); } };
  const i = invoer.id === id ? invoer : invoer.querySelector('#' + id);
  if (i) i.setAttribute('aria-describedby', (hulp ? id + 'h ' : '') + id + 'f');
  return el;
}
const veld = {
  tekst(o) {
    const b = bron(o), id = uniek('v'), groot = o.regels > 1, w = String(b.lees() ?? '');
    const tel = o.max && (groot || o.teller) ? h('div.teller') : null;
    const i = h(groot ? 'textarea' : 'input', { id, 'data-pad': o.pad, maxlength: o.max, placeholder: o.voorbeeld, rows: groot ? o.regels : null, type: groot ? null : o.soort || 'text', autocomplete: o.auto || 'off', enterkeyhint: groot ? null : 'done', value: w });
    const kijk = () => { if (tel) { tel.textContent = `${i.value.length} van ${o.max} tekens`; tel.classList.toggle('vol', i.value.length >= o.max); } el.fout(o.controle ? o.controle(i.value) : ''); };
    i.addEventListener('input', () => { b.schrijf(i.value); kijk(); if (o.na) o.na(i.value); });
    if (!groot) i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
    const el = omhulsel(o, id, i, tel); kijk(); el.invoer = i; return el;
  },
  getal(o) {
    const b = bron(o), id = uniek('v'), min = o.min ?? 0, max = o.max ?? 99999, stap = o.stap || 1;
    const toon = v => String(v ?? '').replace('.', ','), leesIn = t => { const s = String(t).trim().replace(/\s/g, '').replace(',', '.'); return s === '' ? NaN : +s; };
    const i = h('input', { id, 'data-pad': o.pad, inputmode: stap % 1 ? 'decimal' : 'numeric', autocomplete: 'off', enterkeyhint: 'done', value: toon(b.lees()) });
    const net = v => { v = Math.min(max, Math.max(min, v)); return stap % 1 ? Math.round(v * 100) / 100 : Math.round(v); };
    const geef = v => { b.schrijf(v); knoppen(); if (o.na) o.na(v); };
    const buiten = v => v < min ? `Het laagste is ${toon(min)}.` : v > max ? `Het hoogste is ${toon(max)}.` : '';
    const min_ = h('button.stapknop', { type: 'button', 'aria-label': (o.label || 'Waarde') + ' lager' }, lijn('min')), plus = h('button.stapknop', { type: 'button', 'aria-label': (o.label || 'Waarde') + ' hoger' }, lijn('plus'));
    const knoppen = () => { const v = +b.lees(); min_.disabled = v <= min; plus.disabled = v >= max; };
    const stapje = r => { const nu = Number.isFinite(+b.lees()) ? +b.lees() : min, op = r > 0 ? Math.floor(nu / stap + 1e-6) * stap + stap : Math.ceil(nu / stap - 1e-6) * stap - stap; const v = net(op); i.value = toon(v); el.fout(''); geef(v); };
    min_.addEventListener('click', () => stapje(-1)); plus.addEventListener('click', () => stapje(1));
    i.addEventListener('input', () => { const v = leesIn(i.value); if (!Number.isFinite(v)) return el.fout(i.value.trim() ? 'Vul alleen een getal in.' : ''); const m = buiten(v); el.fout(m); if (!m) geef(net(v)); });
    i.addEventListener('blur', () => { const v = leesIn(i.value); if (!Number.isFinite(v)) { i.value = toon(b.lees()); return el.fout(''); } const m = buiten(v), n = net(v); i.value = toon(n); if (n !== b.lees()) geef(n); if (m) el.fout(m + ` We hebben er ${toon(n)} van gemaakt.`); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); if (e.key === 'ArrowUp') { e.preventDefault(); stapje(1); } if (e.key === 'ArrowDown') { e.preventDefault(); stapje(-1); } });
    const el = omhulsel(o, id, h('div.getal', min_, h('div.getal-in', o.voor ? h('span', o.voor) : null, i, o.achter ? h('span', o.achter) : null), plus)); knoppen(); el.invoer = i; return el;
  },
  keuze(o) {
    const b = bron(o), id = uniek('v'), nu = b.lees();
    const kies = w => { b.schrijf(w); if (o.na) o.na(w); };
    if (o.vorm === 'menu') {
      const s = h('select', { id, 'data-pad': o.pad }, o.opties.map((x, n) => h('option', { value: String(n) }, x.titel)));
      s.selectedIndex = o.opties.findIndex(x => x.waarde === nu);
      s.addEventListener('change', () => kies(o.opties[+s.value].waarde));
      const el = omhulsel(o, id, s); el.invoer = s; return el;
    }
    const f = h('fieldset.veld.keuze.keuze-' + (o.vorm === 'blokjes' ? 'blokjes' : 'lijst'), { 'aria-label': o.label ? null : o.naam }, o.label ? h('legend', o.label) : null, o.hulp ? h('div.veld-hulp', o.hulp) : null,
      h('div.opties', { klas: o.klas || '' }, o.opties.map((x, n) => h('label.optie', h('input', { type: 'radio', name: id, checked: x.waarde === nu, 'data-pad': o.pad ? o.pad + '#' + n : null, onchange: () => kies(x.waarde) }),
        x.el || (x.ico ? pl(x.ico) : null), h('span.optie-t', h('b', x.titel), x.uitleg ? h('small', x.uitleg) : null)))));
    return f;
  },
  schakel(o) {
    const b = bron(o), id = uniek('v');
    const i = h('input.schuif', { id, type: 'checkbox', role: 'switch', checked: !!b.lees(), disabled: !!o.vast, 'data-pad': o.pad || o.merk, onchange: () => { b.schrijf(i.checked); if (o.na) o.na(i.checked); } });
    return h('div.veld', h('label.schakel', { htmlFor: id, klas: o.vast ? 'vast' : '' }, o.ico ? pl(o.ico) : null, h('span.optie-t', h('b', o.label), o.uitleg ? h('small', o.uitleg) : null), i));
  },
  beeld(o) {
    const b = bron(o), k = h('button.beeldknop', { type: 'button', 'data-pad': o.pad, 'aria-label': (o.label || 'Plaatje') + ' kiezen', onclick: async () => { const e = await kiesBeeld(b.lees()); if (!e) return; b.schrijf(e); vul(); if (o.na) o.na(e); } });
    const vul = () => k.replaceChildren(pl(b.lees()), h('span', 'Ander plaatje'));
    vul(); return h('div.veld', o.label ? h('div.labeltje', o.label) : null, o.hulp ? h('div.veld-hulp', o.hulp) : null, k);
  },
  foto(o) {
    const b = bron(o), el = h('div.veld'), vul = () => {
      const f = b.lees();
      el.replaceChildren(h('div.labeltje', o.label || 'Foto'), o.hulp ? h('div.veld-hulp', o.hulp) : '', h('div.fotorij', f ? h('img', { src: f, alt: 'Gekozen foto' }) : '',
        knop(f ? 'Andere foto' : 'Foto kiezen', async () => { const n = await kiesFoto(); if (n) { b.schrijf(n); vul(); if (o.na) o.na(n); } }), f ? knop('Weghalen', () => { b.schrijf(''); vul(); if (o.na) o.na(''); }, 'stil') : ''));
    };
    vul(); return el;
  }
};
// een lijst met grote regels; met sorteer(van, naar) kun je slepen, of de greep aantikken voor omhoog/omlaag
function lijst({ items, sorteer, leeg }) {
  if (!items.length) return leeg ? h('div.leeg', leeg) : h('div');
  const ul = h('ul.lijst', items.map((x, n) => {
    const in_ = [x.foto ? h('img.l-foto', { src: x.foto, alt: '' }) : x.ico ? pl(x.ico) : null, h('span.l-tekst', h('b', x.titel), x.onder ? h('small', x.onder) : null), x.merk ? h('span.merk', x.merk) : null];
    const hoofd = x.doel || x.doe ? h('button.l-hoofd', { type: 'button', 'data-pad': 'lijst:' + (x.doel || n), onclick: () => x.doe ? x.doe() : naar(x.doel) }, in_, lijn('verder')) : h('div.l-hoofd', in_);
    return h('li', { style: x.kleur ? { '--g': x.kleur } : null, klas: x.kleur ? 'met-kleur' : '' }, hoofd, sorteer ? greep(n) : null);
  }));
  function greep(n) {
    const g = h('button.greep', { type: 'button', 'data-pad': 'greep:' + n, 'aria-label': `${items[n].titel}: volgorde wijzigen, plek ${n + 1} van ${items.length}` }, lijn('greep'));
    const ga = d => { const t = n + d; if (t < 0 || t >= items.length) return; sorteer(n, t); setTimeout(() => { const e = document.querySelector(`[data-pad="greep:${t}"]`); if (e) e.focus(); }, 0); };
    g.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); ga(e.key === 'ArrowUp' ? -1 : 1); } });
    let sleep = null, net = 0;
    g.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); g.setPointerCapture(e.pointerId);
      const lis = [...ul.children], li = lis[n], maten = lis.map(x => { const r = x.getBoundingClientRect(); return { m: r.top + scrollY + r.height / 2, h: r.height + 8 }; });
      sleep = { y: e.pageY, lis, li, maten, naar: n, ver: false, cy: e.clientY }; 
      sleep.rol = setInterval(() => { if (sleep && sleep.ver) { const d = sleep.cy < 110 ? -9 : sleep.cy > innerHeight - 110 ? 9 : 0; if (d) { scrollBy(0, d); plaats(sleep.cy + scrollY); } } }, 16);
    });
    const plaats = py => { const s = sleep, dy = py - s.y; if (Math.abs(dy) > 6) s.ver = true; if (!s.ver) return; s.li.classList.add('sleept'); s.li.style.transform = `translateY(${dy}px)`; const mid = s.maten[n].m + dy;
      s.naar = n; s.maten.forEach((m, j) => { if (j < n && mid < m.m) s.naar = Math.min(s.naar, j); if (j > n && mid > m.m) s.naar = Math.max(s.naar, j); });
      s.lis.forEach((l, j) => { if (j !== n) l.style.transform = j < n && j >= s.naar ? `translateY(${s.maten[n].h}px)` : j > n && j <= s.naar ? `translateY(${-s.maten[n].h}px)` : ''; }); };
    g.addEventListener('pointermove', e => { if (sleep) { sleep.cy = e.clientY; plaats(e.pageY); } });
    const los = klaar => { if (!sleep) return; const s = sleep; sleep = null; clearInterval(s.rol); s.li.classList.remove('sleept'); s.lis.forEach(l => { l.style.transform = ''; }); if (s.ver) net = Date.now(); if (klaar && s.ver && s.naar !== n) sorteer(n, s.naar); };
    g.addEventListener('pointerup', () => los(true)); g.addEventListener('pointercancel', () => los(false));
    g.addEventListener('click', () => { if (Date.now() - net < 400) return; const v = venster({ titel: 'Volgorde', inhoud: h('div.stapel', uitleg(`"${items[n].titel}" staat op plek ${n + 1} van ${items.length}.`),
      n > 0 ? knop('Omhoog', () => { v.sluit(); ga(-1); }) : null, n < items.length - 1 ? knop('Omlaag', () => { v.sluit(); ga(1); }) : null, n > 1 ? knop('Helemaal bovenaan', () => { v.sluit(); ga(-n); }) : null, n < items.length - 2 ? knop('Helemaal onderaan', () => { v.sluit(); ga(items.length - 1 - n); }) : null) }); });
    return g;
  }
  return ul;
}
const tabs = (l, gekozen, kies) => h('div.tabs', { role: 'group' }, l.map(t => h('button', { type: 'button', 'aria-pressed': String(t.id === gekozen), 'data-pad': 'tab:' + t.id, onclick: () => kies(t.id) }, t.titel, t.aantal != null ? h('span.aantal', String(t.aantal)) : null)));

function venster({ titel, inhoud, knoppen, bijSluiten, klas }) {
  const id = uniek('d'), d = h('dialog.venster', { 'aria-labelledby': id, klas: klas || '' }, h('div.venster-kop', h('h2', { id }, titel), h('button.rond', { type: 'button', 'aria-label': 'Sluiten', onclick: () => d.close() }, lijn('kruis'))), h('div.venster-in', inhoud), knoppen && knoppen.length ? h('div.venster-voet', knoppen) : null);
  d.addEventListener('close', () => { d.remove(); if (bijSluiten) bijSluiten(); });
  d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } });
  document.body.append(d); d.showModal();
  return { sluit: () => d.close(), el: d };
}
const vraag = ({ titel, tekst, ja = 'Ja', nee = 'Nee, terug', gevaar }) => new Promise(ok => {
  let a = false; const v = venster({ titel, inhoud: uitleg(tekst || ''), knoppen: [knop(nee, () => v.sluit()), knop(ja, () => { a = true; v.sluit(); }, gevaar ? 'gevaar' : 'hoofd')], bijSluiten: () => ok(a) });
});
function kiesBeeld(nu) {
  return new Promise(ok => {
    let gekozen = null; const uniekB = Object.keys(BEELD).filter((e, i, a) => a.findIndex(x => BEELD[x] === BEELD[e]) === i);
    const rooster = h('div.kiezer', uniekB.map(e => h('button', { type: 'button', 'aria-pressed': String(BEELD[e] === BEELD[nu]), onclick: () => { gekozen = e; v.sluit(); } }, pl(e), h('span', BEELDNAAM[BEELD[e]] || ''))));
    const eigen = h('input', { maxlength: 8, 'aria-label': 'Eigen emoji', placeholder: '🐶', autocomplete: 'off' });
    const v = venster({ titel: 'Kies een plaatje', klas: 'breed', bijSluiten: () => ok(gekozen), inhoud: h('div', rooster, uitklap('Zelf een emoji typen', uitleg('Staat er niets bij? Typ dan een emoji van je toetsenbord. Die ziet er op elke telefoon net iets anders uit.'),
      h('div.emoji-rij', eigen, knop('Gebruik deze', () => { const t = eigen.value.replace(/[<>\w\s]/g, '').trim(); if (!t) return eigen.focus(); gekozen = t.slice(0, 8); v.sluit(); })))) });
    const aan = rooster.querySelector('[aria-pressed=true]'); if (aan) { aan.focus(); aan.scrollIntoView({ block: 'center' }); }
  });
}
// foto kiezen en in de browser verkleinen, zodat het spel klein genoeg blijft om te delen
function kiesFoto() {
  return new Promise(ok => {
    const i = h('input', { type: 'file', accept: 'image/*', style: 'display:none' }); document.body.append(i);
    i.addEventListener('cancel', () => { i.remove(); ok(null); });
    i.addEventListener('change', async () => {
      const f = i.files[0]; i.remove(); if (!f) return ok(null);
      try { ok(await verklein(f)); } catch (e) { melding('Deze foto kan dit toestel niet openen. Probeer een andere foto, of maak er eerst een schermafbeelding van.', { soort: 'fout' }); ok(null); }
    });
    i.click();
  });
}
function verklein(bestand) {
  return new Promise((ok, mis) => {
    const url = URL.createObjectURL(bestand), im = new Image();
    im.onload = () => {
      const f = Math.min(1, 480 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * f)); c.height = Math.max(1, Math.round(im.naturalHeight * f));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      try { const u = c.toDataURL('image/jpeg', 0.7); FOTO_OK.test(u) ? ok(u) : mis(new Error('vorm')); } catch (e) { mis(e); }
    };
    im.onerror = () => { URL.revokeObjectURL(url); mis(new Error('geen plaatje')); };
    im.src = url;
  });
}
let tMeld = 0, meldOp = 0;
function melding(t, o = {}) {
  const m = $('#melding'); if (!m) return; clearTimeout(tMeld); meldOp = Date.now();
  document.body.classList.toggle('met-melding', !!t);
  if (!t) return m.replaceChildren();
  // staat er een venster open, dan zou de melding erachter verdwijnen: hang hem dan in dat venster
  const open = [...document.querySelectorAll('dialog[open]')].pop(); (open || document.body).append(m);
  m.replaceChildren(h('div.melding.m-' + (o.soort || 'goed'), h('span', t), o.knop ? h('button', { type: 'button', onclick: () => { melding(''); o.doe && o.doe(); } }, o.knop) : null));
  tMeld = setTimeout(() => melding(''), o.knop ? 6500 : o.soort === 'fout' ? 8000 : 4000);
}
// wie verder gaat, heeft de melding gezien (ongedaan maken kan altijd nog bovenin)
document.addEventListener('click', e => { if (Date.now() - meldOp > 1500 && !(e.target.closest && e.target.closest('#melding')) && $('#melding') && $('#melding').firstChild) melding(''); }, true);
async function kopieer(t, goed = 'Gekopieerd.') {
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; }
  catch (e) { const a = h('textarea', { value: t, style: 'position:fixed;opacity:0' }), ouder = [...document.querySelectorAll('dialog[open]')].pop() || document.body; ouder.append(a); a.select(); try { ok = document.execCommand('copy'); } catch (x) {} a.remove(); }
  melding(ok ? goed : 'Kopiëren lukt niet op dit toestel. Houd de tekst ingedrukt en kies Kopiëren.', { soort: ok ? 'goed' : 'fout' });
  return ok;
}
const cssAl = {};
function css(naam, t) { if (!cssAl[naam]) { cssAl[naam] = h('style', { 'data-van': naam }); document.head.append(cssAl[naam]); } cssAl[naam].textContent = t; }
const geld = n => (n < 0 ? '-' : '') + E.munt + Math.abs(n);
const kortNaam = v => String(v.kort || String(v.naam).replace(/^(De|Het|Een) /, ''));      // zelfde regel als in het spel
// Een lang woord dat niet op zijn plek past, moet met een streepje afbreken. Browsers doen dat alleen als ze Nederlandse regels
// aan boord hebben, dus zetten we zelf onzichtbare afbreekplekken: eerst tussen de delen van een samengesteld woord
// (Rondvaart-boot), en als een deel dan nog lang is tussen de lettergrepen.
const STAART = /(plein|boot|zaal|wacht|ballon|terras|hoek|theek|kamer|kantoor|kantoortje|tuin|bus|fiets|plaats|plek|room|huisje|huis|kelder|feest|spel|school|straat|park|winkel|toren|markt|keuken|zolder|schuur|club|kroeg|station|dienst|wagen|auto|automaat|avond|reis|vakantie|baan|veld|dag|reünie|borrel|hal|salon|eiland|vereniging|uitje|berg|bank|tafel|vuurwerk|praktijk|woning|locatie|commissie|intocht|maaltijd|viering|boerderij|café|restaurant|centrum|gebouw|podium|kast|kist|tent|haven|brug|laan|concert|tocht|dans|muziek|water|strand|hoed|krans)$/i;
const KLINKER = 'aeiouyàáâäèéêëìíîïòóôöùúûü', BEGIN = /(?:sch[r]?|ch|sh|th|ph|sj|tj|str|spr|spl|[bcdfgkptvw][rl]|kn|kw|tw|zw|dw|qu|[^aeiouy])$/i;
function grepen(w) {      // lettergrepen van een (deel van een) woord
  const uit = [], l = w.toLowerCase(), kl = i => KLINKER.includes(l[i]) || (l[i] === 'j' && l[i - 1] === 'i'); let i = 0, vorig = 0;
  while (i < l.length && !kl(i)) i++;
  while (i < l.length) {
    while (i < l.length && kl(i)) i++;
    const a = i; while (i < l.length && !kl(i)) i++; if (i >= l.length) break;
    const m = l.slice(a, i); if (!m || /[^\p{L}]/u.test(m)) continue;
    const paar = m.length === 2 && !/^(ch|sh|th|ph|sj|tj)$/.test(m), k = m.length === 1 ? 1 : paar ? 1 : BEGIN.exec(m)[0].length, p = i - k;
    if (p - vorig >= 2 && p >= 3 && l.length - p >= 3) { uit.push(w.slice(vorig, p)); vorig = p; }
  }
  uit.push(w.slice(vorig)); return uit;
}
const breekWoord = w => { const m = w.length > 9 && STAART.exec(w), d = m && m.index > 2 ? [w.slice(0, m.index), m[0]] : [w]; return d.map(x => x.length > 9 ? (x === w || !m ? grepen(x).join('\u00ad') : breekWoord(x)) : x).join('\u00ad'); };
const breek = (t, vanaf = 9) => String(t).split(/(\s+|-)/).map(w => w.length > vanaf ? breekWoord(w) : w).join('');
const naamJub = () => String(E.feest.jubilaris).trim() || (GELEGENHEDEN[E.feest.gelegenheid] || GELEGENHEDEN.anders).wie;
const metMeer = () => / (en|&|\+) |, /i.test(String(E.feest.jubilaris).trim());      // "Ria en Jan": dan is het "nemen", niet "neemt"
function tegel(v, e = E) {
  const nm = kortNaam(v) || '?', lang = Math.max(...nm.split(/[ -]/).map(w => w.length)) > 11, g = v.groep && e.groepen[v.groep];
  return h('div.tegel', { style: { '--g': g ? g.kleur : '#d5e6e4' }, klas: v.groep ? '' : 'zonder' }, h('i'), h('div', pl(v.ico), h('span.t-nm' + (lang ? '.lang' : ''), breek(nm)), v.prijs ? h('span.t-pr', e.munt + v.prijs) : null));
}

// ---------------------------------------------------------------- onderdelen, stand en navigatie
const onderdelen = {}, VOLGORDE = ['feest', 'uiterlijk', 'pionnen', 'bord', 'kaarten', 'quiz', 'inzendingen', 'regels', 'delen'];
const ids = () => Object.keys(onderdelen).sort((a, b) => (VOLGORDE.indexOf(a) + 100) % 100 - (VOLGORDE.indexOf(b) + 100) % 100);
const kortVan = o => (typeof o.kort === 'function' ? probeer(o, () => o.kort(E), '') : o.kort) || '';
function onderdeel(o) { onderdelen[o.id] = o; if (klaarMetLaden) toonAlles(); }
let klaarMetLaden = false, route = { id: 'overzicht', sub: '' }, inhoudEl = null;
function probeer(o, fn, std) { try { return fn(); } catch (e) { console.error('Onderdeel ' + o.id, e); return std; } }
function stand() {      // alles wat overzicht, zijbalk en onderbalk moeten weten
  const punten = [], tips = [], per = {};
  ids().forEach(id => {
    const o = onderdelen[id], p = (o.punten ? probeer(o, () => o.punten(E), []) : []) || [], s = (o.status ? probeer(o, () => o.status(E), null) : null) || {};
    p.forEach(x => punten.push(Object.assign({ van: id, doel: id }, x)));
    const gemerkt = !!W.klaar[id], deel = gemerkt ? 1 : Math.max(0, Math.min(1, +s.deel || 0)), fout = p.some(x => x.ernst === 'fout');
    per[id] = { deel, tekst: s.tekst || '', letop: p.length, staat: fout ? 'fout' : gemerkt || s.klaar || deel >= 1 ? 'klaar' : deel > 0 ? 'bezig' : 'leeg' };
    if (!gemerkt && o.tips) (probeer(o, () => o.tips(E), []) || []).forEach(x => tips.push(Object.assign({ van: id, doel: id, gewicht: 0 }, x)));
  });
  punten.sort((a, b) => (a.ernst === 'fout' ? 0 : 1) - (b.ernst === 'fout' ? 0 : 1));
  tips.sort((a, b) => b.gewicht - a.gewicht);
  const telt = ids().filter(id => ['feest', 'bord', 'kaarten', 'quiz'].includes(id)), pct = telt.length ? Math.round(telt.reduce((s, id) => s + per[id].deel, 0) / telt.length * 100) : 0;
  const fouten = punten.filter(p => p.ernst === 'fout');
  const volgende = fouten[0] ? { tekst: fouten[0].tekst, doel: fouten[0].doel, fout: true } : tips[0] || { tekst: 'Bekijk je spel en deel het', doel: 'delen' };
  return { punten, tips, per, pct, speelbaar: !fouten.length, fouten, volgende };
}
const STAAT = { leeg: 'Standaard', bezig: 'Bezig', klaar: 'Klaar', fout: 'Let op' };
const chip = (s, id) => h('span.chip.c-' + s, s === 'klaar' ? lijn('vink') : s === 'fout' ? lijn('let') : null, s === 'leeg' && id === 'inzendingen' ? 'Leeg' : STAAT[s]);
const meter = p => h('div.meter', { role: 'img', 'aria-label': `Voor ${p} procent van jou` }, h('i', { style: { width: Math.max(3, p) + '%' } }));
const speelt = s => h('span.speelt' + (s.speelbaar ? '' : '.niet'), lijn(s.speelbaar ? 'vink' : 'let'), s.speelbaar ? 'Speelbaar' : s.fouten.length === 1 ? 'Nog 1 ding oplossen' : `Nog ${s.fouten.length} dingen oplossen`);

// een sub-adres is een eigen bladzijde (met titel en terugknop), of een tabblad: dan geeft subTitel niets terug
function pagina(r) { const o = onderdelen[r.id]; if (!r.sub || !o) return ''; return o.subTitel ? probeer(o, () => o.subTitel(E, r.sub), '') || '' : o.titel; }
const huidig = () => route.id + (route.sub ? '/' + route.sub : ''), posities = {};
function leesRoute() {
  const m = /^#([a-z]+[0-9]?)(?:\/(.*))?$/.exec(location.hash); let id = m ? m[1] : 'overzicht';
  id = { stap1: 'feest', stap2: 'inzendingen', stap3: 'kaarten', stap4: 'bord', stap5: 'delen' }[id] || id;      // adressen van de vorige maker
  let sub = ''; try { sub = m && m[2] ? decodeURIComponent(m[2]) : ''; } catch (e) {}
  return { id: onderdelen[id] ? id : 'overzicht', sub: onderdelen[id] ? sub : '' };
}
function naar(doel) {
  const h_ = '#' + String(doel || 'overzicht').split('/').map(encodeURIComponent).join('/');
  if (location.hash === h_) return toonAlles();
  location.hash = h_;
}
addEventListener('hashchange', () => {
  const oud = huidig(), oudeRoute = route, y = scrollY; posities[oud] = y;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (!W.gestart) return toonAlles();
  route = leesRoute(); const nu = huidig(); if (Date.now() - meldOp > 1200 && !$('#melding button')) melding(''); toonAlles();
  if (oudeRoute.id === route.id && !pagina(oudeRoute) && !pagina(route)) return scrollTo(0, y);      // ander tabblad: blijf op dezelfde plek
  const omhoog = oud.startsWith(nu + '/') || (nu === 'overzicht' && oud !== nu);
  scrollTo(0, omhoog ? posities[nu] || 0 : 0);
  const k = omhoog && document.querySelector(`[data-pad="lijst:${CSS.escape(oud)}"]`);
  const doel = k || $('#kop'); if (doel) doel.focus({ preventScroll: true });
});

function toonBewaard() {
  document.querySelectorAll('[data-bewaard]').forEach(x => { x.textContent = bewaard === 'ja' ? 'Bewaard' : bewaard === 'bezig' ? 'Bewaren…' : 'Niet bewaard'; x.classList.toggle('mis', bewaard === 'fout'); });
  const b = $('#bewaarfout'); if (!b) return;
  if (bewaard !== 'fout') return b.replaceChildren();
  if (!b.firstChild) b.append(let_('Je laatste wijzigingen passen niet meer op dit toestel, waarschijnlijk door de foto\'s. Haal een paar foto\'s weg; daarna wordt alles vanzelf weer bewaard. Sluit deze pagina nog niet.', 'fout'));
}
function toonStand() {
  const s = stand();
  document.querySelectorAll('[data-ongedaan]').forEach(b => { b.disabled = !terug.length; }); document.querySelectorAll('[data-opnieuw]').forEach(b => { b.disabled = !verder.length; });
  const zij = $('#zij');
  zij.replaceChildren(h('a.zij-titel', { href: '#overzicht' }, h('small', 'Jouw spel'), h('b', E.titel || 'Zonder titel')),
    h('nav', { 'aria-label': 'Onderdelen' }, h('a.zij-l', { href: '#overzicht', 'aria-current': route.id === 'overzicht' ? 'page' : null }, pl('🏠'), h('span', 'Overzicht')),
      ids().map((id, i, a) => [i === 0 || onderdelen[a[i - 1]].groep !== onderdelen[id].groep ? h('div.zij-groep', onderdelen[id].groep) : null,
        h('a.zij-l', { href: '#' + id, 'aria-current': route.id === id ? 'page' : null }, pl(onderdelen[id].ico), h('span', onderdelen[id].titel), id === 'delen' ? null : h('i.stip.c-' + s.per[id].staat, { title: STAAT[s.per[id].staat], role: 'img', 'aria-label': STAAT[s.per[id].staat] }))])),
    h('div.zij-voet', speelt(s), meter(s.pct), h('small', `Voor ${s.pct}% van jou`)));
  const v = s.volgende;
  $('#onder').replaceChildren(h('a.onder-stand', { href: '#overzicht', 'aria-label': `Overzicht. ${s.speelbaar ? 'Je spel is speelbaar' : 'Nog iets oplossen'}, voor ${s.pct} procent van jou` }, speelt(s), h('span.onder-m', meter(s.pct), h('small', s.pct + '%'))),
    h('a.knop.k-sec.onder-v', { href: '#' + v.doel }, h('span', h('small', v.fout ? 'Oplossen' : 'Volgende stap'), h('b', v.tekst)), lijn('verder')));
  const chipEl = $('#kopchip'); if (chipEl && s.per[route.id]) chipEl.replaceChildren(chip(s.per[route.id].staat, route.id), s.per[route.id].tekst);
  document.body.classList.toggle('op-overzicht', route.id === 'overzicht');
  if (route.id === 'overzicht' && $('#ov')) tekenOverzicht($('#ov'), s);
  return s;
}
function toonVoorbeeld() {
  const o = onderdelen[route.id], z = $('#voorbeeld'), heeft = route.id === 'overzicht' || !!(o && o.voorbeeld);
  document.body.classList.toggle('met-voorbeeld', heeft && (route.id !== 'overzicht' || !!M.tekenBord));
  $('#bOog').hidden = !(o && o.voorbeeld);
  if (z.offsetParent !== null || getComputedStyle(z).display !== 'none') vulVoorbeeld(z);
  const los = $('#voorbeeldLos'); if (los) vulVoorbeeld(los);
}
function vulVoorbeeld(el) {
  const o = onderdelen[route.id]; el.replaceChildren();
  if (route.id === 'overzicht') { if (M.tekenBord) { el.append(h('h2.vb-kop', 'Jouw bord')); probeer({ id: 'bord' }, () => el.append(M.tekenBord(E, { kies: i => naar('bord/' + i) }))); el.append(uitleg('Tik op een vak om het aan te passen.')); } return; }
  if (o && o.voorbeeld) { el.append(h('h2.vb-kop', (o.voorbeeldKop && o.voorbeeldKop(route.sub)) || 'Zo zien spelers het')); const in_ = h('div'); el.append(in_); probeer(o, () => o.voorbeeld(in_, api, route.sub)); }
}
function toonAlles() {
  if (!klaarMetLaden) return;
  document.body.classList.toggle('start', !W.gestart);
  const act = document.activeElement, bak = act && act.closest && act.closest('#midden, #voorbeeld'), pad = bak && act.dataset.pad, sel = pad && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null, y = scrollY;
  const midden = $('#midden');
  if (!W.gestart) { document.title = 'Maak je eigen spel'; midden.replaceChildren(tekenStart()); return; }
  const o = onderdelen[route.id];
  $('#bTerug').hidden = route.id === 'overzicht';
  $('#bovenTitel').textContent = route.id === 'overzicht' ? 'Mijn spel' : pagina(route) ? o.titel : 'Overzicht';
  $('#bTerug').href = '#' + (pagina(route) ? route.id : 'overzicht');
  $('#bTerug').setAttribute('aria-label', 'Terug naar ' + (pagina(route) ? o.titel : 'het overzicht'));
  if (route.id === 'overzicht') { inhoudEl = h('div#ov'); midden.replaceChildren(h('div#bewaarfout'), inhoudEl); document.title = 'Mijn spel maken'; }
  else {
    const st = pagina(route);
    inhoudEl = h('div.inhoud');
    const kop = st ? h('header.kop', h('a.kop-terug', { href: '#' + route.id }, lijn('terug'), o.titel), h('h1#kop', { tabindex: '-1' }, breek(st, 14)))
      : h('header.kop', h('h1#kop', { tabindex: '-1' }, pl(o.ico), o.titel), o.kort ? h('p', kortVan(o)) : null, o.id === 'delen' ? null : h('div#kopchip.kopchip'));
    midden.replaceChildren(h('div#bewaarfout'), kop, inhoudEl, st || o.id === 'delen' ? '' : voet(o));
    document.title = (st || o.titel) + ' – Mijn spel maken';
    try { o.teken(inhoudEl, api, route.sub); } catch (e) { console.error('Onderdeel ' + o.id, e); inhoudEl.replaceChildren(let_('Dit onderdeel kan nu niet getoond worden. Je spel is wel bewaard. Ververs de pagina, of ga terug naar het overzicht.', 'fout'), knop('Naar het overzicht', () => naar('overzicht'))); }
  }
  toonStand(); toonVoorbeeld(); toonBewaard();
  if (pad) { const n = bak.querySelector(`[data-pad="${CSS.escape(pad)}"]`); if (n) { n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) try { n.setSelectionRange(...sel); } catch (e) {} } scrollTo(0, y); }
}
function voet(o) {
  const l = ids(), n = l[l.indexOf(o.id) + 1], aan = !!W.klaar[o.id];
  return h('footer.voet', knop(aan ? 'Toch nog niet klaar' : 'Ik ben hier klaar mee', () => { doe(aan ? 'Weer op bezig gezet' : `${o.titel} afgevinkt`, (e, w) => { if (aan) delete w.klaar[o.id]; else w.klaar[o.id] = true; }); if (!aan) { naar('overzicht'); melding(`${o.titel} is klaar. Je kunt het altijd nog aanpassen.`); } }, 'sec', { 'data-pad': 'klaar' }),
    n ? h('a.knop.k-stil', { href: '#' + n }, onderdelen[n].titel, lijn('verder')) : null);
}

// ---------------------------------------------------------------- overzicht
function tekenOverzicht(el, s = stand()) {
  const f = E.feest, v = s.volgende, lets = s.punten.filter(p => p.ernst !== 'fout');
  const act = document.activeElement, pad = act && el.contains(act) && act.dataset.pad;
  el.replaceChildren(...[
    h('header.held', f.foto ? h('img.held-foto', { src: f.foto, alt: '' }) : h('span.held-ico', pl((GELEGENHEDEN[f.gelegenheid] || {}).ico || '🎉')),
      h('div', h('h1#kop', { tabindex: '-1' }, E.titel || 'Zonder titel'), h('p', E.ondertitel))),
    h('section.stand', h('div.stand-kop', speelt(s), h('span', `Voor ${s.pct}% van jou`)), meter(s.pct),
      h('p', s.speelbaar ? (s.pct < 10 ? 'Je kunt dit spel nu al spelen. Hoe meer je zelf invult, hoe leuker het wordt.' : s.pct < 70 ? 'Je kunt al spelen. Wat je nog niet hebt aangepast, blijft gewoon standaard.' : 'Dit is echt jullie spel geworden. Speel een proefrondje!') : 'Los eerst dit op, dan is je spel speelbaar.'),
      h('a.volgende', { href: '#' + v.doel, klas: v.fout ? 'fout' : '' }, h('span', h('small', v.fout ? 'Los dit eerst op' : 'Slim om nu te doen'), h('b', v.tekst)), h('span.pijl', lijn('verder'))),
      s.tips.length > 1 && !v.fout ? h('ul.ook', s.tips.slice(1, 3).map(t => h('li', h('a', { href: '#' + t.doel }, t.tekst)))) : null),
    s.fouten.length > 1 || lets.length ? uitklapPunten([...s.fouten.slice(1), ...lets]) : null,
    ...[...new Set(ids().map(id => onderdelen[id].groep))].map(g => h('section.groep', h('h2', g), h('div.kaarten', ids().filter(id => onderdelen[id].groep === g).map(id => { const o = onderdelen[id], p = s.per[id];
      return h('a.okaart', { href: '#' + id, 'data-pad': 'lijst:' + id }, pl(o.ico), h('span.o-tekst', h('b', o.titel), h('small', p.tekst || kortVan(o))), id === 'delen' ? null : chip(p.staat, id), lijn('verder')); }))))].filter(Boolean));
  if (pad) { const n = el.querySelector(`[data-pad="${CSS.escape(pad)}"]`); if (n) n.focus({ preventScroll: true }); }
}
const uitklapPunten = p => uitklap(p.length === 1 ? '1 ding om na te kijken' : `${p.length} dingen om na te kijken`, puntenLijst(p));
const puntenLijst = p => h('ul.punten', p.map(x => h('li', h('a', { href: '#' + x.doel }, lijn('let'), h('span', x.tekst), lijn('verder')))));

// ---------------------------------------------------------------- begin: drie vragen
const start = { jubilaris: '', gelegenheid: '', jaren: '' };
function tekenStart() {
  const klaar = h('div.start-vb'), jaren = h('div');
  const toon = () => { const f = Object.assign({}, start, { jaren: +start.jaren || 0 }); klaar.replaceChildren(h('small', 'Zo gaat je spel heten'), h('b', titelVoor(f)), h('span', ondertitelVoor(f))); };
  const toonJaren = () => { const g = GELEGENHEDEN[start.gelegenheid]; jaren.replaceChildren(g && g.jaren ? veld.tekst({ label: g.jaren, hulp: 'Mag je leeg laten.', max: 5, voorbeeld: 'Bijv. ' + jaarTekst(g.vb), waarde: start.jaren, zet: v => { start.jaren = v.replace(',', '.'); toon(); }, controle: v => v.trim() && !(+v.replace(',', '.') > 0 && +v.replace(',', '.') <= 150) ? 'Vul een getal in, bijvoorbeeld 25.' : '' }) : ''); };
  const gel = veld.keuze({ label: 'Wat vieren jullie?', vorm: 'blokjes', waarde: start.gelegenheid, zet: v => { start.gelegenheid = v; toonJaren(); toon(); }, opties: Object.entries(GELEGENHEDEN).map(([waarde, g]) => ({ waarde, titel: g.naam, ico: g.ico })) });
  toonJaren(); toon();
  return h('div.startblad', h('header.kop', h('h1#kop', { tabindex: '-1' }, 'Maak je eigen feestspel'), h('p', 'Drie korte vragen en je hebt een spel dat je meteen kunt spelen. Daarna maak je het zo persoonlijk als je wilt.')),
    h('section.blok', veld.tekst({ label: 'Voor wie is het feest?', max: MAX.jubilaris, voorbeeld: 'Bijv. Ria, of Ria en Jan', waarde: start.jubilaris, zet: v => { start.jubilaris = v; toon(); } }), gel, jaren, klaar,
      knop('Maak mijn spel', () => begin(), 'hoofd', { style: 'width:100%' })),
    h('p.start-ook', 'Heb je al een spel op een ander toestel? ', h('button.tekstknop', { type: 'button', onclick: () => M.openSpel ? M.openSpel() : begin() }, 'Open je spel')),
    lees('jubEditie') ? h('p.start-ook', h('button.tekstknop', { type: 'button', onclick: () => { W.gestart = true; history.replaceState(null, '', '#overzicht'); route = leesRoute(); toonAlles(); } }, 'Toch niet: terug naar mijn spel')) : null);
}
function begin() {
  const f = { jubilaris: start.jubilaris.trim(), gelegenheid: start.gelegenheid || 'anders', jaren: +start.jaren > 0 && +start.jaren <= 150 ? +start.jaren : 0 };
  const e = kloon(standaard(f.gelegenheid)); Object.assign(e.feest, f); e.titel = titelVoor(f); e.ondertitel = ondertitelVoor(f);
  E = controleer(e, false).editie; W.gestart = true; W.klaar = {}; W.halve = {}; W.reserve = []; W.naarWeg = {}; terug.length = verder.length = 0; bewaar();
  route = { id: 'overzicht', sub: '' }; history.replaceState(null, '', '#overzicht'); toonAlles(); scrollTo(0, 0); $('#kop').focus({ preventScroll: true });
  melding('Je spel staat klaar. Je kunt het nu al spelen.');
}
// helemaal opnieuw: het oude spel gaat naar een reservekopie, zodat het terug te halen is
function opnieuwBeginnen() { bewaar(); try { localStorage.setItem('jubEditieVorige', JSON.stringify(speelversie())); } catch (e) {} Object.assign(start, { jubilaris: '', gelegenheid: '', jaren: '' }); W.gestart = false; W.klaar = {}; terug.length = verder.length = 0; history.replaceState(null, '', '#start'); toonAlles(); scrollTo(0, 0); }
function openEditie(e, naam) {      // een spel uit een bestand, tekst of link
  const eerst = !W.gestart; onthoud('Spel openen'); E = e; W.gestart = true; W.klaar = {}; W.halve = {}; W.reserve = []; W.naarWeg = {}; if (eerst) terug.length = 0;
  straksBewaren(); route = { id: 'overzicht', sub: '' }; history.replaceState(null, '', '#overzicht'); toonAlles(); scrollTo(0, 0);
  melding(naam || `"${E.titel}" is geopend.`, eerst ? {} : { knop: 'Ongedaan maken', doe: ongedaan });
}

// ---------------------------------------------------------------- opstarten
const api = { get editie() { return E; }, get werk() { return W; }, get basis() { return standaard(E.feest.gelegenheid, E.vakken.length); }, haal, zet, zetSamen, doe, doeWerk, ongedaan, opnieuw, teken: toonAlles, naar, melding, vraag, kopieer, get sub() { return route.sub; } };
function begint() {
  laad();
  document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !['radio', 'checkbox'].includes(e.target.type)) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); ongedaan(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); opnieuw(); } });
  document.querySelectorAll('[data-ongedaan]').forEach(b => b.addEventListener('click', ongedaan)); document.querySelectorAll('[data-opnieuw]').forEach(b => b.addEventListener('click', opnieuw));
  $('#bOog').addEventListener('click', () => { const v = h('div#voorbeeldLos'); venster({ titel: 'Voorbeeld', inhoud: v }); vulVoorbeeld(v); });
  let breed = innerWidth; addEventListener('resize', () => { if (innerWidth !== breed) { breed = innerWidth; if (W.gestart) toonVoorbeeld(); } });
  klaarMetLaden = true;
  ids().forEach(id => { const o = onderdelen[id]; if (o.start) probeer(o, () => o.start(api)); });
  route = leesRoute(); toonAlles();
  if (laadmelding) melding(laadmelding, { soort: 'fout' });
}
const M = { onderdeel, start: begint, api, h, pl, lijn, esc, blok, uitklap, rij, uitleg, let_, knop, veld, lijst, tabs, venster, vraag, melding, kiesBeeld, kiesFoto, verklein, kopieer, css, geld, kortNaam, naam: naamJub, meer: metMeer, upNaam, tegel, KEUZES, keuzeAan, zetKeuze, chip, meter, puntenLijst,
  controleer, speelversie, bewaar, standaard, stdBord, isStdNaam, naamBij, voorraad, voorstel, lijktOp, vakReg, inZin, basisGroep, netteSpelers, breek, BORD, MATEN, LETTERS, openEditie, opnieuwBeginnen, titelVoor, ondertitelVoor, stand, kloon, BASIS, BEELD, BEELDNAAM, GRENZEN, GELEGENHEDEN, MAX, ANIMS, SOORT, get editie() { return E; }, get werk() { return W; } };
return M;
})();
