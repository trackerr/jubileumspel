'use strict';
// Jubileumspel - minispellen. Iedereen speelt tegelijk op het eigen toestel; de spelleider telt de scores.
// Gebruik: Minispel.toon(el, mini, { ik, spelers, kleuren, klaar, host, verder }) bij elke nieuwe stand, en Minispel.weg(el).
// Verloop: begin (naam, uitleg, 3-2-1) -> spel -> eigen score -> wachten op de rest -> uitslag. mini.duur telt begin en spel samen.
// Tekst uit de stand gaat altijd via textContent; html hieronder komt alleen uit vaste teksten in dit bestand.
window.Minispel = (() => {
  const NAVY = '#263453', KLEUR = { zalm: '#e8776a', zand: '#ecc66e', salie: '#99c0a5', blauw: '#91b5cd', lila: '#b79ad1', oranje: '#f0a34e', creme: '#f5f1e6' };
  const RIJ = [KLEUR.zalm, KLEUR.zand, KLEUR.salie, KLEUR.blauw, KLEUR.lila, KLEUR.oranje];
  const SPELERS = ['#dd5f52', '#2f8f83', '#e59a2f', '#4a7fc1', '#8a68bd', '#6c9f45'];

  // ---------------------------------------------------------------- hulpjes
  const maak = (tag, cls, tekst) => { const e = document.createElement(tag); if (cls) e.className = cls; if (tekst != null) e.textContent = tekst; return e; };
  const teken = (cls, svg) => { const e = maak('div', cls); e.innerHTML = svg; e.setAttribute('aria-hidden', 'true'); return e; };   // alleen vaste tekeningen
  const knop = (cls, tekst) => { const b = maak('button', cls, tekst); b.type = 'button'; return b; };
  const klem = (x, a, b) => Math.max(a, Math.min(b, x));
  const heel = x => klem(Math.round(+x) || 0, 0, 100);
  const heeft = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const tril = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  const rustig = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  // vaste toevalsreeks uit de seed: op elk toestel dezelfde; per doel een eigen reeks
  function reeks(seed, doel) {
    let h = 2166136261;
    for (const c of seed + '|' + doel) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const plaatje = (naam, cls) => { const i = maak('img', cls); i.src = 'img/vak/' + naam + '.webp'; i.alt = ''; i.draggable = false; return i; };
  const bedrag = n => ((window.SPEL && window.SPEL.munt) || '€') + n;

  // geheugen per spelbeurt, zodat herladen het spel niet opnieuw laat beginnen
  const intern = new Map(), gestuurd = new Set();   // gestuurd: op deze pagina al ingeleverd
  const lees = k => { let w = intern.get(k); if (!w) try { w = JSON.parse(sessionStorage.getItem(k)); } catch (e) {} return w && typeof w === 'object' ? w : null; };
  function bewaar(k, w) {
    intern.set(k, w);
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) { const s = sessionStorage.key(i); if (s.startsWith('ms:') && s !== k) sessionStorage.removeItem(s); }
      sessionStorage.setItem(k, JSON.stringify(w));
    } catch (e) {}
  }

  // ---------------------------------------------------------------- tekeningen
  const PION = '<svg viewBox="0 0 60 92"><g class="ms-hoed"><path d="M30 4 43 29a28 9 0 0 1-26 0z" fill="#ecc66e" stroke="#263453" stroke-width="3" stroke-linejoin="round"/><path d="m24.500 15 13 5M20 24l14 5" stroke="#e8776a" stroke-width="4"/><circle cx="30" cy="5" r="4" fill="#91b5cd" stroke="#263453" stroke-width="2.500"/></g>'
    + '<path d="M30 25a13 13 0 0 0-8.500 22.800c-2.600.8-3.900 2.600-3.900 5.200h6.600c-.4 9-4 15-10.600 19.500-1.800 1.200-2.600 2.800-2.600 5V84a4 4 0 0 0 4 4h30a4 4 0 0 0 4-4v-6.500c0-2.200-.8-3.800-2.600-5C39.800 68 36.200 62 35.800 53h6.600c0-2.600-1.300-4.400-3.900-5.200A13 13 0 0 0 30 25z" fill="var(--p)" stroke="#263453" stroke-width="3" stroke-linejoin="round"/><path d="M22.500 36a8 8 0 0 1 5-5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/></svg>';
  const VINK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.500" fill="#99c0a5" stroke="#263453" stroke-width="2"/><path d="m7.200 12.400 3.200 3.200 6.400-7" fill="none" stroke="#263453" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // glazuur dat over de voorrand druipt: korte dikke lijnen langs de onderste helft van de bovenkant
  const DRUIP = (() => {
    const p = [22, 48, 76, 108, 140, 172, 206, 238, 268, 298, 324, 342].map((x, i) => [x, 195 + 118 * Math.sqrt(1 - ((x - 180) / 168) ** 2) - 8, [22, 38, 26, 44, 24, 36, 48, 26, 40, 24, 36, 20][i]]);
    const lijn = (kl, w) => '<path d="' + p.map(([x, y, l]) => 'M' + x + ' ' + y.toFixed(0) + 'v' + l).join('') + '" fill="none" stroke="' + kl + '" stroke-width="' + w + '" stroke-linecap="round"/>';
    return lijn('#263453', 25) + lijn('#f08f80', 17);
  })();
  const TAART = '<svg viewBox="0 0 360 430"><g stroke="#263453" stroke-width="4" stroke-linejoin="round">'
    + '<ellipse cx="180" cy="350" rx="176" ry="70" fill="#91b5cd"/><ellipse cx="180" cy="342" rx="176" ry="70" fill="#dcebf2"/>'
    + '<path d="M12 195v112c0 60 75 100 168 100s168-40 168-100V195z" fill="#ecc66e"/>'
    + '<path d="M12 252c0 58 75 98 168 98s168-40 168-98v30c0 58-75 98-168 98S12 340 12 282z" fill="#99c0a5"/>'
    + '</g>' + DRUIP + '<g stroke="#263453" stroke-width="4">'
    + '<ellipse cx="180" cy="195" rx="168" ry="118" fill="#f08f80"/><ellipse cx="180" cy="193" rx="150" ry="101" fill="#fbeee0" stroke-width="3"/></g>'
    + '<g fill="none" stroke-width="5" stroke-linecap="round"><path d="m108 160 7 5M250 152l-6 6M176 142l8 2" stroke="#91b5cd"/><path d="m82 226 8-3M212 232l7 4M146 270l7-3" stroke="#e8776a"/><path d="m142 214 5 6M284 222l-6 5M218 272l-7-2" stroke="#99c0a5"/></g></svg>';
  const KAARS = '<svg viewBox="0 0 62 80"><ellipse cx="31" cy="76" rx="12" ry="3.500" fill="#26345322"/><rect x="24" y="35" width="14" height="41" rx="3" fill="var(--k)" stroke="#263453" stroke-width="3"/><path d="m25.500 50 11-7M25.500 62l11-7M25.500 73l11-6" stroke="#fff" stroke-width="3.500" stroke-opacity=".85"/><path class="ms-pit" d="M31 35v-7" stroke="#263453" stroke-width="3" stroke-linecap="round"/>'
    + '<g class="ms-vlam"><path d="M31 3c8 9 11 14 11 19a11 11 0 0 1-22 0C20 17 27 13 31 3z" fill="#e8776a" stroke="#263453" stroke-width="3" stroke-linejoin="round"/><path d="M31 14c4 4 5.500 6.500 5.500 9.500a5.500 5.500 0 0 1-11 0c0-3 3-5 5.500-9.500z" fill="#ecc66e"/></g>'
    + '<g class="ms-rook" fill="none" stroke="#6d7894" stroke-width="3" stroke-linecap="round"><path d="M31 25c-7-5 6-8 0-14s4-7 1-10"/></g></svg>';
  const boog = (a, b, r1, r2) => { const p = (g, r) => { const w = (g - 90) * Math.PI / 180; return (180 + r * Math.cos(w)).toFixed(1) + ' ' + (205 + r * Math.sin(w)).toFixed(1); }; return 'M' + p(a, r2) + 'A' + r2 + ' ' + r2 + ' 0 0 1 ' + p(b, r2) + 'L' + p(b, r1) + 'A' + r1 + ' ' + r1 + ' 0 0 0 ' + p(a, r1) + 'z'; };
  const HOEK = 76;
  const METER = (() => {
    const z = [[-1, -.55, 'zalm'], [-.55, -.25, 'zand'], [-.25, -.06, 'salie'], [-.06, .06, 'oranje'], [.06, .25, 'salie'], [.25, .55, 'zand'], [.55, 1, 'zalm']];
    return '<svg viewBox="0 0 360 262"><path d="' + boog(-84, 84, 0, 182) + '" fill="#f5f1e6" stroke="#263453" stroke-width="4" stroke-linejoin="round"/>'
      + z.map(([a, b, k]) => '<path d="' + boog(a * HOEK, b * HOEK, k === 'oranje' ? 98 : 108, 168) + '" fill="' + KLEUR[k] + '" stroke="#263453" stroke-width="3" stroke-linejoin="round"/>').join('')
      + '<path d="m180 46 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#fff" stroke="#263453" stroke-width="2.500" stroke-linejoin="round"/>'
      + '<g class="ms-wijzer"><path d="M172 205 180 52l8 153z" fill="#2b3a5c" stroke="#263453" stroke-width="3" stroke-linejoin="round"/></g>'
      + '<circle cx="180" cy="205" r="22" fill="#e8776a" stroke="#263453" stroke-width="4"/><circle cx="180" cy="205" r="8" fill="#f5f1e6" stroke="#263453" stroke-width="3"/>'
      + '<path d="M92 240h176l14 18H78z" fill="#91b5cd" stroke="#263453" stroke-width="4" stroke-linejoin="round"/></svg>';
  })();
  const BALLON = '<svg viewBox="0 0 360 440"><g stroke="#263453" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M180 332v46c0 40 96 34 112 34" fill="none" stroke-width="12"/><path d="M180 332v46c0 40 96 34 112 34" fill="none" stroke="#99c0a5" stroke-width="5"/>'
    + '<ellipse cx="308" cy="424" rx="44" ry="10" fill="#91b5cd"/><g class="ms-hendel"><path d="M308 350v-52" stroke-width="7"/><rect x="278" y="284" width="60" height="16" rx="8" fill="#e8776a"/></g><rect x="291" y="336" width="34" height="84" rx="6" fill="#ecc66e"/><path d="M291 354h34M291 402h34" stroke-width="3"/></g>'
    + '<g class="ms-bol"><g stroke="#263453" stroke-width="4" stroke-linejoin="round"><path d="M180 316 168 336h24z" fill="#e8776a" vector-effect="non-scaling-stroke"/>'
    + '<path d="M180 318C122 300 72 240 72 172 72 105 120 60 180 60s108 45 108 112c0 68-50 128-108 146z" fill="var(--b,#e8776a)" vector-effect="non-scaling-stroke"/></g><path d="M100 160c2-34 22-58 50-66" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="12" stroke-linecap="round"/>'
    + '<g class="ms-gezicht"><g fill="#fff" stroke="#263453" stroke-width="5"><ellipse class="ms-oog" cx="146" cy="176" rx="17" ry="20"/><ellipse class="ms-oog" cx="214" cy="176" rx="17" ry="20"/></g><g class="ms-pupil" fill="#263453"><circle cx="148" cy="180" r="7"/><circle cx="212" cy="180" r="7"/></g>'
    + '<g fill="none" stroke="#263453" stroke-width="7" stroke-linecap="round"><path class="ms-m1" d="M154 222q26 24 52 0"/><path class="ms-m2" d="M158 230h44"/><g class="ms-m3"><ellipse cx="180" cy="236" rx="15" ry="20" fill="#7b3b3b"/><path d="m126 142 26-12M234 142l-26-12"/></g></g>'
    + '<path class="ms-zweet" d="M252 132c8 10 11 15 11 20a11 11 0 0 1-22 0c0-5 5-10 11-20z" fill="#91b5cd" stroke="#263453" stroke-width="4"/></g></g></svg>';
  const FLARD = '<svg viewBox="0 0 40 40"><path d="M6 8c10-8 24-4 30 6-10 2-10 10-6 20C18 36 4 24 6 8z" fill="#e8776a" stroke="#263453" stroke-width="3" stroke-linejoin="round"/></svg>';
  const KNAL = '<svg viewBox="0 0 300 220"><path d="m150 8 26 42 48-30-6 52 70-4-46 42 50 34-62 10 18 50-58-20-24 30-30-32-50 26 6-50-68 2 40-40-54-32 66-10-18-52 60 26z" fill="#ecc66e" stroke="#263453" stroke-width="6" stroke-linejoin="round"/><text x="150" y="132" text-anchor="middle" font-size="58" font-weight="900" fill="#263453" font-family="inherit">KNAL!</text></svg>';

  // ---------------------------------------------------------------- de vijf spellen
  // bouw(x) tekent het spel in x.toneel en geeft { opTijd } terug: de score als de tijd op is.
  // x.demo = toeschouwer: het spel speelt zichzelf, zonder iets te verklappen of in te leveren.
  const SPELLEN = {
    quiz: {
      naam: 'Feestquiz', uitleg: 'Tik op het goede antwoord. Hoe sneller, hoe meer punten.', ico: 'microfoon', kleur: KLEUR.blauw,
      grap: s => s ? '' : 'Antwoord staat vast. Nu spannend kijken.',
      bouw(x) {
        const { blok, knoppen } = quizBord(x.mini.data, x.demo);
        x.toneel.append(blok);
        let gekozen = false;
        const kies = i => {
          if (gekozen || x.demo || !knoppen[i]) return; gekozen = true;
          knoppen.forEach((b, j) => { b.disabled = true; b.classList.add(j === i ? 'ms-mijn' : 'ms-dof'); });
          const deel = klem(1 - (x.tijd() - 800) / Math.max(1, x.T - 800), 0, 1);
          tril(30); x.onthou({ keuze: i });
          x.klaar(i === +x.mini.data.goed ? 50 + 50 * deel : 0, 900);
        };
        knoppen.forEach((b, i) => x.tik(b, () => kies(i), true));
        x.toets(e => { const i = '1234'.indexOf(e.key) >= 0 ? +e.key - 1 : 'abcd'.indexOf(e.key.toLowerCase()); if (e.key.length === 1 && i >= 0 && knoppen[i]) { kies(i); return true; } });
        return { opTijd: () => 0 };
      }
    },

    kaarsjes: {
      naam: 'Kaarsjes uit!', uitleg: 'Tik alle kaarsjes uit. Pas op: sommige gaan stiekem weer aan.', ico: 'taart', kleur: KLEUR.zalm,
      grap: s => s >= 90 ? 'Wat een longen!' : s >= 60 ? 'Alles uit, en nauwelijks gespuugd.' : s > 25 ? 'Er brandt nog wat. Sfeervol, toch?' : 'De brandweer is onderweg.',
      bouw(x) {
        const kop = maak('div', 'ms-teller'), scene = maak('div', 'ms-scene ms-taart'), r = x.reeks('kaars');
        const plek = [...[72, 144, 216, 288].map(a => [a, 128]), ...[48, 114, 180, 246, 312].map(a => [a, 204]), ...[78, 146, 214, 282].map(a => [a, 280])];
        const LETTERS = ['KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyC', 'KeyV', 'KeyB', 'KeyN'];
        scene.append(teken('ms-tek', TAART));
        const k = plek.map(([a, b], i) => {
          const el = knop('ms-kaars'), aan = maak('span', 'ms-toets', LETTERS[i][3]);
          el.style.cssText = 'left:' + (a - 31) / 3.6 + '%;top:' + (b - 80) / 4.3 + '%';
          el.style.setProperty('--k', RIJ[(i * 2 + (i > 6 ? 1 : 0)) % 6]); el.style.setProperty('--v', (i * 137 % 100) / 100 * -1.1 + 's');
          el.append(teken('ms-tek', KAARS), aan); scene.append(el);
          return { el, aan: true, weer: [] };
        });
        // welke kaarsen terugkomen en na hoeveel tijd staat vooraf vast
        const volg = k.map((_, i) => i).map(i => [r(), i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
        volg.slice(0, 5).forEach((i, n) => { k[i].weer.push(600 + r() * 1100); if (!n) k[i].weer.push(900 + r() * 900); });
        const totaal = k.reduce((s, c) => s + 1 + c.weer.length, 0);
        let gedaan = 0;
        const tel = () => {
          const n = k.filter(c => c.aan).length;
          kop.textContent = x.demo ? 'Wie heeft de langste adem?' : n ? 'Nog ' + n + (n === 1 ? ' kaarsje' : ' kaarsjes') : gedaan < totaal ? 'Wacht... er smeult nog iets' : 'Alles uit!';
          k.forEach((c, i) => c.el.setAttribute('aria-label', 'Kaarsje ' + (i + 1) + (c.aan ? ', brandt' : ', uit')));
        };
        const blaas = c => {
          if (!c.aan) return;
          c.aan = false; gedaan++; tril(12); c.el.classList.remove('ms-terug'); c.el.classList.add('ms-uit');
          const t = c.weer.shift();
          if (t || x.demo) {
            c.el.classList.add('ms-smeult');
            x.na(t || 1500 + Math.random() * 1500, () => { c.aan = true; c.el.classList.remove('ms-uit', 'ms-smeult'); c.el.classList.add('ms-terug'); tril([8, 30, 8]); tel(); });
          }
          tel();
          if (!x.demo && gedaan === totaal) x.klaar(60 + 40 * Math.min(1, (1 - x.tijd() / x.T) / .55), 700);
        };
        if (x.demo) x.elke(330, () => { const a = k.filter(c => c.aan); if (a.length > 4) blaas(a[Math.floor(Math.random() * a.length)]); });
        else {
          k.forEach(c => x.tik(c.el, () => blaas(c)));
          x.toets(e => { const i = LETTERS.indexOf(e.code); if (i >= 0) { blaas(k[i]); return true; } });
        }
        tel(); x.toneel.append(kop, scene);
        return { opTijd: () => 60 * (k.filter(c => !c.aan && !c.weer.length && !c.el.classList.contains('ms-smeult')).length / k.length) };
      }
    },

    stop: {
      naam: 'Stop de wijzer', uitleg: 'Stop de wijzer precies op de ster. Drie pogingen, steeds sneller.', ico: 'klok', kleur: KLEUR.zand,
      grap: s => s >= 90 ? 'Een vaste hand. Verdacht vast.' : s >= 60 ? 'Dat zat er dichtbij.' : s >= 25 ? 'De wijzer was gewoon te laat.' : 'Eerst nog een kop koffie.',
      bouw(x) {
        const kop = maak('div', 'ms-teller'), scene = maak('div', 'ms-scene ms-meter'), stand = maak('div', 'ms-pogingen'), stop = knop('ms-groot ms-stopknop', 'STOP');
        scene.append(teken('ms-tek', METER));
        const roep = maak('div', 'ms-roep'); scene.append(roep);
        const vakjes = [0, 1, 2].map(i => { const v = maak('span', 'ms-poging', String(i + 1)); stand.append(v); return v; });
        x.toneel.append(kop, scene, stand); if (!x.demo) x.toneel.append(stop);
        const wijzer = scene.querySelector('.ms-wijzer'), r = x.reeks('stop');
        const poging = [2300, 1650, 1200].map(p => ({ p, f: r() * .5 - .25, richting: r() < .5 ? -1 : 1 }));
        const max = (x.T - 2 * 1000) / 3;
        let n = 0, t0 = 0, loopt = false, som = 0;
        const plaats = () => { const a = poging[n]; return a.richting * Math.sin((performance.now() - t0) / a.p * 2 * Math.PI + a.f - Math.PI / 2); };
        const zet = d => wijzer.setAttribute('transform', 'rotate(' + (d * HOEK).toFixed(2) + ' 180 205)');
        const begin = () => {
          t0 = performance.now(); loopt = true; roep.className = 'ms-roep'; stop.disabled = false;
          kop.textContent = ['Poging 1: rustig aan', 'Poging 2: iets vlotter', 'Poging 3: volle vaart'][n];
          vakjes.forEach((v, i) => v.classList.toggle('ms-nu', i === n));
          const b = n; x.na(x.demo ? 1800 + Math.random() * 1500 : max, () => { if (loopt && n === b) druk(!x.demo); });
        };
        const druk = gemist => {
          if (!loopt) return; loopt = false; stop.disabled = true;
          const d = plaats(), a = Math.abs(d), w = [33, 33, 34][n]; zet(d);
          const pt = gemist ? 0 : Math.round(w * (a <= .06 ? 1 : Math.pow(Math.max(0, 1 - (a - .06) / .74), 1.6)));
          som += pt; vakjes[n].textContent = x.demo ? '' : '+' + pt; vakjes[n].classList.add(a <= .25 && !gemist ? 'ms-raak' : 'ms-mis');
          roep.textContent = gemist ? 'Te laat!' : a <= .06 ? 'In de roos!' : a <= .25 ? 'Heel dichtbij!' : a <= .55 ? 'Net niet...' : 'Mis!';
          roep.className = 'ms-roep ms-op'; x.zeg(roep.textContent + (x.demo ? '' : ' ' + pt + ' punten'));
          tril(a <= .06 && !gemist ? [40, 40, 90] : 35); n++;
          if (n < 3) x.na(1000, begin);
          else if (x.demo) x.na(1400, () => { n = 0; vakjes.forEach((v, i) => { v.className = 'ms-poging'; v.textContent = String(i + 1); }); begin(); });
          else x.klaar(som, 1000);
        };
        x.lus(() => { if (loopt) zet(plaats()); });
        if (!x.demo) { x.tik(stop, () => druk()); x.toets(e => { if (e.key === ' ' || e.key === 'Enter') { druk(); return true; } }); }
        begin();
        return { opTijd: () => som };
      }
    },

    onthoud: {
      naam: 'Onthoud het feest', uitleg: 'Kijk welke plaatjes oplichten en tik ze in dezelfde volgorde na.', ico: 'herinnering', kleur: KLEUR.lila,
      grap: s => s >= 90 ? 'Een olifant is er niks bij.' : s >= 60 ? 'Scherp! En dat na de taart.' : s >= 25 ? 'Wat was de vraag ook alweer?' : 'Morgen weer een dag.',
      bouw(x) {
        const DING = [['taart', 'Taart', 'zalm'], ['p-ballon', 'Ballon', 'blauw'], ['verrassing', 'Cadeau', 'salie'], ['p-hoed', 'Feesthoed', 'zand'], ['dans', 'Muziek', 'lila'], ['p-ster', 'Ster', 'oranje']];
        const kop = maak('div', 'ms-teller'), rij = maak('div', 'ms-stippen'), bord = maak('div', 'ms-scene ms-dingen'), r = x.reeks('onthoud');
        const teg = DING.map(([p, naam, kl], i) => { const b = knop('ms-ding'); b.style.setProperty('--k', KLEUR[kl]); b.setAttribute('aria-label', naam); b.append(plaatje(p), maak('span', 'ms-toets', String(i + 1))); bord.append(b); return b; });
        x.toneel.append(kop, rij, bord);
        const lijst = []; while (lijst.length < 7) { const i = Math.floor(r() * 6); if (i !== lijst[lijst.length - 1]) lijst.push(i); }
        const PUNT = [0, 0, 20, 40, 60, 80, 100];     // punten na een reeks van zoveel
        let len = 2, bij = 0, mag = false, punten = 0, goedTot = 0;
        const flits = (i, ms, cls) => { teg[i].classList.remove('ms-aan', 'ms-fout'); void teg[i].offsetWidth; teg[i].classList.add(cls || 'ms-aan'); x.na(ms, () => teg[i].classList.remove(cls || 'ms-aan')); };
        const stippen = () => { rij.textContent = ''; for (let i = 0; i < len; i++) rij.append(maak('i', i < bij ? 'ms-vol' : '')); };
        const toonReeks = () => {
          mag = false; bij = 0; bord.classList.add('ms-kijk'); stippen(); kop.textContent = 'Kijk goed...';
          const stap = Math.max(330, 520 - len * 32);
          if (x.demo) for (let i = 0; i < lijst.length; i++) lijst[i] = Math.floor(Math.random() * 6);
          for (let i = 0; i < len; i++) x.na(350 + i * stap, () => flits(lijst[i], stap - 90));
          x.na(350 + len * stap, () => {
            if (x.demo) { len = len > 4 ? 2 : len + 1; x.na(900, toonReeks); return; }
            mag = true; bord.classList.remove('ms-kijk'); kop.textContent = 'Nu jij!'; x.zeg('Nu jij');
          });
        };
        const druk = i => {
          if (!mag) return;
          if (i !== lijst[bij]) {
            mag = false; tril([60, 40, 60]); flits(i, 450, 'ms-fout'); kop.textContent = 'Oeps! Nog een keer kijken'; x.zeg('Fout, kijk nog een keer');
            x.na(700, toonReeks); return;
          }
          tril(12); flits(i, 200); bij++; stippen();
          goedTot = Math.max(goedTot, punten + (PUNT[len] - PUNT[len - 1]) * bij / len * .8);
          if (bij < len) return;
          mag = false; punten = goedTot = PUNT[len]; kop.textContent = 'Goed zo!'; x.zeg('Goed'); bord.classList.add('ms-juich'); x.na(400, () => bord.classList.remove('ms-juich'));
          if (len === 6) return x.klaar(100, 700);
          len++; x.na(500, toonReeks);
        };
        if (!x.demo) { teg.forEach((b, i) => x.tik(b, () => druk(i))); x.toets(e => { if (e.key.length === 1 && '123456'.indexOf(e.key) >= 0) { druk(+e.key - 1); return true; } }); }
        toonReeks();
        return { opTijd: () => goedTot };
      }
    },

    ballon: {
      naam: 'Pomp de ballon', uitleg: 'Groter is meer punten, maar knapt hij, dan krijg je niets.', ico: 'p-ballon', kleur: KLEUR.oranje,
      grap: s => s >= 80 ? 'Stalen zenuwen!' : s >= 45 ? 'Een ballon om trots op te zijn.' : s > 0 ? 'Veilig gespeeld. Heel veilig.' : 'Daar ging hij. En de punten ook.',
      bouw(x) {
        const kop = maak('div', 'ms-teller'), scene = maak('div', 'ms-scene ms-ballon'), rij = maak('div', 'ms-knoppen'), pomp = knop('ms-groot ms-pompknop', 'Pomp!'), stop = knop('ms-groot ms-houknop', 'Zo is het mooi');
        scene.append(teken('ms-tek', BALLON)); stop.disabled = true;
        x.toneel.append(kop, scene); if (!x.demo) { rij.append(pomp, stop); x.toneel.append(rij); }
        const bol = scene.querySelector('.ms-bol'), hendel = scene.querySelector('.ms-hendel');
        const grens = () => x.demo ? 10 + Math.floor(Math.random() * 14) : knapPunt(x.mini.seed);
        let n = 0, knap = grens(), uit = false, laatst = 0;
        const teken2 = () => {
          const s = .3 + .8 * Math.pow(n / 25, .75);
          bol.style.transform = 'scale(' + s.toFixed(3) + ')';
          scene.dataset.stemming = n < 8 ? 'blij' : n < 15 ? 'twijfel' : 'paniek';
          bol.style.setProperty('--b', n < 8 ? '#e8776a' : n < 15 ? '#ec8b72' : '#f2a08a');
          kop.textContent = x.demo ? (n < 15 ? 'Hoe ver durven ze?' : 'O jee...') : n ? n * 4 + ' punten' : 'Pompen maar';
        };
        const duw = () => {
          if (uit || performance.now() - laatst < 110) return; laatst = performance.now();
          n++; hendel.classList.remove('ms-duw'); void hendel.getBoundingClientRect(); hendel.classList.add('ms-duw');
          if (n >= knap) {
            uit = true; tril([120, 40, 200]); scene.classList.add('ms-geknapt'); kop.textContent = 'KNAL!'; x.zeg('De ballon is geknapt');
            for (let i = 0; i < 9; i++) { const f = teken('ms-flard', FLARD); f.style.setProperty('--h', i * 40 + 'deg'); f.style.setProperty('--a', 110 + i * 53 % 70 + 'px'); scene.append(f); }
            scene.append(teken('ms-knal', KNAL)); pomp.disabled = stop.disabled = true;
            if (x.demo) x.na(1900, opnieuw); else x.klaar(0, 1500);
            return;
          }
          tril(n < 8 ? 10 : n < 15 ? 18 : [15, 20, 25]); stop.disabled = false; teken2();
        };
        const hou = () => { if (uit || !n) return; uit = true; pomp.disabled = stop.disabled = true; scene.classList.add('ms-gered'); scene.dataset.stemming = 'blij'; tril([20, 30, 60]); if (x.demo) x.na(1900, opnieuw); else { kop.textContent = 'Gered: ' + n * 4 + ' punten'; x.klaar(n * 4, 1200); } };
        const opnieuw = () => { scene.className = 'ms-scene ms-ballon'; scene.querySelectorAll('.ms-flard,.ms-knal').forEach(e => e.remove()); n = 0; uit = false; knap = grens(); teken2(); };
        if (x.demo) x.elke(420, () => { if (n > 12 && Math.random() < .08) hou(); else duw(); });
        else {
          x.tik(pomp, duw); x.tik(stop, hou);
          x.toets(e => { if (e.key === ' ' || e.key === 'ArrowUp') { duw(); return true; } if (e.key === 'Enter' || e.key === 's') { hou(); return true; } });
        }
        teken2();
        return { opTijd: () => uit ? 0 : n * 4 };
      }
    }
  };
  // plaatjes alvast ophalen, zodat het begin niet leeg is
  setTimeout(() => { ['microfoon', 'taart', 'klok', 'herinnering', 'p-ballon', 'verrassing', 'p-hoed', 'dans', 'p-ster', 'lot'].forEach(n => plaatje(n)); }, 1500);
  // bij de hoeveelste pomp de ballon knapt: 8 t/m 26, dus hoogstens 25 keer veilig pompen (100 punten)
  const knapPunt = seed => 8 + Math.floor(reeks(seed, 'knap')() * 19);
  const spelVan = m => heeft(SPELLEN, m.soort) ? SPELLEN[m.soort] : SPELLEN.stop;

  function quizBord(data, dicht) {
    const d = data || {}, opties = (Array.isArray(d.opties) ? d.opties : []).slice(0, 4), vraag = String(d.vraag == null ? '' : d.vraag);
    const blok = maak('div', 'ms-quiz'), kaart = maak('div', 'ms-vraag'), t = maak('p', vraag.length > 170 ? 'ms-xs' : vraag.length > 80 ? 'ms-s' : '', vraag), lijst = maak('div', 'ms-opties');
    kaart.append(t); if (opties.some(o => String(o).length > 26)) lijst.classList.add('ms-breed');
    const knoppen = opties.map((o, i) => { const b = dicht ? maak('div', 'ms-optie') : knop('ms-optie'); b.style.setProperty('--k', RIJ[[3, 1, 2, 0][i]]); b.append(maak('b', '', 'ABCD'[i]), maak('span', '', String(o))); lijst.append(b); return b; });
    blok.append(kaart, lijst); return { blok, knoppen };
  }

  // ---------------------------------------------------------------- verloop
  let st = null;     // het minispel dat nu in beeld is

  function ruimFase() { if (st) { st.opruim.splice(0).forEach(f => f()); } }
  function fase(naam) { ruimFase(); st.fase = naam; st.root.dataset.fase = naam; st.toneel.textContent = ''; st.toneel.scrollTop = 0; }
  const na = (ms, fn) => { const t = setTimeout(fn, ms); st.opruim.push(() => clearTimeout(t)); };
  const elke = (ms, fn) => { const t = setInterval(fn, ms); st.opruim.push(() => clearInterval(t)); };
  const lus = fn => { let id; const f = t => { id = requestAnimationFrame(f); fn(t); }; id = requestAnimationFrame(f); st.opruim.push(() => cancelAnimationFrame(id)); };
  const zeg = t => { st.sr.textContent = t; };

  // Reageert op het moment van aanraken (scheelt een tiende tel) en ook op toetsenbord en schermlezer.
  function tik(el, fn, losser) {
    if (losser) { el.addEventListener('click', fn); return; }     // gewone klik: geen vergissing bij het neerzetten van je duim
    let raak = false;
    el.addEventListener('pointerdown', e => { if (e.button) return; raak = true; if (!el.disabled && st && st.fase === 'spel') fn(); });
    el.addEventListener('pointercancel', () => { raak = false; });
    el.addEventListener('click', e => { if (raak && e.detail) { raak = false; return; } raak = false; if (st && st.fase === 'spel') fn(); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  function maakRoot(mini, opts) {
    const root = maak('div', 'ms'), kop = maak('div', 'ms-kop'), slinger = maak('div', 'ms-slinger'), titel = maak('div', 'ms-titel', spelVan(mini).naam), tijd = maak('div', 'ms-tijd');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Minispel: ' + spelVan(mini).naam); root.tabIndex = -1;
    root.style.setProperty('--sk', spelVan(mini).kleur);
    const vlag = []; for (let i = 0; i < 10; i++) { const v = maak('i'); v.style.setProperty('--k', RIJ[i % 5]); vlag.push(v); slinger.append(v); }
    slinger.setAttribute('aria-hidden', 'true'); tijd.setAttribute('aria-hidden', 'true');
    kop.append(slinger, titel, tijd);
    const toneel = maak('div', 'ms-toneel'), sr = maak('div', 'ms-sr'); sr.setAttribute('aria-live', 'polite');
    root.append(kop, toneel, sr);
    return { root, toneel, sr, vlag, tijd, titel };
  }

  function toets(e) {
    if (!st || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {        // de focus blijft binnen het spel
      const b = [...st.root.querySelectorAll('button:not(:disabled)')]; if (!b.length) { e.preventDefault(); return; }
      const i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + b.length) % b.length].focus(); return;
    }
    const opKnop = e.target && e.target.closest && e.target.closest('.ms button');
    if (opKnop && (e.key === ' ' || e.key === 'Enter')) { if (e.repeat) e.preventDefault(); return; }   // de knop doet het zelf
    if (st.toets && !e.repeat && st.toets(e)) e.preventDefault();
    else if (e.key === ' ' && st.fase === 'spel') e.preventDefault();
  }

  function toon(el, mini, opts) {
    if (!el || !mini) return;
    opts = opts || {};
    const sleutel = 'ms:' + mini.seed + ':' + mini.seq + ':' + opts.ik;
    if (st && st.sleutel !== sleutel) weg(st.el);
    if (!st) {
      const delen = maakRoot(mini, opts), oud = lees(sleutel) || {};
      st = Object.assign({ sleutel, el, mini, opts, opruim: [], geheugen: oud, terug: document.activeElement }, delen);
      document.addEventListener('keydown', toets, true);
      el.append(st.root); try { st.root.focus({ preventScroll: true }); } catch (e) {}
      start(); return;
    }
    st.el = el; st.mini = mini; st.opts = opts;
    if (st.root.parentNode !== el) el.append(st.root);     // het scherm eromheen is opnieuw getekend: zelfde spel, gaat gewoon door
    bij();
  }

  const mee = p => p && !p.bankrupt;
  const spelers = () => (st.opts.spelers || []).filter(mee);
  const kijker = () => st.opts.ik == null || !spelers().some(p => p.id === st.opts.ik);
  const isKlaar = id => heeft(st.mini.klaar, id);
  const onthou = w => { Object.assign(st.geheugen, w); bewaar(st.sleutel, st.geheugen); };
  function kleurVan(p) {
    const k = st.opts.kleuren, i = Math.max(0, (st.opts.spelers || []).indexOf(p));
    let c = typeof k === 'function' ? k(p.id) : Array.isArray(k) ? k[p.k != null ? p.k : i] : k && (k[p.id] || k[p.k]);
    if (!/^#[0-9a-f]{3,8}$/i.test(c || '')) c = SPELERS[(+p.k || i) % 6];
    return c;
  }
  function pion(p, cls) { const e = teken('ms-pion ' + (cls || ''), PION); e.style.setProperty('--p', p ? kleurVan(p) : '#999999'); return e; }

  function start() {
    const D = Math.max(6, +st.mini.duur || 15) * 1000, g = st.geheugen, nu = Date.now();
    st.D = D; st.I = Math.min(4200, D * .3);
    st.kijkt = kijker(); st.root.classList.toggle('ms-tv', st.kijkt);
    if (st.mini.uitslag) return uitslag();
    if (!st.kijkt && isKlaar(st.opts.ik)) return wacht();
    if (!st.kijkt && g.score != null) {          // al gespeeld, maar de score is misschien niet aangekomen: hoogstens opnieuw insturen
      wacht(); if (!gestuurd.has(st.sleutel)) stuur(g.score); return;
    }
    if (!(g.t0 <= nu)) onthou({ t0: nu });
    const al = nu - st.geheugen.t0;
    if (st.kijkt) return al < st.I ? begin(al) : tvSpel();
    if (al >= D - 300) return lever(0, true);    // te laat terug: de tijd was al om
    if (al < st.I) begin(al); else spel();
  }
  // nieuwe stand voor hetzelfde spel
  function bij() {
    const f = st.fase;
    if (st.mini.uitslag) { if (f === 'begin' || f === 'spel' || f === 'wacht' || f === 'tv') uitslag(); else if (f === 'podium') verderKnop(); return; }
    if (!st.kijkt && (f === 'begin' || f === 'spel') && isKlaar(st.opts.ik)) { wacht(); return; }
    if (f === 'wacht' || f === 'tv') lijst();
  }

  function begin(al) {
    fase('begin'); const s = spelVan(st.mini), b = maak('div', 'ms-begin'), tel = maak('div', 'ms-tel');
    b.append(maak('div', 'ms-label', st.kijkt ? 'Iedereen speelt mee' : 'Minispel voor iedereen'));
    const rond = maak('div', 'ms-rond'); rond.append(plaatje(s.ico)); b.append(rond, maak('h2', '', s.naam), maak('p', '', s.uitleg), tel);
    st.toneel.append(b); zeg(s.naam + '. ' + s.uitleg);
    const einde = st.I - al, stap = st.I / 4.6;
    [3, 2, 1].forEach(n => { const w = einde - n * stap; if (w > -stap) na(Math.max(0, w), () => { tel.textContent = String(n); tel.classList.remove('ms-plop'); void tel.offsetWidth; tel.classList.add('ms-plop'); tril(15); }); });
    na(einde, () => st.kijkt ? tvSpel() : spel());
  }

  function klok(tot) {
    let vorige = -1;
    const t = () => {
      const rest = Math.max(0, tot - Date.now()), s = Math.ceil(rest / 1000), T = st.D - st.I;
      st.vlag.forEach((v, i) => v.classList.toggle('ms-af', rest / T * 10 <= 9 - i));
      if (s !== vorige) { vorige = s; st.tijd.textContent = String(s); st.root.classList.toggle('ms-haast', s <= 5 && s > 0); if (s <= 3 && s > 0 && !st.kijkt) tril(8); }
    };
    t(); elke(100, t); st.opruim.push(() => st.root.classList.remove('ms-haast'));
  }
  function maakX(demo) {
    const t0 = st.geheugen.t0 + st.I, h = st;
    return { mini: st.mini, demo, toneel: st.toneel, T: st.D - st.I, tijd: () => Date.now() - t0, reeks: d => reeks(h.mini.seed, d), na, elke, lus, tik, zeg, onthou,
      toets: f => { h.toets = f; h.opruim.push(() => { h.toets = null; }); }, klaar: (score, ms) => { if (st === h && h.fase === 'spel') lever(score, false, ms); } };
  }
  function spel() {
    fase('spel'); const eind = st.geheugen.t0 + st.D, x = maakX(false);
    klok(eind);
    const s = spelVan(st.mini).bouw(x);
    na(Math.max(0, eind - Date.now()), () => lever(s.opTijd(), false, 700, true));
  }

  // Een keer per spel: score vastleggen, insturen en daarna pas laten zien.
  function lever(score, meteen, ms, tijdOp) {
    if (st.geheugen.score != null) return;
    score = heel(score); onthou({ score });
    if (meteen) wacht();
    else {
      st.fase = 'na'; st.root.dataset.fase = 'na'; st.toets = null;
      // de laatste beelden van het spel mogen uitlopen, maar er kan niets meer gedrukt worden
      if (tijdOp) { ruimFase(); st.toneel.append(maak('div', 'ms-om', 'Tijd!')); zeg('Tijd'); tril([80, 50, 80]); }
      na(ms || 800, () => eigen(score));
    }
    stuur(score);
  }
  function stuur(score) { gestuurd.add(st.sleutel); const f = st.opts.klaar; if (typeof f === 'function') try { f(score); } catch (e) { setTimeout(() => { throw e; }); } }

  function eigen(score) {
    if (st.mini.soort === 'quiz') return volgende();      // goed of fout blijft geheim tot iedereen geantwoord heeft
    fase('eigen'); const b = maak('div', 'ms-eigen'), g = maak('div', 'ms-cijfer', '0'), s = spelVan(st.mini);
    b.append(maak('div', 'ms-label', 'Jouw score'), g, maak('p', '', s.grap(score))); st.toneel.append(b); zeg('Jouw score: ' + score);
    if (rustig() || document.hidden) g.textContent = String(score);
    else { const t0 = performance.now(); lus(() => { g.textContent = String(Math.round(score * Math.min(1, (performance.now() - t0) / 650))); }); }
    na(1900, volgende);
  }
  function volgende() { if (st.mini.uitslag) uitslag(); else wacht(); }

  // ---- wachten: wie klaar is krijgt een feesthoed
  function wacht() {
    fase('wacht'); const b = maak('div', 'ms-wacht'); const quiz = st.mini.soort === 'quiz';
    st.kopje = maak('h2'); st.tafel = maak('div', 'ms-tafel');
    b.append(st.kopje);
    if (!quiz && st.geheugen.score != null) b.append(maak('p', '', 'Jij hebt ' + st.geheugen.score + ' punten'));
    else if (quiz) b.append(maak('p', '', st.geheugen.keuze != null ? 'Jouw antwoord staat vast' : 'Zo zie je het goede antwoord'));
    b.append(st.tafel); st.toneel.append(b); st.poppen = {}; lijst();
  }
  function lijst() {
    const ps = spelers().filter(p => p.on !== false || isKlaar(p.id) || p.id === st.opts.ik), open = ps.filter(p => !isKlaar(p.id));
    st.kopje.textContent = st.kijkt ? open.length ? 'Wie is er klaar?' : 'Iedereen is klaar!' : !open.length ? 'Iedereen is klaar!' : open.length === 1 ? 'Nog even op ' + open[0].name + ' wachten' : 'Nog ' + open.length + ' spelers bezig';
    ps.forEach((p, i) => {
      let o = st.poppen[p.id];
      if (!o || !o.isConnected) {
        o = st.poppen[p.id] = maak('div', 'ms-pop'); o.style.setProperty('--n', i); o.append(pion(p), maak('b', '', p.name + (p.id === st.opts.ik ? ' (jij)' : '')), maak('small'));
        st.tafel.append(o);
      }
      const k = isKlaar(p.id); if (o.classList.contains('ms-klaar') !== k || !o.lastChild.textContent) { o.classList.toggle('ms-klaar', k); o.lastChild.textContent = k ? 'klaar' : 'bezig'; }
    });
    Object.keys(st.poppen).forEach(id => { if (!ps.some(p => String(p.id) === id)) { st.poppen[id].remove(); delete st.poppen[id]; } });
  }

  // ---- tv en toeschouwers: een voorbeeld van het spel met ernaast wie er klaar is
  function tvSpel() {
    fase('tv'); const b = maak('div', 'ms-tvbeeld'), links = maak('div', 'ms-tvspel'), rechts = maak('div', 'ms-wacht');
    st.kopje = maak('h2'); st.tafel = maak('div', 'ms-tafel'); st.poppen = {}; rechts.append(st.kopje, st.tafel); b.append(links, rechts); st.toneel.append(b);
    const x = maakX(true); x.toneel = links; klok(st.geheugen.t0 + st.D); spelVan(st.mini).bouw(x);
    links.querySelectorAll('button').forEach(k => { k.tabIndex = -1; k.setAttribute('aria-hidden', 'true'); });
    lijst();
  }

  // ---- uitslag
  const rijen = () => (Array.isArray(st.mini.uitslag) ? st.mini.uitslag : []).filter(Boolean).map((r, i) => ({ r, i })).sort((a, b) => heel(b.r.score) - heel(a.r.score) || a.i - b.i).map(a => a.r);
  const wie = r => (st.opts.spelers || []).find(p => p.id === r.pid);
  function uitslag() {
    if (st.mini.soort !== 'quiz' || !st.mini.data || !Array.isArray(st.mini.data.opties) || st.onthuld) return podium();
    st.onthuld = true; fase('onthul');
    const goed = +st.mini.data.goed, { blok, knoppen } = quizBord(st.mini.data, true), ik = st.geheugen.keuze, kop = maak('div', 'ms-teller', 'Het goede antwoord is...');
    st.toneel.append(kop, blok); if (ik != null && knoppen[ik]) knoppen[ik].classList.add('ms-mijn');
    na(rustig() ? 300 : 1100, () => {
      knoppen.forEach((b, i) => b.classList.add(i === goed ? 'ms-goed' : 'ms-dof'));
      const raak = rijen().filter(r => heel(r.score) > 0), g = maak('div', 'ms-raakrij'); raak.forEach(r => { const p = wie(r); if (p) g.append(pion(p)); });
      if (knoppen[goed]) knoppen[goed].append(g);
      kop.textContent = st.kijkt ? raak.length ? raak.length + ' van de ' + rijen().length + ' goed' : 'Niemand had het goed!' : ik == null ? 'Helaas, geen antwoord' : ik === goed ? 'Goed zo!' : 'Helaas, mis';
      tril(ik === goed ? [30, 40, 80] : 40); zeg(kop.textContent + '. Het antwoord is ' + st.mini.data.opties[goed]);
      na(3000, podium);
    });
  }
  function troefInfo(id) {
    let t = null, ico = 'lot';
    try { if (typeof TROEVEN !== 'undefined' && heeft(TROEVEN, id)) t = TROEVEN[id]; } catch (e) {}
    try { if (t && typeof BEELD !== 'undefined' && heeft(BEELD, t.ico)) ico = BEELD[t.ico]; } catch (e) {}
    return { naam: t && t.naam ? String(t.naam) : 'een troef', tekst: t && t.tekst ? String(t.tekst) : '', ico };
  }
  const prijsTekst = r => Number.isFinite(+r.prijs) && +r.prijs > 0 ? '+' + bedrag(+r.prijs) : '';
  function podium() {
    fase('podium'); const rs = rijen(), rust = rustig(), rang = r => 1 + rs.filter(q => heel(q.score) > heel(r.score)).length;
    const b = maak('div', 'ms-uitslag'), pod = maak('div', 'ms-podium'), top = rs[0], winst = rs.filter(r => rang(r) === 1 && heel(r.score) > 0);
    const naam = r => { const p = wie(r); return p ? p.name : 'Speler'; };
    b.append(maak('h2', '', !winst.length ? 'Niemand scoorde!' : winst.length > 2 ? 'Gedeelde winst!' : winst.map(naam).join(' en ') + (winst.length > 1 ? ' winnen!' : ' wint!')));
    if (st.mini.soort === 'ballon') b.append(maak('p', 'ms-weetje', 'De ballon knapte bij pomp ' + knapPunt(st.mini.seed) + '.'));
    [1, 0, 2].forEach(i => {
      const r = rs[i]; if (!r) return;
      const n = Math.min(3, rang(r)), z = maak('div', 'ms-trede ms-r' + n), blok = maak('div', 'ms-blok');
      z.style.setProperty('--w', [1.35, .75, .2][i] + 's'); if (r.pid === st.opts.ik) z.classList.add('ms-ikzelf');
      if (n === 1 && heel(r.score) > 0) z.classList.add('ms-win');
      z.append(pion(wie(r)), maak('b', 'ms-naam', naam(r)), blok); blok.append(maak('strong', '', String(rang(r))), maak('span', '', heel(r.score) + ' pt'));
      if (prijsTekst(r)) blok.append(maak('em', '', prijsTekst(r)));
      if (r.troef) { const t = maak('div', 'ms-kaartje'); t.append(plaatje(troefInfo(r.troef).ico), maak('span', '', 'troef')); z.insertBefore(t, blok); }
      pod.append(z);
    });
    b.append(pod);
    if (rs.length > 3) { const l = maak('ol', 'ms-rest'); rs.slice(3).forEach(r => { const li = maak('li'); if (r.pid === st.opts.ik) li.className = 'ms-ikzelf'; li.append(maak('i', '', String(rang(r))), pion(wie(r)), maak('b', '', naam(r)), maak('span', '', heel(r.score) + ' pt'), maak('em', '', prijsTekst(r))); l.append(li); }); b.append(l); }
    // wat er gewonnen is: voor jezelf met uitleg, op de tv voor wie een troef kreeg
    const mijn = rs.find(r => r.pid === st.opts.ik), prijsje = st.kijkt ? rs.find(r => r.troef) : mijn && mijn.troef ? mijn : null;
    if (prijsje) { const t = troefInfo(prijsje.troef), k = maak('div', 'ms-troef'), tx = maak('div'); tx.append(maak('b', '', (st.kijkt ? naam(prijsje) + ' krijgt ' : 'Jij krijgt ') + t.naam), maak('span', '', t.tekst)); k.append(plaatje(t.ico), tx); b.append(k); }
    st.voet = maak('div', 'ms-voet'); st.toneel.append(b, st.voet);
    zeg('Uitslag. ' + rs.map(r => rang(r) + ': ' + naam(r) + ', ' + heel(r.score) + ' punten').join('. '));
    st.magVerder = false; na(rust ? 300 : 2300, () => { st.magVerder = true; verderKnop(); });
    if (winst.length) na(rust ? 0 : 1500, () => { if (winst.includes(mijn)) tril([40, 40, 40, 40, 150]); if (!rust) confetti(); });
  }
  function verderKnop() {
    if (!st.magVerder) return;
    const soort = st.opts.host ? 'host' : 'gast'; if (st.voet.dataset.s === soort) return;
    st.voet.dataset.s = soort; st.voet.textContent = '';
    if (soort === 'gast') { st.voet.append(maak('p', '', 'De spelleider gaat zo verder')); return; }
    const k = knop('ms-groot ms-verder', 'Verder'); k.onclick = () => { k.disabled = true; na(1500, () => { k.disabled = false; }); if (st.opts.verder) st.opts.verder(); };
    st.voet.append(k);
  }
  function confetti() {
    const c = maak('div', 'ms-confetti');
    for (let i = 0; i < 44; i++) { const s = maak('i'); s.style.cssText = 'left:' + Math.random() * 100 + '%;background:' + RIJ[i % 6] + ';animation-delay:' + Math.random() * 1.2 + 's;animation-duration:' + (2 + Math.random() * 1.6) + 's;--z:' + (Math.random() * 120 - 60) + 'px;--d:' + (Math.random() * 1400 - 700) + 'deg'; if (i % 3 === 0) s.style.borderRadius = '50%'; c.append(s); }
    st.toneel.append(c); na(5200, () => c.remove());
  }

  function weg(el) {
    if (!st || (el && el !== st.el && !el.contains(st.root))) return;
    const oud = st; ruimFase(); document.removeEventListener('keydown', toets, true); oud.root.remove(); st = null;
    try { if (oud.terug && oud.terug.isConnected && oud.terug !== document.body) oud.terug.focus({ preventScroll: true }); } catch (e) {}
  }

  return { toon, weg };
})();
