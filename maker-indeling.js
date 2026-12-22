// Maker - de indeling van het bord: hoe groot het is, wat voor vakken erop liggen en in welke volgorde.
// Hoort bij het onderdeel "Het bord" (maker-bord.js). Wat een geldig bord is, bepaalt bordregels.js: hetzelfde bestand als in het spel.
(() => { 'use strict';
const { h, blok, uitleg, let_, knop, pl, kloon, BORD, LETTERS } = Maker, B = Maker.bord, api = Maker.api;
const STAPELS = ['herinnering', 'verrassing'];
const hoekOp = (n, i) => i % (n / 4) === 0;
const kaal = v => ({ type: v.type, ...(v.groep ? { groep: v.groep } : {}), ...(v.stapel ? { stapel: v.stapel } : {}) });
const sleutel = v => v.type === 'straat' ? v.groep : v.type === 'kaart' ? v.stapel : v.type;
const mv = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
const som = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' en ' + l[l.length - 1];
const kleurVanGroep = (e, g) => (e.groepen[g] || {}).kleur || Maker.paletKleur(e, g);

Maker.css('indeling', `
.n-maten{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.55rem}
.n-keus{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem}
@media (min-width:620px){.n-keus{grid-template-columns:repeat(3,minmax(0,1fr))}}
.n-tegel{all:unset;box-sizing:border-box;cursor:pointer;display:grid;align-content:start;justify-items:center;gap:.4rem;padding:.7rem .5rem .75rem;border-radius:var(--r-m);background:var(--papier);border:2px solid #a08f72;color:var(--inkt);text-align:center;line-height:1.25}
.n-tegel b{display:block}.n-tegel small{display:block;font-size:.9rem;color:var(--inkt-zacht)}
.n-tegel[aria-pressed=true]{background:var(--letop-licht);border-color:var(--inkt);box-shadow:inset 0 0 0 1px var(--inkt)}
.n-tegel[aria-pressed=true] b::after{content:' ✓'}
.n-tegel:focus-visible,.n-soort:focus-visible,.n-kleur:focus-visible{outline:3px solid var(--inkt);outline-offset:2px}
.n-mini{display:grid;grid-template:repeat(var(--z),1fr)/repeat(var(--z),1fr);aspect-ratio:1;width:100%;max-width:96px;gap:1px;padding:2px;background:#d08f50;border-radius:7px}
.n-mini i{border-radius:1px;background:var(--g)}.n-mini u{grid-area:2/2/-2/-2;background:#a9d68a;border-radius:2px}
.n-bord{display:grid;gap:.7rem}
@media(max-width:699px){.n-bord .b-bord{width:auto;margin-inline:-.65rem}}
.n-balk{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;background:var(--inkt);color:#fff;border-radius:14px;padding:.5rem .6rem .5rem .9rem;font-weight:700}
.n-balk span{flex:1 1 180px;min-width:0;overflow-wrap:anywhere}
.n-paneel{display:grid;gap:.75rem}
.n-paneel h3{margin:.2rem 0 -.25rem;font-size:1.02rem}
.n-soorten{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem}
.n-soort{all:unset;box-sizing:border-box;cursor:pointer;display:grid;justify-items:center;align-content:center;gap:.15rem;min-height:74px;padding:.35rem 0;border-radius:14px;background:var(--papier);border:2px solid #a08f72;font-weight:700;font-size:.86rem;text-align:center;line-height:1.15}
.n-soort .pl{width:30px;height:30px;font-size:24px}
.n-soort[aria-pressed=true]{background:var(--letop-licht);border-color:var(--inkt);box-shadow:inset 0 0 0 1px var(--inkt)}
.n-kleuren{display:flex;flex-wrap:wrap;gap:.5rem}
.n-kleur{all:unset;box-sizing:border-box;cursor:pointer;min-width:52px;height:52px;padding:0 .5rem;border-radius:14px;background:var(--g);color:var(--inkt);display:grid;place-items:center;font-weight:800;border:2px solid #2a254755}
.n-kleur[aria-pressed=true]{border-color:var(--inkt);box-shadow:0 0 0 2px var(--papier),0 0 0 5px var(--inkt)}
.n-knoppen{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:.55rem}
.n-mis{list-style:none;margin:0;padding:0;display:grid;gap:.35rem}
.n-mis button{all:unset;cursor:pointer;text-decoration:underline;text-underline-offset:3px;min-height:44px;display:inline-flex;align-items:center;font-weight:700}
.n-mis button:focus-visible{outline:3px solid var(--inkt);outline-offset:2px;border-radius:6px}
.n-tel{width:100%;border-collapse:collapse}.n-tel td{padding:.35rem 0;border-top:1px solid var(--papier-2)}.n-tel tr:first-child td{border-top:0}.n-tel td:last-child{text-align:right;font-weight:800;white-space:nowrap}
.n-stip{display:inline-block;width:1em;height:1em;border-radius:4px;background:var(--g);margin-right:.45em;vertical-align:-.12em;box-shadow:inset 0 0 0 1px #2a254733}
.n-gevolg{margin:0;padding-left:1.2em;display:grid;gap:.5rem}
.n-chips{display:flex;flex-wrap:wrap;gap:.45rem}
`);

// ---------------------------------------------------------------- kant-en-klare indelingen
// A tot en met H = een plek van die kleur, v = voertuig, h = herinnering, x = verrassing, b = betalen, k = krijgen. De hoeken komen er vanzelf tussen.
const TEKEN = { v: { type: 'special' }, h: { type: 'kaart', stapel: 'herinnering' }, x: { type: 'kaart', stapel: 'verrassing' }, b: { type: 'belasting' }, k: { type: 'bonus' } };
const INDELING = [
  ['gewoon', 'Gewoon', 'Van alles wat. Zo is het spel bedacht.', {}],
  ['kleuren', 'Veel kleuren', 'Kleine kleuren: je hebt snel een hele kleur.', { 24: 'AAhBB CCvxD DEEbF FhGvG', 32: 'AAhBBvC CxDDbEE FFvFhGG GxHvHkH' }],
  ['groot', 'Grote kleuren', 'Vier plekken per kleur: veel ruilen.', { 24: 'AAhAA BBxBB CCvCC DDbDD', 32: 'AAhAAvB BxBBbCC CCvDDhD DxEvEEE', 40: 'AAhAAvBBx BBvCCbCCh DDxDDvEEk EEhFFvFFx' }],
  ['kaarten', 'Veel kaarten', 'Vaak een herinnering of een verrassing.', { 24: 'AhAxA BxBhB CvCxC DhDvD', 32: 'AhAxAvB BxBhCbC CvDhDxD EvExEvh', 40: 'AhAxAvBhB BxChCbCvD DxDhExEvE FhFxFvGkG' }],
  ['mix', 'Door elkaar', 'Kleuren liggen verspreid over het bord.', { 24: 'AhBvC DxAbB CvDhA BxCvD', 32: 'AhBCvDE FxABvCD EhFAbBC DxEvFhv', 40: 'AhBCvDExF GvHAhBCbD ExFGvHAhB CkDExFGvH' }],
  ['geld', 'Geluk en pech', 'Meer vakken waar je geld krijgt of betaalt.', { 24: 'AhAkA BbBxB CvCkC DxDvD', 32: 'AhAAbBB BCxCkCv DhDDbEE EkFvFxF', 40: 'AhAbABvBB CxCkCDbDD EhEvEFkFF GxGbGHvHH' }]
];
function soortenVan(id, n) {
  const t = INDELING.find(x => x[0] === id)[3][n]; if (!t) return id === 'gewoon' ? Maker.voorstel(n).vakken.map(kaal) : null;
  const l = t.replace(/\s/g, '').split('').map(c => TEKEN[c] || { type: 'straat', groep: c }), hoek = Object.fromEntries(BORD.hoeken(n).map(x => [x.i, x.type]));
  return Array.from({ length: n }, (_, i) => hoek[i] ? { type: hoek[i] } : Object.assign({}, l.shift()));
}
const zelfdeSoorten = (a, b) => a.length === b.length && a.every((v, i) => sleutel(v) === sleutel(b[i]));
const indelingNu = e => (INDELING.find(x => { const s = soortenVan(x[0], e.vakken.length); return s && zelfdeSoorten(s, e.vakken); }) || [''])[0];
const telling = l => ({ plek: l.filter(v => v.type === 'straat').length, kleur: new Set(l.filter(v => v.groep).map(v => v.groep)).size, special: l.filter(v => v.type === 'special').length, kaart: l.filter(v => v.type === 'kaart').length, geld: l.filter(B.geldvak).length });

// ---------------------------------------------------------------- veranderen (werkt op een spel e en het makerswerk w; ook voor de voorvertoning)
const factor = e => { const p = B.PEIL.find(x => x[0] === B.peilNu(e)); return p ? p[3] : 1; };
const maalF = (v, f) => { const uit = {}; if (v.prijs != null) uit.prijs = f === 1 ? v.prijs : B.rond10(v.prijs * f); if (v.huur != null) uit.huur = f === 1 ? v.huur : Math.max(1, Math.round(v.huur * f)); if (v.bedrag != null) uit.bedrag = v.bedrag; return uit; };
const BEDRAG = ['prijs', 'huur', 'bedrag'];
// bedragen die iemand zelf heeft gekozen: die gaan mee, de andere volgen de plek op het bord
const eigenBedragen = (v, std, f) => { const s = maalF(std, f), uit = {}; BEDRAG.forEach(k => { if (v[k] != null && s[k] != null && v[k] !== s[k]) uit[k] = v[k]; }); return uit; };
function zorgVoorKleuren(e, f = 1) { e.vakken.forEach(v => { if (v.groep && !e.groepen[v.groep]) { const u = Maker.basisGroep(v.groep).upgrade; e.groepen[v.groep] = { kleur: Maker.paletKleur(e, v.groep), upgrade: f === 1 ? u : B.rond10(u * f), naam: '' }; } }); }
const net = t => String(t == null ? '' : t).replace(/\s+/g, ' ').trim(), sl = t => net(t).toLowerCase();
const isStdKaart = (e, s, t) => Maker.MATEN.some(n => Maker.standaard(e.feest.gelegenheid, n).kaarten[s].some(k => sl(k.tekst) === sl(t)));
// Kaarten die naar een vak sturen, gaan mee als dat vak verschuift (pos: oud nummer -> nieuw nummer). Is het vak weg, dan zoeken we iets
// dat erop lijkt. Een tekst van het spel zelf passen we aan; aan een eigen verhaal komen we niet, daar vraagt de Maker het na.
function kaartenMee(e, w, was, pos) {
  const uit = []; w.naarWeg = w.naarWeg || {};
  const max = e.vakken.length - 1;
  STAPELS.forEach(s => e.kaarten[s].forEach(k => {
    if (k.stappen != null) { k.stappen = Math.max(-max, Math.min(max, k.stappen)); return; } if (k.naar == null) return;
    const oud = was[k.naar] || was[0], j = pos[k.naar], brief = w.naarWeg[sl(k.tekst)];
    // staat de plek van vroeger er weer? Dan krijgt de kaart zijn eigen tekst en doel terug
    const terug = brief ? e.vakken.findIndex(v => v.naam === brief.naam && v.type !== 'kaart') : -1;
    if (terug >= 0) { delete w.naarWeg[sl(k.tekst)]; k.tekst = brief.tekst; k.naar = terug; return; }
    if (j != null && e.vakken[j].type !== 'kaart') { k.naar = j; return; }
    const nu = Maker.lijktOp(oud, e.vakken), nw = e.vakken[nu], voor = brief || { naam: oud.naam, tekst: k.tekst, stil: false }, slot = `Ga direct naar ${Maker.inZin(oud.naam)}.`; delete w.naarWeg[sl(k.tekst)];
    k.naar = nu;
    if (nw.naam === oud.naam) return;
    if ((brief && brief.stil) || isStdKaart(e, s, k.tekst)) { voor.stil = true; k.tekst = nw.type === oud.type ? voor.tekst.replace(Maker.vakReg(voor.naam), Maker.inZin(nw.naam)) : `Tijd voor een uitstapje: ga direct naar ${Maker.inZin(nw.naam)}.`; }
    else if (k.tekst.endsWith(slot)) k.tekst = (k.tekst.slice(0, -slot.length) + `Ga direct naar ${Maker.inZin(nw.naam)}.`).slice(0, Maker.MAX.kaart);
    w.naarWeg[sl(k.tekst)] = voor; uit.push({ tekst: k.tekst, was: voor.naam, nu: nw.naam, stil: voor.stil });
  }));
  return uit;
}
// de standaardkaarten van een stapel, met doelen die kloppen op het bord zoals het nu is
Maker.standaardKaarten = (e, w, s) => {
  const b = api.basis, x = { feest: e.feest, vakken: e.vakken, kaarten: { herinnering: [], verrassing: [], [s]: kloon(b.kaarten[s]) } };
  kaartenMee(x, w, b.vakken, b.vakken.map(v => { const j = e.vakken.findIndex(y => y.type !== 'kaart' && (y.naam === v.naam || (y.type === v.type && !['straat', 'special', 'belasting', 'bonus'].includes(v.type)))); return j < 0 ? null : j; }));
  return x.kaarten[s];
};
const bewaarNaam = (w, v) => { if (v.type !== 'kaart' && !/^(start|afwas|pot|naarafwas)$/.test(v.type) && !(w.reserve || []).some(x => x.naam === v.naam)) w.reserve = [kloon(v), ...(w.reserve || [])].slice(0, 40); };

// het hele bord opnieuw leggen: andere grootte of een kant-en-klare indeling. Wat iemand zelf heeft ingevuld, gaat mee.
function verbouw(e, w, soorten) {
  const was = kloon(e.vakken), n0 = was.length, n = soorten.length, f = factor(e), std0 = Maker.stdBord(e), gel = e.feest.gelegenheid;
  const pos = Array(n0).fill(null), vak = soorten.map(s => Object.assign({}, s, { naam: '' })), vrij = new Set(vak.keys()), eigenB = {};
  const bron = was.map((v, i) => ({ v, i, eigen: !Maker.isStdNaam(v.naam, e) && !!net(v.naam), bedrag: eigenBedragen(v, std0[i], f) }));
  const zet = (x, j) => { const { naam, ico, kort } = x.v; Object.assign(vak[j], { naam, ico }, kort ? { kort } : {}); eigenB[j] = x.bedrag || {}; vrij.delete(j); if (x.i >= 0) pos[x.i] = j; };
  const plaats = (l, past) => l.filter(x => { const j = [...vrij].find(i => past(vak[i], x.v)); if (j == null) return true; zet(x, j); return false; });
  const namen = new Set(bron.map(x => x.v.naam)), wacht = (w.reserve || []).filter(v => !namen.has(v.naam)).map(v => ({ v, i: -1 }));
  let over = plaats(bron.filter(x => x.eigen), (a, b) => sleutel(a) === sleutel(b));      // eerst in de eigen kleur
  over = plaats(over, (a, b) => a.type === b.type && a.type !== 'kaart');                  // dan in een andere kleur
  over = plaats([...over, ...wacht], (a, b) => sleutel(a) === sleutel(b)).filter(x => x.v.type !== 'kaart'); over = plaats(over, (a, b) => a.type === b.type);
  const std = Maker.stdBord({ vakken: vak, feest: e.feest });
  vak.forEach((v, j) => {
    const s = std[j]; if (!v.naam) { v.naam = s.naam; v.ico = s.ico; if (s.kort) v.kort = s.kort; }
    Object.assign(v, maalF(s, f), eigenB[j] || {}); });
  // plekken met een standaardnaam: staat die naam er nog, dan gaan een eigen plaatje, korte naam of bedrag mee
  bron.filter(x => !x.eigen && x.v.type !== 'kaart').forEach(x => { const s = std0[x.i], j = vak.findIndex(v => v.type === x.v.type && (v.naam === x.v.naam || hoekOp(n0, x.i))); if (j < 0) return; pos[x.i] = j;
    if (vak[j].naam !== x.v.naam) return; if (x.v.ico !== s.ico) vak[j].ico = x.v.ico; if ((x.v.kort || '') !== (s.kort || '')) { if (x.v.kort) vak[j].kort = x.v.kort; else delete vak[j].kort; } Object.assign(vak[j], x.bedrag); });
  e.vakken = vak; zorgVoorKleuren(e, f); w.reserve = over.map(x => kloon(x.v)).slice(0, 40);
  const kaarten = kaartenMee(e, w, was, pos), bedragen = [];
  if (n !== n0) { const a = Maker.standaard(gel, n0), b = Maker.standaard(gel, n); ['startGeld', 'salaris', 'maxRondes'].forEach(k => { if (e[k] === a[k] && b[k] !== a[k]) { bedragen.push([k, a[k], b[k]]); e[k] = b[k]; } }); }
  return { over: over.map(x => x.v.naam), nieuwOver: over.filter(x => x.i >= 0).map(x => x.v.naam), terug: wacht.filter(x => !over.includes(x)).map(x => x.v.naam), kaarten, bedragen };
}
// van een vak een andere soort of kleur maken
function zetSoort(e, w, i, s) {
  const was = kloon(e.vakken), oud = was[i], f = factor(e), std0 = Maker.stdBord(e)[i], bedrag = eigenBedragen(oud, std0, f), eigen = B.eigen(e, i) && !!net(oud.naam);
  const mee = s.type !== 'kaart' && (eigen || (oud.type === 'straat' && s.type === 'straat')), n = Object.assign(kaal(s), { naam: mee ? oud.naam : '' });
  if (eigen && !mee) bewaarNaam(w, oud);
  e.vakken[i] = n; const std = Maker.stdBord(e)[i];
  if (mee) { n.ico = oud.ico; if (oud.kort) n.kort = oud.kort; } else { n.naam = std.naam; n.ico = std.ico; if (std.kort) n.kort = std.kort; }
  Object.assign(n, maalF(std, f)); BEDRAG.forEach(k => { if (n[k] != null && bedrag[k] != null) n[k] = bedrag[k]; });
  // komt er een plek vrij, dan krijgt een naam die nog lag te wachten hem meteen
  if (!mee && s.type !== 'kaart') { const r = (w.reserve || []).find(v => v.type === s.type && !e.vakken.some(x => x.naam === v.naam)); if (r) { n.naam = r.naam; n.ico = r.ico; if (r.kort) n.kort = r.kort; else delete n.kort; w.reserve = w.reserve.filter(v => v !== r); } }
  zorgVoorKleuren(e, f);
  return kaartenMee(e, w, was, was.map((v, j) => j === i && !mee ? null : j));
}
function wissel(e, w, a, b) { const was = kloon(e.vakken); [e.vakken[a], e.vakken[b]] = [e.vakken[b], e.vakken[a]]; return kaartenMee(e, w, was, was.map((v, j) => j === a ? b : j === b ? a : j)); }

// Maakt van een bord dat niet klopt met zo weinig mogelijk wijzigingen een bord dat wel klopt. Geeft de nieuwe soorten terug.
function herstel(soorten, groepen) {
  const s = soorten.map(kaal), n = s.length, G = BORD.grenzen(n), alle = Object.assign(Object.fromEntries(LETTERS.map(g => [g, { kleur: '#888888', upgrade: 50 }])), groepen);
  const los = [...s.keys()].filter(i => !hoekOp(n, i)), van = f => los.filter(i => f(s[i])), per = () => { const m = {}; van(v => v.type === 'straat').forEach(i => { (m[s[i].groep] = m[s[i].groep] || []).push(i); }); return m; };
  const kleinste = (m, min, max) => Object.keys(m).filter(g => m[g].length >= min && m[g].length <= max).sort((a, b) => m[a].length - m[b].length || a.localeCompare(b))[0], nieuw = m => LETTERS.find(g => !m[g]);
  const plek = i => { const m = per(); s[i] = { type: 'straat', groep: kleinste(m, 1, 1) || kleinste(m, 2, 2) || nieuw(m) || kleinste(m, 3, 3) || LETTERS[0] }; }, laatste = l => l[l.length - 1];
  for (let r = 0; r < 90; r++) {
    if (!BORD.controleer(s.map(v => Object.assign({ naam: 'x' }, v)), alle).length) return s;
    const m = per(), kaart = st => van(v => v.type === 'kaart' && v.stapel === st), mist = STAPELS.find(st => !kaart(st).length), kaarten = van(v => v.type === 'kaart'), auto = van(v => v.type === 'special'), geld = van(B.geldvak), straten = van(v => v.type === 'straat');
    const meest = STAPELS.slice().sort((a, b) => kaart(b).length - kaart(a).length)[0], groepenL = Object.keys(m), groot = groepenL.slice().sort((a, b) => m[b].length - m[a].length)[0], een = groepenL.filter(g => m[g].length === 1);
    if (mist) { const i = kaart(meest).length > 1 ? laatste(kaart(meest)) : laatste(geld) ?? laatste(auto) ?? laatste(m[groot] || los); s[i] = { type: 'kaart', stapel: mist }; }
    else if (kaarten.length > G.kaartvakken.max) plek(laatste(kaart(meest)));
    else if (auto.length > G.voertuigen.max) plek(laatste(auto));
    else if (geld.length > G.geldvakken.max) plek(laatste(geld));
    else if (straten.length < G.straten.min) plek(geld.length > 1 ? laatste(geld) : auto.length > 2 ? laatste(auto) : kaart(meest).length > 1 ? laatste(kaart(meest)) : laatste(geld) ?? laatste(auto) ?? los[0]);
    else if (m[groot] && m[groot].length > G.perGroep.max) s[laatste(m[groot])].groep = kleinste(m, 1, 3) || nieuw(m) || groot;
    else if (een.length > 1) s[m[een[1]][0]].groep = een[0];
    else if (een.length && groepenL.length > G.groepen.min && kleinste(m, 2, 3)) s[m[een[0]][0]].groep = kleinste(m, 2, 3);
    else if (een.length) s[laatste(m[groot])].groep = een[0];
    else if (groepenL.length < G.groepen.min) { const g = nieuw(m); m[groot].slice(-2).forEach(i => { s[i].groep = g; }); }
    else return null;
  }
  return null;
}
function losOp(e, w) {
  const nw = herstel(e.vakken, e.groepen); if (!nw) return verbouw(e, w, soortenVan('gewoon', e.vakken.length));
  nw.forEach((s, i) => { if (sleutel(s) !== sleutel(e.vakken[i])) zetSoort(e, w, i, s); }); return null;
}

// ---------------------------------------------------------------- het scherm
let sel = null, ruil = null;      // het gekozen vak, en het vak dat we aan het wisselen zijn
const SOORTEN = [['straat', 'Plek', '🏠'], ['special', 'Voertuig', '🚌'], ['herinnering', 'Herinnering', '📸'], ['verrassing', 'Verrassing', '🎁'], ['belasting', 'Betalen', '💝'], ['bonus', 'Krijgen', '💰']];
const UITLEG = { straat: 'Te koop. Een ander betaalt er huur.', special: 'Te koop. Hoe meer voertuigen je hebt, hoe hoger de huur.', herinnering: 'Je pakt een kaart met een herinnering.', verrassing: 'Je pakt een kaart met een verrassing.', belasting: 'Je betaalt een bedrag. Het gaat in de cadeaupot.', bonus: 'Je krijgt een bedrag van de bank.' };
const knopSoort = v => v.type === 'kaart' ? v.stapel : v.type;
const mini = (l, e) => h('span.n-mini', { style: { '--z': l.length / 4 + 1 }, 'aria-hidden': 'true' }, h('u'), l.map((v, i) => { const [r, k] = B.plek(i, l.length); return h('i', { style: { gridArea: `${r}/${k}`, '--g': v.groep ? kleurVanGroep(e, v.groep) : v.type === 'kaart' ? '#ffffff' : hoekOp(l.length, i) ? '#ffe08a' : B.TINT[v.type] } }); }));
const GELDNAAM = { startGeld: 'het startgeld', salaris: 'het bedrag bij Start', maxRondes: 'het aantal rondes' };
const kaartZin = l => { const x = l.filter(k => !k.stil); return !l.length ? '' : x.length ? ` ${x.length === 1 ? 'Kijk één kaart na: die ging' : `Kijk ${x.length} kaarten na: die gingen`} naar een plek die weg is.` : ` ${l.length === 1 ? 'De kaart die daarheen ging, gaat' : 'De kaarten die daarheen gingen, gaan'} nu naar ${som([...new Set(l.map(k => k.nu))])}.`; };
function voerUit(naam, fn, zin) { const r = api.doe(naam, fn); const t = typeof zin === 'function' ? zin(r) : zin; if (t) api.melding(t, { knop: 'Ongedaan maken', doe: api.ongedaan }); return r; }

// eerst op een kopie proberen, zodat we vooraf kunnen vertellen wat er gebeurt
async function legNeer(soorten, naam, titel) {
  const e2 = kloon(api.editie), w2 = kloon(api.werk), r = verbouw(e2, w2, soorten), na = r.kaarten.filter(k => !k.stil), n = soorten.length, zelf = !indelingNu(api.editie);
  const doe = () => { sel = ruil = null; voerUit(naam, (e, w) => verbouw(e, w, soorten), x => `${titel}${x.terug.length ? ` ${som(x.terug.slice(0, 3))}${x.terug.length > 3 ? ' en nog wat namen' : ''} ${x.terug.length === 1 ? 'staat' : 'staan'} er weer op.` : ''}${kaartZin(x.kaarten)}`); };
  if (!r.nieuwOver.length && !na.length && !zelf) return doe();
  const inhoud = h('div.stapel', zelf ? uitleg('Je hebt zelf een indeling gemaakt. Die maakt plaats voor een nieuwe. Je namen en prijzen gaan mee.') : null, r.nieuwOver.length ? [uitleg(`Er is geen plek meer voor ${r.nieuwOver.length === 1 ? 'deze naam' : `deze ${r.nieuwOver.length} namen`} van jou:`), h('ul.n-gevolg', r.nieuwOver.slice(0, 10).map(x => h('li', h('b', x))), r.nieuwOver.length > 10 ? h('li', `en nog ${r.nieuwOver.length - 10}`) : null), uitleg('We bewaren ze voor je. Komt er weer plek, dan zetten we ze terug.')] : null,
    na.length ? [uitleg(na.length === 1 ? 'Eén kaart ging naar een plek die straks weg is:' : `${na.length} kaarten gingen naar een plek die straks weg is:`), h('ul.n-gevolg', na.slice(0, 6).map(k => h('li', h('b', k.was), ` wordt ${k.nu}.`))), uitleg('Je kunt daarna bij Kaarten zelf een andere plek kiezen.')] : null,
    r.bedragen.length ? uitleg(`Ook ${som(r.bedragen.map(([k]) => GELDNAAM[k]))} ${r.bedragen.length === 1 ? 'past' : 'passen'} zich aan de grootte aan.`) : null);
  const v = Maker.venster({ titel: n === api.editie.vakken.length ? 'Andere indeling?' : `Bord van ${n} vakken?`, inhoud, knoppen: [knop('Nee, laat zo', () => v.sluit()), knop('Ja, doe maar', () => { v.sluit(); doe(); }, 'hoofd')] });
}
const MAAT = { 24: ['Klein', 'Sneller rond, voor een kort potje. Op een telefoon het best te lezen'], 32: ['Gewoon', 'Zo is het spel bedacht'], 40: ['Groot', 'Meer plekken, voor een lange avond. Op een telefoon zijn de namen op het bord klein'] };
function kiesMaat(n) { const e = api.editie; if (n === e.vakken.length) return; const id = indelingNu(e), s = (id && soortenVan(id, n)) || soortenVan('gewoon', n); legNeer(s, `Bord van ${n} vakken`, `Je bord heeft nu ${n} vakken.`); }

function doeSoort(i, s) {
  const v = api.editie.vakken[i], was = v.naam; if (sleutel(s) === sleutel(v)) return;
  voerUit('Soort vak gewijzigd', (e, w) => zetSoort(e, w, i, s), l => { const nu = api.editie.vakken[i], t = SOORTEN.find(x => x[0] === knopSoort(nu)); return (nu.naam === was ? (s.type === v.type ? `${was} heeft een andere kleur.` : `${was} is nu: ${t[1].toLowerCase()}.`) : `${was} is nu ${nu.naam}.`) + kaartZin(l || []); });
}
function soortKeuze(i) {
  const e = api.editie, v = e.vakken[i], nu = knopSoort(v), in_ = Object.fromEntries(LETTERS.map(g => [g, B.inKleur(e, g).length])), gebruikt = LETTERS.filter(g => in_[g]), nieuw = LETTERS.find(g => !in_[g]);
  // een nieuw soort: een plek krijgt de kleur die nog wel een plek kan gebruiken
  const kleur = () => gebruikt.slice().sort((a, b) => (in_[a] === 1 ? -9 : in_[a]) - (in_[b] === 1 ? -9 : in_[b]))[0], maak = id => id === 'straat' ? { type: 'straat', groep: in_[kleur()] < 4 ? kleur() : nieuw || LETTERS[0] } : STAPELS.includes(id) ? { type: 'kaart', stapel: id } : { type: id };
  return [h('h3', 'Wat voor vak is dit?'),
    h('div.n-soorten', { role: 'group', 'aria-label': 'Soort vak' }, SOORTEN.map(([id, t, ico]) => h('button.n-soort', { type: 'button', 'aria-pressed': String(id === nu), 'data-pad': 'soort:' + id, onclick: () => { if (id !== nu) doeSoort(i, maak(id)); } }, pl(ico), t))),
    uitleg(UITLEG[nu]),
    v.type === 'straat' ? [h('h3', 'Welke kleur?'), h('div.n-kleuren', { role: 'group', 'aria-label': 'Kleur van deze plek' }, [...gebruikt, ...(nieuw ? [nieuw] : [])].map(g => h('button.n-kleur', { type: 'button', style: { '--g': kleurVanGroep(e, g) }, 'aria-pressed': String(g === v.groep), 'data-pad': 'kleur:' + g, 'aria-label': in_[g] ? `${B.groepNaam(e, g)}, ${mv(in_[g], 'plek', 'plekken')}` : 'Een nieuwe kleur', onclick: () => doeSoort(i, { type: 'straat', groep: g }) }, in_[g] ? String(in_[g]) : 'Nieuw'))),
      uitleg('Het getal is hoeveel plekken die kleur nu heeft. Twee, drie of vier is goed.')] : null];
}
function paneel() {
  const e = api.editie, n = e.vakken.length;
  if (sel == null || sel >= n) return blok('Kies een vak', null, uitleg('Tik op een vak van het bord. Dan kun je er iets anders van maken, of het wisselen met een ander vak.'));
  const v = e.vakken[sel], i = sel, hoek = hoekOp(n, i);
  return h('section.blok.n-paneel', h('div.b-top', B.tegelGroot(e, i), h('div', h('b', `Vak ${i + 1}`), h('div', Maker.breek(v.naam, 14)), uitleg(hoek ? 'Een hoek van het bord. Die ligt vast; de naam en het plaatje kun je wel veranderen.' : v.groep ? B.groepNaam(e, v.groep) : B.SOORT[v.type]))),
    hoek ? null : soortKeuze(i),
    h('div.n-knoppen', hoek ? null : knop('Wissel met een ander vak', () => { ruil = i; api.teken(); naarBord(); }, 'sec', { 'data-pad': 'wissel' }), knop(B.koopbaar(v) ? 'Naam en prijs' : B.geldvak(v) ? 'Naam en bedrag' : 'Naam en plaatje', () => api.naar('bord/' + i), 'sec', { 'data-pad': 'naam' })));
}
const rustig = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
const naarBord = () => { const b = document.querySelector('#n-bord .n-balk') || document.querySelector('#n-bord .b-bord'); if (b) { const t = b.getBoundingClientRect().top; if (t < 60 || t > innerHeight * .4) scrollTo({ top: t + scrollY - 70, behavior: rustig() }); } };
// op een telefoon staat de keuze onder het bord: schuif zo ver dat je hem ziet, met het bord nog in beeld
const naarKeuze = () => { const b = document.querySelector('#n-bord .b-bord'), k = document.querySelector('#midden .n-paneel .n-soorten, #midden .n-paneel'); if (!b || !k) return; const d = Math.min(k.getBoundingClientRect().bottom - (innerHeight - 84), b.getBoundingClientRect().top - 62); if (d > 8) scrollTo({ top: scrollY + d, behavior: rustig() }); else naarBord(); };
function tik(i) {
  const e = api.editie, n = e.vakken.length;
  if (ruil != null) {
    if (i === ruil) { ruil = null; return api.teken(); }
    if (hoekOp(n, i)) return api.melding('Een hoek ligt vast. Kies een ander vak.');
    const a = ruil; ruil = null; return doeWissel(a, i);
  }
  sel = i; api.teken(); if (innerWidth < 1000) naarKeuze();
}
function doeWissel(a, b) { const v = api.editie.vakken, x = v[a].naam, y = v[b].naam; sel = b; ruil = null; voerUit('Vakken gewisseld', (e, w) => wissel(e, w, a, b), x === y ? 'De vakken zijn gewisseld.' : `${x} en ${y} zijn gewisseld.`); }
function klopt(e) {
  const mis = B.mankeert(e), t = telling(e.vakken);
  if (!mis.length) return let_(`Dit bord klopt: ${som([`${mv(t.plek, 'plek', 'plekken')} in ${mv(t.kleur, 'kleur', 'kleuren')}`, t.special && mv(t.special, 'voertuig', 'voertuigen'), mv(t.kaart, 'kaartvak', 'kaartvakken'), t.geld && mv(t.geld, 'geldvak', 'geldvakken')].filter(Boolean))}.`, 'goed');
  return h('div.stapel', let_(h('div', h('b', 'Zo kun je het bord nog niet spelen.'), h('ul.n-mis', mis.map(x => h('li', x.vak == null ? x.tekst : h('button', { type: 'button', 'data-pad': 'mis:' + x.vak, onclick: () => { sel = x.vak; ruil = null; api.teken(); naarBord(); } }, x.tekst))))), 'fout'),
    knop('Los het voor mij op', () => { sel = null; ruil = null; voerUit('Bord kloppend gemaakt', (e_, w) => { losOp(e_, w); }, 'Het bord klopt weer.'); }, 'hoofd', { 'data-pad': 'losop' }));
}
function reserve(e) {
  const l = (api.werk.reserve || []).filter(v => !e.vakken.some(x => x.naam === v.naam)); if (!l.length) return null;
  const zet = v => {
    const i = e.vakken.findIndex((x, j) => x.type === v.type && !B.eigen(e, j) && (!v.groep || x.groep === v.groep)), j = i >= 0 ? i : e.vakken.findIndex((x, k) => x.type === v.type && !B.eigen(e, k));
    if (j < 0) return api.melding(v.type === 'straat' ? 'Alle plekken hebben al een naam van jou. Maak van een ander vak een plek, of kies een groter bord.' : 'Daar is nu geen vak voor vrij.');
    const was = e.vakken[j].naam; voerUit(`${v.naam} op het bord gezet`, (x, w) => { Object.assign(x.vakken[j], { naam: v.naam, ico: v.ico }); if (v.kort) x.vakken[j].kort = v.kort; else delete x.vakken[j].kort; w.reserve = w.reserve.filter(y => y.naam !== v.naam); }, `${v.naam} staat nu op de plek van ${was}.`);
  };
  return blok('Nog niet op het bord', 'Deze namen van jou pasten er niet meer op. Tik op een naam om hem op een plek te zetten die nog standaard is.', h('div.n-chips', l.map((v, k) => h('button.b-idee', { type: 'button', 'data-pad': 'reserve:' + k, onclick: () => zet(v) }, pl(v.ico), v.naam))));
}
Maker.tekenIndeling = (el, tabs) => {
  const e = api.editie, n = e.vakken.length, nu = indelingNu(e), mis = B.mankeert(e); if (sel != null && sel >= n) sel = null; if (ruil != null && ruil >= n) ruil = null;
  el.append(tabs('indeling'),
    blok('Hoe groot is je bord?', 'Wat je al hebt ingevuld, gaat mee.', h('div.n-maten', { role: 'group', 'aria-label': 'Grootte van het bord' }, Maker.MATEN.map(m => h('button.n-tegel', { type: 'button', 'aria-pressed': String(m === n), 'data-pad': 'maat:' + m, onclick: () => kiesMaat(m) }, mini(m === n ? e.vakken : soortenVan('gewoon', m), e), h('span', h('b', MAAT[m][0]), h('small', `${m} vakken`))))),
      uitleg(MAAT[n][1] + '.')),
    blok('Hoe is het bord verdeeld?', 'Kies een indeling die klaarligt. Je kunt hem daarna nog aanpassen.', h('div.n-keus', { role: 'group', 'aria-label': 'Indeling' }, INDELING.map(([id, titel, uit]) => { const s = soortenVan(id, n); return s && h('button.n-tegel', { type: 'button', 'aria-pressed': String(id === nu), 'data-pad': 'indeling:' + id, onclick: () => { if (id !== nu) legNeer(s, `Indeling: ${titel}`, `Indeling "${titel}" ligt klaar.`); } }, mini(s, e), h('span', h('b', titel), h('small', uit))); })),
      nu ? null : uitleg('Je hebt nu een eigen indeling.')),
    h('section.n-bord#n-bord', h('h2', 'Of pas het bord zelf aan'), klopt(e),
      ruil != null ? h('div.n-balk', { role: 'status' }, h('span', `Tik op het vak waarmee je ${e.vakken[ruil].naam} wilt wisselen.`), knop('Stop', () => { ruil = null; api.teken(); }, 'sec', { 'data-pad': 'stop' })) : uitleg(matchMedia('(hover:hover) and (pointer:fine)').matches && innerWidth >= 700 ? 'Klik op een vak om het te veranderen, of sleep een vak op een ander vak om ze te wisselen.' : 'Tik op een vak om het te veranderen.'),
      Maker.tekenBord(e, { kies: tik, direct: true, gekozen: sel, ook: ruil != null ? [ruil] : [], fout: mis.map(x => x.vak).filter(x => x != null), sleep: doeWissel, onder: `${n} vakken` })),
    h('div.f-alleen-smal', paneel()), reserve(e) || '');
};
// op een breed scherm staat het gekozen vak naast het bord, met eronder wat er op het bord ligt
Maker.indelingVoorbeeld = el => {
  const e = api.editie, n = e.vakken.length, G = BORD.grenzen(n), t = telling(e.vakken), r = (a, b) => h('tr', h('td', a), h('td', b));
  el.append(h('div.stapel', paneel(), blok('Wat ligt er op je bord?', null, h('table.n-tel', B.kleuren(e).map(g => r([h('i.n-stip', { style: { '--g': kleurVanGroep(e, g) } }), B.groepNaam(e, g)], mv(B.inKleur(e, g).length, 'plek', 'plekken'))), r('Voertuigen', t.special), r('Kaartvakken', t.kaart), r('Betalen en krijgen', t.geld)),
    uitleg(`Dit kan op een bord van ${n} vakken: minstens ${G.straten.min} plekken, hoogstens ${G.voertuigen.max} voertuigen, ${G.kaartvakken.max} kaartvakken en ${G.geldvakken.max} vakken voor geld.`))));
};
// op de bladzijde van een vak: dezelfde keuze, ingeklapt
Maker.soortDeel = i => hoekOp(api.editie.vakken.length, i) ? null : Maker.uitklap('Er een ander soort vak van maken', h('div.n-paneel', soortKeuze(i), knop('Wisselen met een ander vak', () => { sel = i; ruil = i; api.naar('bord/indeling'); setTimeout(naarBord, 60); }, 'sec')));
Maker.indelingTest = { INDELING, soortenVan, verbouw, zetSoort, wissel, herstel, losOp, indelingNu, kies: i => { sel = i; } };
})();
