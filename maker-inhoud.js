// Maker van het Jubileumspel: de onderdelen Kaarten, Quiz en minispellen, en Hulp van gasten.
// Meldt zich aan bij maker-kern.js (zie Maker.onderdeel). Zet verder niets op window.
(() => {
'use strict';
const { h, blok, veld, pl } = Maker;
const kloon = o => JSON.parse(JSON.stringify(o));
const STAPELS = ['herinnering', 'verrassing'], NAAM = { herinnering: 'Herinnering', verrassing: 'Verrassing' };
const MAX = 240, MAX_ZIN = 45, MAX_VERHAAL = MAX - MAX_ZIN, MAX_VRAAG = 160, MAX_ANTW = 60, MAX_QUIZ = 60, MAX_STAPEL = 80;
const net = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n || 9999);
const sleutel = t => net(t).toLowerCase();
const mv = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
const naam = () => Maker.naam();
const gelegenheid = () => (Maker.editie.feest || {}).gelegenheid || 'anders';
const ww = (een, meer) => Maker.meer() ? meer : een;      // "Ria neemt", "Ria en Jan nemen"
const zonderTroef = e => !Maker.keuzeAan('troeven', e).length, TROEF_GELD = 50;      // staan alle troeven uit, dan geeft zo'n kaart in het spel dit bedrag
// een voorbeeldverhaal dat bij het feest past
const vbVerhaal = () => ({ huwelijk: 'Weet je nog dat de ringen in de andere jas zaten?', verjaardag: `Weet je nog dat ${naam()} de taart ${ww('liet', 'lieten')} vallen?`, anders: `Weet je nog dat ${naam()} de auto in de sloot ${ww('parkeerde', 'parkeerden')}?` }[gelegenheid()] || `Weet je nog dat ${naam()} de bedrijfsbus in de sloot ${ww('parkeerde', 'parkeerden')}?`);
const vbVraag = () => ({ werk: `Wat ${ww('had', 'hadden')} ${naam()} op de eerste werkdag bij zich?`, pensioen: `Wat lag er jarenlang in de la van ${naam()}?`, huwelijk: 'Wat zat er in de koffer op de huwelijksreis?', verjaardag: `Wat ${ww('kreeg', 'kregen')} ${naam()} op de tiende verjaardag?` }[gelegenheid()] || `Wat ${ww('heeft', 'hebben')} ${naam()} altijd bij zich?`);
const voegIn = (el, ...l) => el.append(...l.filter(x => x != null && x !== false));
const alle = e => STAPELS.flatMap(s => e.kaarten[s]);
// voor in een lopende zin: 'De Feestzaal' wordt 'de Feestzaal'
const inZin = n => n === 'Afwasdienst' ? 'de afwasdienst' : String(n).replace(/^(De|Het|Een) /, m => m.toLowerCase());

// ================================================================ wat een kaart doet
// Het spel kent zes velden met plus en min; hier heten het tien dingen die kunnen gebeuren, zonder minteken.
const DOET = [
  { id: 'krijg', ico: '💰', titel: 'Krijgt geld', veld: 'geld', t: 1, std: 100 },
  { id: 'betaal', ico: '💝', titel: 'Betaalt geld', veld: 'geld', t: -1, std: 50 },
  { id: 'vaniedereen', ico: '🎂', titel: 'Krijgt geld van iedereen', veld: 'iedereen', t: 1, std: 25 },
  { id: 'aaniedereen', ico: '🥂', titel: 'Trakteert iedereen', veld: 'iedereen', t: -1, std: 20 },
  { id: 'vooruit', ico: '🎉', titel: 'Loopt vooruit', veld: 'stappen', t: 1, std: 3 },
  { id: 'terug', ico: '🎈', titel: 'Loopt terug', veld: 'stappen', t: -1, std: 2 },
  { id: 'naar', ico: '🚀', titel: 'Gaat naar een plek', veld: 'naar', std: 0 },
  { id: 'troef', ico: '🔑', titel: 'Krijgt een troefkaart', veld: 'troef' },
  { id: 'afwas', ico: '🧽', titel: 'Moet afwassen', veld: 'afwas' },
  { id: 'niets', ico: '📸', titel: 'Niets, alleen het verhaal' }
];
const doet = id => DOET.find(d => d.id === id);
const VELDEN = ['geld', 'iedereen', 'stappen', 'naar', 'afwas', 'troef'];
const soortVan = k => k.afwas ? 'afwas' : k.troef ? 'troef' : k.naar != null ? 'naar'
  : k.stappen ? (k.stappen < 0 ? 'terug' : 'vooruit') : k.iedereen ? (k.iedereen < 0 ? 'aaniedereen' : 'vaniedereen') : k.geld ? (k.geld < 0 ? 'betaal' : 'krijg') : 'niets';
const waardeVan = k => { const d = doet(soortVan(k)); return d.t ? Math.abs(k[d.veld]) : d.id === 'naar' ? k.naar : null; };
function zetDoet(k, id, w) {
  const d = doet(id); VELDEN.forEach(v => { delete k[v]; });
  if (id === 'naar') k.naar = +w || 0; else if (d.t) k[d.veld] = d.t * (w || d.std); else if (d.veld) k[d.veld] = true;
  return k;
}
// de zin die op de kaart achter het verhaal komt, zodat de speler leest wat er gebeurt
function zinVan(k, e) {
  const w = waardeVan(k), v = i => inZin(net((e.vakken[i] || {}).naam || 'Start', 28));
  switch (soortVan(k)) {
    case 'krijg': return `Je krijgt ${w}.`;
    case 'betaal': return `Je betaalt ${w}.`;
    case 'vaniedereen': return `Iedereen geeft je ${w}.`;
    case 'aaniedereen': return `Je geeft iedereen ${w}.`;
    case 'vooruit': return `Ga ${mv(w, 'vak', 'vakken')} vooruit.`;
    case 'terug': return `Ga ${mv(w, 'vak', 'vakken')} terug.`;
    case 'naar': return `Ga direct naar ${v(w)}.`;
    case 'troef': return 'Je krijgt een troef.';
    case 'afwas': return `Ga direct naar ${v(e.vakken.findIndex(x => x.type === 'afwas'))}.`;
  }
  return '';
}
const kortDoet = (k, e) => {
  const w = waardeVan(k), g = n => Maker.geld(n);
  return { krijg: `Krijgt ${g(w)}`, betaal: `Betaalt ${g(w)}`, vaniedereen: `Krijgt ${g(w)} van iedereen`, aaniedereen: `Geeft iedereen ${g(w)}`,
    vooruit: `${mv(w, 'vak', 'vakken')} vooruit`, terug: `${mv(w, 'vak', 'vakken')} terug`, naar: `Naar ${inZin((e.vakken[w] || {}).naam || '')}`,
    troef: zonderTroef(e) ? `Krijgt ${g(TROEF_GELD)} (je speelt zonder troeven)` : 'Krijgt een troef', afwas: 'Moet afwassen', niets: 'Alleen het verhaal' }[soortVan(k)];
};
const SLOT = /^(?:([\s\S]*[.!?…"'”’)])\s+)?((?:Je krijgt|Je betaalt|Iedereen geeft je|Je geeft iedereen|Ontvang|Betaal|Betaal iedereen) \d+\.|Ga \d+ vak(?:ken)? (?:vooruit|terug)\.|Je krijgt een troef\.|Ga direct naar (?:(?!Ga direct naar).){1,40}\.)$/;
// een kaarttekst uit elkaar halen: het verhaal, en (als die er staat) de zin over wat er gebeurt
function splits(tekst) { const t = net(tekst), m = SLOT.exec(t); return m ? { verhaal: m[1] || '', zin: m[2] } : { verhaal: t, zin: '' }; }
function voegSamen(verhaal, k, e, metZin) {
  const t = net(verhaal), z = metZin ? zinVan(k, e) : '';
  if (!t || !z) return t.slice(0, MAX);
  return ((/[.!?…"'”’)]$/.test(t) ? t : t.replace(/[,;:]$/, '') + '.') + ' ' + z).slice(0, MAX);
}
// Leest wat er volgens de tekst zelf gebeurt ("Betaal 50", "ga 3 vakken vooruit"). Alleen als het er echt als opdracht staat.
const TEL = { een: 1, 'één': 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6 };
function leesDoet(tekst, e) {
  const t = ' ' + sleutel(tekst) + ' ', bed = x => Math.max(1, Math.min(2000, +x)), G = '(?:€|f)?\\s*(\\d{1,4})\\b(?!\\s*(?:jaar|keer|uur|minuten|vak|personen|man|km|kilo))';
  let m;
  if ((m = new RegExp('\\b(?:betaal|geef|je betaalt|je geeft) (?:iedereen|elke speler|alle spelers) ' + G).exec(t))) return { iedereen: -bed(m[1]) };
  if ((m = new RegExp('\\b(?:iedereen|elke speler) (?:betaalt|geeft) (?:je|jou) ' + G).exec(t))) return { iedereen: bed(m[1]) };
  if ((m = new RegExp('\\b(?:betaal|je betaalt) ' + G).exec(t))) return { geld: -bed(m[1]) };
  if ((m = new RegExp('\\b(?:ontvang|je krijgt|je ontvangt|je wint) ' + G).exec(t))) return { geld: bed(m[1]) };
  if ((m = /\b(\d{1,2}|een|één|twee|drie|vier|vijf|zes) (?:vak|vakken|plaatsen|plekken|stappen) (vooruit|terug)\b/.exec(t))) { const n = Math.min(12, TEL[m[1]] || +m[1]); if (n) return { stappen: m[2] === 'terug' ? -n : n }; }
  if (/\bje krijgt een troef/.test(t)) return { troef: true };
  if (/\bga\b/.test(t)) {
    let beste = -1, lang = 0;
    e.vakken.forEach((v, i) => { const n = sleutel(v.naam).replace(/^(de|het|een) /, ''); if (v.type !== 'kaart' && n.length > lang && new RegExp('naar (?:de |het |een )?' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])').test(t)) { beste = i; lang = n.length; } });
    if (beste >= 0) return e.vakken[beste].type === 'afwas' ? { afwas: true } : { naar: beste };
  }
  return /(?:^|[.!?:] )\s*(?:ga naar de )?afwasdienst! $/.test(t) ? { afwas: true } : null;
}
const zelfde = (a, b) => soortVan(a) === soortVan(b) && waardeVan(a) === waardeVan(b);
// klopt de tekst met wat er gebeurt? '' = ja, anders wat er mis is
function botst(k, e) {
  if (!net(k.tekst)) return '';
  const l = leesDoet(k.tekst, e);
  if (l && !zelfde(l, k)) return `In de tekst staat iets anders dan er gebeurt (${kortDoet(k, e).toLowerCase()}).`;
  if (!l && k.naar != null) {
    const nu = e.vakken[k.naar], was = Maker.stdBord(e)[k.naar] || { naam: '' }, kort = n => sleutel(n).replace(/^(de|het|een) /, ''), t = sleutel(k.tekst);
    if (nu && !t.includes(kort(nu.naam)) && (splits(k.tekst).zin || t.includes(kort(was.naam)))) return `De kaart noemt een andere plek; dit vak heet nu ${nu.naam}.`;
  }
  return '';
}

// ging deze kaart naar een plek die van het bord verdween (andere grootte of indeling)? Zie maker-indeling.js
const wegVan = k => { const x = k.naar != null && (Maker.werk.naarWeg || {})[sleutel(k.tekst)]; return x && !x.stil ? x.naam : ''; };
const wegKlaar = k => { delete (Maker.werk.naarWeg || {})[sleutel(k.tekst)]; };
// een plek kreeg een andere naam: zet de nieuwe naam op de plaats van de oude standaardnaam (null = de oude staat er niet in)
function nieuweNaam(k, e) {
  const was = k.naar != null && (wegVan(k) ? { naam: wegVan(k) } : Maker.stdBord(e)[k.naar]), nu = was && e.vakken[k.naar]; if (!nu || splits(k.tekst).zin) return null;
  const kaal = was.naam.replace(/^(De|Het|Een) /, ''), n = net(k.tekst).replace(new RegExp('(?:\\b(?:de|het|een) )?' + kaal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), () => inZin(net(nu.naam)));
  return n !== net(k.tekst) && n.length <= MAX && sleutel(was.naam) !== sleutel(nu.naam) ? n : null;
}

// ================================================================ een voorzet: plaatje en gevolg raden uit het verhaal
const PLAATJE = [['🎂', 'taart|gebak|verjaardag|jarig'], ['🚲', 'fiets|tandem'], ['☕', 'koffie|thee'], ['🚌', 'bus\\b|\\bbusje|auto\\b|file\\b|rijbewijs|touringcar|gereden'], ['⛴️', 'boot|varen|gevaren|zeil|sloot|water'],
  ['🎪', 'camping|\\btent|festival'], ['🔭', 'sterren|nacht'], ['🌭', 'barbecue|bbq|worst|gebraden'], ['💃', 'dans|polonaise|disco'], ['🎶', 'muziek|\\bband\\b|liedje|\\bkoor\\b|gitaar'], ['🎤', 'speech|toespraak|zong|zingen|gezongen|karaoke|microfoon'],
  ['📚', '\\bboek|school|\\bles\\b|leraar|juf\\b|diploma|studie'], ['🌿', 'tuin|plant|bloem|\\bbos\\b'], ['❤️', 'verliefd|trouw|bruiloft|liefde|huwelijk|kus\\b|gezoend'], ['⏰', 'te laat|wekker|verslapen|verslaap|\\bklok|vroeg op'],
  ['🏆', 'gewonnen|\\bwon\\b|kampioen|\\bbeker\\b|eerste prijs|record'], ['🔧', 'kapot|gerepareerd|\\bklus|schroe|geboord|\\bverf'], ['🥪', 'lunch|broodje|kantine|gekookt|keuken|\\beten\\b|gegeten'], ['🎁', 'cadeau|kado|verrassing'],
  ['🏠', 'huis\\b|verhuis|thuis|kamer'], ['🥂', 'borrel|proost|wijn|bier|champagne|feest'], ['💰', 'geld|loterij|bonus|salaris'], ['🗄️', 'kantoor|bureau|werkdag|vergader|collega|baas'], ['🔑', 'sleutel|buitengesloten'], ['🎨', 'schilder|\\bteken|creatief'], ['🎭', 'verkleed|toneel|grap|gelachen']];
const STEMMING = [
  [['aaniedereen', 20], 'trakteer|rondje|getrakteerd'], [['afwas'], 'afwas|afgewassen|opruimen'],
  [['terug', 2], 'verdwaal|te laat|verkeerde (?:trein|afslag|weg|kant)|omgekeerd|teruggelopen|verslapen|verslaap'],
  [['betaal', 50], 'kapot|sloot|gebroken|boete|verloren|verloor|kwijt|vergeten|vergat|brak\\b|\\bviel\\b|blunder|mislukt|verbrand|\\bbrand|gevallen|lekke|omgevallen|gemorst|schade|stuk gegaan|buitengesloten'],
  [['vooruit', 3], 'vakantie|\\breis|gereisd|vliegtuig|\\btrein|camping|onderweg|gefietst|wandel|gereden|\\buitje'],
  [['krijg', 150], 'gewonnen|\\bwon\\b|kampioen|diploma|geslaagd|promotie|bonus|eerste prijs|record'], [['vaniedereen', 25], 'verjaardag|jarig|cadeau|gezongen|applaus|bruiloft|getrouwd'],
  [['troef'], 'geheim|niemand weet|stiekem|sleutel|geluk\\b'], [['krijg', 100], 'trots|liefde|verliefd|geboren|mooiste|\\blief|dankbaar|gelachen|geholpen|gered']];
const RONDJE = [['krijg', 100], ['betaal', 50], ['vooruit', 3], ['vaniedereen', 25], ['troef'], ['terug', 2], ['aaniedereen', 20], ['krijg', 50], ['afwas']];
const raadPlaatje = (t, s) => { const x = PLAATJE.find(([, r]) => new RegExp(r, 'i').test(t)); return x ? x[0] : s === 'verrassing' ? '🎉' : '📸'; };
// past het verhaal nergens bij, dan komt wat in deze stapel het minst voorkomt: zo blijft het spel afwisselend
function raadDoet(t, lijst) {
  const x = STEMMING.find(([, r]) => new RegExp(r, 'i').test(t)); if (x) return x[0];
  const tel = id => lijst.filter(k => soortVan(k) === id).length;
  return RONDJE.slice(0, 7).map((r, i) => [r, tel(r[0]) + i / 10]).sort((a, b) => a[1] - b[1])[0][0];
}
const BEWEEG = ['stuiter', 'zweef', 'groei', 'draai'];
function maakKaart(verhaal, s, e, extra = {}) {
  const t = net(verhaal, MAX), k = { tekst: t, ico: extra.ico || raadPlaatje(t, s), anim: BEWEEG[t.length % 4] }, l = leesDoet(t, e);
  if (extra.van) k.van = net(extra.van, 40);
  if (l) return Object.assign(k, l);                          // het staat al in het verhaal: niets toevoegen
  const [id, w] = extra.doet || raadDoet(t, e.kaarten[s]);
  zetDoet(k, id, w); k.tekst = voegSamen(t, k, e, t.length <= MAX_VERHAAL);
  return k;
}
function anderGevolg(k, e) {
  const nu = soortVan(k), w = waardeVan(k), i = RONDJE.findIndex(r => r[0] === nu && (r[1] == null || r[1] === w)), r = RONDJE[(i + 1) % RONDJE.length], { verhaal } = splits(k.tekst);
  zetDoet(k, r[0], r[1]); k.tekst = voegSamen(verhaal, k, e, verhaal.length <= MAX_VERHAAL);
}

// ================================================================ nakijken
const stdTeksten = new WeakMap();      // per gelegenheid zijn er iets andere standaardteksten
const std = () => { const b = Maker.api.basis; if (!stdTeksten.has(b)) stdTeksten.set(b, { kaart: new Set([...alle(b), ...alle(Maker.BASIS)].map(x => sleutel(x.tekst))), vraag: new Set([...(b.quiz || []), ...(Maker.BASIS.quiz || [])].map(x => sleutel(x.vraag))) }); return stdTeksten.get(b); };
// een standaardkaart die naar een plek stuurt, blijft standaard als die plek een andere naam heeft (dan staat die naam erin)
const mal = (t, naam) => naam ? sleutel(t.replace(Maker.vakReg(naam), '\u00a7')) : '';
const stdMal = b => { if (!stdMallen.has(b)) stdMallen.set(b, new Set([b, Maker.BASIS].flatMap(x => alle(x).filter(k => k.naar != null).map(k => mal(k.tekst, x.vakken[k.naar].naam))).concat('tijd voor een uitstapje: ga direct naar \u00a7.'))); return stdMallen.get(b); }, stdMallen = new WeakMap();
const isStandaard = k => { if (std().kaart.has(sleutel(k.tekst))) return true; const v = k.naar != null && Maker.editie.vakken[k.naar]; return !!v && stdMal(Maker.api.basis).has(mal(k.tekst, v.naam)); }, isStdVraag = q => std().vraag.has(sleutel(q.vraag));
const eigenKaart = k => !!net(k.tekst) && !isStandaard(k);
const dubbelen = (lijst, f) => { const m = {}; lijst.forEach(x => { const t = sleutel(f(x)); if (t) m[t] = (m[t] || 0) + 1; }); return m; };
function kaartFout(k, e, dub) {
  if (!net(k.tekst)) return 'Hier staat nog geen verhaal. Tot die tijd doet de kaart niet mee.';
  if ((dub || dubbelen(alle(e), x => x.tekst))[sleutel(k.tekst)] > 1) return 'Dit verhaal staat op meer dan één kaart.';
  if (wegVan(k)) return `Deze kaart ging naar ${wegVan(k)}, maar die plek staat niet meer op je bord. Nu gaat hij naar ${(e.vakken[k.naar] || {}).naam}.`;
  return botst(k, e);
}
function vraagFout(q, e, dub) {
  const a = q.opties.map(sleutel), vol = a.filter(Boolean);
  if (!net(q.vraag)) return 'Schrijf nog een vraag. Tot die tijd doet hij niet mee.';
  if (!a[q.goed]) return 'Vul het goede antwoord nog in. Tot die tijd doet de vraag niet mee.';
  if (vol.length < 2) return 'Bedenk nog minstens één fout antwoord. Tot die tijd doet de vraag niet mee.';
  if (new Set(vol).size < vol.length) return 'Twee antwoorden zijn hetzelfde.';
  return (dub || dubbelen(e.quiz, x => x.vraag))[sleutel(q.vraag)] > 1 ? 'Deze vraag staat er twee keer in.' : '';
}

// ================================================================ hoe het er in het spel uitziet
Maker.css('inhoud', `
.i-kaart{container-type:inline-size;width:100%;max-width:300px;margin-inline:auto}
.i-kaart>div{--kb:var(--lint,#ff6f61);--kz:var(--fout-licht);aspect-ratio:3/4;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:2.4cqw;padding:5.2cqw 4.2cqw 3.8cqw;border:3.600cqw solid var(--kb);border-radius:9.4cqw;background:#fff;color:var(--inkt);text-align:center;box-shadow:var(--schaduw-2);overflow:hidden}
.i-kaart>.i-verrassing{--kb:var(--lucht,#6ecdf5);--kz:#d6f0fb}
.i-kstapel{max-width:100%;padding:.25em 1em .3em;border-radius:99px;background:var(--kb);font-weight:800;font-size:4.5cqw}
.i-kanim{display:grid;place-items:center;flex:none;font-size:25cqw;line-height:1;width:1.95em;height:1.95em;border-radius:50%;background:var(--kz)}
.i-kanim .pl{width:1.35em;height:1.35em;object-fit:contain}
.i-kaart .i-foto{max-width:100%;max-height:52%;min-height:0;border-radius:4.800cqw;box-shadow:var(--schaduw-1);object-fit:contain}
.i-film{font-size:4.4cqw;font-weight:700;background:var(--papier-2);border-radius:3cqw;padding:6cqw 4cqw}
.i-kaart p{margin:0;font-size:6.8cqw;line-height:1.24;font-weight:800;max-height:50%;overflow:auto;text-wrap:balance;overflow-wrap:anywhere;padding-block:.12em}
.i-kaart p.leeg{color:var(--inkt-zacht);font-weight:500;font-style:italic}
.i-kaart small{color:var(--inkt-zacht);font-size:max(11px,4cqw);font-weight:600;min-height:1.3em}
.i-a-stuiter{animation:i-stuiter .7s infinite alternate ease-in}.i-a-draai{animation:i-draai 3s infinite linear}.i-a-zweef{animation:i-zweef 2.2s infinite ease-in-out}.i-a-tril{animation:i-tril .35s infinite}.i-a-groei{animation:i-groei 1s infinite alternate ease-in-out}
@keyframes i-stuiter{from{transform:translateY(-14%)}to{transform:translateY(8%) scale(1.06,.94)}}
@keyframes i-draai{to{transform:rotate(360deg)}}
@keyframes i-zweef{0%,100%{transform:translate(-6%,4%) rotate(-6deg)}50%{transform:translate(6%,-7%) rotate(6deg)}}
@keyframes i-tril{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
@keyframes i-groei{from{transform:scale(.86)}to{transform:scale(1.1)}}
.i-vraag{container-type:inline-size;width:100%;max-width:340px;margin-inline:auto}
.i-vraag>div{background:var(--f-tafel,var(--tafel));border-radius:22px;padding:3.5cqw;display:grid;gap:3.5cqw}
.i-vraag p{margin:0;background:var(--papier);color:var(--inkt);border-radius:7cqw;padding:6cqw 5cqw;min-height:44cqw;display:grid;place-items:center;text-align:center;font-weight:900;font-size:7.4cqw;line-height:1.2;overflow-wrap:anywhere}
.i-vraag p.s{font-size:5.6cqw}
.i-vraag ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:3cqw}
.i-vraag ul.breed{grid-template-columns:1fr}
.i-vraag li{display:flex;align-items:center;gap:2cqw;min-height:17cqw;padding:2.5cqw 2.5cqw;border-radius:5.5cqw;background:var(--k);color:var(--inkt);font-weight:800;font-size:4.600cqw;line-height:1.15;box-shadow:inset 0 -1.800cqw 0 #2a254733;overflow-wrap:anywhere;min-width:0}
.i-vraag li b{flex:none;width:8.500cqw;height:8.500cqw;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:4.4cqw}
.i-vraag li.goed b{background:var(--goed-diep);color:#fff}
.i-voor{display:grid;gap:.6rem;justify-items:center;padding:1rem .8rem;border-radius:var(--r-m);background:var(--papier-2)}
.i-voor>div{width:100%}.i-live:empty{display:none}
.i-voor>h3{margin:0;font-size:.95rem}
.i-voor .i-kaart{max-width:264px}
@media (min-width:1000px){.i-voor.i-smal{display:none}}
.i-kies{display:grid;grid-template-columns:repeat(auto-fill,minmax(146px,1fr));gap:.5rem;border:0;margin:0;padding:0;min-width:0}
.i-kies legend{padding:0;margin-bottom:.4rem;font-weight:700}
.i-kies label{position:relative;display:flex;align-items:center;gap:.55rem;min-height:56px;padding:.4rem .6rem;border-radius:var(--r-m);background:var(--papier);box-shadow:inset 0 0 0 2px var(--papier-3);font-weight:700;font-size:.95rem;line-height:1.15;cursor:pointer}
.i-kies input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;min-height:0;cursor:pointer}
.i-kies label:has(:checked){background:var(--letop-licht);box-shadow:inset 0 0 0 3px var(--inkt)}
.i-kies label:has(:focus-visible){outline:3px solid var(--inkt);outline-offset:3px}
.i-kies .pl{width:1.9rem;height:1.9rem;object-fit:contain;flex:none}
.i-zin{display:flex;align-items:center;gap:.7rem;padding:.6rem .8rem;border-radius:var(--r-s);background:var(--goed-licht);font-weight:700}
.i-zin span{flex:1;min-width:0}
.i-knoppen{display:flex;flex-wrap:wrap;gap:.6rem}
.i-knoppen>*{flex:1 1 150px}
.i-steun{display:flex;flex-wrap:wrap;gap:.45rem}
.i-steun button{flex:0 1 auto;text-align:left}
.i-schrijf{width:100%;min-height:8.5em}
.i-onder{display:flex;justify-content:space-between;gap:.8rem;font-size:.88rem;color:var(--inkt-zacht);font-weight:600}
.i-onder .vol{color:var(--fout);font-weight:800}
.i-lijst{list-style:none;margin:0;padding:0;display:grid;gap:.6rem}
.i-stuk{display:grid;gap:.55rem;padding:.8rem .9rem;border-radius:var(--r-m);background:var(--papier);box-shadow:var(--schaduw-1);min-width:0}
.i-stuk header{display:flex;gap:.6rem;align-items:center;font-weight:800;min-width:0}
.i-stuk header .pl,.i-spel .pl{width:2rem;height:2rem;object-fit:contain;flex:none}
.i-stuk header small,.i-stuk small{color:var(--inkt-zacht);font-weight:600;font-size:.86rem}
.i-stuk p{margin:0;overflow-wrap:anywhere;white-space:pre-line}
.i-stuk ul{margin:0;padding-left:1.2rem}
.i-stuk .i-knoppen>*{flex:0 1 auto}
.i-stuk .i-knoppen{gap:.4rem .5rem}
.i-stuk .k-stil{padding-inline:.5rem}
.i-groot>.k-hoofd{flex-basis:100%}
.i-spellen{display:grid}
.i-spel{padding:.5rem 0 .1rem;border-top:1px solid var(--papier-2)}.i-spel:first-child{border-top:0;padding-top:0}
.i-spel-k{padding-left:calc(2.2rem + .8rem);margin-top:-.3rem}
.i-spel-k a{min-height:44px;display:inline-flex;align-items:center;font-size:.92rem;font-weight:700;color:var(--inkt);text-underline-offset:3px}
.i-qr{width:min(100%,250px);margin:0 auto;background:#fff;border-radius:var(--r-m);padding:.6rem}
.i-qr svg{display:block;width:100%;height:auto}
.i-kop{margin:.4rem 0 0;font-size:1.08rem;font-weight:900}
@media (prefers-reduced-motion:reduce){.i-kaart *{animation:none!important}}
`);
function tekenKaart(k, s, e) {
  let t = net(k.tekst, MAX); if (k.troef && zonderTroef(e)) t = t.replace(/\been troef(kaart)?\b/i, Maker.geld(TROEF_GELD));      // zo laat het spel het ook zien
  const beeld = k.video ? h('div.i-film', {}, 'Hier speelt het filmpje')
    : k.foto ? h('img.i-foto', { src: k.foto, alt: '', onerror: ev => ev.target.replaceWith(h('div.i-film', {}, 'Deze foto is niet gevonden')) })
    : h('div.i-kanim.i-a-' + (BEWEEG.includes(k.anim) || k.anim === 'tril' ? k.anim : 'stuiter'), { 'aria-hidden': 'true' }, pl(k.ico || '🎉'));
  return h('div.i-kaart', {}, h('div.i-' + s, {}, h('div.i-kstapel', {}, `${NAAM[s] || NAAM.herinnering} voor Anna`), beeld,
    h('p' + (t ? '' : '.leeg'), {}, t || 'Hier komt je verhaal'), h('small', {}, k.van ? 'Ingestuurd door ' + k.van : '')));
}
const TINT = ['#6ecdf5', '#ffcf33', '#66d493', '#ff8a7e'];
function tekenVraag(q) {
  const op = q.opties.map((o, i) => [net(o, MAX_ANTW), i === q.goed]).filter(x => x[0]);
  if (!op.length) op.push(['Het goede antwoord', true], ['Een fout antwoord', false]);
  const n = op.findIndex(x => x[1]), plek = net(q.vraag).length % op.length; if (n >= 0) op.splice(plek, 0, op.splice(n, 1)[0]);   // het spel husselt ook
  const v = net(q.vraag);
  return h('div.i-vraag', { style: Maker.tafelKleur(Maker.editie) }, h('div', {}, h('p' + (v.length > 80 ? '.s' : ''), {}, v || 'Hier komt je vraag'),
    h('ul' + (op.some(x => x[0].length > 26) ? '.breed' : ''), {}, ...op.map((x, i) => h('li' + (x[1] ? '.goed' : ''), { style: '--k:' + TINT[i], title: x[1] ? 'Het goede antwoord' : null }, h('b', {}, x[1] ? '✓' : 'ABCD'[i]), h('span', {}, x[0]))))));
}
Maker.tekenKaart = tekenKaart; Maker.tekenVraag = tekenVraag;
// past de tekst op de kaart zonder te schuiven? (na het tekenen meten)
const teVol = el => { const p = el.querySelector('.i-kaart p'); return !!p && p.scrollHeight > p.clientHeight + 3; };
const adres = sub => { const m = /^(herinnering|verrassing)-(\d+)$/.exec(sub || ''); return m ? { s: m[1], i: +m[2], pad: `kaarten.${m[1]}.${m[2]}` } : null; };

// ================================================================ KAARTEN
const STEUN = [
  ['Een blunder', n => `Welke blunder van ${n} wordt nog steeds opgehaald?`], ['Typisch', n => `Welke uitspraak of gewoonte is typisch ${n}?`],
  ['Een uitje', n => `Welk uitje of welke vakantie met ${n} vergeet niemand?`], ['Het begin', n => `Hoe leerden jullie ${n} kennen?`],
  ['Eten en drinken', n => `Wat gebeurt er altijd als ${n} ${ww('kookt, trakteert of een borrel drinkt', 'koken, trakteren of een borrel drinken')}?`], ['Trots', n => `Waar ${ww('mag', 'mogen')} ${n} trots op zijn?`],
  ['Geheimpje', n => `Wat weet bijna niemand over ${n}?`], ['Kapot', n => `Wat ${ww('heeft', 'hebben')} ${n} ooit gesloopt, verloren of vergeten?`]];
// kant-en-klare kaarten waar de naam vanzelf in komt; zonder hij of zij, zodat ze altijd kloppen
const KLAAR = [
  ['werk', n => `De eerste werkdag van ${n}: een kwartier te vroeg en meteen de verkeerde deur.`, 'terug', 2, '⏰'],
  ['werk', n => `${n} ${ww('vindt', 'vinden')} in de vergadering eindelijk de oplossing. Applaus!`, 'krijg', 150, '🎤'],
  ['werk', n => `De koffie is op en ${n} ${ww('merkt', 'merken')} het als eerste. Jij haalt nieuwe.`, 'betaal', 40, '☕'],
  ['werk', n => `Het personeelsuitje met ${n}: niemand weet meer hoe laat het werd.`, 'vooruit', 4, '🚌'],
  ['huwelijk', n => `De eerste dans van ${n}. Er zijn beelden van.`, 'vaniedereen', 25, '💃'],
  ['huwelijk', () => 'De trouwfoto komt uit de doos. Dat kapsel!', 'krijg', 100, '❤️'],
  ['huwelijk', () => 'Samen een kast in elkaar zetten. Er bleven vier schroeven over.', 'betaal', 60, '🔧'],
  ['huwelijk', n => `De huwelijksreis van ${n}: verdwaald, en toch de mooiste week.`, 'vooruit', 3, '⛴️'],
  ['verjaardag', n => `${n} ${ww('blaast', 'blazen')} alle kaarsjes in één keer uit.`, 'krijg', 100, '🎂'],
  ['verjaardag', n => `Iedereen zingt voor ${n}, behalve in de maat.`, 'vaniedereen', 20, '🎶'],
  ['verjaardag', () => 'Het cadeau was al eens eerder gegeven. Door jou.', 'betaal', 50, '🎁'],
  ['pensioen', n => `De wekker van ${n} mag eindelijk de kast in.`, 'krijg', 120, '⏰'],
  ['pensioen', n => `${n} ${ww('heeft', 'hebben')} het nu drukker dan ooit.`, 'vooruit', 5, '🚲'],
  ['pensioen', () => 'De afscheidsspeech duurt langer dan de loopbaan.', 'terug', 2, '🎤'],
  ['', n => `${n} ${ww('vertelt', 'vertellen')} weer dat ene verhaal. Iedereen kan het meezeggen.`, 'krijg', 75, '🎭'],
  ['', n => `${n} ${ww('trakteert', 'trakteren')}. Niemand had het verwacht.`, 'vaniedereen', 25, '🥂'],
  ['', n => `Jij vergat ${n} te bellen. Dat maak je goed met bloemen.`, 'betaal', 50, '🌿'],
  ['', n => `${n} ${ww('heeft', 'hebben')} nog een tip voor je achter de hand.`, 'troef', null, '🔑'],
  ['', n => `De routebeschrijving van ${n} klopte bijna.`, 'terug', 3, '🚌'],
  ['', n => `${n} ${ww('heeft', 'hebben')} gekookt. Raad eens wie de pannen mag doen.`, 'afwas', null, '🍽️'],
  ['', n => `Een spelletje tegen ${n}. Jij wint, en dat gebeurt zelden.`, 'krijg', 120, '🎲'],
  ['', () => 'De groepsfoto: twaalf pogingen en altijd iemand met de ogen dicht.', 'aaniedereen', 10, '📸']];
const hoofdletter = t => t.charAt(0).toUpperCase() + t.slice(1);
const klareKaarten = e => { const g = (e.feest || {}).gelegenheid, n = naam(); return KLAAR.filter(x => x[0] === g).concat(KLAAR.filter(x => !x[0])).map(x => ({ verhaal: hoofdletter(x[1](n)), doet: [x[2], x[3]], ico: x[4] })); };
let snelStapel = 'herinnering', steunNu = null, blikNaSnel = false;
const concept = { lees: () => { try { return localStorage.jubSnel || ''; } catch (e) { return ''; } }, zet: t => { try { if (t) localStorage.jubSnel = t; else delete localStorage.jubSnel; } catch (e) {} } };

function splitsVerhalen(t) {
  t = t.replace(/\r/g, '').trim(); if (!t) return { stukken: [], regels: [] };
  const kaal = x => net(x.replace(/^\s*(?:[-•*–]|\d{1,2}[.)])\s+/, '')), regels = t.split('\n').map(kaal).filter(Boolean);
  const alineas = t.split(/\n\s*\n/).map(kaal).filter(Boolean), punten = t.split('\n').filter(r => r.trim()), isLijst = punten.length > 1 && punten.every(r => /^\s*(?:[-•*–]|\d{1,2}[.)])\s+/.test(r));
  return { stukken: isLijst ? regels : alineas, regels };
}
function voegToe(verhalen, s, api) {
  const ruimte = MAX_STAPEL - api.editie.kaarten[s].length;
  if (ruimte < verhalen.length) { api.melding(`Er passen hoogstens ${MAX_STAPEL} kaarten in een stapel. Haal er eerst een paar weg.`, { soort: 'fout' }); return false; }
  api.doe(verhalen.length === 1 ? 'Kaart gemaakt' : `${verhalen.length} kaarten gemaakt`, e => {
    [...verhalen].reverse().forEach(v => e.kaarten[s].unshift(typeof v === 'string' ? maakKaart(v, s, e) : maakKaart(v.verhaal, s, e, v)));
  }, { melding: true });
  return true;
}
function tekenSnel(el, api) {
  const s = snelStapel, n = naam();
  const vak = h('textarea.i-schrijf', { id: 'i-snel', rows: 5, 'aria-describedby': 'i-snel-tel', placeholder: steunNu ? 'Schrijf het hier, zoals je het aan tafel zou vertellen' : 'Bijv. ' + vbVerhaal() });
  vak.value = concept.lees();
  const tel = h('span', { id: 'i-snel-tel' }), waarschuw = h('div.i-live'), maak = Maker.knop('Maak de kaart', () => doe(splitsVerhalen(vak.value).stukken), 'hoofd'), los = Maker.knop('', () => doe(splitsVerhalen(vak.value).regels), 'sec');
  function bij() {
    const { stukken, regels } = splitsVerhalen(vak.value), lang = stukken.filter(x => x.length > MAX), een = stukken.length < 2;
    tel.className = lang.length ? 'vol' : ''; tel.textContent = een ? `${(stukken[0] || '').length} van ${MAX} tekens` : mv(stukken.length, 'verhaal', 'verhalen');
    maak.textContent = een ? 'Maak de kaart' : `Maak ${stukken.length} kaarten`;
    los.hidden = !(een && regels.length > 2 && regels.every(r => r.length > 12)); los.textContent = `Elke regel een aparte kaart (${regels.length})`;
    waarschuw.replaceChildren(...(lang.length ? [Maker.let_(een ? `Dit verhaal is te lang voor een kaart. Haal er ${lang[0].length - MAX} tekens af.` : `${mv(lang.length, 'verhaal is', 'verhalen zijn')} te lang en ${lang.length === 1 ? 'blijft' : 'blijven'} hier staan om in te korten.`, 'let')] : []));
  }
  function doe(lijst) {
    const goed = lijst.filter(x => x.length <= MAX), lang = lijst.filter(x => x.length > MAX);
    if (!lijst.length) { api.melding('Schrijf eerst een verhaal in het vak.', { soort: 'fout' }); return vak.focus(); }
    if (!goed.length) return vak.focus();
    concept.zet(lang.join('\n\n')); steunNu = null; blikNaSnel = true;
    if (!voegToe(goed, s, api)) { concept.zet(vak.value); blikNaSnel = false; }
  }
  vak.addEventListener('input', () => { concept.zet(vak.value); bij(); });
  vak.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); maak.click(); } });
  bij();
  voegIn(el, blok('Wat schiet je te binnen?', 'Schrijf het gewoon op. Wij kiezen een plaatje en bedenken wat er in het spel gebeurt; dat kun je daarna veranderen.',
    h('div.veld', h('label', { for: 'i-snel' }, steunNu || 'Jouw verhaal'), vak, h('div.i-onder', {}, h('span', {}, 'Meer tegelijk? Laat een regel leeg tussen twee verhalen.'), tel)), waarschuw,
    h('div.veld', h('div.labeltje', 'In welke stapel?'), Maker.tabs(STAPELS.map(x => ({ id: x, titel: NAAM[x] })), s, id => { snelStapel = id; api.teken(); })),
    h('div.i-knoppen', {}, maak, los),
    h('b', {}, 'Weet je even niets? Kies een onderwerp:'),
    h('div.i-steun', { role: 'group', 'aria-label': 'Geheugensteuntjes' }, ...STEUN.map(([kop, f]) => Maker.knop(kop, () => { steunNu = f(n); api.teken(); document.getElementById('i-snel').focus(); }, 'sec')))));
  const eigen = api.editie.kaarten[s].map((k, i) => [k, i]).filter(([k]) => eigenKaart(k));
  if (eigen.length) voegIn(el, blok(`Van jou bij ${NAAM[s]}: ${eigen.length}`, eigen.length < 8 ? 'Met een kaart of tien komen jouw verhalen vaak voorbij.' : 'Mooi gevuld. De nieuwste staat bovenaan.',
    h('ul.i-lijst', {}, ...eigen.slice(0, 6).map(([k, i]) => h('li.i-stuk', {}, h('header', {}, pl(k.ico), h('span', {}, kortDoet(k, api.editie))), h('p', {}, k.tekst),
      h('div.i-knoppen', {}, Maker.knop('Iets anders laten gebeuren', () => api.doe('Ander gevolg', e => anderGevolg(e.kaarten[s][i], e)), 'sec'), Maker.knop('Aanpassen', () => api.naar(`kaarten/${s}-${i}`), 'sec'))))),
    Maker.knop('Alle kaarten bekijken', () => api.naar(s === 'herinnering' ? 'kaarten' : 'kaarten/' + s), 'stil')));
  if (blikNaSnel) { blikNaSnel = false; setTimeout(() => { const v = document.getElementById('i-snel'); if (v) v.focus(); }, 0); }
}
function tekenIdeeen(el, api) {
  const e = api.editie, al = new Set(alle(e).map(k => sleutel(splits(k.tekst).verhaal))), lijst = klareKaarten(e), over = lijst.filter(x => !al.has(sleutel(x.verhaal)));
  voegIn(el, blok('Kies wat past', `Kant-en-klare kaarten, met ${naam()} er al in. Neem over wat klopt en verander de rest.`,
    over.length > 1 ? Maker.knop(`Neem alle ${over.length} over`, () => voegToe(over, 'herinnering', api), 'sec') : null,
    h('ul.i-lijst', {}, ...lijst.map(x => {
      const k = maakKaart(x.verhaal, 'herinnering', e, x), er = al.has(sleutel(x.verhaal));
      return h('li.i-stuk', {}, h('header', {}, pl(k.ico), h('span', {}, kortDoet(k, e))), h('p', {}, k.tekst), h('div.i-knoppen', {}, er ? h('small', {}, 'Staat in jouw spel') : Maker.knop('Neem over', () => voegToe([x], 'herinnering', api), 'sec')));
    }))));
}
function tekenKaartlijst(el, api, s) {
  const e = api.editie, dub = dubbelen(alle(e), k => k.tekst), lijst = e.kaarten[s].map((k, i) => ({ k, i })), item = ({ k, i }) => ({
    ico: k.ico, foto: k.foto || null, titel: net(k.tekst) || 'Nieuwe kaart (nog leeg)', onder: kortDoet(k, e) + (k.van ? ` · van ${k.van}` : '') + (k.video ? ' · met filmpje' : ''),
    merk: kaartFout(k, e, dub) ? 'let op' : null, doel: `kaarten/${s}-${i}` });
  const van = lijst.filter(x => !isStandaard(x.k)), vast = lijst.filter(x => isStandaard(x.k)), soort = f => lijst.filter(x => f.includes(soortVan(x.k))).length;
  const kost = soort(['betaal', 'aaniedereen', 'terug', 'afwas']);
  voegIn(el, 
    blok(null, null, h('div.i-knoppen.i-groot', {}, Maker.knop('Verhalen opschrijven', () => { snelStapel = s; api.naar('kaarten/snel'); }, 'hoofd'), Maker.knop('Kies uit voorbeelden', () => api.naar('kaarten/ideeen'), 'sec'), Maker.knop('Vraag gasten om hulp', () => api.naar('inzendingen'), 'sec'))),
    Maker.tabs(STAPELS.map(x => ({ id: x, titel: NAAM[x], aantal: e.kaarten[x].length })), s, id => api.naar(id === 'herinnering' ? 'kaarten' : 'kaarten/' + id)),
    blok(`Van jou (${van.length})`, van.length ? 'Tik op een kaart om hem te veranderen.' : null, van.length ? Maker.lijst({ items: van.map(item) }) : Maker.uitleg('Nog geen eigen kaarten in deze stapel. Begin met één verhaal, dat duurt nog geen minuut.')),
    vast.length ? blok(`Standaard (${vast.length})`, 'Deze zitten er al in, zodat je spel meteen werkt. Verander ze, of haal ze weg als je genoeg eigen kaarten hebt.', Maker.lijst({ items: vast.map(item) }),
      van.some(x => net(x.k.tekst)) ? Maker.knop(`Haal ${vast.length === 1 ? 'deze standaardkaart' : `deze ${vast.length} standaardkaarten`} weg`, () => api.doe('Standaardkaarten weggehaald', x => { x.kaarten[s] = x.kaarten[s].filter(k => !isStandaard(k)); }, { melding: true }), 'stil') : null)
      : blok(null, null, Maker.knop('Zet de standaardkaarten er weer bij', () => api.doe('Standaardkaarten terug', (x, w) => { x.kaarten[s] = x.kaarten[s].concat(Maker.standaardKaarten(x, w, s)).slice(0, MAX_STAPEL); }, { melding: true }), 'stil')),
    lijst.length < 6 ? Maker.let_(`Met ${mv(lijst.length, 'kaart', 'kaarten')} in deze stapel zien spelers vaak dezelfde. Vanaf een stuk of acht blijft het leuk.`, 'let') : null,
    lijst.length > 5 && !kost ? Maker.let_('Alle kaarten in deze stapel zijn gunstig. Een paar tegenvallers maken het spannender.', 'let') : null,
    Maker.uitleg('De volgorde maakt niet uit: het spel schudt elke stapel. Pas als alle kaarten geweest zijn, begint de stapel opnieuw.'));
}
function tekenKaartEdit(el, api, a) {
  const e = api.editie, k = () => api.haal(a.pad), start = splits(k().tekst), leeg = !net(k().tekst);
  let aan = !!start.zin || leeg, verhaal = aan ? start.verhaal : net(k().tekst);
  const zetK = f => { const n = kloon(k()); f(n); api.zet(a.pad, n); };
  const melding = h('div.i-live.stapel', { 'aria-live': 'polite' }), voor = h('div'), waarde = h('div.i-live'), zinRij = h('div.i-live');
  const beeldKaart = h('section.i-voor.i-smal', { 'aria-label': 'Voorbeeld van de kaart' }, h('h3', {}, 'Zo ziet de speler hem'), voor);
  function ververs() {
    const nu = k(), fout = net(nu.tekst) ? kaartFout(nu, api.editie) : '', z = zinVan(nu, api.editie);
    voor.replaceChildren(tekenKaart(nu, a.s, api.editie));
    const stil = !aan && net(nu.tekst) && z && !leesDoet(nu.tekst, api.editie) && !fout && !isStandaard(nu), dubbel = aan && z && leesDoet(verhaal, api.editie);
    zinRij.replaceChildren(...(z && net(nu.tekst) ? [aan ? h('div.i-zin', {}, h('span', {}, 'Er komt achter te staan: ', h('b', {}, z)), dubbel ? Maker.knop('Laat weg', () => zin(false), 'sec') : null) : ''] : []).filter(Boolean));
    melding.replaceChildren(...[
      fout ? Maker.let_(fout, 'let') : null, stil ? Maker.let_('In je verhaal staat niet wat er gebeurt. Dan is het voor de speler een verrassing.', 'let') : null,
      net(nu.tekst) && wegVan(nu) ? Maker.knop(nieuweNaam(nu, api.editie) ? 'Goed zo, mijn tekst klopt' : 'Goed zo', () => { api.doeWerk('Kaart nagekeken', () => wegKlaar(nu)); }, 'sec') : null,
      fout && (fout === botst(nu, api.editie) || wegVan(nu)) && nieuweNaam(nu, api.editie) ? Maker.knop(`Maak ervan: ${inZin(api.editie.vakken[nu.naar].naam)}`, () => { zetK(n => { n.tekst = nieuweNaam(n, api.editie); }); api.teken(); }, 'sec')
        : (fout && fout === botst(nu, api.editie)) || stil ? Maker.knop(`Zet erachter: ${z || 'niets'}`, () => zin(true), 'sec') : null,
      dubbel ? Maker.uitleg('Je verhaal zegt zelf al wat er gebeurt.') : null].filter(Boolean));
    requestAnimationFrame(() => { if (teVol(voor)) melding.append(Maker.let_(`Dit is veel tekst voor een telefoon${nu.foto ? ' met een foto erbij' : ''}: de speler moet schuiven om alles te lezen.`, 'let')); });
  }
  function zin(x) {
    const kaal = splits(k().tekst).verhaal;
    if (x && kaal.length > MAX_VERHAAL) return api.melding(`Kort je verhaal eerst in tot ${MAX_VERHAAL} tekens, dan past de zin erachter.`, { soort: 'fout' });
    zetK(n => { n.tekst = voegSamen(kaal, n, api.editie, x); }); api.teken();
  }
  function tekenWaarde() {
    const id = soortVan(k()), d = doet(id), set = w => { if (id === 'naar') wegKlaar(k()); zetK(n => { zetDoet(n, id, w); if (aan) n.tekst = voegSamen(verhaal, n, api.editie, true); }); ververs(); };
    waarde.replaceChildren(...[id === 'naar'
      ? veld.keuze({ label: 'Naar welke plek?', vorm: 'menu', waarde: waardeVan(k()), opties: api.editie.vakken.map((v, i) => ({ waarde: i, titel: v.naam, v })).filter(o => o.v.type !== 'kaart').map(({ waarde: w, titel }) => ({ waarde: w, titel })), zet: w => set(+w) })
      : d.t ? veld.getal(d.veld === 'stappen' ? { label: 'Hoeveel vakken?', waarde: waardeVan(k()), min: 1, max: 12, stap: 1, achter: 'vakken', zet: set }
        : { label: d.veld === 'iedereen' ? 'Hoeveel per speler?' : 'Hoeveel?', waarde: waardeVan(k()), min: 5, max: d.veld === 'iedereen' ? 200 : 500, stap: d.veld === 'iedereen' ? 5 : 10, voor: api.editie.munt, zet: set }) : null].filter(Boolean));
  }
  const keus = h('fieldset.i-kies', {}, h('legend', {}, 'De speler die de kaart pakt...'), ...DOET.filter(d => d.id !== 'troef' || !zonderTroef(e) || k().troef).map(d => {
    const r = h('input', { type: 'radio', name: 'i-doet', value: d.id });
    r.checked = soortVan(k()) === d.id;
    r.addEventListener('change', () => { zetK(n => { zetDoet(n, d.id, d.std); if (aan) n.tekst = voegSamen(verhaal, n, api.editie, true); }); tekenWaarde(); ververs(); });
    return h('label', {}, r, pl(d.ico), h('span', {}, d.id === 'troef' && zonderTroef(e) ? `Krijgt ${Maker.geld(TROEF_GELD)}, want je speelt zonder troeven` : d.titel));
  }));
  voegIn(el, 
    blok('Het verhaal', null, veld.tekst({ label: 'Wat gebeurde er?', regels: 4, max: aan ? MAX_VERHAAL : MAX, waarde: verhaal, voorbeeld: 'Bijv. ' + vbVerhaal(),
      zet: v => { verhaal = v; zetK(n => { n.tekst = voegSamen(v, n, api.editie, aan); }); ververs(); } }), zinRij, melding),
    blok('Wat gebeurt er in het spel?', null, keus, waarde), beeldKaart,
    blok('Foto of plaatje', 'Met een foto erbij wordt het pas echt herkenbaar.', veld.foto({ label: 'Foto op de kaart', pad: a.pad + '.foto', hulp: 'De foto komt in de plaats van het plaatje.', na: () => api.teken() }), k().foto || k().video ? null : veld.beeld({ label: 'Plaatje', pad: a.pad + '.ico' })),
    Maker.uitklap('Meer opties', veld.tekst({ label: 'Van wie is dit verhaal?', pad: a.pad + '.van', max: 40, voorbeeld: 'Bijv. Tante Wil', hulp: 'De naam komt onder op de kaart. Heb je verhalen van twee of meer mensen, dan vraagt de quiz ook: wie vertelde dit?' }),
      k().foto || k().video ? null : veld.keuze({ label: 'Hoe beweegt het plaatje?', pad: a.pad + '.anim', vorm: 'menu', opties: [['stuiter', 'Stuiteren'], ['zweef', 'Zweven'], ['groei', 'Groeien'], ['draai', 'Draaien'], ['tril', 'Trillen']].map(([w, t]) => ({ waarde: w, titel: t })) }),
      veld.tekst({ label: 'Filmpje (link)', max: 300, waarde: k().video || '', voorbeeld: 'https://…/filmpje.mp4', hulp: 'Werkt alleen als het filmpje al op internet staat en de link eindigt op .mp4. Een filmpje gaat voor op een foto.',
        controle: v => !v || /^(https:\/\/\S+|[\w./-]+)\.(mp4|webm)(\?\S*)?$/i.test(v) ? '' : 'Deze link eindigt niet op .mp4. Een link naar YouTube of WhatsApp werkt niet op een kaart.', zet: v => { zetK(n => { if (v.trim()) n.video = v.trim(); else delete n.video; }); ververs(); } }),
      Maker.knop(`Verplaats naar ${NAAM[STAPELS.find(x => x !== a.s)]}`, () => {
        const t = STAPELS.find(x => x !== a.s); if (e.kaarten[a.s].length < 2) return api.melding('Dit is de laatste kaart in deze stapel. Maak er eerst een bij.', { soort: 'fout' });
        api.doe('Kaart verplaatst', x => { x.kaarten[t].unshift(x.kaarten[a.s].splice(a.i, 1)[0]); }, { melding: true }); api.naar(`kaarten/${t}-0`);
      }, 'sec')),
    h('div.i-knoppen', {}, Maker.knop('Klaar', () => api.naar(a.s === 'herinnering' ? 'kaarten' : 'kaarten/' + a.s), 'hoofd'), Maker.knop('Kaart weghalen', () => {
      if (api.editie.kaarten[a.s].length < 2) return api.melding('Elke stapel heeft minstens één kaart nodig. Verander deze kaart, of maak er eerst een bij.', { soort: 'fout' });
      api.doe('Kaart weggehaald', x => { x.kaarten[a.s].splice(a.i, 1); }, { melding: true }); api.naar(a.s === 'herinnering' ? 'kaarten' : 'kaarten/' + a.s);
    }, 'gevaar')));
  tekenWaarde(); ververs(); el._ververs = ververs;
}
Maker.onderdeel({
  id: 'kaarten', titel: 'Kaarten', ico: '📸', groep: 'Het spel vullen', kort: 'De verhalen die spelers voorlezen als ze op een kaartvak komen',
  status(e) { const n = alle(e).filter(eigenKaart).length, s = alle(e).filter(isStandaard).length; return { deel: Math.min(1, n / 12), tekst: n ? `${n} van jou${s ? `, ${s} standaard` : ''}` : `${s} standaardkaarten` }; },
  punten(e) {
    const p = [], dub = dubbelen(alle(e), k => k.tekst), gezien = new Set();
    STAPELS.forEach(s => e.kaarten[s].forEach((k, i) => {
      const f = kaartFout(k, e, dub), t = sleutel(k.tekst); if (!f || (t && gezien.has(t))) return; if (t) gezien.add(t);
      p.push({ ernst: 'let', tekst: net(k.tekst) ? `Kaart "${net(k.tekst, 38)}…": ${f.charAt(0).toLowerCase() + f.slice(1)}` : `Er is een lege kaart bij ${NAAM[s]}. Die doet niet mee.`, doel: `kaarten/${s}-${i}` });
    }));
    return p;
  },
  tips(e) {
    const n = alle(e).filter(eigenKaart).length, foto = alle(e).some(k => k.foto);
    return [n < 3 ? { gewicht: 80, tekst: `Schrijf je eerste drie verhalen over ${naam()} op`, doel: 'kaarten/snel' } : n < 12 ? { gewicht: 55, tekst: `Je hebt ${n} eigen kaarten. Nog een paar erbij?`, doel: 'kaarten/snel' } : null,
      n > 2 && !foto ? { gewicht: 35, tekst: 'Zet bij één van je verhalen een foto', doel: 'kaarten' } : null].filter(Boolean);
  },
  subTitel(e, sub) { if (sub === 'snel') return 'Verhalen opschrijven'; if (sub === 'ideeen') return 'Voorbeelden'; const a = adres(sub); return a ? `Kaart bij ${NAAM[a.s]}` : undefined; },
  teken(el, api, sub) {
    const a = adres(sub);
    if (sub === 'snel') return tekenSnel(el, api);
    if (sub === 'ideeen') return tekenIdeeen(el, api);
    if (a && api.editie.kaarten[a.s][a.i]) return tekenKaartEdit(el, api, a);
    tekenKaartlijst(el, api, sub === 'verrassing' || (a && a.s === 'verrassing') ? 'verrassing' : 'herinnering');
  },
  naWijziging(el) { if (el._ververs) el._ververs(); },
  voorbeeld(el, api, sub) {
    const a = adres(sub), s = a ? a.s : sub === 'verrassing' ? sub : sub === 'snel' ? snelStapel : 'herinnering', l = api.editie.kaarten[s], k = a && l[a.i] || l.find(eigenKaart) || l[0];
    if (k) voegIn(el, tekenKaart(k, s, api.editie));
  }
});

// ================================================================ QUIZ EN MINISPELLEN
const VRAAG_BIJ = {
  werk: [n => `Waar ${ww('had', 'hadden')} ${n} de eerste werkdag?`, n => `Wat staat er altijd op het bureau van ${n}?`],
  pensioen: [n => `Waar ${ww('begon', 'begonnen')} ${n} ooit met werken?`, n => `Wat ${ww('gaat', 'gaan')} ${n} als eerste doen, nu het mag?`],
  huwelijk: [() => 'Waar was de allereerste ontmoeting?', () => 'Wat was het eerste lied op de bruiloft?', () => 'Waar ging de huwelijksreis heen?'],
  verjaardag: [n => `In welk jaar ${ww('is', 'zijn')} ${n} geboren?`, n => `Wat was het lievelingsspeelgoed van ${n}?`]
};
const VRAAGIDEE = [n => `Wat ${ww('neemt', 'nemen')} ${n} altijd mee op vakantie?`, n => `Wat is het lievelingseten van ${n}?`, n => `Welk liedje ${ww('zet', 'zetten')} ${n} altijd harder?`, n => `Waar ${ww('heeft', 'hebben')} ${n} een hekel aan?`,
  n => `Wat was de eerste auto van ${n}?`, n => `Wat ${ww('zegt', 'zeggen')} ${n} het vaakst?`, n => `Wat ${ww('wilde', 'wilden')} ${n} vroeger worden?`, n => `Hoe laat ${ww('staat', 'staan')} ${n} in het weekend op?`, n => `Wat ${ww('is', 'zijn')} ${n} altijd kwijt?`];
const SPELLEN = Maker.KEUZES.minispellen, quizMee = e => Maker.keuzeAan('minispellen', e).includes('quiz');
// zoals het spel kiest: de quiz zit er twee keer in, en alleen als er een vraag is
const vraagKan = e => e.quiz.some(q => net(q.vraag) && net(q.opties[q.goed]) && q.opties.filter(x => net(x)).length > 1) || wieVertelde(e) > 0;
const quizDeel = e => { const n = Maker.keuzeAan('minispellen', e).length; return quizMee(e) ? 2 / (n + 1) : 0; };
const wieVertelde = e => { const met = alle(e).filter(k => net(k.van) && net(k.tekst)); return new Set(met.map(k => sleutel(k.van))).size >= 2 ? met.length : 0; };
// Leest een geplakt lijstje: per vraag een regel met een vraagteken, daaronder de antwoorden. Het eerste (of het gemarkeerde) is goed.
function leesVragen(ruw) {
  const uit = []; let nu = null, leeg = true;
  const kaal = r => net(r.replace(/^\s*(?:[-•–]|\(?[a-dA-D1-9]\d?[.):]|vraag(?:\s*\d+)?\s*:)\s*/i, '')), begin = t => { nu = { vraag: net(t), a: [], goed: -1 }; uit.push(nu); };
  const antw = r => {
    let t = r.replace(/^\s*(?:[-•–]|\(?[a-dA-D1-9]\d?[.):])\s*/, ''), g = /^\s*\*|\*\s*$|✓|✔|✅|\((?:goed|juist)\)/i.test(t); t = t.replace(/^\s*\*|\*\s*$|✓|✔|✅|\((?:goed|juist)\)/gi, '');
    const m = /^\s*(goed|juist|fout)\s*:\s*/i.exec(t); if (m) { t = t.slice(m[0].length); if (!/fout/i.test(m[1])) g = true; }
    t = kaal(t); if (t) { if (g && nu.goed < 0) nu.goed = nu.a.length; nu.a.push(t); }
  };
  String(ruw).replace(/\r/g, '').split('\n').forEach(r => {
    if (!r.trim()) { leeg = true; return; }
    if (/^\s*(?:Inzending voor|Van:|Soort:|Wanneer:|Voor de organisator)/i.test(r)) return;
    const v = /^(.*\?)\s*(.*)$/.exec(r), nieuw = v && !/^\s*(?:goed|fout)\s*:/i.test(r);
    if (nieuw) { begin(kaal(v[1])); v[2].split(/\s*[;|/]\s*|\s*,\s*/).filter(x => x.trim()).forEach(antw); }
    else if (!nu || (leeg && nu.a.length)) begin(kaal(r));
    else r.includes(';') ? r.split(';').forEach(antw) : antw(r);
    leeg = false;
  });
  return uit.map(x => {
    const a = x.a.map(t => net(t)), goed = a[x.goed < 0 ? 0 : x.goed] || '', fout = a.filter(t => sleutel(t) !== sleutel(goed)).slice(0, 3), lang = [goed, ...fout].some(t => t.length > MAX_ANTW);
    const mis = !goed ? 'er staan geen antwoorden onder' : !fout.length ? 'er is maar één antwoord' : x.vraag.length > MAX_VRAAG ? `de vraag is langer dan ${MAX_VRAAG} tekens` : lang ? `een antwoord is langer dan ${MAX_ANTW} tekens` : '';
    return { q: { vraag: x.vraag, opties: [goed, ...fout], goed: 0 }, mis };
  });
}
let plakVragen = '';
const vraagErbij = (api, q) => {
  if (api.editie.quiz.length >= MAX_QUIZ) return api.melding(`Er passen hoogstens ${MAX_QUIZ} vragen in je spel. Haal er eerst een weg.`, { soort: 'fout' });
  api.doe('Vraag toegevoegd', e => { e.quiz.unshift(q); }); api.naar('quiz/0'); scrollTo(0, 0);
};
function tekenQuizlijst(el, api) {
  const e = api.editie, dub = dubbelen(e.quiz, q => q.vraag), lijst = e.quiz.map((q, i) => ({ q, i })), van = lijst.filter(x => !isStdVraag(x.q)), vast = lijst.filter(x => isStdVraag(x.q)), auto = wieVertelde(e);
  const item = ({ q, i }) => ({ ico: '🎤', titel: net(q.vraag) || 'Nieuwe vraag (nog leeg)', onder: net(q.opties[q.goed]) ? 'Goed: ' + net(q.opties[q.goed]) : 'Nog geen goed antwoord', merk: vraagFout(q, e, dub) ? 'let op' : null, doel: 'quiz/' + i });
  const keer = e.miniElke > 0 && e.maxRondes > 0 ? Math.floor(e.maxRondes / e.miniElke) : 0, quizKeer = Math.max(1, Math.round(keer * quizDeel(e)));
  const gehad = new Set(e.quiz.map(q => sleutel(q.vraag))), idee = [...(VRAAG_BIJ[gelegenheid()] || []), ...VRAAGIDEE].map(f => f(naam())).filter(v => !gehad.has(sleutel(v))).slice(0, 5);
  voegIn(el, 
    e.miniElke > 0 && quizMee(e) ? null : Maker.let_([e.miniElke > 0 ? 'De quiz staat uit, dus deze vragen komen niet voorbij.' : 'De minispellen staan uit, dus de quiz komt ook niet voorbij.', h('div', {}, h('a.b-link', { href: '#quiz/spellen' }, 'Zet aan bij Minispellen'))], 'let'),
    blok(null, null, h('div.i-knoppen', {}, Maker.knop('Nieuwe vraag', () => vraagErbij(api, { vraag: '', opties: ['', ''], goed: 0 }), 'hoofd'), Maker.knop('Plak een lijstje', () => api.naar('quiz/plakken'), 'sec')),
      idee.length ? h('p', {}, h('b', {}, 'Of begin met een van deze:')) : null, h('div.i-steun', {}, ...idee.map(v => Maker.knop(v, () => vraagErbij(api, { vraag: v, opties: ['', ''], goed: 0 }), 'sec')))),
    blok(`Van jou (${van.length})`, keer && quizMee(e) ? `In een spel van ${e.maxRondes} rondes komt de quiz ongeveer ${quizKeer} keer voorbij. Een stuk of tien vragen is dus al ruim genoeg.` : null, van.length ? Maker.lijst({ items: van.map(item) }) : Maker.uitleg(`Nog geen eigen vragen. Vragen over ${naam()} zijn het leukst.`)),
    auto ? Maker.let_(`Het spel maakt zelf ook ${mv(auto, 'vraag', 'vragen')}: "Wie vertelde dit verhaal?", bij de kaarten waar een naam op staat.`, 'goed') : null,
    vast.length ? blok(`Standaard (${vast.length})`, 'Algemene vragen over feesten en jubilea.', Maker.lijst({ items: vast.map(item) }),
      van.some(x => !vraagFout(x.q, e, dub)) ? Maker.knop('Haal de standaardvragen weg', () => api.doe('Standaardvragen weggehaald', x => { x.quiz = x.quiz.filter(q => !isStdVraag(q)); }, { melding: true }), 'stil') : null)
      : Maker.knop('Zet de standaardvragen er weer bij', () => api.doe('Standaardvragen terug', x => { x.quiz = x.quiz.concat(kloon(api.basis.quiz)).slice(0, MAX_QUIZ); }, { melding: true }), 'stil'));
}
function tekenVraagEdit(el, api, i) {
  const q = () => api.editie.quiz[i], pad = 'quiz.' + i, nu = q(), v = [nu.opties[nu.goed] || '', ...nu.opties.filter((_, n) => n !== nu.goed)];
  while (v.length < 4) v.push('');
  const melding = h('div.i-live.stapel', { 'aria-live': 'polite' }), voor = h('div'), begonnen = () => !!net(q().vraag) && v.some(x => net(x));
  const ververs = () => { const f = begonnen() ? vraagFout(q(), api.editie) : ''; melding.replaceChildren(...(f ? [Maker.let_(f, 'let')] : [])); voor.replaceChildren(tekenVraag(q())); };
  const schrijf = () => { const o = [...v]; while (o.length > 2 && !o[o.length - 1]) o.pop(); api.zet(pad, Object.assign(kloon(q()), { opties: o, goed: 0 })); ververs(); };
  const a = (n, label, voorbeeld) => veld.tekst({ label, max: MAX_ANTW, waarde: v[n], voorbeeld, zet: x => { v[n] = net(x, MAX_ANTW); schrijf(); } });
  voegIn(el, blok('De vraag', null, veld.tekst({ label: 'Wat vraag je?', pad: pad + '.vraag', max: MAX_VRAAG, regels: 2, voorbeeld: 'Bijv. ' + vbVraag() })),
    blok('De antwoorden', 'Eén fout antwoord is genoeg. Het spel zet ze steeds in een andere volgorde.', a(0, 'Het goede antwoord', 'Bijv. Een rol drop'), a(1, 'Een fout antwoord', 'Bijv. Een cactus'), a(2, 'Nog een fout antwoord (mag leeg)', ''), a(3, 'Nog een fout antwoord (mag leeg)', ''), melding),
    h('section.i-voor.i-smal', { 'aria-label': 'Voorbeeld van de vraag' }, h('h3', {}, 'Zo ziet de speler hem'), voor),
    h('div.i-knoppen', {}, Maker.knop('Klaar', () => api.naar('quiz'), 'hoofd'), Maker.knop('Nog een vraag', () => vraagErbij(api, { vraag: '', opties: ['', ''], goed: 0 }), 'sec'),
      Maker.knop('Vraag weghalen', () => { api.doe('Vraag weggehaald', e => { e.quiz.splice(i, 1); }, { melding: true }); api.naar('quiz'); }, 'gevaar')));
  ververs(); el._ververs = ververs;
}
function tekenPlakken(el, api) {
  const vak = h('textarea.i-schrijf', { id: 'i-plak', rows: 9, placeholder: `Wat is het lievelingseten van ${naam()}?\nStamppot\nPizza\nSushi\n\nWaar woonde ${naam()} als kind?\nUtrecht\nZwolle` }); vak.value = plakVragen;
  const uit = h('div'), knop = Maker.knop('Voeg toe', () => {
    const goed = leesVragen(vak.value).filter(x => !x.mis).map(x => x.q), plek = MAX_QUIZ - api.editie.quiz.length;
    if (!goed.length) { api.melding('Er staat nog geen complete vraag in het vak.', { soort: 'fout' }); return vak.focus(); }
    if (goed.length > plek) return api.melding(`Er passen nog ${plek} vragen in je spel. Haal er eerst een paar weg.`, { soort: 'fout' });
    plakVragen = ''; api.doe(`${mv(goed.length, 'vraag', 'vragen')} toegevoegd`, e => { e.quiz.unshift(...goed); }, { melding: true }); api.naar('quiz');
  }, 'hoofd');
  function bij() {
    plakVragen = vak.value; const l = leesVragen(vak.value), goed = l.filter(x => !x.mis); knop.textContent = goed.length ? `Voeg ${mv(goed.length, 'vraag', 'vragen')} toe` : 'Voeg toe';
    uit.replaceChildren(...(l.length ? [blok('Dit lezen we eruit', 'Staat bij het goede antwoord een ander? Zet dan een sterretje (*) voor het juiste.', h('ul.i-lijst', {}, ...l.map(x => h('li.i-stuk', {}, h('b', {}, x.q.vraag || 'Vraag zonder tekst'),
      x.mis ? Maker.let_(`Deze slaan we over: ${x.mis}.`, 'let') : h('p', {}, h('b', {}, 'Goed: '), x.q.opties[0], h('br'), h('b', {}, 'Fout: '), x.q.opties.slice(1).join(', '))))))] : []));
  }
  vak.addEventListener('input', bij); bij();
  voegIn(el, blok('Plak je vragen', 'Zet eerst de vraag, daaronder het goede antwoord en dan een of meer foute. Een lijstje uit Word, een mail of WhatsApp mag ook.', h('div.veld', h('label', { for: 'i-plak' }, 'Jouw lijstje'), vak), knop), uit);
}
function tekenSpellen(el, api) {
  const e = api.editie, n = e.miniElke > 0 && e.maxRondes > 0 ? Math.floor(e.maxRondes / e.miniElke) : 0, uit = !(e.miniElke > 0);
  const opties = [[1, 'Elke ronde', 'Veel vaart, een spel duurt langer'], [2, 'Elke tweede ronde', 'Zoals het bedoeld is'], [3, 'Elke derde ronde', 'Af en toe'], [0, 'Nooit', 'Geen minispellen en geen quiz']];
  if (!opties.some(o => o[0] === e.miniElke)) opties.splice(3, 0, [e.miniElke, `Elke ${e.miniElke} rondes`, 'Zoals je het nu hebt staan']);
  voegIn(el, blok('Hoe vaak een minispel?', 'Iedereen speelt dan tegelijk op de eigen telefoon. De beste helft wint geld.',
    veld.keuze({ label: 'Hoe vaak', waarde: e.miniElke, vorm: 'lijst', opties: opties.map(([w, titel, uitleg]) => ({ waarde: w, titel, uitleg })), zet: w => api.doe('Minispellen aangepast', x => { x.miniElke = +w; }) }),
    n ? Maker.uitleg(`Met ${e.maxRondes} rondes zijn dat er ${n} in een spel.`) : null));
  if (!uit) voegIn(el, blok('Wat valt er te winnen?', `${zonderTroef(e) ? '' : 'De winnaar krijgt ook een troefkaart. '}Wie het minst bezit, krijgt een dubbele prijs.`, Maker.rij(...['Eerste prijs', 'Tweede prijs', 'Derde prijs'].map((label, i) => veld.getal({ label, pad: 'miniPrijs.' + i, min: 0, max: 1000, stap: 10, voor: e.munt })))),
    blok('Welke minispellen?', 'Het spel wisselt ze af; de quiz komt twee keer zo vaak. Zet uit wat je niet wilt.', h('div.i-spellen', {}, ...SPELLEN.map(({ id, ico, naam: titel, uitleg }) => {
      const nu = Maker.keuzeAan('minispellen', e);
      return h('div.i-spel', {}, veld.schakel({ ico, label: titel, uitleg, merk: 'spel:' + id, waarde: nu.includes(id), zet: aan => {
        const l = SPELLEN.map(x => x.id).filter(x => x === id ? aan : nu.includes(x));
        if (!l.length) return api.doe('Minispellen uitgezet', x => { x.miniElke = 0; delete x.minispellen; }, { melding: 'Dat was de laatste. Je speelt nu zonder minispellen.' });
        api.doe(`${titel} ${aan ? 'aangezet' : 'uitgezet'}`, x => Maker.zetKeuze('minispellen', l, x));
      } }), h('div.i-spel-k', {}, h('a', { href: `index.html?demo=mini&soort=${id}`, target: '_blank', rel: 'noopener', 'aria-label': `${titel} uitproberen (opent een nieuw tabblad)` }, 'Probeer het uit')));
    })), quizMee(e) && !vraagKan(e) ? Maker.let_('Er zijn nog geen quizvragen. Tot die tijd slaat het spel de quiz over.', 'let') : null));
}
Maker.onderdeel({
  id: 'quiz', titel: 'Quiz en minispellen', ico: '🎤', groep: 'Het spel vullen', kort: 'Vragen waar iedereen tegelijk op antwoordt, en de spelletjes tussendoor',
  status(e) { const n = e.quiz.filter(q => net(q.vraag) && !isStdVraag(q)).length, s = e.quiz.filter(isStdVraag).length; return { deel: Math.min(1, n / 6), tekst: e.miniElke > 0 && !quizMee(e) ? `Quiz uit, ${mv(Maker.keuzeAan('minispellen', e).length, 'ander minispel', 'andere minispellen')}` : e.miniElke > 0 ? (n ? `${mv(n, 'eigen vraag', 'eigen vragen')}${s ? `, ${s} standaard` : ''}` : `${s} standaardvragen`) : 'Minispellen staan uit' }; },
  punten(e) {
    if (!(e.miniElke > 0) || !quizMee(e)) return [];      // de quiz doet niet mee, dus hier valt niets na te kijken
    const dub = dubbelen(e.quiz, q => q.vraag), gezien = new Set();
    if (!vraagKan(e) && Maker.keuzeAan('minispellen', e).length === 1) return [{ ernst: 'let', tekst: 'Alleen de quiz staat aan, maar er zijn geen vragen. Zo komt er geen enkel minispel.', doel: 'quiz' }];
    return e.quiz.map((q, i) => { const f = vraagFout(q, e, dub), t = sleutel(q.vraag); if (!f || (t && gezien.has(t))) return null; if (t) gezien.add(t); return { ernst: 'let', tekst: t ? `Quizvraag "${net(q.vraag, 38)}…": ${f.charAt(0).toLowerCase() + f.slice(1)}` : 'Er is een lege quizvraag. Die doet niet mee.', doel: 'quiz/' + i }; }).filter(Boolean);
  },
  tips(e) { const n = e.quiz.filter(q => !isStdVraag(q)).length; return e.miniElke > 0 && quizMee(e) && n < 4 ? [{ gewicht: n ? 40 : 60, tekst: n ? 'Bedenk nog een paar quizvragen' : `Bedenk een quizvraag over ${naam()}`, doel: 'quiz' }] : []; },
  subTitel(e, sub) { return sub === 'plakken' ? 'Vragen plakken' : /^\d+$/.test(sub || '') ? 'Quizvraag' : undefined; },
  teken(el, api, sub) {
    if (sub === 'plakken') return tekenPlakken(el, api);
    if (/^\d+$/.test(sub || '') && api.editie.quiz[+sub]) return tekenVraagEdit(el, api, +sub);
    const sp = sub === 'spellen';
    voegIn(el, Maker.tabs([{ id: 'quiz', titel: 'Quizvragen', aantal: api.editie.quiz.length }, { id: 'spellen', titel: 'Minispellen' }], sp ? 'spellen' : 'quiz', id => api.naar(id === 'quiz' ? 'quiz' : 'quiz/spellen')));
    if (sp) tekenSpellen(el, api); else tekenQuizlijst(el, api);
  },
  naWijziging(el) { if (el._ververs) el._ververs(); },
  voorbeeld(el, api, sub) {
    const i = /^\d+$/.test(sub || ''), q = i && api.editie.quiz[+sub] || api.editie.quiz.find(x => !isStdVraag(x)) || api.editie.quiz[0];
    if (q) voegIn(el, tekenVraag(q));
  }
});

// ================================================================ HULP VAN GASTEN
const nummer = t => { let n = String(t).replace(/\D/g, ''); if (n.startsWith('00')) n = n.slice(2); else if (/^0[1-9]/.test(n)) n = '31' + n.slice(1); return n.slice(0, 15); };
const orgFout = o => !o.whatsapp && !o.email ? 'Vul eerst je nummer of je e-mailadres in, anders weet het formulier niet waar het verhaal heen moet.' : o.whatsapp && nummer(o.whatsapp).length < 9 ? 'Je telefoonnummer lijkt te kort.' : o.email && !/^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(o.email.trim()) ? 'Je e-mailadres klopt nog niet.' : '';
function instuurLink(e) {
  const o = e.organisator || {}, q = new URLSearchParams();
  if (o.whatsapp) q.set('w', nummer(o.whatsapp)); if (o.email) q.set('e', o.email.trim());
  q.set('t', e.titel); if ((e.feest || {}).jubilaris) q.set('n', e.feest.jubilaris);
  return new URL('insturen.html', location.href).href.split('#')[0] + '#' + q.toString();
}
const standaardTekst = e => `Hoi! We maken een spel voor ${naam()}. Ken jij een mooi verhaal, een blunder of een weetje? Of een quizvraag? Vul het hier in, het kost je twee minuten:`;
// een binnengekomen bericht (tekst uit insturen.html, los of een heel gesprek uit WhatsApp) omzetten naar inzendingen
const PREFIX = /^\s*(?:\[[^\]\n]{6,40}\]\s*([^:\n]{1,40}):|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4},? \d{1,2}:\d{2}(?: ?[ap]m)? - ([^:\n]{1,40}):)\s?/i;
function leesBerichten(ruw) {
  const berichten = []; let nu = null;
  String(ruw).replace(/\r/g, '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').split('\n').forEach(r => {
    const p = PREFIX.exec(r), kop = /^\s*Inzending voor\b/i.test(p ? r.slice(p[0].length) : r);
    if (p || kop || !nu) { if (!nu || p || nu.t.trim()) { nu = { wie: p ? (p[1] || p[2] || '').trim() : kop && nu && !nu.t.trim() ? nu.wie : '', t: '' }; berichten.push(nu); } if (p) r = r.slice(p[0].length); }
    nu.t += (nu.t ? '\n' : '') + r;
  });
  const vol = berichten.filter(b => b.t.trim()), echt = vol.filter(b => /^\s*Inzending voor\b/i.test(b.t)), uit = [], mis = [];
  (echt.length ? echt : vol).forEach(b => { const x = leesBericht(b.t, b.wie); if (x) uit.push(x); else mis.push(b.t); });
  return { uit, mis: mis.length, over: echt.length ? vol.length - echt.length : 0 };
}
function leesBericht(t, wie) {
  t = t.split(/\n\s*(?:—|-{1,3})?\s*Voor de organisator\b/i)[0].trim();
  const v = n => ((new RegExp('^\\s*' + n + ':[ \\t]*(.*)$', 'mi').exec(t) || [])[1] || '').trim(), aard = net(v('Soort'), 30), wanneer = net(v('Wanneer'), 30);
  const basis = { van: net(v('Van') || wie, 40), wanneer: wanneer === '-' ? '' : wanneer, aard };
  if (/^quizvraag$/i.test(aard)) {
    const o = [v('Goed'), ...[...t.matchAll(/^\s*Fout:[ \t]*(.*)$/gmi)].map(m => m[1])].map(x => net(x, MAX_ANTW)), fout = o.slice(1).filter(Boolean).slice(0, 3), vraag = net(v('Vraag'), MAX_VRAAG);
    return vraag && o[0] && fout.length ? { ...basis, soort: 'quiz', vraag, opties: [o[0], ...fout] } : null;
  }
  const r = t.split('\n'); let begin = -1; if (/^\s*Inzending voor/i.test(t)) for (let i = 0; i < r.length && i < 6; i++) { if (/^\s*(Inzending voor|Van:|Soort:|Wanneer:)/i.test(r[i])) begin = i; else break; }
  const tekst = r.slice(begin + 1).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  return tekst ? { ...basis, soort: 'verhaal', tekst } : null;
}
const merk = x => [x.soort, sleutel(x.van), sleutel(x.soort === 'quiz' ? x.vraag : x.tekst)].join('|');
const inbox = w => Array.isArray(w.inzendingen) ? w.inzendingen : [];
function ontvang(api, lijst) {
  const al = new Set(inbox(api.werk).map(merk)), nieuw = lijst.filter(x => { const m = merk(x); if (al.has(m)) return false; al.add(m); return true; });
  if (nieuw.length) api.doeWerk(`${mv(nieuw.length, 'inzending', 'inzendingen')} binnen`, w => { w.inzendingen = nieuw.map(x => ({ id: Math.random().toString(36).slice(2, 9), staat: 'nieuw', op: Date.now(), ...x })).concat(inbox(w)); });
  return nieuw.length;
}
const AARD = { blunder: { doet: ['betaal', 50], ico: '🎭' }, weetje: { doet: ['krijg', 75] }, 'mooie herinnering': { doet: ['krijg', 100], ico: '❤️' } };
const metJaar = x => { const t = net(x.tekst), w = net(x.wanneer); return w && !t.toLowerCase().includes(w.toLowerCase()) ? `${hoofdletter(w)}: ${t}` : t; };
// eerste hele zinnen die op een kaart passen, als voorzet bij een lang verhaal
function kortIn(t) { const z = t.match(/[^.!?]+[.!?]+["'”]?\s*|[^.!?]+$/g) || [t]; let u = ''; for (const x of z) { if ((u + x).trim().length > 150) break; u += x; } return u.trim() || t.slice(0, 149).replace(/\s+\S*$/, '') + '…'; }
function kaartVan(x, tekst, e) {
  const a = AARD[(x.aard || '').toLowerCase()] || {}, past = r => r.some(([, p]) => new RegExp(p, 'i').test(tekst));
  return maakKaart(tekst, 'herinnering', e, { van: x.van, doet: past(STEMMING) ? null : a.doet, ico: past(PLAATJE) ? null : a.ico });
}
const vol = (e, x) => x.soort === 'quiz' ? e.quiz.length >= MAX_QUIZ : e.kaarten.herinnering.length >= MAX_STAPEL;
function neemOver(api, ids, tekst) {
  let kaart = 0, quiz = 0, geenPlek = 0;
  api.doe('Inzendingen overgenomen', (e, w) => ids.forEach(id => {
    const x = inbox(w).find(y => y.id === id); if (!x) return; if (vol(e, x)) { geenPlek++; return; }
    if (x.soort === 'quiz') { e.quiz.unshift({ vraag: x.vraag, opties: [...x.opties], goed: 0 }); quiz++; } else { e.kaarten.herinnering.unshift(kaartVan(x, tekst || metJaar(x), e)); kaart++; }
    x.staat = 'gebruikt';
  }));
  if (geenPlek) return api.melding(`Voor ${mv(geenPlek, 'inzending', 'inzendingen')} is geen plek meer. Haal eerst kaarten of vragen weg.`, { soort: 'fout' });
  const doel = kaart ? (kaart === 1 && !quiz ? 'kaarten/herinnering-0' : 'kaarten') : quiz === 1 ? 'quiz/0' : 'quiz';
  api.melding([kaart ? mv(kaart, 'kaart', 'kaarten') : '', quiz ? mv(quiz, 'quizvraag', 'quizvragen') : ''].filter(Boolean).join(' en ') + ' in je spel gezet.', { soort: 'goed', knop: 'Bekijk', doe: () => api.naar(doel) });
}
const zetStaat = (api, id, staat, tekst) => api.doeWerk(tekst, w => { const x = inbox(w).find(y => y.id === id); if (x) x.staat = staat; }, { melding: staat === 'weg' });
const past = x => x.soort === 'quiz' || metJaar(x).length <= MAX_VERHAAL;
function stuk(api, x) {
  const kop = h('header', {}, pl(x.soort === 'quiz' ? '🎤' : '📸'), h('span', {}, x.van || 'Zonder naam', h('br'), h('small', {}, [x.soort === 'quiz' ? 'Quizvraag' : x.aard || 'Verhaal', x.wanneer].filter(Boolean).join(' · '))));
  const tekst = x.soort === 'quiz' ? [h('p', {}, h('b', {}, x.vraag)), h('ul', {}, ...x.opties.map((o, i) => h('li', {}, i ? o : h('b', {}, o + ' (goed)'))))] : [h('p', {}, x.tekst)];
  const knoppen = x.staat !== 'nieuw' ? [Maker.knop('Zet terug bij de nieuwe', () => zetStaat(api, x.id, 'nieuw', 'Inzending teruggezet'), 'sec')]
    : [x.soort === 'quiz' ? Maker.knop('Zet in de quiz', () => neemOver(api, [x.id]), 'sec') : past(x) ? Maker.knop('Maak er een kaart van', () => neemOver(api, [x.id]), 'sec') : null,
      x.soort === 'quiz' ? null : Maker.knop(past(x) ? 'Eerst aanpassen' : 'Inkorten tot een kaart', () => api.naar('inzendingen/' + x.id), past(x) ? 'stil' : 'sec'), Maker.knop('Niet gebruiken', () => zetStaat(api, x.id, 'weg', 'Inzending weggelegd'), 'stil')];
  return h('li.i-stuk', {}, kop, ...tekst, x.staat === 'nieuw' && !past(x) ? h('small', {}, 'Dit verhaal is te lang voor één kaart.') : null, h('div.i-knoppen', {}, ...knoppen));
}
let plakBericht = '', plakNieuws = null, uitnodigTekst;
const nieuws = (t, soort) => { plakNieuws = Object.assign([t, soort], { op: Date.now() }); };
function qrLaden() {
  if (window.qrcode) return Promise.resolve();
  return new Promise((ok, mis) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; s.onload = ok; s.onerror = mis; document.head.append(s); });
}
async function toonQr(e, api) {
  const vak = h('div.i-qr', { role: 'img', 'aria-label': 'QR-code naar het formulier' }, 'De code wordt gemaakt…');
  Maker.venster({ titel: 'Laat deze code scannen', inhoud: h('div', {}, Maker.uitleg('Met de camera van een telefoon komt iemand meteen in het formulier. Handig op een uitnodiging of aan de koffietafel.'), vak) });
  try {
    if (Maker.qr) { vak.replaceChildren(await Maker.qr(instuurLink(e))); return; }
    await qrLaden(); const q = window.qrcode(0, 'M'); q.addData(instuurLink(e)); q.make(); vak.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch (x) { vak.textContent = 'De code maken lukt niet. Heb je internet? Kopieer anders de link en stuur die door.'; }
}
function tekenUitnodigen(api) {
  const e = api.editie, o = e.organisator, eigen = api.werk.uitnodiging, melding = h('div.i-live');
  const klaar = f => () => { const m = orgFout(api.editie.organisator); melding.replaceChildren(...(m ? [Maker.let_(m, 'fout')] : [])); if (!m) f(api.editie, `${uitnodigTekst || api.werk.uitnodiging || standaardTekst(api.editie)}\n${instuurLink(api.editie)}`); };
  uitnodigTekst = eigen || '';
  const wa = klaar((_, t) => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'));
  const berichtje = veld.tekst({ label: 'Je berichtje', regels: 4, max: 400, waarde: eigen || standaardTekst(e), hulp: 'De link komt er vanzelf onder.', zet: v => { uitnodigTekst = v; } });
  berichtje.invoer.addEventListener('change', () => { const t = uitnodigTekst.trim() === standaardTekst(api.editie) ? '' : uitnodigTekst.trim(); uitnodigTekst = t; if (t !== (api.werk.uitnodiging || '')) setTimeout(() => api.doeWerk('Berichtje aangepast', w => { w.uitnodiging = t; }), 250); });
  return blok('Vraag verhalen aan gasten', 'Stuur een link rond. Gasten vullen een kort formulier in en jij krijgt hun verhaal als bericht.',
    Maker.rij(veld.tekst({ label: 'Jouw WhatsApp-nummer', soort: 'tel', max: 20, waarde: o.whatsapp, voorbeeld: '06 12345678', zet: v => api.zet('organisator.whatsapp', nummer(v)) }),
      veld.tekst({ label: 'Of je e-mailadres', soort: 'email', max: 80, waarde: o.email, voorbeeld: 'naam@voorbeeld.nl', zet: v => api.zet('organisator.email', v.trim()) })),
    Maker.uitleg('Eén van de twee is genoeg. Wie de link krijgt, kan dit nummer of adres zien.'),
    berichtje,
    melding, h('div.i-knoppen.i-groot', {}, Maker.knop('Stuur via WhatsApp', wa, 'hoofd'), Maker.knop('Kopieer bericht', klaar((_, t) => Maker.kopieer(t, 'Gekopieerd. Plak het in een bericht of mail.')), 'sec'), Maker.knop('Laat QR-code zien', klaar(x => toonQr(x, api)), 'sec'), Maker.knop('Bekijk het formulier', klaar(x => window.open(instuurLink(x), '_blank', 'noopener')), 'stil')));
}
function tekenOntvangen(api) {
  const vak = h('textarea.i-schrijf', { id: 'i-bericht', rows: 4, placeholder: 'Plak hier een of meer berichten' }); vak.value = plakBericht; vak.addEventListener('input', () => { plakBericht = vak.value; });
  const doe = () => {
    const l = leesBerichten(vak.value); if (!l.uit.length) { nieuws(l.mis ? 'Deze quizvraag is niet compleet. Kopieer het hele bericht, met de regels Vraag, Goed en Fout.' : 'Plak eerst een bericht in het vak.', 'fout'); api.teken(); return document.getElementById('i-bericht').focus(); }
    const n = ontvangStil(l.uit);
    nieuws([n ? `${mv(n, 'inzending', 'inzendingen')} erbij.` : 'Deze stond er al in.', l.uit.length > n && n ? `${l.uit.length - n} had je al.` : '', l.over ? `${mv(l.over, 'ander bericht', 'andere berichten')} overgeslagen.` : '', l.mis ? `${l.mis} niet compleet.` : ''].filter(Boolean).join(' '), n ? 'goed' : 'let'); api.teken();
  };
  const ontvangStil = l => { plakBericht = ''; return ontvang(api, l); };
  const blk = blok('Bericht gekregen?', 'Tik op de onderste link in het bericht, dan komt het verhaal hier vanzelf in de lijst. Of kopieer het bericht en plak het hieronder; meer tegelijk mag ook.',
    h('div.veld', h('label', { for: 'i-bericht' }, 'Gekopieerd bericht'), vak), plakNieuws && Date.now() - plakNieuws.op < 20000 ? Maker.let_(...plakNieuws) : null,
    h('div.i-knoppen', {}, navigator.clipboard && navigator.clipboard.readText ? Maker.knop('Plak', async () => { try { vak.value = plakBericht = await navigator.clipboard.readText(); doe(); } catch (x) { vak.focus(); api.melding('Plakken mag hier niet vanzelf. Houd het vak ingedrukt en kies Plakken.', { soort: 'fout' }); } }, 'sec') : null, Maker.knop('Zet in de lijst', doe, 'sec')));
  return blk;
}
function tekenInkorten(el, api, x) {
  const lang = metJaar(x); let t = past(x) ? lang : kortIn(lang);
  const voor = h('div'), let_ = h('div.i-live'), bij = () => {
    voor.replaceChildren(tekenKaart(t.trim() ? kaartVan(x, t, api.editie) : { tekst: '', ico: '📸' }, 'herinnering', api.editie));
    requestAnimationFrame(() => let_.replaceChildren(...(teVol(voor) ? [Maker.let_('Dit past net niet in één keer op een telefoon: de speler moet schuiven. Iets korter is fijner.', 'let')] : [])));
  };
  voegIn(el, blok(`Het verhaal van ${x.van || 'een gast'}`, null, h('p', { style: 'white-space:pre-line;overflow-wrap:anywhere' }, x.tekst)),
    blok('Zo komt het op de kaart', past(x) ? null : 'We hebben alvast het begin gepakt. Maak er je eigen korte versie van.', veld.tekst({ label: 'Tekst op de kaart', regels: 5, max: MAX_VERHAAL, waarde: t, zet: v => { t = v; bij(); } }), let_, h('div.i-voor', {}, voor)),
    h('div.i-knoppen', {}, Maker.knop('Maak de kaart', () => { if (!t.trim()) return api.melding('Schrijf eerst een korte tekst voor op de kaart.', { soort: 'fout' }); neemOver(api, [x.id], net(t)); api.naar('inzendingen'); }, 'hoofd'), Maker.knop('Terug', () => api.naar('inzendingen'), 'stil')));
  bij();
}
Maker.onderdeel({
  id: 'inzendingen', titel: 'Hulp van gasten', ico: '🎁', groep: 'Het spel vullen', kort: 'Laat gasten zelf verhalen en quizvragen insturen',
  start(api) {
    const kijk = () => {
      if (!/^#inzending&/.test(location.hash)) return false;
      const q = new URLSearchParams(location.hash.slice(11)), g = n => net(q.get(n), n === 't' ? 1500 : 160); let x = null;
      if (q.get('q')) { const op = [net(q.get('g'), MAX_ANTW), ...q.getAll('f').map(f => net(f, MAX_ANTW)).filter(Boolean).slice(0, 3)]; if (op[0] && op.length > 1) x = { soort: 'quiz', van: g('v').slice(0, 40), wanneer: '', aard: 'Quizvraag', vraag: g('q'), opties: op }; }
      else if (g('t')) x = { soort: 'verhaal', van: g('v').slice(0, 40), wanneer: g('w').slice(0, 30), aard: g('s').slice(0, 30), tekst: String(q.get('t')).trim().slice(0, 1500) };
      history.replaceState(null, '', location.pathname + location.search);
      if (!x) nieuws('Deze link is niet compleet. Kopieer het hele bericht en plak het hier.', 'fout');
      else if (ontvang(api, [x])) nieuws(`${x.soort === 'quiz' ? 'De quizvraag' : 'Het verhaal'}${x.van ? ' van ' + x.van : ''} staat in je lijst.`, 'goed');
      else nieuws('Deze inzending had je al.', 'let');
      api.naar('inzendingen'); return true;
    };
    kijk(); window.addEventListener('hashchange', ev => { if (kijk()) ev.stopImmediatePropagation(); }, true);
  },
  status() { const l = inbox(Maker.api.werk), n = l.filter(x => x.staat === 'nieuw').length, g = l.filter(x => x.staat === 'gebruikt').length; return { deel: l.length ? (n ? 0.5 : 1) : 0, klaar: !!l.length && !n, tekst: n ? `${n} nieuw` : l.length ? `${g} gebruikt` : 'Nog niemand gevraagd' }; },
  tips() { const l = inbox(Maker.api.werk), n = l.filter(x => x.staat === 'nieuw').length; return n ? [{ gewicht: 90, tekst: `Bekijk ${mv(n, 'nieuwe inzending', 'nieuwe inzendingen')}`, doel: 'inzendingen' }] : l.length ? [] : [{ gewicht: 50, tekst: 'Vraag gasten om een verhaal', doel: 'inzendingen' }]; },
  subTitel(e, sub) { return sub ? 'Kaart maken' : undefined; },
  teken(el, api, sub) {
    const l = inbox(api.werk), x = sub && l.find(y => y.id === sub && y.soort !== 'quiz'); if (x) return tekenInkorten(el, api, x);
    const nieuw = l.filter(y => y.staat === 'nieuw'), klaar = nieuw.filter(past), oud = (staat, titel) => { const o = l.filter(y => y.staat === staat); return o.length ? Maker.uitklap(`${titel} (${o.length})`, h('ul.i-lijst', {}, ...o.map(y => stuk(api, y)))) : null; };
    const lijst = nieuw.length ? blok(`Nieuw (${nieuw.length})`, 'Alleen jij ziet deze lijst. Spelers zien pas iets als je het in het spel zet.', klaar.length > 1 ? Maker.knop(klaar.length === nieuw.length ? `Zet ze alle ${klaar.length} in het spel` : `Zet de ${klaar.length} die passen in het spel`, () => neemOver(api, klaar.map(y => y.id)), 'sec') : null, h('ul.i-lijst', {}, ...nieuw.map(y => stuk(api, y)))) : null;
    const bericht = tekenOntvangen(api);
    voegIn(el, ...(nieuw.length ? [lijst, bericht, tekenUitnodigen(api)] : [tekenUitnodigen(api), bericht]), ...[oud('gebruikt', 'Zit in het spel'), oud('weg', 'Niet gebruikt')].filter(Boolean));
  },
  voorbeeld(el, api, sub) {
    const l = inbox(api.werk), x = sub ? null : l.find(y => y.staat === 'nieuw' && past(y)); if (!x) return voegIn(el, Maker.uitleg('Is er een verhaal binnen, dan zie je hier hoe het er als kaart uitziet.'));
    voegIn(el, Maker.uitleg('De bovenste inzending, als je hem gebruikt:'), x.soort === 'quiz' ? tekenVraag({ ...x, goed: 0 }) : tekenKaart(kaartVan(x, metJaar(x), api.editie), 'herinnering', api.editie));
  }
});
// voor de proefjes in de testmap
Maker.isStdKaart = isStandaard;
Maker.inhoudTest = { leesVragen, leesBerichten, leesDoet, maakKaart, splits, voegSamen, botst, instuurLink, kortIn, splitsVerhalen };
})();
