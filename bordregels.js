'use strict';
// Jubileumspel - wat is een geldig bord, welke pionnen en spelerskleuren zijn er. Dit bestand wordt door het spel (index.html)
// en door de Maker (maker.html) geladen, zodat ze altijd hetzelfde oordeel geven. Het raakt de pagina niet aan.
//   BORD.GROOTTES, BORD.SOORTEN, BORD.PALET, BORD.hoeken(n), BORD.grenzen(n)
//   BORD.controleer(vakken, groepen)   lijst van { tekst, vak?, groep? } in gewone taal; leeg = geldig. In de tekst is het
//                                      eerste vak "Vak 1"; het veld vak telt vanaf 0, net als in de editie
//   BORD.vulAan(vakken, groepen)       vult een ontbrekende naam, prijs, huur of bedrag in (past de lijst zelf aan)
//   BORD.voorstel(n)                   een compleet bord van die grootte, met de getallen die daarbij passen
//   BORD.PIONNEN, BORD.SPELERS, BORD.SPELERKLEUREN, BORD.pionSvg(id), BORD.spelers(lijst)
window.BORD = (function () {
  const GROOTTES = [24, 32, 40], STAPELS = ['herinnering', 'verrassing'];
  const HOEKEN = [
    { type: 'start', naam: 'Start', ico: '🚀' }, { type: 'afwas', naam: 'Afwasdienst', ico: '🧽' },
    { type: 'pot', naam: 'De Feestzaal', ico: '🥳' }, { type: 'naarafwas', naam: 'Corvee!', ico: '🍽️' }
  ];
  const SOORTEN = {
    straat: { naam: 'Plek', uitleg: 'Te koop. Wie erop komt betaalt huur, en je kunt er slingers ophangen.', ico: '🏠' },
    special: { naam: 'Voertuig', uitleg: 'Te koop. Hoe meer voertuigen iemand heeft, hoe hoger de huur.', ico: '🚌' },
    kaart: { naam: 'Kaartvak', uitleg: 'Je pakt een kaart: een herinnering of een verrassing.', ico: '🎁' },
    belasting: { naam: 'Betalen', uitleg: 'Je betaalt een bedrag. Het gaat in de cadeaupot.', ico: '💝' },
    bonus: { naam: 'Krijgen', uitleg: 'Je krijgt een bedrag van de bank.', ico: '💰' }
  };
  // Licht = straat (met donkere letters erop), diep = speler (met wit erop). Zo verwar je de eigenaar niet met de kleurgroep.
  const PALET = [
    { sleutel: 'A', naam: 'hemelsblauw', kleur: '#a0dffc', upgrade: 50 }, { sleutel: 'B', naam: 'mint', kleur: '#66d493', upgrade: 50 },
    { sleutel: 'C', naam: 'zonnegeel', kleur: '#fde255', upgrade: 100 }, { sleutel: 'D', naam: 'oranje', kleur: '#fd9a4e', upgrade: 100 },
    { sleutel: 'E', naam: 'roze', kleur: '#f76c90', upgrade: 150 }, { sleutel: 'F', naam: 'violet', kleur: '#a685e2', upgrade: 150 },
    { sleutel: 'G', naam: 'lichtgroen', kleur: '#b4f0aa', upgrade: 150 }, { sleutel: 'H', naam: 'lavendel', kleur: '#b4b4d2', upgrade: 200 }
  ];
  const heeft = (o, k) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
  const kopie = x => JSON.parse(JSON.stringify(x));
  const hoeken = n => HOEKEN.map((h, k) => ({ i: k * n / 4, type: h.type, naam: h.naam, ico: h.ico }));
  const grenzen = n => ({ straten: { min: { 24: 8, 32: 10, 40: 12 }[n] || 8 }, groepen: { min: 3, max: 8 }, perGroep: { min: 2, max: 4 }, voertuigen: { min: 0, max: 4 },
    kaartvakken: { minPerStapel: 1, max: { 24: 6, 32: 8, 40: 10 }[n] || 6 }, geldvakken: { min: 0, max: { 24: 3, 32: 4, 40: 5 }[n] || 3 } });
  const HOEKNAAM = { start: 'Start', afwas: 'de afwas', pot: 'het feestvak met de cadeaupot', naarafwas: 'het vak dat je naar de afwas stuurt' };
  const kleurNaam = (g, groepen) => { const x = heeft(groepen, g) && groepen[g] || {}, eigen = typeof x.naam === 'string' && x.naam.trim(), p = PALET.find(q => q.kleur === String(x.kleur || '').toLowerCase()); return eigen ? '"' + eigen + '"' : p ? p.naam : 'nummer ' + g; };

  function controleer(vakken, groepen) {
    const uit = [], fout = (tekst, extra) => uit.push(Object.assign({ tekst }, extra));
    if (!Array.isArray(vakken) || !GROOTTES.includes(vakken.length)) return [{ tekst: 'Een bord heeft 24, 32 of 40 vakken' + (Array.isArray(vakken) ? '; dit bord heeft er ' + vakken.length + '.' : '.') }];
    const n = vakken.length, z = n / 4, G = grenzen(n), tel = { straat: 0, special: 0, geld: 0, kaart: 0, herinnering: 0, verrassing: 0 }, per = new Map();
    vakken.forEach((v, i) => {
      const type = v && typeof v === 'object' && !Array.isArray(v) ? v.type : null, naam = 'Vak ' + (i + 1) + (v && typeof v.naam === 'string' && v.naam.trim() ? ' (' + v.naam.trim() + ')' : '');
      if (i % z === 0) { const h = HOEKEN[i / z].type; if (type !== h) fout('De hoek op vak ' + (i + 1) + ' hoort ' + HOEKNAAM[h] + ' te zijn.', { vak: i }); return; }
      if (HOEKEN.some(h => h.type === type)) return fout(naam + ' is een hoekvak, maar ligt niet op een hoek.', { vak: i });
      if (!heeft(SOORTEN, type)) return fout(naam + ' heeft nog geen soort. Kies wat voor vak het is.', { vak: i });
      if (type === 'straat') {
        tel.straat++;
        if (typeof v.groep !== 'string' || !/^\w{1,20}$/.test(v.groep) || !heeft(groepen, v.groep)) return fout(naam + ' is een plek zonder kleur. Kies een kleur.', { vak: i });
        per.set(v.groep, (per.get(v.groep) || []).concat(i));
      } else if (type === 'special') tel.special++;
      else if (type === 'kaart') { tel.kaart++; if (STAPELS.includes(v.stapel)) tel[v.stapel]++; else fout(naam + ' is een kaartvak zonder stapel. Kies herinnering of verrassing.', { vak: i }); }
      else tel.geld++;
    });
    if (tel.straat < G.straten.min) fout('Er zijn te weinig plekken: ' + tel.straat + '. Een bord van ' + n + ' vakken heeft er minstens ' + G.straten.min + ' nodig.');
    per.forEach((l, g) => {
      if (l.length < G.perGroep.min) fout('De kleur ' + kleurNaam(g, groepen) + ' heeft maar 1 plek. Een kleur heeft er minstens 2 nodig.', { groep: g, vak: l[0] });
      if (l.length > G.perGroep.max) fout('De kleur ' + kleurNaam(g, groepen) + ' heeft ' + l.length + ' plekken. Een kleur heeft er hoogstens 4.', { groep: g, vak: l[0] });
    });
    if (tel.straat >= G.straten.min && per.size < G.groepen.min) fout('Er zijn te weinig kleuren: ' + per.size + '. Verdeel de plekken over minstens ' + G.groepen.min + ' kleuren.');
    if (per.size > G.groepen.max) fout('Er zijn te veel kleuren: ' + per.size + '. Er passen er hoogstens ' + G.groepen.max + ' op het bord.');
    if (tel.special > G.voertuigen.max) fout('Er zijn te veel voertuigen: ' + tel.special + '. Er passen er hoogstens ' + G.voertuigen.max + ' op het bord.');
    STAPELS.forEach(s => { if (!tel[s]) fout('Er is nog geen kaartvak met een ' + s + '. Maak er minstens 1.'); });
    if (tel.kaart > G.kaartvakken.max) fout('Er zijn te veel kaartvakken: ' + tel.kaart + '. Op dit bord passen er hoogstens ' + G.kaartvakken.max + '.');
    if (tel.geld > G.geldvakken.max) fout('Er zijn te veel vakken voor betalen en krijgen: ' + tel.geld + '. Op dit bord passen er hoogstens ' + G.geldvakken.max + '.');
    return uit;
  }

  // Een geldig bord waar nog een naam of een bedrag ontbreekt, krijgt iets redelijks. Wat er wel staat blijft precies staan.
  function vulAan(vakken, groepen) {
    const n = vakken.length, getal = x => x !== '' && x != null && typeof x !== 'object' && typeof x !== 'boolean' && Number.isFinite(+x), z = n / 4, prijs = x => getal(x) && +x > 0;
    vakken.forEach((v, i) => {
      if (v.type === 'straat' || v.type === 'special') {
        if (!prijs(v.prijs)) {
          const buren = vakken.filter(w => w !== v && w.type === v.type && w.groep === v.groep && prijs(w.prijs)).map(w => +w.prijs);
          v.prijs = buren.length ? Math.round(buren.reduce((a, b) => a + b, 0) / buren.length / 10) * 10 : v.type === 'special' ? 150 : Math.round((60 + 340 * i / n) / 20) * 20;
        }
        if (v.type === 'straat' && !getal(v.huur)) v.huur = Math.round(v.prijs * 0.15);
      } else if ((v.type === 'belasting' || v.type === 'bonus') && !getal(v.bedrag)) v.bedrag = 100;
      if (typeof v.naam !== 'string' || !v.naam.trim()) v.naam = i % z === 0 ? HOEKEN[i / z].naam : v.type === 'kaart' ? (v.stapel === 'verrassing' ? 'Verrassing' : 'Herinnering') : SOORTEN[v.type].naam + ' ' + (i + 1);
      if (typeof v.ico !== 'string') v.ico = i % z === 0 ? HOEKEN[i / z].ico : v.type === 'kaart' ? (v.stapel === 'verrassing' ? '🎁' : '📸') : SOORTEN[v.type].ico;
    });
    Object.keys(groepen || {}).forEach(g => { if (groepen[g] && typeof groepen[g] === 'object' && !getal(groepen[g].upgrade)) groepen[g].upgrade = 100; });
    return vakken;
  }

  // ---------------------------------------------------------------- kant-en-klare borden
  // s = straat [groep, naam, plaatje, prijs, huur], v = voertuig, h / x = herinnering / verrassing, b = betalen, k = krijgen
  const s = (groep, naam, ico, prijs, huur) => ({ type: 'straat', groep, naam, ico, prijs, huur }), v = (naam, ico) => ({ type: 'special', naam, ico, prijs: 150 });
  const h = () => ({ type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' }), x = () => ({ type: 'kaart', stapel: 'verrassing', naam: 'Verrassing', ico: '🎁' });
  const b = () => ({ type: 'belasting', naam: 'Bijdrage cadeaupot', ico: '💝', bedrag: 100 }), k = (naam, ico) => ({ type: 'bonus', naam, ico, bedrag: 100 });
  // De getallen erbij zijn doorgerekend (JUB_BORD=24 node test-regels.js meet): op een klein bord kom je vaker langs Start en zijn de
  // plekken eerder op, op een groot bord juist later. Zo is het geld per ronde en wat er aan het eind nog vrij is ongeveer gelijk.
  const BORDEN = {
    24: { startGeld: 1300, salaris: 150, maxRondes: 10, vakken: () => [
      s('A', 'De Zolderkamer', '🪜', 80, 12), h(), s('A', 'De Garagebox', '🔧', 80, 12), v('De Bakfiets', '🚲'), s('A', 'De Koffiehoek', '☕', 100, 15),
      s('B', 'Het Zonneterras', '⛱️', 140, 21), s('B', 'De Werkplaats', '🛠️', 140, 21), x(), s('B', 'De Showroom', '✨', 160, 24), b(),
      s('C', 'De Bibliotheek', '📚', 220, 33), v('De Rondvaartboot', '⛴️'), s('C', 'Het Atelier', '🎨', 220, 33), h(), s('C', 'De Daktuin', '🌿', 240, 36),
      s('D', 'Het Theater', '🎭', 320, 48), x(), s('D', 'De Balzaal', '💃', 340, 51), v('De Luchtballon', '🎈'), s('D', 'Het Jubileumplein', '🏆', 380, 57)] },
    32: { startGeld: 1500, salaris: 200, maxRondes: 12, vakken: () => [
      s('A', 'De Zolderkamer', '🪜', 60, 10), h(), s('A', 'De Garagebox', '🔧', 60, 10), s('A', 'Het Eerste Kantoortje', '🗄️', 80, 12), v('De Bakfiets', '🚲'), s('B', 'De Koffiehoek', '☕', 100, 15), s('B', 'De Kantine', '🥪', 100, 15),
      s('B', 'Het Zonneterras', '⛱️', 120, 18), s('C', 'De Werkplaats', '🛠️', 160, 24), x(), s('C', 'Het Magazijn', '📦', 160, 24), v('De Partybus', '🚌'), s('C', 'De Showroom', '✨', 180, 27), b(),
      s('D', 'De Vergaderzaal', '🪑', 220, 33), h(), s('D', 'De Bibliotheek', '📚', 220, 33), s('D', 'Het Atelier', '🎨', 240, 36), v('De Rondvaartboot', '⛴️'), s('E', 'De Daktuin', '🌿', 280, 42), s('E', 'Het Paviljoen', '🎪', 280, 42),
      s('E', 'De Sterrenwacht', '🔭', 300, 45), x(), s('F', 'Het Theater', '🎭', 340, 50), v('De Luchtballon', '🎈'), s('F', 'De Balzaal', '💃', 360, 54), h(), s('F', 'Het Jubileumplein', '🏆', 400, 60)] },
    40: { startGeld: 1800, salaris: 250, maxRondes: 14, vakken: () => [
      s('A', 'De Zolderkamer', '🪜', 60, 10), h(), s('A', 'De Garagebox', '🔧', 60, 10), s('A', 'Het Eerste Kantoortje', '🗄️', 80, 12), s('B', 'De Koffiehoek', '☕', 100, 15), v('De Bakfiets', '🚲'), s('B', 'De Kantine', '🥪', 100, 15), x(), s('B', 'De Bakkerij', '🍰', 120, 18),
      s('C', 'Het Zonneterras', '⛱️', 140, 21), s('C', 'De Werkplaats', '🛠️', 140, 21), h(), s('C', 'Het Magazijn', '📦', 160, 24), b(), s('D', 'De Showroom', '✨', 180, 27), v('De Partybus', '🚌'), s('D', 'De Speelzaal', '🎲', 180, 27), s('D', 'Het Veilinghuis', '🔨', 200, 30),
      s('E', 'De Vergaderzaal', '🪑', 220, 33), x(), s('E', 'De Bibliotheek', '📚', 220, 33), s('E', 'Het Atelier', '🎨', 240, 36), s('F', 'De Dansschool', '🎶', 260, 39), v('De Rondvaartboot', '⛴️'), s('F', 'De Klokkentoren', '⏰', 260, 39), h(), s('F', 'De Daktuin', '🌿', 280, 42),
      s('G', 'Het Paviljoen', '🎪', 300, 45), k('Fooienpot', '💰'), s('G', 'De Sterrenwacht', '🔭', 300, 45), s('G', 'De Karaokebar', '🎤', 320, 48), x(), s('H', 'Het Theater', '🎭', 340, 50), v('De Luchtballon', '🎈'), s('H', 'De Balzaal', '💃', 360, 54), s('H', 'Het Jubileumplein', '🏆', 400, 60)] }
  };
  function voorstel(n) {
    const B = BORDEN[n]; if (!B) return null;
    const rest = B.vakken(), vakken = [], groepen = {};
    for (let i = 0; i < n; i++) { const q = HOEKEN[i / (n / 4)]; vakken.push(i % (n / 4) === 0 ? { type: q.type, naam: q.naam, ico: q.ico } : rest.shift()); }
    PALET.forEach(p => { if (vakken.some(w => w.groep === p.sleutel)) groepen[p.sleutel] = { kleur: p.kleur, upgrade: p.upgrade }; });
    return { vakken, groepen, startGeld: B.startGeld, salaris: B.salaris, maxRondes: B.maxRondes };
  }

  // ---------------------------------------------------------------- pionnen
  // De tekening vult een vierkant van 24 bij 24: een hoofd met lijf, en daarop het hoofddeksel. Alles is een vlak in de tekstkleur.
  const LIJF = 'c-.7.3-1 .8-1 1.400h1.900c-.2 2.500-1.100 4.100-2.900 5.300-.500.400-.700.800-.700 1.300V21a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-.500c0-.500-.200-.900-.700-1.300-1.800-1.200-2.700-2.800-2.900-5.300h1.900c0-.600-.300-1.100-1-1.400';
  const HEEL = 'M12 6.600a3.400 3.400 0 0 0-2.300 5.900' + LIJF + 'a3.400 3.400 0 0 0-2.300-5.900z', ONDER = 'M9 8.400a3.400 3.400 0 0 0 .7 4.100' + LIJF + 'a3.400 3.400 0 0 0 .7-4.100z';      // ONDER: met ruimte voor een hoed
  const bol = (cx, cy, r) => 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0-' + 2 * r + ' 0z';
  const PIONNEN = [
    { id: 'feesthoed', naam: 'Feesthoedje', d: [ONDER, 'M12 2.900l3.900 4.600H8.100z', bol(12, 1.5, 1.4)] },
    { id: 'hogehoed', naam: 'Hoge hoed', d: [ONDER, 'M7 5.900h10a.8.800 0 0 1 0 1.600H7a.8.800 0 0 1 0-1.600z', 'M8.900.300h6.200v4.800H8.900z'] },
    { id: 'kroon', naam: 'Kroon', d: [ONDER, 'M8 7.500L6.900 1.700l3 2.300L12 .4l2.100 3.600 3-2.300L16 7.500z'] },
    { id: 'pet', naam: 'Pet', d: [ONDER, 'M8 7.500V6.600a4 4 0 0 1 7.800-1.300l3.900 1c.8.300.600 1.200-.200 1.200z'] },
    { id: 'muts', naam: 'Muts met bol', d: [ONDER, 'M8.200 7.500c-.300 0-.500-.300-.400-.700C8.200 4.800 9.800 3.600 12 3.600s3.800 1.200 4.200 3.200c.100.400-.100.700-.400.700z', bol(12, 1.7, 1.6)] },
    { id: 'strik', naam: 'Strik', d: [HEEL, 'M12 3.100L7.600.700c-.500-.200-.900 0-.900.500v4.600c0 .500.400.700.900.500L12 3.900l4.400 2.400c.500.200.900 0 .900-.500V1.200c0-.500-.400-.700-.900-.500z'] },
    { id: 'koksmuts', naam: 'Koksmuts', d: [ONDER, 'M8.900 7.500V5.600a2.700 2.700 0 0 1 .3-5.100A4 4 0 0 1 12 0a4 4 0 0 1 2.800.500 2.700 2.700 0 0 1 .3 5.100v1.900z'] },
    { id: 'strohoed', naam: 'Strohoed', d: [ONDER, 'M4.800 5.900h14.400a.8.800 0 0 1 0 1.600H4.800a.8.800 0 0 1 0-1.600z', 'M8.300 5.100a3.700 3.200 0 0 1 7.400 0z'] },
    { id: 'bloemen', naam: 'Bloemenkrans', d: [HEEL, bol(7.8, 8.3, 1.5), bol(9.4, 5.6, 1.5), bol(12, 4.4, 1.5), bol(14.6, 5.6, 1.5), bol(16.2, 8.3, 1.5)] },
    { id: 'oren', naam: 'Kattenoren', d: [HEEL, 'M8.500 8.700L7.500 2.300l4.500 4.200z', 'M15.500 8.700l1-6.400L12 6.500z'] },
    { id: 'koptelefoon', naam: 'Koptelefoon', d: [HEEL, 'M6.700 9.700a5.300 5.300 0 0 1 10.600 0h-1.300a4 4 0 0 0-8 0z', 'M5.600 8.900h1.600a.8.800 0 0 1 .8.800v3a.8.800 0 0 1-.8.800H5.600a.8.800 0 0 1-.8-.8v-3a.8.800 0 0 1 .8-.8z', 'M16.800 8.900h1.600a.8.800 0 0 1 .8.800v3a.8.800 0 0 1-.8.800h-1.600a.8.800 0 0 1-.8-.8v-3a.8.800 0 0 1 .8-.8z'] },
    { id: 'tovenaar', naam: 'Tovenaarshoed', d: [ONDER, 'M5.800 5.900h12.400a.8.800 0 0 1 0 1.600H5.800a.8.800 0 0 1 0-1.600z', 'M8.400 5.100L11 .600c.300-.600.900-.700 1.500-.500l3.300 1.200-2 .8 1.800 3z'] }
  ];
  const pionSvg = id => { const p = PIONNEN.find(q => q.id === id) || PIONNEN[0]; return '<svg viewBox="0 0 24 24" aria-hidden="true">' + p.d.map(d => '<path d="' + d + '" fill="currentColor"/>').join('') + '</svg>'; };

  // ---------------------------------------------------------------- spelerskleuren
  const SPELERS = [['#c0182f', 'feesthoed'], ['#1a8560', 'hogehoed'], ['#d9730a', 'kroon'], ['#2a5bd8', 'pet'], ['#8c2593', 'muts'], ['#3a2d3b', 'strik']].map(q => ({ kleur: q[0], pion: q[1] }));
  const SPELERKLEUREN = [['rood', '#c0182f'], ['groen', '#1a8560'], ['oranje', '#b35c00'], ['blauw', '#2a5bd8'], ['paars', '#8c2593'], ['antraciet', '#3a2d3b'], ['petrol', '#00707e'], ['framboos', '#c2187f'],
    ['bruin', '#7a4a21'], ['olijf', '#5c6b00'], ['indigo', '#4b3fb5'], ['bordeaux', '#6b1d2a']].map(q => ({ naam: q[0], kleur: q[1] }));
  const rgb = q => [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16)), hex = l => '#' + l.map(q => Math.max(0, Math.min(255, Math.round(q))).toString(16).padStart(2, '0')).join('');
  const lin = q => { q /= 255; return q <= 0.04045 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); };
  const helder = kl => { const c = rgb(kl).map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrastWit = kl => 1.05 / (helder(kl) + 0.05);
  const lab = kl => { const c = rgb(kl).map(lin), q = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map(m => Math.cbrt(m[0] * c[0] + m[1] * c[1] + m[2] * c[2]));
    return [0.2104542553 * q[0] + 0.793617785 * q[1] - 0.0040720468 * q[2], 1.9779984951 * q[0] - 2.428592205 * q[1] + 0.4505937099 * q[2], 0.0259040371 * q[0] + 0.7827717662 * q[1] - 0.808675766 * q[2]]; };
  const afstand = (a, c) => { const p = lab(a), q = lab(c); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };      // verschil voor het oog (OKLab x 100)
  const KLEUR_AFSTAND = 8;
  const donkerGenoeg = kl => { let c = rgb(kl), uit = hex(c); for (let a = 0; a < 80 && contrastWit(uit) < 4.5; a++) { c = c.map(q => q * 0.97); uit = hex(c); } return uit; };
  // Maakt van een (deel)lijst zes bruikbare spelers. Wat niet klopt krijgt de standaard van die plaats; meldingen zegt wat er is bijgesteld.
  function spelers(lijst) {
    const uit = [], meldingen = [], l = Array.isArray(lijst) ? lijst : [];
    SPELERS.forEach((st, nr) => {
      const e = l[nr] && typeof l[nr] === 'object' ? l[nr] : {}, eigen = typeof e.kleur === 'string' && /^#[0-9a-f]{6}$/i.test(e.kleur) ? e.kleur.toLowerCase() : null, zeg = tekst => meldingen.push({ nr, tekst });
      let kleur = donkerGenoeg(eigen || st.kleur);
      if (eigen && kleur !== eigen && eigen !== st.kleur) zeg('De kleur van speler ' + (nr + 1) + ' is iets donkerder gemaakt, zodat witte letters erop te lezen zijn.');
      if (uit.some(u => afstand(u.kleur, kleur) < KLEUR_AFSTAND)) {
        const ver = q => Math.min(...uit.map(u => afstand(u.kleur, q))), keus = [st.kleur, ...SPELERKLEUREN.map(q => q.kleur)].map(donkerGenoeg);
        const later = l.slice(nr + 1).map(q => q && typeof q.kleur === 'string' && /^#[0-9a-f]{6}$/i.test(q.kleur) ? donkerGenoeg(q.kleur) : null).filter(Boolean);
        kleur = keus.find(q => ver(q) >= KLEUR_AFSTAND && later.every(w => afstand(w, q) >= KLEUR_AFSTAND)) || keus.find(q => ver(q) >= KLEUR_AFSTAND) || keus.reduce((a, c) => ver(c) > ver(a) ? c : a);
        if (eigen) zeg('Speler ' + (nr + 1) + ' leek te veel op een andere speler en krijgt daarom een andere kleur.');
      }
      uit.push({ kleur, pion: PIONNEN.some(p => p.id === e.pion) ? e.pion : st.pion });
    });
    return { lijst: uit, meldingen };
  }
  return { GROOTTES, SOORTEN, PALET, STAPELS, hoeken, grenzen, controleer, vulAan, voorstel, PIONNEN: PIONNEN.map(p => ({ id: p.id, naam: p.naam })), pionSvg, SPELERS: kopie(SPELERS), SPELERKLEUREN, spelers, afstand, contrastWit };
})();
