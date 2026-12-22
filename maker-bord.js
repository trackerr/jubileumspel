// Maker - de onderdelen "Het bord" (namen, plaatjes, prijzen; de indeling zelf staat in maker-indeling.js) en "Spelregels en geld".
// Meldt zich aan bij maker-kern.js. Levert ook Maker.tekenBord(editie, { kies, gekozen, merk, onder, direct, sleep, fout }) en Maker.bord.
(() => { 'use strict';
const { h, blok, veld, uitklap, uitleg, let_, knop, pl } = Maker;
const api = Maker.api, basis = () => api.basis;
const kopie = o => JSON.parse(JSON.stringify(o));
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const geld = n => Maker.geld(n);
const kort = v => String(v.kort || String(v.naam).replace(/^(De|Het|Een) /, ''));      // zelfde regel als in het spel
const breek = Maker.breek;
const hoofd = t => { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); };
const komma = n => String(n).replace('.', ',');
const LETTERS = Maker.LETTERS;
const SOORT = { start: 'Start', kaart: 'Kaartvak', special: 'Voertuig', afwas: 'Hoekvak', belasting: 'Betaalvak', bonus: 'Krijgvak', pot: 'Hoekvak', naarafwas: 'Hoekvak', straat: 'Plek' };
const TINT = { start: '#ffcf33', kaart: '#6ecdf5', special: '#0d6e74', afwas: '#6ecdf5', belasting: '#ff6f61', bonus: '#7fd08a', pot: '#a685e2', naarafwas: '#ff6f61' };
const kleurVan = (e, v) => v.groep && e.groepen[v.groep] ? e.groepen[v.groep].kleur : TINT[v.type] || '#d5e6e4';
const koopbaar = v => v.type === 'straat' || v.type === 'special';
const geldvak = v => v.type === 'belasting' || v.type === 'bonus';
// welke vakken liggen er op dit bord? Dat verschilt per spel: grootte, soorten en kleuren zijn te kiezen
const waar = (e, f) => e.vakken.map((v, i) => i).filter(i => f(e.vakken[i]));
const koop = e => waar(e, koopbaar), inKleur = (e, g) => waar(e, v => v.groep === g), voertuigen = e => waar(e, v => v.type === 'special');
const kleuren = e => LETTERS.filter(g => inKleur(e, g).length);      // alleen de kleuren die op het bord liggen
const eigen = (e, i) => !Maker.isStdNaam(e.vakken[i].naam, e);
const aantalEigen = e => koop(e).filter(i => eigen(e, i)).length;
const stdVak = (i, e = api.editie) => Maker.stdBord(e)[i];
const groepNaam = (e, g) => (e.groepen[g] && e.groepen[g].naam) || 'Kleur ' + (LETTERS.indexOf(g) + 1);
const rond10 = n => Math.max(10, Math.round(n / 10) * 10);
const pasHuur = prijs => Math.max(1, Math.round(prijs * 0.15));
const GR = Object.assign({ prijs: { min: 20, max: 2000, stap: 10 }, upgrade: { min: 10, max: 1000, stap: 10 }, huur: { min: 1, max: 1000, stap: 1 }, bedrag: { min: 10, max: 1000, stap: 10 } }, {
  startGeld: { min: 500, max: 5000, stap: 100 }, salaris: { min: 0, max: 1000, stap: 50 }, steun: { min: 0, max: 1000, stap: 50 }, doorstart: { min: 100, max: 2000, stap: 50 },
  potStart: { min: 0, max: 2000, stap: 50 }, afkoop: { min: 10, max: 500, stap: 10 }, maxRondes: { min: 3, max: 30, stap: 1 }, finaleHuur: { min: 1, max: 5, stap: 1 },
  duurderPer: { min: 4, max: 15, stap: 1 }, slingerVanaf: { min: 1, max: 3, stap: 1 }, factor: { min: 2, max: 20, stap: 0.5 }, voertuig: { min: 5, max: 1000, stap: 5 }, veilTijd: { min: 10, max: 60, stap: 5 }, uitkoopKeer: { min: 1, max: 5, stap: 0.5 } });

Maker.css('bord', `
.b-bord{container-type:inline-size;width:100%;max-width:680px;margin-inline:auto}
.b-rooster{--k:1;display:grid;grid-template-columns:repeat(var(--z,9),minmax(0,1fr));grid-template-rows:repeat(var(--z,9),minmax(0,1fr));aspect-ratio:1;gap:.5cqw;padding:.9cqw;background:#d08f50;border-radius:2.4cqw;box-shadow:inset 0 0 0 1px #96603a55,var(--schaduw-1)}
.b-v{all:unset;box-sizing:border-box;position:relative;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;overflow:hidden;background:var(--papier);color:var(--inkt);border-radius:1.1cqw;line-height:1.08}
button.b-v{cursor:pointer;touch-action:manipulation}
.b-v .b-s{position:absolute;inset:0 0 auto 0;height:calc(2.2cqw*var(--k));background:var(--g)}
.b-v.b-hoek{background:var(--letop-licht)}
.b-v .b-i{font-size:calc(5.4cqw*var(--k));line-height:1;margin-top:calc(1.8cqw*var(--k));display:block;pointer-events:none}
.b-v.b-hoek .b-i{margin-top:0;font-size:calc(6.6cqw*var(--k))}
.b-v .b-i img{width:1.15em;height:1.15em;object-fit:contain;display:block}
.b-v .b-n,.b-v .b-p{display:none}
.b-v .b-e{position:absolute;right:calc(.5cqw*var(--k));bottom:calc(.5cqw*var(--k));width:calc(2.5cqw*var(--k));height:calc(2.5cqw*var(--k));border-radius:50%;background:var(--goed-diep);box-shadow:0 0 0 calc(.4cqw*var(--k)) var(--papier)}
.b-v.b-aan{box-shadow:0 0 0 calc(.9cqw*var(--k)) var(--hoofd);z-index:2}
@media(hover:hover){button.b-v:hover{box-shadow:0 0 0 calc(.7cqw*var(--k)) var(--letop);z-index:3}}
button.b-v:focus-visible{outline:3px solid var(--inkt);outline-offset:1px;z-index:4}
.b-met .b-v .b-s{height:calc(1.7cqw*var(--k))}
/* breed genoeg voor namen (pasNamen zet dan .b-met): de naam en de prijs krijgen eerst hun plek, het plaatje neemt wat er over is */
.b-met .b-v .b-i{font-size:calc(2.75cqw*var(--k));margin-top:calc(2cqw*var(--k));flex:1 1 0;min-height:0;width:100%;max-height:calc(3.6cqw*var(--k));display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center}
.b-met .b-v.b-hoek .b-i{font-size:calc(4.4cqw*var(--k));margin-top:calc(.8cqw*var(--k));max-height:calc(5.4cqw*var(--k))}
.b-met .b-v .b-i img{width:auto;height:100%;min-height:0;max-width:100%}
.b-met .b-v .b-n{display:block;font-weight:700;flex:none;line-height:1.04;padding-bottom:.12em;font-size:calc(max(1.6cqw*var(--k),9.5px)*var(--fit,1));max-width:100%;padding-inline:1px;overflow-wrap:normal;margin-top:calc(.2cqw*var(--k))}
.b-met .b-v .b-n.b-breek{overflow-wrap:anywhere}
.b-met .b-v .b-p{display:block;flex:none;line-height:1.1;font-size:max(1.5cqw*var(--k),9.5px);padding-bottom:calc(.25cqw*var(--k))}
.b-met .b-v .b-e{bottom:auto;top:calc(.3cqw*var(--k));width:calc(1.9cqw*var(--k));height:calc(1.9cqw*var(--k))}
.b-midden{grid-area:2/2/-2/-2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.6cqw;background:#a9d68a;border-radius:1.6cqw;color:var(--inkt);text-align:center;padding:3cqw;min-width:0;overflow:hidden}
.b-midden>b{background:var(--hoofd);color:#fff;border-radius:1.6cqw;padding:.45em .8em;font-size:clamp(14px,5cqw,30px);line-height:1.15;overflow-wrap:anywhere;max-width:100%}
.b-midden>span{font-weight:700;font-size:clamp(12px,3.4cqw,19px);overflow-wrap:anywhere;max-width:100%}
.b-midden>small{font-size:clamp(12px,3cqw,15px)}
/* het vak waar je op tikt of naar wijst, groot in het midden van het bord */
.b-loep{display:grid;justify-items:center;gap:.5rem;width:100%;max-width:300px;min-width:0}
.b-loep-t{display:grid;justify-items:center;gap:.1rem;max-width:100%;background:var(--papier);border-radius:14px;padding:.55rem .8rem .5rem;border-top:9px solid var(--g);box-shadow:var(--schaduw-1);line-height:1.2;min-width:min(100%,150px)}
.b-loep-t .pl{width:44px;height:44px;font-size:34px}
.b-loep-t b{font-size:1.02rem;overflow-wrap:anywhere;hyphens:auto}
.b-loep-t small{font-size:.9rem;color:var(--inkt-zacht);font-weight:600}
.b-loep-k{display:grid;grid-template-columns:48px minmax(0,1fr) 48px;gap:.4rem;width:100%}
.b-loep-k .knop{padding-inline:.3em;background:var(--wit);box-shadow:var(--schaduw-1)}
.b-loep-k .knop:nth-child(2){background:var(--inkt);color:#fff}
.b-kijkt .b-midden{padding:1.6cqw}.b-kijkt .b-midden>span,.b-kijkt .b-midden>small{display:none}
.b-bord:not(.b-met) .b-kijkt .b-midden>b{display:none}
.b-v.b-mis{box-shadow:0 0 0 calc(.7cqw*var(--k)) var(--fout)}
.b-v.b-twee-aan{box-shadow:0 0 0 calc(.9cqw*var(--k)) var(--inkt);z-index:2}
.b-v.b-sleept{opacity:.45}.b-v.b-doel{box-shadow:0 0 0 calc(.9cqw*var(--k)) var(--goed-diep);z-index:4}
.b-geest{position:fixed;z-index:999;pointer-events:none;transform:translate(-50%,-50%) rotate(-3deg);width:84px}

.b-legenda{display:flex;flex-wrap:wrap;gap:.3rem 1rem;font-size:.92rem;color:var(--inkt-zacht);margin:.7rem 0 0}
.b-legenda i{display:inline-block;width:.8em;height:.8em;border-radius:50%;background:var(--goed-diep);margin-right:.4em;vertical-align:-.05em}
.b-teller{display:flex;align-items:center;gap:.8rem;font-weight:700;margin:.2rem 0 .8rem}
.b-teller>span:first-child{flex:none}
.b-meter{flex:1;height:12px;border-radius:9px;background:var(--papier-2);overflow:hidden}
.b-meter i{display:block;height:100%;background:var(--goed-diep);border-radius:9px;transition:width .25s}
@media(prefers-reduced-motion:reduce){.b-meter i{transition:none}}
.b-groep{background:var(--wit);border-radius:var(--r-m);box-shadow:var(--schaduw-1);margin:0 0 1rem;overflow:hidden}
.b-gkop{display:flex;align-items:center;gap:.6rem;padding:.6rem .9rem;background:var(--g);color:var(--inkt)}
.b-gkop h2,.b-gkop h3{margin:0;font-size:1.08rem;flex:1;min-width:0;overflow-wrap:anywhere}
.b-gkop span{font-size:.92rem;font-weight:700}
.b-groep.b-donker .b-gkop{color:#fff}
.b-gin{padding:.7rem .9rem .9rem;display:grid;gap:.55rem}
.b-gin>p{margin:0}
.b-rij{display:grid;grid-template-columns:52px minmax(0,1fr);gap:.55rem;align-items:center}
.b-pk{all:unset;box-sizing:border-box;width:52px;height:52px;display:grid;place-items:center;border-radius:14px;background:var(--papier-2);box-shadow:inset 0 -3px 0 var(--papier-3);cursor:pointer;font-size:1.9rem;line-height:1}
.b-pk img{width:38px;height:38px;object-fit:contain;display:block}
.b-pk:focus-visible{outline:3px solid var(--inkt);outline-offset:2px}
.b-in{position:relative;min-width:0}
.b-in input,input.b-num{box-sizing:border-box;font:inherit;font-weight:700;width:100%;min-height:52px;border:2px solid #a08f72;border-radius:14px;background:var(--wit);color:var(--inkt);padding:.4em .7em}
.b-in input{padding-inline:.6em}.b-in input::placeholder{color:#6b6480;font-weight:500;opacity:1}
.b-in.b-lang input{font-size:.92rem}
.b-in input:focus,input.b-num:focus{outline:none;border-color:var(--inkt);box-shadow:0 0 0 4px var(--letop)}
.b-in.b-ok input{border-color:var(--goed-diep)}
.b-vink{position:absolute;right:10px;top:-8px;width:20px;height:20px;display:grid;place-items:center;border-radius:50%;background:var(--goed-diep);color:#fff;font-size:13px;line-height:1;font-weight:800;visibility:hidden;pointer-events:none}
.b-ok .b-vink{visibility:visible}
.b-hint{grid-column:2;margin:-.2rem 0 0;font-size:.92rem;color:var(--inkt)}
.b-hint:empty{display:none}
.b-link{all:unset;box-sizing:border-box;cursor:pointer;color:var(--inkt);text-decoration:underline;text-underline-offset:3px;font-weight:700;min-height:44px;display:inline-flex;align-items:center}
.b-link:focus-visible{outline:3px solid var(--inkt);outline-offset:2px;border-radius:6px}
.b-ideeen{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center}
.b-ideeen small{width:100%;color:var(--inkt-zacht);font-size:.92rem}
.b-idee{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;display:inline-flex;align-items:center;gap:.35em;padding:.2em .8em;border-radius:22px;border:2px dashed #a08f72;font-size:.95rem;font-weight:600;background:var(--papier)}
.b-idee img{width:24px;height:24px;object-fit:contain}
.b-idee:focus-visible{outline:3px solid var(--inkt);outline-offset:2px}

.b-regel{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:.6rem;align-items:center;min-height:54px;width:100%;padding:.3rem .1rem;border-top:1px solid var(--papier-2)}
.b-regel:first-child{border-top:0}
.b-regel:focus-visible{outline:3px solid var(--inkt);outline-offset:-2px;border-radius:10px}
.b-regel>span:first-child{font-size:1.7rem;line-height:1}
.b-regel img{width:36px;height:36px;object-fit:contain;display:block}
.b-regel b{display:block;overflow-wrap:anywhere}
.b-regel small{color:var(--inkt-zacht);font-size:.9rem}
.b-regel .b-pijl{color:var(--inkt-zacht);font-size:1.4rem}
.b-regels{padding:.2rem .9rem .4rem}
@media(min-width:700px){.b-twee{display:grid;grid-template-columns:1fr 1fr;gap:0 1rem;align-items:start}}

.b-tab{display:grid;grid-template-columns:minmax(0,1fr) 5.6rem 5.6rem;gap:.5rem;align-items:center}
.b-tab .b-kop{font-size:.9rem;color:var(--inkt-zacht);font-weight:700}
.b-tab .b-nm{font-weight:700;overflow-wrap:anywhere;line-height:1.2}
.b-tab.b-een{grid-template-columns:minmax(0,1fr) 6rem}
input.b-num{padding-inline:.5em;text-align:right;-moz-appearance:textfield}
.b-fout{grid-column:1/-1;margin:0;color:var(--fout);font-weight:700;font-size:.92rem}
.b-fout:empty{display:none}

.b-kies3{display:grid;gap:.55rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
.b-optie{all:unset;box-sizing:border-box;cursor:pointer;min-height:56px;padding:.6rem .85rem .7rem;border-radius:var(--r-m);background:var(--papier);border:2px solid #a08f72;color:var(--inkt)}
.b-optie b{display:block}
.b-optie small{font-size:.92rem;color:var(--inkt-zacht);display:block}
.b-optie[aria-pressed=true]{background:var(--letop-licht);border-color:var(--inkt);box-shadow:inset 0 0 0 1px var(--inkt)}
.b-optie[aria-pressed=true] b::after{content:' ✓'}
.b-optie:focus-visible{outline:3px solid var(--inkt);outline-offset:2px}

.b-h:empty{display:none}.b-h{display:grid;gap:.6rem}
.b-tab .b-kop:not(:first-child){text-align:right;padding-right:.5em}
.b-std:empty{display:none}
.b-std{display:flex;flex-wrap:wrap;align-items:center;gap:0 .6rem;font-size:.92rem;color:var(--inkt-zacht);margin:.1rem 0 0}
.b-inst .uitleg{margin-top:.4rem}
.b-bordvak{display:grid;gap:.7rem}
@media(max-width:699px){.b-bordvak .b-bord{width:auto;margin-inline:-.65rem}}
.b-sectie>summary>span{display:grid;gap:.1rem;padding:.3rem 0}.b-sectie>summary h2{font-size:1.08rem}.b-sectie>summary small{font-weight:600;color:var(--inkt-zacht);font-size:.95rem}
.b-sectie .b-inst:first-child{border-top:0;padding-top:0}
.b-inst{padding:.9rem 0;border-top:1px solid var(--papier-2)}
.b-inst:first-of-type{border-top:0;padding-top:.2rem}
.b-vier{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.5rem}
.b-vier label{font-size:.9rem;font-weight:700}
.b-stap{display:flex;gap:.6rem;justify-content:space-between;margin:0 0 .9rem}
.b-stap button{flex:1;min-width:0}
.b-aanuit{display:grid}.b-aanuit>.veld{padding:.45rem 0;border-top:1px solid var(--papier-2)}.b-aanuit>.veld:first-child{border-top:0}
.b-aanuit+h3{margin-top:.4rem}
.b-som{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.b-som td{padding:.4rem 0;border-top:1px solid var(--papier-2)}
.b-som tr:first-child td{border-top:0}
.b-som td:last-child{text-align:right;font-weight:800;white-space:nowrap}
.b-top{display:grid;grid-template-columns:104px minmax(0,1fr);gap:1rem;align-items:center}
.b-tegel{width:104px;min-height:112px;position:relative;background:var(--papier);border-radius:12px;box-shadow:0 0 0 4px #d08f50,var(--schaduw-1);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:2px;overflow:hidden;color:var(--inkt);line-height:1.1;padding:17px 4px 6px}
.b-tegel i{position:absolute;inset:0 0 auto 0;height:14px;background:var(--g)}
.b-tegel .b-i{font-size:38px;line-height:1}.b-tegel .b-i img{width:44px;height:44px;object-fit:contain;display:block}
.b-tegel b{font-size:14px;max-width:100%;hyphens:auto;overflow-wrap:anywhere}.b-tegel small{font-size:13px}
.b-lijstje{margin:.2rem 0 0;padding:0;list-style:none}.b-lijstje li{margin:.35rem 0}
.b-plak{box-sizing:border-box;width:100%;min-height:9rem;font:inherit;border:2px solid #a08f72;border-radius:14px;padding:.6em .7em;color:var(--inkt);background:var(--wit)}
.b-plak:focus{outline:none;border-color:var(--inkt);box-shadow:0 0 0 4px var(--letop)}
`);

// ---------------------------------------------------------------- het bord als plaatje (ook voor de andere onderdelen)
// zelfde ligging als in het spel: Start rechtsonder, met de klok mee. s = vakken per zijde
const plek = (i, n = 32) => { const s = n / 4; return i <= s ? [s + 1, s + 1 - i] : i <= 2 * s ? [2 * s + 1 - i, 1] : i <= 3 * s ? [1, i - 2 * s + 1] : [i - 3 * s + 1, s + 1]; };
// een naam die niet op zijn vakje past, wordt stap voor stap kleiner; niets valt meer half weg
function pasNamen(bord) {
  const z = +bord.dataset.z || 9, met = bord.clientWidth >= 520 * z / 9 && bord.clientWidth > 0; bord.classList.toggle('b-met', met); if (!met) return;
  bord.querySelectorAll('.b-v').forEach(x => {
    const n = x.querySelector('.b-n'), i = x.querySelector('.b-i'); if (!n) return;
    n.style.removeProperty('--fit'); n.classList.remove('b-breek'); let f = 1;
    const krap = () => n.scrollWidth > n.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1 || i.clientHeight < bord.clientWidth * .198 / z;
    while (f > .8 && krap()) { f = +(f - .05).toFixed(2); n.style.setProperty('--fit', f); }
    if (n.scrollWidth > n.clientWidth + 1) n.classList.add('b-breek');      // een heel lang woord: dan toch afbreken
  });
}
const bordKijker = window.ResizeObserver ? new ResizeObserver(l => l.forEach(x => pasNamen(x.target))) : null;
Maker.tekenBord = (e, o = {}) => {
  const N = e.vakken.length, Z = N / 4 + 1, isHoek = i => i % (N / 4) === 0, nog = o.ook || [];
  const vakjes = e.vakken.map((v, i) => {
    const [r, k] = plek(i, N), nm = kort(v), klas = 'b-v' + (isHoek(i) ? ' b-hoek' : '') + (o.gekozen === i ? ' b-aan' : '') + (nog.includes(i) ? ' b-twee-aan' : '') + (o.fout && o.fout.includes(i) ? ' b-mis' : '');
    const attrs = { class: klas, style: `grid-area:${r}/${k};--g:${kleurVan(e, v)}` };
    if (o.kies) Object.assign(attrs, { type: 'button', 'data-i': i, 'data-pad': o.direct ? 'bv:' + i : null, tabindex: i === (o.gekozen == null ? 0 : o.gekozen) ? '0' : '-1', 'aria-label': `${v.naam}, ${v.groep ? groepNaam(e, v.groep) : SOORT[v.type]}${v.prijs ? ', ' + geld(v.prijs) : ''}`, onclick: ev => tik(i, ev) });
    if (o.kies && o.gekozen === i) attrs['aria-current'] = 'true';
    return h(o.kies ? 'button' : 'div', attrs, v.type === 'straat' || !isHoek(i) ? h('span.b-s') : null, h('span.b-i', {}, pl(v.ico)), h('span.b-n', {}, breek(nm)), v.prijs ? h('span.b-p', {}, geld(v.prijs)) : null,
      o.merk && koopbaar(v) && eigen(e, i) ? h('span.b-e') : null);
  });
  // Op een telefoon zijn de vakjes te klein om in een keer raak te tikken. Daar zet een tik het vak eerst groot in het midden,
  // met knoppen om er een op te schuiven en om het te openen. Met een muis of toetsenbord zie je het vak in het midden zodra je
  // ernaar wijst, en opent een klik of Enter het meteen.
  const loep = h('div.b-loep', { hidden: true }); let inLoep = -1, vinger = false;
  function kijk(i, knoppen) {
    inLoep = i; rooster.classList.toggle('b-kijkt', i >= 0); loep.hidden = i < 0;
    vakjes.forEach((x, j) => { if (x.classList) x.classList.toggle('b-aan', i >= 0 && knoppen ? j === i : j === o.gekozen); });
    if (i < 0) return loep.replaceChildren();
    const v = e.vakken[i], buur = d => { const n = (i + d + N) % N; kijk(n, true); const b = loep.querySelectorAll('button')[d < 0 ? 0 : 2]; if (b) b.focus({ preventScroll: true }); };
    loep.replaceChildren(h('div.b-loep-t', { style: '--g:' + kleurVan(e, v) }, pl(v.ico), h('b', {}, breek(v.naam, 14)), h('small', {}, v.prijs ? 'Kost ' + geld(v.prijs) : v.bedrag ? (v.type === 'bonus' ? 'Krijg ' : 'Betaal ') + geld(v.bedrag) : SOORT[v.type])),
      ...(knoppen ? [h('div.b-loep-k', {}, knop(Maker.lijn('terug'), () => buur(-1), 'sec', { 'aria-label': 'Vorige vak' }), knop('Veranderen', () => o.kies(i), 'sec', { 'aria-label': v.naam + ' veranderen' }), knop(Maker.lijn('verder'), () => buur(1), 'sec', { 'aria-label': 'Volgende vak' }))] : []));
  }
  let sleepOp = 0;      // net gesleept: dan telt de klik die daarop volgt niet
  const tik = (i, ev) => { if (Date.now() - sleepOp < 300) return; if (!o.direct && vinger && ev && ev.detail !== 0 && vakjes[i].getBoundingClientRect().width < 44 && inLoep !== i) kijk(i, true); else o.kies(i); };
  const midden = h('div.b-midden', {}, h('b', {}, e.titel || ''), e.ondertitel ? h('span', {}, e.ondertitel) : null, o.onder ? h('small', {}, o.onder) : null, o.kies ? loep : null);
  const maten = `--z:${Z};--k:${+(9 / Z).toFixed(4)}`;
  const rooster = h('div.b-rooster', o.kies ? { style: maten, role: 'group', 'aria-label': `Het bord. Loop met de pijltjes langs de vakken en druk op Enter om een vak te ${o.direct ? 'kiezen' : 'bewerken'}.` } : { style: maten, role: 'img', 'aria-label': 'Het bord van ' + (e.titel || 'jouw spel') }, ...vakjes, midden);
  if (o.kies) {
    const vak = x => x.closest && vakjes.indexOf(x.closest('.b-v'));
    rooster.addEventListener('pointerdown', ev => { vinger = ev.pointerType !== 'mouse'; }, true);
    rooster.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse' && vak(ev.target) >= 0) kijk(vak(ev.target)); });
    rooster.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') kijk(-1); });
    rooster.addEventListener('focusin', ev => { if (vak(ev.target) >= 0 && ev.target.matches(':focus-visible')) kijk(vak(ev.target)); });
    rooster.addEventListener('focusout', ev => { if (vak(ev.target) >= 0 && !vinger) kijk(-1); });
    // net naast een vakje getikt telt ook: neem het dichtstbijzijnde
    rooster.addEventListener('click', ev => {
      if (!vinger || vak(ev.target) >= 0 || loep.contains(ev.target)) return;
      const af = vakjes.map(x => { const r = x.getBoundingClientRect(); return Math.hypot(Math.max(r.left - ev.clientX, 0, ev.clientX - r.right), Math.max(r.top - ev.clientY, 0, ev.clientY - r.bottom)); }), d = Math.min(...af);
      if (d < 18) tik(af.indexOf(d), ev);
    });
    // met de muis kun je een vak op een ander vak slepen: dan wisselen ze
    if (o.sleep) rooster.addEventListener('pointerdown', ev => {
      const van = vak(ev.target); if (ev.pointerType !== 'mouse' || ev.button || !(van >= 0) || isHoek(van)) return;
      const x0 = ev.clientX, y0 = ev.clientY; let geest = null, op = -1;
      const beweeg = m => {
        if (!geest) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 7) return; geest = h('div.b-geest', {}, tegelGroot(e, van)); document.body.append(geest); vakjes[van].classList.add('b-sleept'); kijk(-1); getSelection().removeAllRanges(); }
        geest.style.left = m.clientX + 'px'; geest.style.top = m.clientY + 'px'; const el = document.elementFromPoint(m.clientX, m.clientY), j = el ? vak(el) : -1;
        op = j >= 0 && j !== van && !isHoek(j) ? j : -1; vakjes.forEach((x, k) => x.classList.toggle('b-doel', k === op));
      };
      const los = () => { removeEventListener('pointermove', beweeg); removeEventListener('pointerup', los); removeEventListener('pointercancel', los); if (!geest) return; geest.remove(); sleepOp = Date.now(); vakjes.forEach(x => x.classList.remove('b-doel', 'b-sleept')); if (op >= 0) o.sleep(van, op); };
      addEventListener('pointermove', beweeg); addEventListener('pointerup', los); addEventListener('pointercancel', los);
    });
  }
  // een tabstop voor het hele bord; met de pijltjes loop je langs de vakken
  if (o.kies) rooster.addEventListener('keydown', ev => {
    const nu = vakjes.indexOf(document.activeElement); if (nu < 0) return;
    const [r, k] = plek(nu, N), d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[ev.key];
    let naar = ev.key === 'Home' ? 0 : -1;
    if (d) { naar = vakjes.findIndex((x, i) => { const p = plek(i, N); return p[0] === r + d[0] && p[1] === k + d[1]; }); if (naar < 0 && !isHoek(nu)) naar = vakjes.findIndex((x, i) => { const p = plek(i, N); return d[0] ? p[1] === k && p[0] === (d[0] > 0 ? Z : 1) : p[0] === r && p[1] === (d[1] > 0 ? Z : 1); }); }
    if (naar < 0 || naar === nu) { if (d) ev.preventDefault(); return; }
    ev.preventDefault(); vakjes[nu].tabIndex = -1; vakjes[naar].tabIndex = 0; vakjes[naar].focus();
  });
  const bord = h('div.b-bord', { 'data-z': Z }, rooster); if (bordKijker) bordKijker.observe(bord);
  return bord;
};

// ---------------------------------------------------------------- ideeen voor namen, passend bij de gelegenheid
const I_LEVEN = {
  A: ['waar het begon', [['De Speelzolder', '🪜'], ['De Basisschool', '📚'], ['Het Ouderlijk Huis', '🏠'], ['Het Fietsenhok', '🚲']]],
  B: ['eten en drinken', [['De Stamkroeg', '🥂'], ['De Snackbar', '🌭'], ['De Keukentafel', '☕'], ['De Bakker', '🍰']]],
  C: ['werk en klussen', [['De Eerste Baan', '🗄️'], ['De Kluskamer', '🛠️'], ['De Rommelschuur', '📦'], ['De Garage', '🔧']]],
  D: ['hobby’s', [['De Oefenruimte', '🎤'], ['De Moestuin', '🌿'], ['De Leeshoek', '📚'], ['De Verfkamer', '🎨']]],
  E: ['op reis', [['De Camping', '🎪'], ['Het Strand', '⛱️'], ['Het Eiland', '⛴️'], ['Het Uitzichtpunt', '🔭']]],
  F: ['hoogtepunten', [['Het Eerste Huis', '🔑'], ['De Grote Prijs', '🏆'], ['De Mooiste Dag', '❤️'], ['Het Grote Feest', '🎂']]],
  V: ['alles wat rijdt, vaart of vliegt', [['De Oude Fiets', '🚲'], ['De Eerste Auto', '🚌'], ['De Caravan', '🎪'], ['De Zeilboot', '⛴️']]]
};
const I_WERK = {
  A: ['de eerste dagen', [['Het Eerste Gesprek', '🪑'], ['De Eerste Werkdag', '🚀'], ['Het Oude Kantoor', '🗄️'], ['De Prikklok', '⏰']]],
  B: ['pauze', [['De Koffieautomaat', '☕'], ['De Lunchtafel', '🥪'], ['Het Buitenbankje', '⛱️'], ['De Taartdag', '🍰']]],
  C: ['aan de slag', [['De Werkbank', '🛠️'], ['De Voorraadkast', '📦'], ['De Balie', '🗄️'], ['De Gereedschapskist', '🔧']]],
  D: ['vergaderen en leren', [['De Lange Vergadering', '🪑'], ['De Cursusdag', '📚'], ['De Presentatie', '🎤'], ['De Brainstorm', '🎨']]],
  E: ['uitjes', [['De Barbecue', '🌭'], ['Het Bedrijfsuitje', '⛴️'], ['De Eindejaarsborrel', '🥂'], ['De Personeelsavond', '🎭']]],
  F: ['hoogtepunten', [['De Promotie', '🏆'], ['De Grote Klant', '💰'], ['De Speech', '🎤'], ['Het Jubileumfeest', '🎂']]],
  V: ['zo kom je op het werk', [['De Fiets van de Zaak', '🚲'], ['De Bedrijfsbus', '🚌'], ['De Veerpont', '⛴️'], ['De Vroege Trein', '⏰']]]
};
const IDEE = {
  werk: I_WERK, verjaardag: I_LEVEN, anders: I_LEVEN,
  pensioen: { ...I_WERK, F: ['het goede leven', [['De Laatste Werkdag', '🎉'], ['De Afscheidsspeech', '🎤'], ['De Hangmat', '⛱️'], ['De Grote Reis', '🎈']]] },
  huwelijk: {
    A: ['hoe het begon', [['De Eerste Dans', '💃'], ['De Eerste Zoen', '❤️'], ['De Dorpsdisco', '🎶'], ['Het Parkbankje', '🌿']]],
    B: ['samenwonen', [['De Zolderetage', '🪜'], ['De Keukentafel', '☕'], ['De Verhuisdozen', '📦'], ['De Voordeur', '🔑']]],
    C: ['samen bouwen', [['De Verbouwing', '🛠️'], ['De Schuur', '🔧'], ['Het Behang', '🎨'], ['Het Tweede Huis', '🏠']]],
    D: ['het gezin', [['De Kinderkamer', '🪜'], ['Het Schoolplein', '📚'], ['De Zandbak', '⛱️'], ['Het Poppentheater', '🎭']]],
    E: ['samen op reis', [['De Huwelijksreis', '🎈'], ['De Camping', '🎪'], ['Het Strand', '⛱️'], ['De Sterrennacht', '🔭']]],
    F: ['hoogtepunten', [['De Trouwdag', '❤️'], ['Het Jawoord', '🎤'], ['De Bruidstaart', '🎂'], ['Het Jubileumfeest', '🥂']]],
    V: ['samen onderweg', [['De Tandem', '🚲'], ['De Trouwauto', '🚌'], ['De Caravan', '🎪'], ['De Roeiboot', '⛴️']]]
  }
};
const I_MEER = {      // de zevende en achtste kleur, alleen op borden die ze gebruiken
  G: ['muziek en uitgaan', [['Het Eerste Concert', '🎤'], ['De Danskelder', '🎶'], ['Het Festival', '🎆'], ['De Kermis', '🎟️']]],
  H: ['dromen en plannen', [['Het Droomhuis', '🏠'], ['De Wereldreis', '🎈'], ['De Grote Wens', '🌟'], ['De Spaarpot', '💰']]]
};
const ideeen = (e, g) => (IDEE[e.feest && e.feest.gelegenheid] || I_LEVEN)[g] || I_MEER[g];

// ---------------------------------------------------------------- nakijken
function naamLet(e, i) {      // een zin als er iets aan de naam te doen is, anders ''
  const v = e.vakken[i], n = String(v.naam).trim().toLowerCase();
  if (!n) return 'Dit vak heeft nog geen naam.';
  if (v.type !== 'kaart') { const j = e.vakken.findIndex((w, k) => k !== i && w.type !== 'kaart' && String(w.naam).trim().toLowerCase() === n); if (j >= 0) return `Vak ${j + 1} heet ook zo. Geef een van de twee een andere naam.`; }
  const k = kort(v);
  if (!v.kort && (k.length > 20 || Math.max(...k.split(/[ -]/).map(w => w.length)) > 15)) return 'Deze naam wordt klein op het bord. Een korte naam helpt.';
  return '';
}
function punten(e) {
  const uit = mankeert(e).map(x => ({ ernst: 'fout', tekst: x.tekst, doel: 'bord/indeling' }));
  e.vakken.forEach((v, i) => {
    const l = naamLet(e, i), naam = String(v.naam).trim() || 'Vak ' + (i + 1);
    if (l) uit.push({ ernst: String(v.naam).trim() ? 'let' : 'fout', tekst: `${naam}: ${l.charAt(0).toLowerCase() + l.slice(1)}`, doel: 'bord/' + i });
    if (koopbaar(v) && !(v.prijs > 0)) uit.push({ ernst: 'fout', tekst: `${naam} heeft geen prijs, dus niemand kan deze plek kopen.`, doel: 'bord/' + i });
    else if (v.type === 'straat' && v.huur > v.prijs) uit.push({ ernst: 'let', tekst: `Bij ${naam} is de huur hoger dan de prijs. Wie er twee keer komt, is meteen veel geld kwijt.`, doel: 'bord/' + i });
  });
  return uit;
}

// ---------------------------------------------------------------- kleine bouwstenen
let bij = [];      // wat na elke wijziging in beeld bijgewerkt moet worden
const volg = fn => { bij.push(fn); fn(); };
const vul = (el, ...k) => { el.replaceChildren(...k.filter(x => x != null && x !== false)); return el; };
const plaatjeKnop = (i, naam) => {
  const b = h('button.b-pk', { type: 'button', onclick: async () => { const x = await Maker.kiesBeeld(api.haal(`vakken.${i}.ico`)); if (x) { api.zet(`vakken.${i}.ico`, x); vul(b, pl(x)); } } }, pl(api.haal(`vakken.${i}.ico`)));
  volg(() => { b.setAttribute('aria-label', `Plaatje kiezen voor ${api.haal(`vakken.${i}.naam`)}`); });
  return b;
};
// Een naamveld waarin de standaardnaam grijs staat: je typt er meteen overheen, en leegmaken geeft de standaardnaam terug.
function naamInvoer(i, extra = {}) {
  const std = stdVak(i).naam, pad = `vakken.${i}.naam`, nu = api.haal(pad);
  const inp = h('input', { type: 'text', maxlength: '28', placeholder: std, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next', 'data-pad': pad, 'aria-label': extra.label || `Naam in plaats van ${std}`, id: extra.id || null });
  inp.value = nu === std ? '' : nu;
  const doos = h('div.b-in', {}, inp, h('span.b-vink', { 'aria-hidden': 'true' }, '✓'));
  volg(() => { doos.classList.toggle('b-ok', eigen(api.editie, i)); doos.classList.toggle('b-lang', (inp.value || std).length > 20); });
  // een korte naam die bij de standaardnaam hoort, gaat weg zodra de plek een andere naam krijgt (en komt terug als je hem leegmaakt)
  inp.addEventListener('input', () => {
    const n = inp.value.trim() || std, sk = stdVak(i).kort, nuK = api.haal(`vakken.${i}.kort`), k = n === std ? nuK || sk : nuK === sk ? undefined : nuK;
    if (k === nuK) api.zet(pad, n); else api.zetSamen({ [pad]: n, [`vakken.${i}.kort`]: k });
  });
  return { doos, inp };
}
// Een klein getalvak voor in een tabel. Rondt af en zegt het als een bedrag buiten de grenzen valt.
function getalInvoer({ waarde, zet, g, label, fout, pad }) {
  const inp = h('input.b-num', { type: 'text', inputmode: g.stap < 1 ? 'decimal' : 'numeric', autocomplete: 'off', maxlength: '6', 'aria-label': label, 'data-pad': pad || null });
  inp.value = komma(waarde());
  const lees = () => { const n = parseFloat(inp.value.replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : null; };
  const netjes = n => +(Math.min(g.max, Math.max(g.min, Math.round(n / g.stap) * g.stap)).toFixed(2));
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('input', () => { const n = lees(); if (n != null && n >= g.min && n <= g.max && netjes(n) === n) { if (fout) fout.textContent = ''; zet(n); } });
  inp.addEventListener('change', () => {
    const n = lees(), x = n == null ? waarde() : netjes(n);
    if (fout) fout.textContent = n == null ? 'Vul een getal in.' : n < g.min || n > g.max ? `Kies een getal van ${komma(g.min)} tot en met ${komma(g.max)}. Ik heb er ${komma(x)} van gemaakt.` : x !== n ? `Afgerond op ${komma(x)}${g.stap === 10 ? ': alleen hele tientallen, dan blijft wisselgeld rond' : ''}.` : '';
    if (x !== waarde()) zet(x); inp.value = komma(x);
  });
  return inp;
}
// veld.getal, maar met ronde bedragen: de bank geeft de helft van een prijs terug, dus oneven prijzen geven halve euro's
function rondVeld(o) {
  const el = veld.getal(o), i = el.invoer;
  if (o.stap >= 10) i.addEventListener('blur', () => { const n = api.haal(o.pad), x = Math.min(o.max, Math.max(o.min, Math.round(n / o.stap) * o.stap)); if (x !== n) { api.zet(o.pad, x); i.value = String(x); el.fout(`Afgerond op ${geld(x)}.`); } });
  return el;
}
const optie = (titel, tekst, aan, doe) => h('button.b-optie', { type: 'button', 'aria-pressed': String(!!aan), onclick: doe }, h('b', {}, titel), tekst ? h('small', {}, tekst) : null);
const groepKaart = (e, g, rechts, ...in_) => h('section.b-groep' + (g === 'V' ? '.b-donker' : ''), { style: '--g:' + (g === 'V' ? '#0d6e74' : g ? e.groepen[g].kleur : 'var(--papier-2)') }, ...in_.length ? [h('div.b-gkop', {}, h('h2', {}, rechts.titel), rechts.kant || null), ...in_] : []);
const tabs = nu => Maker.tabs([{ id: 'overzicht', titel: 'Overzicht' }, { id: 'indeling', titel: 'Indeling' }, { id: 'namen', titel: 'Namen' }, { id: 'prijzen', titel: 'Prijzen' }], nu, id => api.naar(id === 'overzicht' ? 'bord' : 'bord/' + id));

// ---------------------------------------------------------------- het bord: overzicht
function tekenOverzicht(el) {
  const e = api.editie, n = aantalEigen(e), KOOP = koop(e), N = e.vakken.length;
  const regel = i => { const v = e.vakken[i], l = naamLet(e, i); return h('button.b-regel', { type: 'button', onclick: () => api.naar('bord/' + i) }, h('span', {}, pl(v.ico)), h('span', {}, h('b', {}, v.naam), h('small', {}, l ? 'Let op: ' + l.charAt(0).toLowerCase() + l.slice(1) : v.prijs ? geld(v.prijs) + (v.huur ? ', huur ' + geld(v.huur) : '') : SOORT[v.type] + (v.bedrag ? ', ' + geld(v.bedrag) : ''))), h('span.b-pijl', { 'aria-hidden': 'true' }, '›')); };
  const groep = (g, titel, lijst) => groepKaart(e, g, { titel, kant: g ? h('span', {}, `${lijst.filter(i => eigen(e, i)).length} van ${lijst.length} van jou`) : null }, h('div.b-regels', {}, ...lijst.map(regel)));
  const rest = e.vakken.map((v, i) => i).filter(i => !koopbaar(e.vakken[i]));
  el.append(tabs('overzicht'),
    h('section.b-bordvak', {}, h('h2', {}, 'Tik op een vak om het te veranderen'), Maker.tekenBord(e, { kies: i => api.naar('bord/' + i), merk: true, onder: `${n} van ${KOOP.length} namen van jou` }),
      h('p.b-legenda', {}, h('span', {}, h('i'), 'heeft een naam van jou'), h('span', {}, 'Start ligt rechtsonder; je loopt met de klok mee.'))),
    h('p.b-knoppen', {}, knop(n ? (n < KOOP.length ? 'Verder met namen invullen' : 'Alle namen nog eens bekijken') : 'Vul de namen achter elkaar in', () => api.naar('bord/namen'), 'hoofd'), knop('Groter, kleiner of anders indelen', () => api.naar('bord/indeling'))),
    h('div.b-twee', {}, ...kleuren(e).map(g => groep(g, groepNaam(e, g), inKleur(e, g))), voertuigen(e).length ? groep('V', 'Voertuigen', voertuigen(e)) : null, groep(null, 'Bijzondere vakken', rest)));
}

// ---------------------------------------------------------------- het bord: alle namen achter elkaar
function tekenNamen(el) {
  const e = api.editie, velden = [], tel = h('span'), balk = h('i'), KOOP = koop(e);
  volg(() => { const n = aantalEigen(api.editie); tel.textContent = `${n} van ${KOOP.length} namen van jou`; balk.style.width = n / KOOP.length * 100 + '%'; });
  const groep = (g, titel, lijst) => {
    const id = ideeen(e, g), kiesjes = h('div.b-ideeen');
    const rijen = lijst.map(i => {
      const { doos, inp } = naamInvoer(i), hint = h('p.b-hint', { 'aria-live': 'polite' }), beeld = plaatjeKnop(i);
      velden.push(inp);
      volg(() => { const l = eigen(api.editie, i) ? naamLet(api.editie, i) : ''; if (hint.dataset.l === l) return; hint.dataset.l = l; vul(hint, l || null, l.includes('korte naam') ? h('button.b-link', { type: 'button', onclick: () => api.naar('bord/' + i) }, 'Korte naam invullen') : null); });
      return { i, inp, beeld, el: h('div.b-rij', {}, beeld, doos, hint) };
    });
    // een idee aantikken zet de naam met plaatje op de eerste plek die nog standaard is
    const tekenIdee = () => {
      const E = api.editie, vrij = rijen.find(r => !eigen(E, r.i)), bewaard = (api.werk.reserve || []).filter(v => g === 'V' ? v.type === 'special' : v.type === 'straat' && v.groep === g).map(v => [v.naam, v.ico]);
      const over = vrij ? [...bewaard, ...id[1]].filter(([n]) => !E.vakken.some(v => v.naam === n) && !Maker.isStdNaam(n, E)) : [];
      const stand = over.map(x => x[0]).join('|'); if (kiesjes.dataset.s === stand) return; kiesjes.dataset.s = stand;
      vul(kiesjes, ...(over.length ? [h('small', {}, 'Ideeën, tik om te gebruiken:'), ...over.map(([n, ico], k) => h('button.b-idee', { type: 'button', 'data-pad': `idee.${g}.${k}`, onclick: () => {
        const r = rijen.find(q => !eigen(api.editie, q.i)); if (!r) return;
        r.inp.value = n; vul(r.beeld, pl(ico));
        api.doe(`${n} ingevuld`, (x, w) => { x.vakken[r.i].naam = n; x.vakken[r.i].ico = ico; delete x.vakken[r.i].kort; w.reserve = (w.reserve || []).filter(y => y.naam !== n); });
      } }, pl(ico), n))] : []));
    };
    volg(tekenIdee);
    const kleurNaam = LETTERS.includes(g) ? veld.tekst({ label: 'Naam voor deze kleur (mag leeg)', pad: `groepen.${g}.naam`, max: Maker.MAX.groepNaam, hulp: g === 'A' ? 'Staat in het spel boven deze plekken, in het overzicht.' : null, voorbeeld: id[0].length > 14 ? '' : 'Bijv. ' + hoofd(id[0]) }) : null;
    const kaart = groepKaart(e, g, { titel }, h('div.b-gin', {}, uitleg(`Denk aan: ${id[0]}.`), ...rijen.map(r => r.el), kiesjes, kleurNaam));
    if (kleurNaam) volg(() => { kaart.querySelector('.b-gkop').firstChild.textContent = groepNaam(api.editie, g); });
    return kaart;
  };
  const plak = h('textarea.b-plak', { 'aria-label': 'Namen, op elke regel een', placeholder: 'De Stamkroeg\nHet Eerste Huis\nDe Camping' }), uitslag = h('p', { 'aria-live': 'polite' });
  const regels = () => plak.value.split(/\r?\n/).map(x => x.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '').trim().slice(0, 28)).filter(Boolean);
  const bPlak = knop('Zet deze namen op het bord', () => {
    const l = regels().slice(0, KOOP.length); if (!l.length) { uitslag.textContent = 'Zet eerst minstens één naam in het vak hierboven.'; return plak.focus(); }
    api.doe(`${l.length} ${l.length === 1 ? 'naam' : 'namen'} op het bord gezet`, x => { l.forEach((n, k) => { x.vakken[KOOP[k]].naam = n; delete x.vakken[KOOP[k]].kort; }); }, { melding: true });
  }, 'sec');
  plak.addEventListener('input', () => { const n = regels().length; uitslag.textContent = !n ? '' : n > KOOP.length ? `Je hebt ${n} namen; er is plek voor ${KOOP.length}. De laatste ${n - KOOP.length} doen niet mee.` : `${n} ${n === 1 ? 'naam' : 'namen'}: ${n === 1 ? 'die komt op de eerste plek' : `die komen op de eerste ${n} plekken`} na Start.`; });
  el.append(tabs('namen'),
    blok('Geef elke plek een naam', 'Typ en druk op Enter voor de volgende. De grijze naam is de standaard; laat je iets leeg, dan blijft die staan.', h('div.b-teller', {}, tel, h('span.b-meter', { 'aria-hidden': 'true' }, balk))),
    h('div.b-twee', {}, ...kleuren(e).map(g => groep(g, groepNaam(e, g), inKleur(e, g))), voertuigen(e).length ? groep('V', 'Voertuigen', voertuigen(e)) : null),
    uitklap('Heb je al een lijstje? Plak het hier', uitleg('Zet elke naam op een eigen regel. De eerste naam komt op de eerste plek na Start, en zo verder. Namen die er al stonden, worden vervangen.'), plak, uitslag, bPlak));
  velden.forEach((inp, k) => inp.addEventListener('keydown', ev => { if (ev.key !== 'Enter') return; ev.preventDefault(); const v = velden[k + (ev.shiftKey ? -1 : 1)]; if (v) { v.focus(); v.scrollIntoView({ block: 'center' }); } else { inp.blur(); api.melding('Dat waren alle plekken.', { soort: 'goed', knop: 'Naar het bord', doe: () => api.naar('bord') }); } }));
}

// ---------------------------------------------------------------- het bord: alle prijzen
const PEIL = [['laag', 'Goedkoop', 'Iedereen heeft snel veel plekken.', 0.75], ['std', 'Gewoon', 'Zo is het spel bedacht.', 1], ['hoog', 'Duur', 'Kiezen wat je koopt; geld is sneller op.', 1.5]];
const peilWaarden = (k, e = api.editie) => {
  const uit = { vakken: {}, groepen: {} };
  Maker.stdBord(e).forEach((v, i) => { if (koopbaar(v)) { uit.vakken[i] = { prijs: k === 1 ? v.prijs : rond10(v.prijs * k) }; if (v.huur) uit.vakken[i].huur = k === 1 ? v.huur : Math.max(1, Math.round(v.huur * k)); } });
  kleuren(e).forEach(g => { const u = (basis().groepen[g] || Maker.basisGroep(g)).upgrade; uit.groepen[g] = k === 1 ? u : rond10(u * k); });
  return uit;
};
// per kleur vergeleken en niet per vak: na wisselen liggen dezelfde prijzen op een andere plek
const reeks = (e, l, w) => l.map(i => { const x = w ? w.vakken[i] : e.vakken[i]; return x.prijs + '/' + (x.huur || 0); }).sort().join(' ');
const peilNu = (e = api.editie) => { const p = PEIL.find(([, , , k]) => { const w = peilWaarden(k, e); return [voertuigen(e), ...kleuren(e).map(g => inKleur(e, g))].every(l => reeks(e, l) === reeks(e, l, w)) && kleuren(e).every(g => e.groepen[g].upgrade === w.groepen[g]); }); return p ? p[0] : ''; };
function tekenPrijzen(el) {
  const e = api.editie, up = e.upgradeNaam || 'slinger', opties = h('div.b-kies3'), eigenPeil = h('p.b-h');
  volg(() => { const nu = peilNu(api.editie); if (opties.dataset.n === nu) return; opties.dataset.n = nu;
    vul(opties, ...PEIL.map(([id, t, u, k]) => optie(t, u, nu === id, () => { const w = peilWaarden(k); api.doe('Alle prijzen aangepast', x => { Object.entries(w.vakken).forEach(([i, y]) => Object.assign(x.vakken[i], y)); Object.keys(w.groepen).forEach(g => { x.groepen[g].upgrade = w.groepen[g]; }); }, { melding: true }); })));
    vul(eigenPeil, nu ? null : h('span', {}, 'Je hebt nu eigen prijzen. Tik op Gewoon om alles terug te zetten.')); });
  const num = (pad, soort, label, fout) => getalInvoer({ waarde: () => api.haal(pad), zet: n => api.zet(pad, n), g: GR[soort], label, fout, pad });
  const kleur = g => {
    const lijst = inKleur(e, g), fout = h('p.b-fout', { 'aria-live': 'polite' }), kop = h('h2');
    volg(() => { kop.textContent = groepNaam(api.editie, g); });
    return h('section.b-groep', { style: '--g:' + e.groepen[g].kleur }, h('div.b-gkop', {}, kop), h('div.b-gin', {},
      h('div.b-tab', {}, h('span.b-kop', {}, 'Plek'), h('span.b-kop', {}, 'Prijs'), h('span.b-kop', {}, 'Huur'),
        ...lijst.flatMap(i => [h('span.b-nm', {}, e.vakken[i].naam), num(`vakken.${i}.prijs`, 'prijs', 'Prijs van ' + e.vakken[i].naam, fout), num(`vakken.${i}.huur`, 'huur', 'Huur van ' + e.vakken[i].naam, fout)]),
        h('span.b-nm', {}, `Een ${up} ophangen`), num(`groepen.${g}.upgrade`, 'upgrade', `Prijs van een ${up} bij ${groepNaam(e, g)}`, fout), h('span')), fout));
  };
  const foutV = h('p.b-fout', { 'aria-live': 'polite' }), VOERTUIG = voertuigen(e), geldig = waar(e, geldvak);
  el.append(tabs('prijzen'),
    blok('Alles in één keer', 'Kies hoe duur het bord is. Daarna kun je hieronder nog losse bedragen veranderen.', opties, eigenPeil),
    blok('Wat betekenen de bedragen?', null, h('ul.b-lijstje', {}, h('li', {}, h('b', {}, 'Prijs: '), 'wat je één keer betaalt om de plek te kopen.'), h('li', {}, h('b', {}, 'Huur: '), 'wat een ander aan jou betaalt, elke keer dat die daar komt.'), h('li', {}, h('b', {}, hoofd(up) + ': '), 'die hang je op bij je eigen plek; dan wordt de huur hoger.'))),
    h('div', {}, ...kleuren(e).map(kleur),
      VOERTUIG.length ? groepKaart(e, 'V', { titel: 'Voertuigen' }, h('div.b-gin', {}, h('div.b-tab.b-een', {}, h('span.b-kop', {}, 'Voertuig'), h('span.b-kop', {}, 'Prijs'), ...VOERTUIG.flatMap(i => [h('span.b-nm', {}, e.vakken[i].naam), num(`vakken.${i}.prijs`, 'prijs', 'Prijs van ' + e.vakken[i].naam, foutV)])), foutV,
        uitleg('De huur van voertuigen hangt af van hoeveel je er hebt. '), h('button.b-link', { type: 'button', onclick: () => api.naar('regels') }, 'Huur van voertuigen instellen'))) : null,
      ...[['belasting', 'Betaalvakken', 'Betalen', 'Dit geld gaat in de cadeaupot.'], ['bonus', 'Krijgvakken', 'Krijgen', 'Dit geld komt van de bank.']].map(([t, titel, kop, uit]) => { const l = geldig.filter(i => e.vakken[i].type === t), foutB = h('p.b-fout', { 'aria-live': 'polite' });
        return l.length ? groepKaart(e, null, { titel: l.length === 1 ? titel.slice(0, -2).replace('vakk', 'vak') : titel }, h('div.b-gin', {}, h('div.b-tab.b-een', {}, h('span.b-kop', {}, 'Vak'), h('span.b-kop', {}, kop), ...l.flatMap(i => [h('span.b-nm', {}, e.vakken[i].naam), num(`vakken.${i}.bedrag`, 'bedrag', 'Bedrag bij ' + e.vakken[i].naam, foutB)])), foutB, uitleg(uit))) : null; })),
    h('p', {}, h('button.b-link', { type: 'button', onclick: () => api.naar('uiterlijk') }, 'Andere kleuren kiezen')));
}

// ---------------------------------------------------------------- het bord: een vak van dichtbij
function tegelGroot(e, i) {
  const v = e.vakken[i];
  return h('div.b-tegel', { 'aria-hidden': 'true', style: '--g:' + kleurVan(e, v) }, h('i'), h('span.b-i', {}, pl(v.ico)), h('b', {}, breek(kort(v))), v.prijs || v.bedrag ? h('small', {}, geld(v.prijs || v.bedrag)) : null);
}
function huurTabel(e, i) {
  const v = e.vakken[i], up = e.upgradeNaam || 'slinger', rij = (a, b) => h('tr', {}, h('td', {}, a), h('td', {}, geld(b)));
  if (v.type === 'special') return h('table.b-som', {}, ...e.specialHuur.map((x, n) => rij(`Eigenaar heeft ${n + 1} voertuig${n ? 'en' : ''}`, x)));
  return h('table.b-som', {}, rij('Gewone huur', v.huur), rij('Eigenaar heeft de hele kleur', v.huur * 2), ...e.upgradeFactor.map((f, n) => rij(`Met ${n + 1} ${up}${n ? 's' : ''}`, Math.round(v.huur * f))));
}
const metTroef = e => Maker.keuzeAan('troeven', e).length > 0;
const WAT = {
  start: e => `Hier begint iedereen. Wie langskomt, krijgt ${geld(e.salaris)}${metTroef(e) ? ' en een troef' : ''}.`, kaart: () => 'Wie hier komt, trekt een kaart. De kaarten zelf maak je bij Kaarten.',
  afwas: e => `Hier sta je als je moet afwassen: je slaat een beurt over, of koopt het af voor ${geld(e.afkoop)}. Kom je zomaar langs, dan ${metTroef(e) ? 'krijg je een troef' : 'gebeurt er niets'}.`,
  naarafwas: e => `Wie hier komt, moet meteen door naar ${(e.vakken.find(v => v.type === 'afwas') || { naam: 'de afwas' }).naam}.`, pot: () => 'Wie hier komt, wint alles wat in de cadeaupot zit.', belasting: () => 'Wie hier komt, betaalt dit bedrag. Het geld gaat in de cadeaupot.', bonus: () => 'Wie hier komt, krijgt dit bedrag van de bank.',
  special: () => 'Een voertuig kun je kopen, net als een plek. Hoe meer voertuigen je hebt, hoe hoger de huur.', straat: (e, v) => `Een plek om te kopen. Hoort bij ${e.groepen[v.groep] && e.groepen[v.groep].naam || 'kleur ' + (LETTERS.indexOf(v.groep) + 1)}.`
};
const MEER = { start: ['regels', 'Bedrag bij Start veranderen'], kaart: ['kaarten', 'Naar de kaarten'], afwas: ['regels', 'Bedrag voor afkopen veranderen'], pot: ['regels', 'Begin van de cadeaupot veranderen'], special: ['regels', 'Huur van voertuigen instellen'] };
function tekenEen(el, i) {
  const e = api.editie, v = e.vakken[i], b = stdVak(i), N = e.vakken.length, tegel = h('div'), hint = h('div.b-h'), id = 'b-naam';
  volg(() => { vul(tegel, tegelGroot(api.editie, i)); const kop = document.querySelector('#kop'); if (kop && el.isConnected && api.sub === String(i)) kop.textContent = breek(api.editie.vakken[i].naam, 14); });
  volg(() => { const l = naamLet(api.editie, i); if (hint.dataset.l === l) return; hint.dataset.l = l; vul(hint, l ? let_(l, 'let') : null); });
  const buur = d => (i + d + N) % N, { doos } = naamInvoer(i, { id, label: 'Naam' });
  const kortVeld = veld.tekst({ label: 'Korte naam voor op het bord (mag leeg)', voorbeeld: kort({ naam: v.naam }), waarde: v.kort || '', zet: x => api.zet(`vakken.${i}.kort`, x.trim() || undefined), max: 16, hulp: 'Op het bord is weinig ruimte. Zonder korte naam staat de gewone naam er, zonder De of Het.' });
  const deel = [
    h('div.b-stap', {}, knop('‹ Vorige vak', () => api.naar('bord/' + buur(-1)), 'sec'), knop('Volgende vak ›', () => api.naar('bord/' + buur(1)), 'sec')),
    blok(null, null, h('div.b-top', {}, tegel, h('div', {}, h('b', {}, `Vak ${i + 1} · ${v.groep ? groepNaam(e, v.groep) : SOORT[v.type]}`), uitleg(WAT[v.type](e, v)))),
      h('div.b-inst', {}, h('label', { for: id }, h('b', {}, 'Naam')), h('div.b-rij', { style: 'margin-top:.35rem' }, plaatjeKnop(i), doos), uitleg('Tik op het plaatje om een ander te kiezen.'), hint),
      kortVeld)
  ];
  if (v.type === 'straat') {
    const tabel = h('div'), past = h('div.b-h');
    volg(() => vul(tabel, huurTabel(api.editie, i)));
    volg(() => { const x = api.editie.vakken[i], p = pasHuur(x.prijs), scheef = x.huur < p * 0.6 || x.huur > p * 1.7, s = scheef ? p + '/' + x.prijs : ''; if (past.dataset.s === s) return; past.dataset.s = s;
      vul(past, scheef ? let_(`Bij een prijs van ${geld(x.prijs)} past een huur van ongeveer ${geld(p)}.`, 'let') : null, scheef ? knop(`Maak de huur ${geld(p)}`, () => api.doe('Huur aangepast', y => { y.vakken[i].huur = p; }), 'sec') : null); });
    deel.push(blok('Prijs en huur', 'De prijs betaal je één keer om de plek te kopen. De huur krijg je elke keer dat een ander er komt.',
      rondVeld({ label: 'Prijs', pad: `vakken.${i}.prijs`, ...GR.prijs, voor: e.munt }), rondVeld({ label: 'Huur', pad: `vakken.${i}.huur`, ...GR.huur, voor: e.munt }), past),
    blok('Wat betaalt een ander hier?', null, tabel, h('button.b-link', { type: 'button', onclick: () => api.naar('regels') }, `Instellen hoeveel een ${e.upgradeNaam || 'slinger'} de huur verhoogt`)));
  } else if (v.type === 'special') deel.push(blok('Prijs', null, rondVeld({ label: 'Prijs', pad: `vakken.${i}.prijs`, ...GR.prijs, voor: e.munt })), blok('Wat betaalt een ander hier?', null, huurTabel(e, i)));
  else if (v.type === 'belasting') deel.push(blok('Te betalen', null, rondVeld({ label: 'Bedrag', pad: `vakken.${i}.bedrag`, ...GR.bedrag, voor: e.munt })));
  else if (v.type === 'bonus') deel.push(blok('Te krijgen', null, rondVeld({ label: 'Bedrag', pad: `vakken.${i}.bedrag`, ...GR.bedrag, voor: e.munt })));
  if (Maker.soortDeel) deel.push(Maker.soortDeel(i));
  const terug = h('p.b-h');
  volg(() => { const x = api.editie.vakken[i], anders = !gelijk(['naam', 'ico', 'kort', 'prijs', 'huur', 'bedrag'].map(k => x[k] || null), ['naam', 'ico', 'kort', 'prijs', 'huur', 'bedrag'].map(k => b[k] || null)); if (terug.dataset.a === String(anders)) return; terug.dataset.a = anders;
    vul(terug, anders ? knop('Dit vak terug naar standaard', () => api.doe('Vak teruggezet', y => { y.vakken[i] = kopie(stdVak(i, y)); }, { melding: true }), 'stil') : null); });
  if (MEER[v.type]) deel.push(h('p', {}, h('button.b-link', { type: 'button', onclick: () => api.naar(MEER[v.type][0]) }, MEER[v.type][1])));
  el.append(...deel.filter(Boolean), terug);
}

// wat maker-indeling.js hiervan nodig heeft
// wat er niet klopt aan de indeling; een kleur zonder eigen naam heet hier net als in de rest van de Maker "Kleur 2"
const mankeert = e => Maker.BORD.controleer(e.vakken, e.groepen).map(x => x.groep && !((e.groepen[x.groep] || {}).naam || '').trim() ? Object.assign({}, x, { tekst: x.tekst.replace(/^De kleur .*? heeft /, groepNaam(e, x.groep) + ' heeft ') }) : x);
Maker.bord = { mankeert, kleurVan, koopbaar, geldvak, eigen, koop, inKleur, voertuigen, kleuren, groepNaam, peilNu, peilWaarden, PEIL, tegelGroot, optie, rond10, plek, SOORT, TINT, waar };

const nummer = (sub, e = api.editie) => /^\d+$/.test(sub || '') && +sub < e.vakken.length ? +sub : -1;
Maker.onderdeel({
  id: 'bord', titel: 'Het bord', ico: '🏆', groep: 'Het spel vullen', kort: e => `Indeling, namen en prijzen van de ${e.vakken.length} vakken`,
  status(e) { const n = aantalEigen(e), KOOP = koop(e); return { deel: n / (KOOP.length || 1), tekst: n ? `${n} van ${KOOP.length} namen van jou` : 'Nog met de standaardnamen' }; },
  punten,
  tips(e) {
    const n = aantalEigen(e), uit = [], KOOP = koop(e), duur = kleuren(e).slice(-2).flatMap(g => inKleur(e, g));
    if (!n) uit.push({ gewicht: 80, tekst: 'Geef de plekken op het bord eigen namen', doel: 'bord/namen' });
    else if (n < KOOP.length) uit.push({ gewicht: n < 8 ? 65 : 40, tekst: duur.some(i => !eigen(e, i)) && n >= 8 ? 'Geef ook de duurste plekken een eigen naam' : `Nog ${KOOP.length - n} plekken hebben een standaardnaam`, doel: 'bord/namen' });
    return uit;
  },
  subTitel(e, sub) { const i = nummer(sub, e); return i >= 0 ? e.vakken[i].naam : ''; },
  teken(el, a, sub) { bij = []; const i = nummer(sub); if (i >= 0) tekenEen(el, i); else if (sub === 'indeling') Maker.tekenIndeling(el, tabs); else if (sub === 'namen') tekenNamen(el); else if (sub === 'prijzen') tekenPrijzen(el); else tekenOverzicht(el); },
  naWijziging() { bij.forEach(f => f()); },
  voorbeeldKop: sub => sub === 'indeling' ? 'Het gekozen vak' : '',
  voorbeeld(el, a, sub) {
    const e = a.editie, i = nummer(sub);
    if (sub === 'indeling') return Maker.indelingVoorbeeld(el);
    if (i < 0 && sub !== 'namen' && sub !== 'prijzen') {      // op het overzicht staat het bord al groot in het midden
      const st = waar(e, w => w.type === 'straat').reverse(), j = st.find(k => eigen(e, k)) ?? st[0], v = e.vakken[j]; if (!v) return;
      return el.append(h('div.stapel', {}, blok(null, null, h('div.b-top', {}, tegelGroot(e, j), h('div', {}, h('b', {}, v.naam), uitleg(`Een speler die hier komt, kan de plek kopen voor ${geld(v.prijs)}.`)))), blok('En daarna betaalt een ander', null, huurTabel(e, j))));
    }
    el.append(h('div.stapel', {}, Maker.tekenBord(e, { kies: j => a.naar('bord/' + j), gekozen: i >= 0 ? i : null, merk: true, klein: true }), uitleg('Tik op een vak om erheen te gaan.')));
  }
});

// ================================================================ spelregels en geld
const REGEL = ['startGeld', 'salaris', 'maxRondes', 'finaleHuur', 'duurderPer', 'doorstart', 'steun', 'afkoop', 'potStart', 'slingerVanaf', 'uitkoopKeer', 'gebeurtenissen', 'upgradeFactor', 'specialHuur', 'veilTijd', 'troevenUit', 'gebeurtenissenUit'];
const std = k => k.endsWith('Uit') ? [] : k === 'veilTijd' && basis()[k] == null ? 20 : basis()[k];
const nuW = (e, k) => e[k] == null ? std(k) : e[k];
const anders = e => REGEL.filter(k => !gelijk(nuW(e, k), std(k)));
const TEMPO = [
  ['kort', 'Kort en vlot', '8 rondes, met wat meer geld om snel te kopen.', { maxRondes: 8, startGeld: 2000, salaris: 300 }],
  ['gewoon', 'Gewoon', () => `${std('maxRondes')} rondes, zoals het spel bedacht is.`, null],
  ['lang', 'Hele avond', '20 rondes: tijd om te ruilen en te versieren.', { maxRondes: 20, startGeld: 1500, salaris: 200 }]
];
const tempoW = t => t[3] || { maxRondes: std('maxRondes'), startGeld: std('startGeld'), salaris: std('salaris') };
const FACTOR = [['rustig', 'Rustig', [2, 3, 4, 5]], ['gewoon', 'Gewoon', null], ['fors', 'Fors', [3, 6, 9, 12]]];
const reeksTekst = l => l.map(komma).join(', ');

// Een getal met uitleg, wat de standaard is en (als je hem veranderde) een knop terug.
function instel(k, o) {
  const doos = h('div.b-inst'), lijn = h('p.b-std'), hulp = h('p'), toon = o.toon || (n => geld(n));
  doos.append(rondVeld({ label: o.label, pad: k, ...GR[k], voor: o.voor === undefined ? api.editie.munt : o.voor, achter: o.achter }), hulp, lijn);
  hulp.className = 'uitleg';
  volg(() => { hulp.textContent = o.uitleg(nuW(api.editie, k), api.editie); });
  volg(() => { const a = !gelijk(nuW(api.editie, k), std(k)); if (lijn.dataset.a === String(a)) return; lijn.dataset.a = a; vul(lijn, a ? h('span', {}, `Standaard is ${toon(std(k))}.`) : null, a ? h('button.b-link', { type: 'button', onclick: () => api.doe(o.label + ' teruggezet', e => { e[k] = kopie(std(k)); }) }, 'Zet terug') : null); });
  return doos;
}
// Een deel van de regels dat open en dicht kan; dicht zie je in een regel wat er nu geldt.
const openSectie = new Set();
function sectie(id, titel, kort_, ...in_) {
  const s = h('small'), d = h('details.uitklap.b-sectie', { open: openSectie.has(id), ontoggle: () => { if (d.isConnected) openSectie[d.open ? 'add' : 'delete'](id); } }, h('summary', {}, h('span', {}, h('h2', {}, titel), s), Maker.lijn('neer')), h('div.uitklap-in', {}, ...in_));
  volg(() => { s.textContent = kort_(api.editie); });
  return d;
}
// Vier oplopende getallen (huur bij 1 tot en met 4 slingers of voertuigen).
function vier(k, g, labels) {
  const fout = h('p.b-fout', { 'aria-live': 'polite' }), vak = h('div.b-vier');
  const maak = () => vul(vak, ...labels.map((l, n) => h('label', {}, l, getalInvoer({ waarde: () => api.editie[k][n], g, label: l, fout, zet: x => api.zet(k, api.editie[k].map((y, m) => m === n ? x : y)) }))));
  maak();
  // lager dan de vorige kan niet: dan trekken we de andere mee
  vak.addEventListener('change', ev => { const n = [...vak.querySelectorAll('input')].indexOf(ev.target), l = api.editie[k], m = l.map((y, j) => j < n ? Math.min(y, l[n]) : j > n ? Math.max(y, l[n]) : y); if (!gelijk(l, m)) { api.zet(k, m); maak(); fout.textContent = 'Meer moet ook meer opleveren, daarom zijn de andere getallen meegeschoven.'; } });
  return h('div', {}, vak, fout);
}
const tekstVan = (x, e) => typeof x === 'function' ? x(e) : x;
const KEUS = { troeven: ['Troef', 'troeven'], gebeurtenissen: ['Gebeurtenis', 'gebeurtenissen'] };
// een rij met naam, uitleg en een schakelaar per troef of gebeurtenis; de laatste uitzetten zet het geheel uit
function aanUit(soort, items, uitAlles) {
  const e = api.editie, aan = Maker.keuzeAan(soort);
  return h('div.b-aanuit', { role: 'group', 'aria-label': hoofd(KEUS[soort][1]) }, ...items.map(x => {
    const naam = tekstVan(x.naam, e), dood = x.id === 'cadeautjes' && !metTroef(e);
    return veld.schakel({ ico: x.ico, label: naam, uitleg: dood ? 'Doet niet mee, want je speelt zonder troeven.' : tekstVan(x.uitleg, e), vast: dood, merk: soort + ':' + x.id, waarde: !dood && aan.includes(x.id), zet: ja => {
      const l = Maker.KEUZES[soort].map(y => y.id).filter(id => id === x.id ? ja : aan.includes(id));
      if (!l.filter(id => id !== 'cadeautjes' || metTroef(e)).length) return uitAlles();
      api.doe(`${naam} ${ja ? 'aangezet' : 'uitgezet'}`, y => Maker.zetKeuze(soort, l, y));
    } });
  }));
}
// Cadeauregen geeft troeven, dus zonder troeven telt die niet mee
const telMee = (soort, e) => soort === 'gebeurtenissen' && !e.gebeurtenissen ? 0 : Maker.keuzeAan(soort, e).filter(id => id !== 'cadeautjes' || metTroef(e)).length;
const hoeveel = (soort, e) => { const n = telMee(soort, e), t = Maker.KEUZES[soort].length; return n === t ? `Alle ${t} doen mee` : `${n} van de ${t} ${n === 1 ? 'doet' : 'doen'} mee`; };
function troevenDeel() {
  const e = api.editie, aan = metTroef(e), l = Maker.KEUZES.troeven, uit = () => { api.doe('Troeven uitgezet', x => { x.troevenUit = l.map(y => y.id); }, { melding: 'Je speelt nu zonder troeven.' }); };
  return [veld.schakel({ label: 'Spelen met troeven', merk: 'troeven', waarde: aan, uitleg: 'Een troef is een kaartje in je hand dat je één keer mag inzetten. Iedereen begint met één, en je verdient er meer onderweg.', zet: ja => ja ? api.doe('Troeven aangezet', x => { delete x.troevenUit; }) : uit() }),
    ...(aan ? [h('h3', {}, 'Handig voor jezelf'), aanUit('troeven', l.filter(x => !x.plaag), uit), h('h3', {}, 'Om een ander te plagen'), aanUit('troeven', l.filter(x => x.plaag), uit),
      Maker.keuzeAan('troeven', e).includes('uitkoop') ? instel('uitkoopKeer', { label: 'Wat kost de Gouden handdruk?', voor: null, achter: 'keer', toon: n => komma(n) + ' keer', uitleg: n => `Voor een plek van ${geld(100)} krijgt de eigenaar dan ${geld(Math.ceil(100 * n))}.` }) : null,
      e.troevenUit ? knop('Zet alle troeven aan', () => api.doe('Alle troeven aangezet', x => { delete x.troevenUit; }), 'sec') : null]
      : [uitleg(`Niemand krijgt een troef: niet bij Start, niet bij de afwas en niet met een minispel. Een kaart die een troef geeft, geeft nu ${geld(50)}.`)])].filter(Boolean);
}
function gebeurtenisDeel() {
  const e = api.editie, n = telMee('gebeurtenissen', e), uit = () => { api.doe('Bijzondere rondes uitgezet', x => { x.gebeurtenissen = false; delete x.gebeurtenissenUit; }, { melding: 'Je speelt nu zonder bijzondere rondes.' }); };
  return [veld.schakel({ label: 'Elke ronde iets bijzonders', merk: 'gebeurtenissen', waarde: e.gebeurtenissen, uitleg: 'Vanaf ronde 2 verandert er elke ronde iets, voor één ronde. Het spel kiest wat.', zet: ja => ja ? api.doe('Bijzondere rondes aangezet', x => { x.gebeurtenissen = true; }) : uit() }),
    ...(e.gebeurtenissen ? [aanUit('gebeurtenissen', Maker.KEUZES.gebeurtenissen, uit), n && n < 4 ? let_(n === 1 ? 'Er is er maar één over. Die komt om de ronde.' : `Er zijn er maar ${n} over. Dan komt vaak hetzelfde voorbij, en soms is er een ronde zonder.`, 'let') : null,
      e.gebeurtenissenUit ? knop('Zet ze allemaal aan', () => api.doe('Alle gebeurtenissen aangezet', x => { delete x.gebeurtenissenUit; }), 'sec') : null] : [])].filter(Boolean);
}
function regelPunten(e) {
  const uit = [], doel = 'regels', prijzen = koop(e).map(i => e.vakken[i].prijs), f = e.upgradeFactor || [], loopt = l => l.every((x, i) => !i || x >= l[i - 1]);
  if (prijzen.length && e.startGeld < Math.min(...prijzen) * 2) uit.push({ ernst: 'fout', tekst: `Met ${geld(e.startGeld)} startgeld kan bijna niemand iets kopen. Verhoog het startgeld of verlaag de prijzen.`, doel });
  if (!e.maxRondes && !e.duurderPer) uit.push({ ernst: 'fout', tekst: 'Je speelt zonder vast aantal rondes en de huur wordt nooit hoger. Dan houdt het spel misschien niet op.', doel });
  if (!e.maxRondes && e.duurderPer && (e.startGeld > 3000 || e.salaris > 500 || e.duurderPer > 10)) uit.push({ ernst: 'let', tekst: 'Zo kan het spel erg lang duren. Kies een vast aantal rondes, of geef minder geld.', doel });
  if (f.some(x => x < 2) || !loopt(f)) uit.push({ ernst: 'let', tekst: `De huur met ${e.upgradeNaam || 'slinger'}s klopt niet: elke volgende moet meer opleveren, en minstens 2 keer de gewone huur.`, doel });
  if (e.gebeurtenissen && !telMee('gebeurtenissen', e)) uit.push({ ernst: 'let', tekst: 'Van de bijzondere rondes is alleen Cadeauregen over, en die doet zonder troeven niet mee. Er gebeurt dus niets bijzonders.', doel });
  if (!loopt(e.specialHuur || [])) uit.push({ ernst: 'let', tekst: 'De huur van voertuigen loopt niet op.', doel });
  return uit;
}
function tekenRegels(el) {
  const e = api.editie, up = e.upgradeNaam || 'slinger', kies = (naam, w) => api.doe(naam, x => { Object.assign(x, kopie(w)); });
  // hoe lang
  const tempo = TEMPO.map(t => { const w = tempoW(t); return optie(t[1], tekstVan(t[2]), Object.keys(w).every(k => e[k] === w[k]), () => kies(`Speelwijze: ${t[1]}`, w)); });
  const eind = [optie('Na een vast aantal rondes', 'Dan wint wie het meeste waard is.', e.maxRondes > 0, () => { if (!e.maxRondes) kies('Vast aantal rondes', { maxRondes: std('maxRondes') || 12 }); }),
    optie('Tot er één over is', 'Kan lang duren. Wie blut is, kijkt verder toe.', !e.maxRondes, () => { if (e.maxRondes) kies('Doorspelen tot er één over is', { maxRondes: 0, duurderPer: e.duurderPer || 8 }); })];
  const lengte = e.maxRondes ? [
    instel('maxRondes', { label: 'Aantal rondes', voor: null, achter: 'rondes', toon: n => n + ' rondes', uitleg: n => `Iedereen is ongeveer ${n} keer aan de beurt. Met 4 spelers zijn dat samen zo’n ${n * 4} beurten. De spelleider kan dit voor het begin nog veranderen.` }),
    instel('finaleHuur', { label: 'Huur in de laatste ronde', voor: null, achter: 'keer', toon: n => n + ' keer', uitleg: n => n === 1 ? 'De laatste ronde is een gewone ronde.' : `In de laatste ronde betaal je ${n} keer zoveel huur. Zo kan er op het eind nog van alles gebeuren.` })
  ] : [instel('duurderPer', { label: 'Huur gaat omhoog om de', voor: null, achter: 'rondes', toon: n => n + ' rondes', uitleg: n => `Elke ${n} rondes wordt alle huur hoger: eerst 2 keer, dan 4, dan 7 keer. Daardoor komt er een einde aan het spel. Lager = sneller klaar.` })];
  // slingers
  const fNu = FACTOR.find(f => gelijk(e.upgradeFactor, f[2] || std('upgradeFactor')));
  const slinger = FACTOR.map(f => { const w = f[2] || std('upgradeFactor'); return optie(f[1], `${reeksTekst(w)} keer de huur bij 1, 2, 3 en 4.`, fNu === f, () => kies(`${hoofd(up)}s: ${f[1]}`, { upgradeFactor: w })); });
  const vanaf = [['1', 'Eén plek', 'Meteen ophangen, veel actie.'], ['2', 'Twee plekken', 'Je moet eerst een beetje sparen.'], ['3', 'De hele kleur', 'Alleen als je alles van die kleur hebt.']].map(([n, t, u]) => optie(t, u, e.slingerVanaf === +n, () => kies(`${hoofd(up)}s vanaf ${t.toLowerCase()}`, { slingerVanaf: +n })));
  const KOOP = koop(e), gem = Math.round(KOOP.reduce((s, i) => s + e.vakken[i].prijs, 0) / (KOOP.length || 1)) || 100;
  const alles = h('div.b-h');
  volg(() => { const n = anders(api.editie).length; if (alles.dataset.n === String(n)) return; alles.dataset.n = n;
    vul(alles, n ? let_(`Je hebt ${n} ${n === 1 ? 'regel' : 'regels'} veranderd.`, 'goed') : let_('Alles staat op de standaard. Daarmee speelt het spel goed; je hoeft hier niets te doen.', 'goed'),
      n ? knop('Alle regels terug naar standaard', () => api.doe('Alle regels teruggezet', x => { REGEL.filter(k => k in x).forEach(k => { if (k.endsWith('Uit')) delete x[k]; else x[k] = kopie(std(k)); }); }, { melding: true }), 'sec') : null); });
  el.append(alles,
    blok('Hoe lang wil je spelen?', 'Kies een speelwijze. Je kunt daarna alles nog los aanpassen.', h('div.b-kies3', {}, ...tempo)),
    blok('Wanneer is het spel klaar?', null, h('div.b-kies3', {}, ...eind), ...lengte),
    h('h2', {}, 'Alles los instellen'),
    sectie('geld', 'Geld van de spelers', x => `Begin met ${geld(x.startGeld)}, langs Start ${geld(x.salaris)}`,
      instel('startGeld', { label: 'Startgeld', uitleg: n => `Hiermee begint iedereen. Genoeg voor ongeveer ${Math.max(0, Math.floor(n / gem))} plekken.` }),
      instel('salaris', { label: 'Langs Start', uitleg: (n, x) => n ? 'Dit krijg je elke keer dat je langs Start komt.' : metTroef(x) ? 'Je krijgt geen geld bij Start, alleen een troef.' : 'Je krijgt niets bij Start.' }),
      instel('steun', { label: 'Extra voor wie achterloopt', uitleg: n => n ? 'Wie het minste waard is, krijgt dit erbij als die langs Start komt.' : 'Niemand krijgt extra hulp.' }),
      e.maxRondes ? instel('doorstart', { label: 'Opnieuw beginnen als je blut bent', uitleg: () => 'Wie niet meer kan betalen, raakt de plekken kwijt en speelt verder met dit bedrag. Zo ligt niemand eruit.' }) : null),
    sectie('pot', 'Cadeaupot en afwas', x => `Pot begint met ${geld(x.potStart)}, afwas afkopen ${geld(x.afkoop)}`,
      instel('potStart', { label: 'Begin van de cadeaupot', uitleg: n => n ? 'Zoveel zit er al in de pot als het spel begint, en opnieuw nadat iemand hem wint.' : 'De pot begint leeg.' }),
      instel('afkoop', { label: 'Afwas afkopen', uitleg: () => 'Wie moet afwassen slaat een beurt over, of betaalt dit bedrag aan de cadeaupot.' })),
    sectie('slinger', `${hoofd(up)}s ophangen`, x => `Vanaf ${x.slingerVanaf === 3 ? 'de hele kleur' : x.slingerVanaf + (x.slingerVanaf === 1 ? ' plek' : ' plekken')}, huur ${reeksTekst(x.upgradeFactor)} keer`, uitleg(`Een ${up} hang je op bij je eigen plek. Dan betaalt een ander meer huur.`),
      h('h3', {}, 'Hoeveel plekken van een kleur heb je nodig?'), h('div.b-kies3', {}, ...vanaf),
      h('h3', {}, 'Hoeveel hoger wordt de huur?'), h('div.b-kies3', {}, ...slinger),
      uitklap('Zelf de getallen kiezen', uitleg(`Hoeveel keer de gewone huur betaal je bij 1, 2, 3 en 4 ${up}s?`), vier('upgradeFactor', GR.factor, ['Bij 1', 'Bij 2', 'Bij 3', 'Bij 4'])),
      h('p', {}, h('button.b-link', { type: 'button', onclick: () => api.naar('bord/prijzen') }, `Wat een ${up} kost, stel je in bij Het bord`))),
    sectie('voertuig', 'Huur van voertuigen', x => x.specialHuur.map(geld).join(', '), uitleg('Zoveel betaal je aan iemand met 1, 2, 3 of 4 voertuigen.'), vier('specialHuur', GR.voertuig, ['Bij 1', 'Bij 2', 'Bij 3', 'Bij 4'])),
    sectie('troeven', 'Troeven', x => metTroef(x) ? hoeveel('troeven', x) : 'Zonder troeven', ...troevenDeel()),
    sectie('extra', 'Bijzondere rondes', x => x.gebeurtenissen ? hoeveel('gebeurtenissen', x) : 'Zonder bijzondere rondes', ...gebeurtenisDeel()),
    sectie('veiling', 'Veiling en minispellen', x => `${x.veilTijd} tellen bedenktijd bij een veiling`,
      'veilTijd' in e ? instel('veilTijd', { label: 'Bedenktijd bij een veiling', voor: null, achter: 'tellen', toon: n => n + ' tellen', uitleg: n => `Koopt iemand een plek niet, dan mag iedereen bieden. Biedt er ${n} tellen niemand, dan is de veiling klaar.` }) : null,
      h('p', {}, h('button.b-link', { type: 'button', onclick: () => api.naar('quiz') }, 'Hoe vaak een minispel komt, stel je in bij Quiz en minispellen'))));
}
Maker.onderdeel({
  id: 'regels', titel: 'Spelregels en geld', ico: '💰', groep: 'Zo speel je het', kort: 'Hoe lang je speelt en om hoeveel geld het gaat',
  status(e) { const n = anders(e).length; return { deel: n ? 1 : 0, klaar: n > 0, tekst: `${e.maxRondes ? e.maxRondes + ' rondes' : 'Tot er één over is'}, ${n ? n + ' aangepast' : 'standaard'}` }; },
  punten: regelPunten,
  teken(el) { bij = []; tekenRegels(el); },
  naWijziging() { bij.forEach(f => f()); },
  voorbeeld(el, a) {
    const e = a.editie, st = waar(e, w => w.type === 'straat'), i = inKleur(e, 'C')[0] ?? st[Math.floor(st.length / 2)], v = e.vakken[i] || { naam: 'een plek', prijs: 100, huur: 15 }, r = (t, w) => h('tr', {}, h('td', {}, t), h('td', {}, w)), f = e.upgradeFactor, slot = e.maxRondes ? e.finaleHuur : 1;
    el.append(h('div.stapel', {}, blok('Zo speelt het', null, h('table.b-som', {}, r('Iedereen begint met', geld(e.startGeld)), r('Langs Start', '+' + geld(e.salaris)), r('In de cadeaupot', geld(e.potStart)), r('Het spel duurt', e.maxRondes ? e.maxRondes + ' rondes' : 'tot er één over is'), ...[['Troeven', 'troeven'], ['Bijzondere rondes', 'gebeurtenissen']].map(([naam, s]) => { const n = telMee(s, e); return r(naam, !n ? 'geen' : n === 1 ? '1 soort' : n + ' soorten'); }))),
      blok('Voorbeeld: ' + v.naam, `Kopen kost ${geld(v.prijs)}. Wat betaalt een ander?`, h('table.b-som', {}, r('Gewoon', geld(v.huur)), r('Hele kleur', geld(v.huur * 2)), r('Met 1 ' + (e.upgradeNaam || 'slinger'), geld(Math.round(v.huur * f[0]))), r(`Met 4 ${e.upgradeNaam || 'slinger'}s`, geld(Math.round(v.huur * f[3]))), slot > 1 ? r('En dat in de laatste ronde', geld(Math.round(v.huur * f[3]) * slot)) : null))));
  }
});
})();
