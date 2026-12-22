/* Onderdelen van de Maker: Het feest, Uiterlijk, en Voorbeeld en delen. Zie maker-kern.js voor de bouwstenen. */
(() => { 'use strict';
const { h, pl, lijn, blok, uitklap, rij, uitleg, let_, knop, veld, lijst, tabs, venster, GELEGENHEDEN } = Maker;
const api = Maker.api;

Maker.css('feest', `
.labeltje+div>.f-scherm{margin-top:.35rem}
.f-scherm{border-radius:var(--r-l);background:radial-gradient(circle,#ffffff17 0 4px,#0000 4.5px) 0 0/40px 40px,var(--f-tafel,var(--tafel));color:#fff;text-align:center;padding:1.6rem 1rem 1.3rem;display:grid;justify-items:center;gap:.5rem}
.f-scherm b{font-size:1.9rem;line-height:1.05;font-weight:900;text-wrap:balance;overflow-wrap:anywhere}
.f-scherm .f-onder{background:var(--letop);color:var(--inkt);font-weight:800;border-radius:99px;padding:.1em 1em}
.f-scherm .f-taart{display:flex;align-items:end;justify-content:center;margin-top:.3rem}
/* de welkomstkaart met foto en begroeting, zoals het spel hem toont */
.f-welkom{display:flex;align-items:center;gap:.7rem;background:var(--papier);color:var(--inkt);border-radius:18px;padding:.7rem .9rem;margin-top:.5rem;text-align:left;box-shadow:var(--schaduw-1);width:min(100%,420px)}
.f-welkom img{width:80px;height:80px;border-radius:50%;object-fit:cover;flex:none;border:3px solid var(--wit);box-shadow:0 0 0 3px var(--letop)}
.f-welkom p{margin:0;flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.98rem;font-weight:600;line-height:1.35}
.f-welkom.f-alleen{width:auto;padding:.7rem}.f-welkom.f-alleen img{width:112px;height:112px}
.f-tafel{border-radius:var(--r-l);padding:clamp(.45rem,1.6vw,.9rem);margin-top:.35rem;background:radial-gradient(circle,#ffffff17 0 4px,#0000 4.5px) 0 0/40px 40px,var(--f-tafel,var(--tafel));transition:background-color .2s}
.f-scherm .pl{width:46px;height:46px}.f-scherm .f-taart .pl:nth-child(2){width:86px;height:86px}
.f-bericht{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--goed-licht);border-radius:4px 18px 18px 18px;padding:.8rem 1rem;font-size:.95rem}
.f-stapel{display:grid;gap:1rem}
.optie:has(.f-stalen){flex-wrap:wrap}.optie:has(.f-stalen) .optie-t{flex:1 1 calc(100% - 3rem);order:1}.f-stalen{order:2;display:flex;gap:4px;margin-left:calc(22px + .7rem)}.f-stalen i{width:32px;height:28px;border-radius:7px}
.f-vlak{width:44px;height:34px;border-radius:8px;flex:none}
.opties.f-tafels{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (min-width:700px){.opties.f-tafels{grid-template-columns:repeat(4,minmax(0,1fr))}}
.f-snel{display:flex;flex-wrap:wrap;gap:.5rem}.f-snel button{min-width:48px;font-size:1.1rem}
.f-knoppen{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr))}
.f-qr{background:#fff;border-radius:var(--r-m);padding:0;width:min(100%,440px);margin:auto}.f-qr svg{display:block;width:100%;height:auto}
.f-echt{width:100%;height:min(74dvh,780px);border:0;border-radius:var(--r-m);background:var(--tafel);display:block}
.f-rondkijk{width:min(96vw,440px)!important}
.f-kaartjes{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}.f-kaartjes>div{width:100%;max-width:280px;margin:auto}
.f-bord{max-width:640px;margin:auto;width:100%}
.f-adres{font-size:.82rem!important;color:var(--inkt-zacht)}
`);

const datumTekst = d => { if (!d) return ''; const [j, m, g] = d.split('-').map(Number); try { return new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(j, m - 1, g)); } catch (e) { return d; } };
// de uitnodiging: wat iemand rondstuurt voor het feest
function uitnodiging(e) {
  const f = e.feest, d = datumTekst(f.datum);
  return [f.begroeting.trim() || `Er is feest${f.jubilaris.trim() ? ' voor ' + f.jubilaris.trim() : ''}!`,
    `${d ? 'Op ' + d : 'Op het feest'} spelen we ${e.titel || 'een feestspel'}: een bordspel vol herinneringen. Neem je telefoon mee, die heb je nodig om mee te doen.`].join('\n\n');
}
// kleur van de tafel (de achtergrond van het spel); dezelfde kleuren staan in het spel zelf
const TAFELS = { turkoois: ['Turkoois', '#0b767d'], nachtblauw: ['Nachtblauw', '#2b4a8f'], bosgroen: ['Bosgroen', '#2c6e49'], pruim: ['Pruim', '#7a3b78'] };
const tafelKleur = Maker.tafelKleur = e => '--f-tafel:' + (TAFELS[e.uiterlijk.tafel] || TAFELS.turkoois)[1];
const auto = e => ({ titel: e.titel === Maker.titelVoor(e.feest), onder: e.ondertitel === Maker.ondertitelVoor(e.feest) });

// ================================================================ Het feest
Maker.onderdeel({
  id: 'feest', titel: 'Het feest', ico: '🎂', groep: 'Jouw feest', kort: 'Voor wie het is, de titel, de datum en een foto',
  status(e) {
    const f = e.feest, n = [f.jubilaris.trim(), e.titel.trim() && ![Maker.BASIS.titel, Maker.api.basis.titel].includes(e.titel), f.datum, f.foto, f.begroeting.trim()], w = [.45, .25, .1, .1, .1];
    const deel = n.reduce((s, x, i) => s + (x ? w[i] : 0), 0), mist = ['naam', 'titel', 'datum', 'foto', 'begroeting'].filter((x, i) => !n[i]);
    return { deel, klaar: deel > .99, tekst: !mist.length ? 'Alles ingevuld' : f.jubilaris.trim() ? 'Kan nog: ' + mist.join(', ') : 'Vul in voor wie het is' };
  },
  punten(e) {
    const p = [];
    if (!e.titel.trim()) p.push({ ernst: 'fout', tekst: 'Je spel heeft nog geen titel.', doel: 'feest' });
    return p;
  },
  tips(e) {
    const t = [];
    if (!e.feest.jubilaris.trim()) t.push({ gewicht: 100, tekst: 'Vul in voor wie het feest is', doel: 'feest' });
    if (!e.feest.datum) t.push({ gewicht: 22, tekst: 'Zet de datum van het feest erin', doel: 'feest' });
    if (!e.feest.foto) t.push({ gewicht: 25, tekst: `Voeg een foto van ${Maker.naam()} toe`, doel: 'feest' });
    return t;
  },
  teken(el) {
    const e = api.editie, f = e.feest, g = GELEGENHEDEN[f.gelegenheid];
    // wie de titel niet zelf heeft veranderd, krijgt een titel die meeloopt met de naam en het aantal jaren
    const mee = (veldnaam, v) => { const a = auto(api.editie), nf = Object.assign({}, api.editie.feest, { [veldnaam]: v }), w = { ['feest.' + veldnaam]: v }; if (a.titel) w.titel = Maker.titelVoor(nf); if (a.onder) w.ondertitel = Maker.ondertitelVoor(nf); api.zetSamen(w); };
    const jaar = { waarde: f.jaren ? String(f.jaren).replace('.', ',') : '' };
    el.append(
      blok('Voor wie?', null,
        veld.tekst({ label: `Naam van ${g.wie}`, max: Maker.MAX.jubilaris, voorbeeld: 'Bijv. Ria, of Ria en Jan', waarde: f.jubilaris, zet: v => mee('jubilaris', v) }),
        rij(veld.keuze({ label: 'Gelegenheid', vorm: 'menu', waarde: f.gelegenheid, opties: Object.entries(GELEGENHEDEN).map(([waarde, x]) => ({ waarde, titel: x.naam })), zet: wisselGelegenheid }),
          g.jaren ? veld.tekst({ label: g.jaren, max: 5, voorbeeld: 'Bijv. ' + String(g.vb).replace('.', ','), waarde: jaar.waarde, zet: v => { const n = +v.replace(',', '.'); if (!v.trim()) mee('jaren', 0); else if (n > 0 && n <= 150) mee('jaren', n); }, controle: v => v.trim() && !(+v.replace(',', '.') > 0 && +v.replace(',', '.') <= 150) ? `Vul een getal in, bijvoorbeeld ${String(g.vb).replace('.', ',')}.` : '' }) : null)),
      blok('De titel', 'Die staat groot op het beginscherm en midden op het bord.',
        veld.tekst({ label: 'Titel van het spel', pad: 'titel', max: Maker.MAX.titel, teller: true, voorbeeld: 'Bijv. Het Grote Ria-spel', controle: v => v.trim() ? '' : 'Geef je spel een titel, anders blijft die plek leeg.' }),
        veld.tekst({ label: 'Regel eronder', pad: 'ondertitel', max: Maker.MAX.ondertitel, teller: true, voorbeeld: 'Bijv. ' + g.onder(g.vb) })),
      blok('Welkom', 'Je gasten zien je foto en begroeting terwijl ze wachten tot iedereen meedoet. Op jouw eigen toestel staan ze ook op het beginscherm.',
        veld.foto({ label: `Foto van ${Maker.naam()}`, pad: 'feest.foto', hulp: 'Een foto met het gezicht in het midden werkt het mooist: het spel maakt hem rond.', na: () => api.teken() }),
        veld.tekst({ label: 'Begroeting', pad: 'feest.begroeting', max: Maker.MAX.begroeting, teller: true, regels: 3, voorbeeld: `Bijv. Lieve allemaal, ${Maker.naam()} ${Maker.meer() ? 'worden' : 'wordt'} in het zonnetje gezet. Vier je mee?`, hulp: 'Komt ook bovenaan je uitnodiging te staan.' }),
        h('div.f-alleen-smal', h('div.labeltje', 'Zo komt het in beeld'), h('div#f-begin', beginscherm(e))),
        f.foto ? knop('Maak van de foto ook een kaart', () => { api.doe('Kaart met foto gemaakt', x => { x.kaarten.herinnering.unshift({ tekst: `Proost op ${Maker.naam()}! Iedereen trakteert je.`, ico: '🎂', anim: 'groei', foto: x.feest.foto, iedereen: 25 }); }); api.melding('De kaart ligt bij Herinnering.', { knop: 'Bekijk', doe: () => api.naar('kaarten') }); }) : null),
      blok('Wanneer?', 'De datum komt in het bericht waarmee je gasten uitnodigt. Dat bericht maak je bij Voorbeeld en delen.',
        veld.tekst({ label: 'Datum van het feest', pad: 'feest.datum', soort: 'date' })),
      blok('Geld en versiering', 'Speel met euro\'s, of verzin iets eigens.',
        veld.tekst({ label: 'Teken voor het geld', pad: 'munt', max: Maker.MAX.munt, voorbeeld: '€', hulp: 'Hoogstens 3 tekens. Het staat voor elk bedrag.', controle: v => v.trim() ? '' : 'Zonder teken staan er alleen kale getallen.' }),
        h('div.f-snel', { role: 'group', 'aria-label': 'Snel kiezen' }, ['€', 'ƒ', '★', '♥'].map(m => knop(m, () => api.doe('Geldteken gewijzigd', x => { x.munt = m; }), 'sec', { 'aria-label': { '€': 'Euro', 'ƒ': 'Gulden', '★': 'Ster', '♥': 'Hart' }[m], 'data-pad': 'munt:' + m }))),
        veld.tekst({ label: 'Waarmee versier je een plek?', pad: 'upgradeNaam', max: Maker.MAX.upgradeNaam, voorbeeld: 'slinger', hulp: 'Eén woord, enkelvoud. Meer versiering is meer huur.', controle: v => { const w = v.trim(); return !w ? 'Vul een woord in, bijvoorbeeld slinger.' : /s$/i.test(w) ? `Het spel zet er zelf een s achter: "2 ${w}s". Kies een woord waarbij dat klopt.` : ''; } }),
        h('p.uitleg#f-meervoud', meervoud(e))));
  },
  naWijziging(el, a, sub, pad) { const b = el.querySelector('#f-begin'); if (b) b.replaceChildren(beginscherm(a.editie)); if (pad === 'upgradeNaam' || pad === 'munt') { const p = el.querySelector('#f-meervoud'); if (p) p.textContent = meervoud(a.editie); } },
  voorbeeld(el, a) { const e = a.editie; el.append(h('div.f-stapel', h('h3', 'Het beginscherm'), beginscherm(e), h('h3', 'Je uitnodiging'), h('div.f-bericht', uitnodiging(e)))); }
});
const meervoud = e => { const w = (e.upgradeNaam || '').trim() || 'slinger'; return `In het spel: "Je hangt 1 ${w} op voor ${e.munt}50" en "met 2 ${w}s krijg je meer huur".`; };
// zo staat het in het spel: de welkomstkaart komt alleen als er een foto of een begroeting is
function welkom(e) {
  const t = e.feest.begroeting.trim(), f = e.feest.foto; if (!t && !f) return null;
  return h('div.f-welkom' + (t ? '' : '.f-alleen'), f ? h('img', { src: f, alt: 'Foto van ' + Maker.naam() }) : null, t ? h('p', t) : null);
}
function beginscherm(e) { return h('div.f-scherm', { style: tafelKleur(e) }, h('b', e.titel || 'Zonder titel'), e.ondertitel ? h('span.f-onder', e.ondertitel) : null, h('div.f-taart', pl('🎁'), pl('🎂'), pl('🎈')), welkom(e)); }
const opTafel = (e, o) => h('div.f-tafel', { style: tafelKleur(e) }, Maker.tekenBord(e, o || {}));
function wisselGelegenheid(nieuw) {
  const e = api.editie, oud = Maker.standaard(e.feest.gelegenheid), nw = Maker.standaard(nieuw), a = auto(e); let n = 0;
  api.doe('Gelegenheid gewijzigd', x => {
    x.feest.gelegenheid = nieuw; if (a.titel) x.titel = Maker.titelVoor(x.feest); if (a.onder) x.ondertitel = Maker.ondertitelVoor(x.feest);
    // alleen plekken die nog niet zelf zijn aangepast, krijgen de namen die bij de nieuwe gelegenheid horen
    x.vakken.forEach((v, i) => { const s = oud.vakken[i], t = nw.vakken[i]; if (v.naam === s.naam && v.ico === s.ico && (v.kort || '') === (s.kort || '') && (t.naam !== s.naam || t.ico !== s.ico)) { v.naam = t.naam; v.ico = t.ico; if (t.kort) v.kort = t.kort; else delete v.kort; n++; } });
    // zo ook de standaardkaarten en de standaardvragen
    Object.keys(x.kaarten).forEach(st => x.kaarten[st].forEach(k => { const i = oud.kaarten[st].findIndex(o => o.tekst === k.tekst); if (i >= 0) k.tekst = nw.kaarten[st][i].tekst; }));
    x.quiz.forEach(q => { const i = oud.quiz.findIndex(o => o.vraag === q.vraag); if (i >= 0) q.vraag = nw.quiz[i].vraag; });
  });
  if (n) api.melding(`${n} plekken op het bord hebben nu een naam die past bij ${GELEGENHEDEN[nieuw].naam.toLowerCase()}.`, { knop: 'Ongedaan maken', doe: api.ongedaan });
}

// ================================================================ Uiterlijk
// Elke set is nagerekend: de zes kleuren blijven uit elkaar te houden (ook voor wie kleurenblind is) en donkere tekst erop is goed leesbaar.
const PALETTEN = {
  tuinfeest: ['Tuinfeest', 'Fris en vrolijk. De standaard.', ['#a0dffc', '#66d493', '#fde255', '#fd9a4e', '#f76c90', '#a685e2']],
  zomer: ['Zomer', 'Warm, met zeegroen en koraal.', ['#8fe3e8', '#3fc1a5', '#fff07a', '#ffb03b', '#ff7a6b', '#c9a2f2']],
  snoep: ['Snoepwinkel', 'Zacht en zoet.', ['#c8e7ff', '#8fe0b0', '#fff3a8', '#ffb27a', '#ff86bd', '#b08cf5']],
  nazomer: ['Nazomer', 'Rustiger, met oudroze en oker.', ['#cdd8d8', '#67c878', '#eed466', '#ff9939', '#bf8784', '#b2a8f6']],
  strand: ['Strand', 'Zee, zand en avondlucht.', ['#d5f3ff', '#4fc8b4', '#fbe58a', '#f59a6c', '#6aa2f2', '#f0b4e4']]
};
Maker.onderdeel({
  id: 'uiterlijk', titel: 'Uiterlijk', ico: '🎨', groep: 'Jouw feest', kort: 'De kleuren van het bord en van de tafel eronder',
  status(e) { const p = PALETTEN[e.uiterlijk.palet]; return { deel: e.uiterlijk.palet !== 'tuinfeest' || e.uiterlijk.tafel !== 'turkoois' ? 1 : 0, tekst: `${(p || PALETTEN.tuinfeest)[0]}, tafel ${(TAFELS[e.uiterlijk.tafel] || TAFELS.turkoois)[0].toLowerCase()}` }; },
  teken(el, a) {
    el.append(blok('Kleur van de tafel', 'De achtergrond van het hele spel, ook onder het bord.', h('div', veld.keuze({ label: '', naam: 'Kleur van de tafel', klas: 'f-tafels', vorm: 'blokjes', waarde: a.editie.uiterlijk.tafel, opties: Object.entries(TAFELS).map(([waarde, [titel, c]]) => ({ waarde, titel, el: h('span.f-vlak', { style: { background: c } }) })), zet: id => a.doe('Tafelkleur gewijzigd', e => { e.uiterlijk.tafel = id; }) })),
        Maker.tekenBord ? h('div.f-alleen-smal', h('div.labeltje', 'Zo wordt het'), opTafel(a.editie)) : null),
      blok('Kleuren van het bord', 'Plekken met dezelfde kleur horen bij elkaar. Alle sets zijn goed leesbaar, ook voor wie kleuren slecht ziet.',
      veld.keuze({ label: '', vorm: 'lijst', waarde: a.editie.uiterlijk.palet, opties: Object.entries(PALETTEN).map(([waarde, [titel, uitleg_, k]]) => ({ waarde, titel, uitleg: uitleg_, el: h('span.f-stalen', k.map(c => h('i', { style: { background: c } }))) })),
        zet: id => a.doe('Kleuren gewijzigd', e => { e.uiterlijk.palet = id; Object.keys(e.groepen).forEach((g, i) => { e.groepen[g].kleur = PALETTEN[id][2][i]; }); }) })),
    uitleg('De plaatjes en namen van de plekken kies je bij Het bord. Een plaatje op een kaart kies je bij Kaarten.'));
  },
  voorbeeld(el, a) { if (Maker.tekenBord) el.append(h('div.f-stapel', opTafel(a.editie), beginscherm(a.editie))); else el.append(h('div.f-snel', a.editie.vakken.filter(v => v.type === 'straat').map(v => Maker.tegel(v)))); }
});
Maker.css('feest-breed', '@media (min-width:1000px){.f-alleen-smal{display:none}}');

// ================================================================ versies inpakken en uitpakken
const GROOT = 1500000;
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const van64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const stroom = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
const pak = async o => b64(await stroom(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate-raw')));
const uitpak = async t => JSON.parse(new TextDecoder().decode(await stroom(van64(t), new DecompressionStream('deflate-raw'))));
// voor de QR-code: alleen wat anders is dan het standaardspel. Een vingerafdruk van dat standaardspel gaat mee, zodat we
// merken als het andere toestel een andere versie van de site heeft (dan zou het verschil verkeerd uitpakken).
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function verschil(n, o) {
  if (gelijk(n, o)) return undefined;
  if (Array.isArray(n) !== Array.isArray(o) || !n || !o || typeof n !== 'object' || typeof o !== 'object' || (Array.isArray(n) && n.length !== o.length)) return { w: n };
  const k = {}, weg = []; Object.keys(n).forEach(x => { const d = x in o ? verschil(n[x], o[x]) : { w: n[x] }; if (d) k[x] = d; }); Object.keys(o).forEach(x => { if (!(x in n)) weg.push(x); });
  return weg.length ? { k, d: weg } : { k };
}
function voegToe(o, d) { if (!d) return o; if ('w' in d) return d.w; const r = Array.isArray(o) ? [...o] : Object.assign({}, o); Object.entries(d.k || {}).forEach(([x, y]) => { if (x !== '__proto__') r[x] = voegToe(o == null ? undefined : o[x], y); }); (d.d || []).forEach(x => delete r[x]); return r; }
const afdruk = o => { let a = 5381; for (const c of JSON.stringify(o)) a = (a * 33 ^ c.codePointAt(0)) >>> 0; return a.toString(36); };
const adres = () => location.href.split(/[?#]/)[0];
const linkVoor = async e => adres() + '#spel=' + await pak(e);
const qrVoor = async e => { const s = Maker.standaard(e.feest.gelegenheid); return adres() + '#kort=' + e.feest.gelegenheid + '.' + afdruk(s) + '.' + await pak(verschil(e, s) || { k: {} }); };
const zonderFotos = e => { const k = Maker.kloon(e); let n = 0; if (k.feest.foto.startsWith('data:')) { k.feest.foto = ''; n++; } Object.values(k.kaarten).forEach(l => l.forEach(x => { if (x.foto && x.foto.startsWith('data:')) { delete x.foto; n++; } })); return { e: k, n }; };
function leesTekst(ruw) {
  const t = String(ruw).trim().replace(/[“”„]/g, '"'), a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (!t) return { fout: ['Het vak is nog leeg. Plak er eerst je spel in.'] };
  if (a < 0) return { fout: ['Dit lijkt geen spel uit de maker. Kopieer de hele tekst of link opnieuw.'] };
  if (b < a) return { fout: ['De tekst is niet compleet: het einde ontbreekt. Stuur je spel liever als bestand.'] };
  let o; try { o = JSON.parse(t.slice(a, b + 1)); } catch (e) { return { fout: ['De tekst is beschadigd of niet compleet. Kopieer hem opnieuw, of stuur je spel als bestand.'] }; }
  return Maker.controleer(o && o.SPEL ? o.SPEL : o, true);
}
async function leesLink(t) {
  const m = /#(spel|kort)=([\w.-]+)/.exec(t); if (!m) return null;
  try {
    if (m[1] === 'spel') return Maker.controleer(await uitpak(m[2]), true);
    const [gel, druk, data] = m[2].split('.'); if (!GELEGENHEDEN[gel]) throw new Error('gelegenheid');
    const s = Maker.standaard(gel); if (afdruk(s) !== druk) return { fout: ['Op dit toestel staat een andere versie van de site. Ververs de pagina en scan opnieuw, of stuur je spel als link of bestand.'] };
    return Maker.controleer(voegToe(s, await uitpak(data)), true);
  } catch (e) { return { fout: ['De link is niet compleet of beschadigd. Kopieer hem opnieuw, of stuur je spel als bestand.'] }; }
}
async function neemOver(r) {
  if (!r || r.fout) { venster({ titel: 'Openen lukt niet', inhoud: let_(h('ul', ((r && r.fout) || ['Dit is geen spel uit de maker.']).map(f => h('li', f))), 'fout') }); return false; }
  const e = r.editie, heb = Maker.werk.gestart;
  if (heb && gelijk(e, Maker.controleer(Maker.kloon(Maker.speelversie()), false).editie)) { api.naar('overzicht'); api.melding('Dit spel staat al op dit toestel.'); return true; }
  const n = e.kaarten.herinnering.length + e.kaarten.verrassing.length;
  if (heb && !await api.vraag({ titel: `"${e.titel}" openen?`, tekst: `Dit spel heeft ${n} kaarten en ${e.quiz.length} quizvragen. Het komt in de plaats van "${api.editie.titel}" op dit toestel.`, ja: 'Openen', nee: 'Niet openen' })) return false;
  if (heb) bewaarVorige();
  Maker.openEditie(e); return true;
}
const bewaarVorige = () => { try { localStorage.setItem('jubEditieVorige', JSON.stringify(Maker.speelversie())); } catch (e) {} };
function openVelden(klaar) {
  const plak = h('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'Link of tekst van je spel', placeholder: 'Plak hier de link of de tekst' });
  const kies = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', style: 'display:none' });
  const doe = async r => { if (await neemOver(r) && klaar) klaar(); };
  kies.addEventListener('change', async () => { const f = kies.files[0]; kies.value = ''; if (!f) return; if (f.size > 8e6) return neemOver({ fout: ['Dit bestand is te groot om een spel uit de maker te zijn.'] }); doe(leesTekst(await f.text())); });
  return h('div.f-stapel', h('div', knop('Kies een bestand', () => kies.click(), 'sec', { style: 'width:100%' }), kies), h('div.veld', h('div.labeltje', 'Of plak een link of tekst'), plak), knop('Open dit spel', async () => doe(await leesLink(plak.value) || leesTekst(plak.value)), 'hoofd'));
}
Maker.openSpel = () => { const v = venster({ titel: 'Open je spel', inhoud: openVelden(() => v.sluit()) }); };
function vangLink() {
  if (!/^#(spel|kort)=/.test(location.hash)) return;
  const l = location.hash; history.replaceState(null, '', location.pathname + location.search);
  leesLink(l).then(neemOver);
}
addEventListener('hashchange', vangLink);

function download(t, naam, soort) { const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: soort })), download: naam }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
const bestandsnaam = () => (api.editie.titel.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'Mijn spel') + '.json';
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' kB' : (n / 1e6).toFixed(1).replace('.', ',') + ' MB';
function deelTekst(t) { if (navigator.share) navigator.share({ text: t }).catch(e => { if (e.name !== 'AbortError') api.kopieer(t); }); else api.kopieer(t, 'Gekopieerd. Plak het in een bericht.'); }

// ================================================================ Voorbeeld en delen
let kijk = 'bord';
const SUB = { uitnodigen: 'Gasten uitnodigen', toestel: 'Naar een ander toestel', openen: 'Een bewaard spel openen', opnieuw: 'Opnieuw beginnen' };
Maker.onderdeel({
  id: 'delen', titel: 'Voorbeeld en delen', ico: '🎉', groep: 'Klaar?', kort: 'Bekijk je spel, speel het en nodig gasten uit',
  subTitel: (e, s) => SUB[s] || 'Voorbeeld en delen',
  start: vangLink,
  status() { return { deel: 0, tekst: 'Bekijken, spelen, uitnodigen' }; },
  punten(e) { const n = JSON.stringify(e).length; return n > GROOT ? [{ ernst: 'let', tekst: `Je spel is erg groot (${mb(n)}) door de foto's. Gasten moeten daardoor lang wachten. Haal een paar foto's weg.`, doel: 'kaarten' }] : []; },
  teken(el, a, sub) {
    if (SUB[sub]) return ({ uitnodigen, toestel, openen, opnieuw })[sub](el, a);
    const s = Maker.stand(), beeld = h('div');
    const toonKijk = () => {
      const e = a.editie, deel = { bord: () => Maker.tekenBord ? h('div.f-bord', opTafel(e, { kies: i => a.naar('bord/' + i) })) : h('div.f-snel', e.vakken.map(v => Maker.tegel(v))),
        begin: () => beginscherm(e),
        kaarten: () => kaartjes(e),
        quiz: () => { const q = e.quiz.filter(x => x.vraag.trim()); return !q.length ? h('div.leeg', 'Er zijn nog geen quizvragen.') : Maker.tekenVraag ? Maker.tekenVraag(q[0]) : h('p', q[0].vraag); } };
      let d; try { d = deel[kijk](); } catch (x) { console.error(x); d = uitleg('Dit voorbeeld kan nu niet getoond worden.'); }
      beeld.replaceChildren(h('div.f-stapel', tabs([{ id: 'bord', titel: 'Bord' }, { id: 'kaarten', titel: 'Kaarten' }, { id: 'quiz', titel: 'Quiz' }, { id: 'begin', titel: 'Begin' }], kijk, id => { kijk = id; toonKijk(); const b = beeld.querySelector(`[data-pad="tab:${id}"]`); if (b) b.focus(); }), d));
    };
    toonKijk();
    el.append(
      h('section.blok', h('h2', 'Zo zien spelers het'), beeld, knop('Rondkijken in het echte spel', rondkijken)),
      h('section.blok', h('h2', s.speelbaar ? 'Klaar om te spelen' : 'Bijna klaar om te spelen'), s.punten.length ? Maker.puntenLijst(s.punten) : let_('Alles is nagekeken. We vonden geen fouten.', 'goed'),
        uitleg('Start het spel op dit toestel. Je gasten scannen dan een code op jouw scherm en krijgen jouw versie vanzelf. Zij hoeven niets te installeren.'),
        knop('Start het spel', () => { if (Maker.bewaar()) location.href = './'; }, 'hoofd')),
      lijst({ items: [{ ico: '🥳', titel: SUB.uitnodigen, onder: 'Een bericht voor WhatsApp of e-mail', doel: 'delen/uitnodigen' }, { ico: '🚀', titel: SUB.toestel, onder: 'Met een link, een code of een bestand', doel: 'delen/toestel' },
        { ico: '📦', titel: SUB.openen, onder: 'Van een ander toestel, of een bestand', doel: 'delen/openen' }, { ico: '🌟', titel: SUB.opnieuw, onder: 'Een nieuw spel, of je vorige terughalen', doel: 'delen/opnieuw' }] }));
  }
});
function kaartjes(e) {
  const b = Maker.standaard(e.feest.gelegenheid), keus = s => { const l = e.kaarten[s].filter(k => k.tekst.trim()), al = new Set(b.kaarten[s].map(k => k.tekst)); return l.find(k => k.foto) || l.find(k => !al.has(k.tekst)) || l[0]; };
  return h('div.f-kaartjes', ['herinnering', 'verrassing'].map(s => { const k = keus(s); return k && (Maker.tekenKaart ? h('div', Maker.tekenKaart(k, s, e)) : h('p', k.tekst)); }));
}
function rondkijken() {
  if (!Maker.bewaar()) return;
  const f = h('iframe.f-echt', { src: './?demo=spel', title: 'Je spel' });
  venster({ titel: 'Zo ziet het echte spel eruit', klas: 'f-rondkijk', inhoud: h('div.f-stapel', uitleg('Met verzonnen spelers. Dit telt nergens voor mee.'), f) });
}
function uitnodigen(el, a) {
  const e = a.editie, t = uitnodiging(e), mist = [!e.feest.datum && 'een datum', !e.feest.begroeting.trim() && 'een eigen begroeting'].filter(Boolean);
  const vak = h('textarea', { rows: 8, 'aria-label': 'Tekst van de uitnodiging', value: t });
  el.append(blok('Je bericht', 'Pas de tekst hier gerust nog aan.', vak, mist.length ? h('div', h('p.uitleg', `Nog mooier met ${mist.join(' en ')}.`), h('a.b-link', { href: '#feest' }, 'Vul dat in bij Het feest')) : null,
    h('div.f-knoppen', knop('Deel via WhatsApp', () => window.open('https://wa.me/?text=' + encodeURIComponent(vak.value), '_blank', 'noopener'), 'hoofd'), knop('Kopieer de tekst', () => a.kopieer(vak.value, 'Gekopieerd. Plak de tekst in een bericht.')))),
  uitleg('Er zit nog geen code of link in: die maakt het spel pas aan als jij het op het feest start. Je gasten scannen hem dan van jouw scherm.'));
}
function toestel(el, a) {
  const e = Maker.speelversie(), groot = JSON.stringify(e).length, z = zonderFotos(e), qr = h('div', uitleg('De code wordt gemaakt…')), linkVak = h('input.f-adres', { readonly: true, 'aria-label': 'Link naar je spel', value: 'De link wordt gemaakt…' });
  let link = '';
  const alles = Object.assign({}, e, { organisator: a.editie.organisator });      // jouw eigen bestand houdt je contactgegevens
  el.append(let_('Voor je gasten is dit niet nodig: zij krijgen jouw spel vanzelf als ze meedoen. Dit is voor jezelf, of voor wie met je meemaakt.'),
    blok('Bestand', 'Het zekerst. Alles zit erin, ook je foto\'s.', h('div.f-knoppen', knop(`Bewaar als bestand (${mb(groot)})`, () => { download(JSON.stringify(alles), bestandsnaam(), 'application/json'); a.melding('Het bestand staat bij je downloads.'); }), kanBestand() ? knop('Stuur het bestand', () => navigator.share({ files: [bestand(alles)], title: e.titel }).catch(() => {})) : null), uitleg('Open het op het andere toestel met Een bewaard spel openen.')),
    blok('Link', z.n ? `Zonder je ${z.n === 1 ? 'foto' : z.n + ' foto\'s'}, want die passen niet in een link.` : 'Openen, en je spel staat op dat toestel.', linkVak, h('div.f-knoppen', knop('Deel de link', () => link && deelTekst(link)), knop('Kopieer de link', () => link && a.kopieer(link, 'Link gekopieerd.')))),
    blok('Scannen', `Richt de camera van het andere toestel op deze code.${z.n ? ' Ook zonder foto\'s.' : ''}`, qr));
  if (!window.CompressionStream) { linkVak.value = ''; el.children[2].replaceChildren(h('h2', 'Link'), uitleg('Deze browser kan geen link maken. Gebruik een bestand.')); el.children[3].remove(); return; }
  linkVoor(z.e).then(l => { link = l; linkVak.value = l; if (l.length > 15000) linkVak.after(let_('Deze link is erg lang. Lukt het versturen niet, stuur dan het bestand.')); }).catch(() => { linkVak.value = 'Een link maken lukt niet. Gebruik een bestand.'; });
  qrVoor(z.e).then(async l => {
    if (l.length > 2000) return qr.replaceChildren(uitleg('Je spel is te uitgebreid voor een code die goed te scannen is. Gebruik de link of het bestand.'));
    await laadQr(); const q = qrcode(0, 'L'); q.addData(l); q.make(); const d = h('div.f-qr', { role: 'img', 'aria-label': 'Code met jouw spel' }); d.innerHTML = q.createSvgTag({ cellSize: 2, margin: 4, scalable: true }); qr.replaceChildren(d, l.length > 1000 ? uitleg('De blokjes zijn klein, want er zit veel in. Lukt scannen niet, stuur dan de link.') : '');
  }).catch(() => qr.replaceChildren(uitleg('De code maken lukt nu niet. Daar is internet voor nodig. De link en het bestand werken wel.')));
}
const bestand = e => new File([JSON.stringify(e)], bestandsnaam().replace(/json$/, 'txt'), { type: 'text/plain' });
const kanBestand = () => { try { return !!navigator.canShare && navigator.canShare({ files: [bestand({})] }); } catch (e) { return false; } };
const laadQr = () => window.qrcode ? Promise.resolve() : new Promise((ok, mis) => { const s = h('script', { src: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', onload: ok, onerror: mis }); document.head.append(s); });
function openen(el) { el.append(h('section.blok', uitleg('Heb je op een ander toestel al een spel gemaakt? Kies het bestand, of plak de link die je jezelf hebt gestuurd.'), openVelden())); }
function opnieuw(el, a) {
  let vorige = null; try { const r = Maker.controleer(JSON.parse(localStorage.getItem('jubEditieVorige') || 'null'), false); vorige = r.editie || null; } catch (e) {}
  el.append(blok('Nieuw spel', `Je begint weer bij de drie vragen. "${a.editie.titel}" blijft bewaard als je vorige spel.`, knop('Begin een nieuw spel', async () => { if (await a.vraag({ titel: 'Een nieuw spel beginnen?', tekst: `"${a.editie.titel}" wordt je vorige spel. Alleen het laatste vorige spel blijft bewaard.`, ja: 'Nieuw spel' })) Maker.opnieuwBeginnen(); })),
    vorige ? blok('Je vorige spel', `"${vorige.titel}" staat nog op dit toestel.`, knop('Haal dit spel terug', () => neemOver({ editie: vorige }))) : '',
    uitklap('Voor wie zelf de website van het spel beheert', uitleg('Download config.js en zet dat bestand in de map van het spel. Dan krijgt iedereen die de site opent jouw versie.'), knop('Download config.js', () => download('// Gemaakt met de maker van het spel\nwindow.SPEL = ' + JSON.stringify(Object.assign({}, Maker.BASIS, Maker.speelversie(), { organisator: { whatsapp: '', email: '' } }), null, 2) + ';\n', 'config.js', 'text/javascript'))));
}
})();
