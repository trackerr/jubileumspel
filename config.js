// ====== JUBILEUMSPEL - AANPASBARE INHOUD ======
// Dit is het enige bestand dat je hoeft aan te passen voor een eigen jubileumversie:
// titel, namen van de vakken, prijzen en de kaarten.
window.SPEL = {
  titel: 'Het Jubileumspel',
  ondertitel: '25 jaar samen!',
  munt: '€',
  // Waar inzendingen (insturen.html) naartoe gaan. whatsapp: nummer met landcode zonder +, bijv. '31612345678'.
  organisator: { whatsapp: '', email: '' },
  startGeld: 1500,
  salaris: 200,
  maxRondes: 12,       // standaard aantal rondes; daarna wint de rijkste. 0 = doorspelen tot er een speler over is
  finaleHuur: 3,       // in de laatste ronde telt alle huur zoveel keer
  duurderPer: 8,       // zonder rondelimiet: elke zoveel rondes wordt de huur hoger: 2, 4, 7, 11... keer (0 = uit)
  doorstart: 300,      // wie failliet gaat in een spel met rondelimiet, begint opnieuw met dit bedrag
  steun: 200,          // extra bij Start voor de speler die het minst waard is (0 = uit)
  afkoop: 50,          // de afwasdienst afkopen kost dit bedrag (gaat in de cadeaupot)
  potStart: 100,       // zoveel zit er bij de start in de cadeaupot, en opnieuw nadat iemand hem gewonnen heeft
  gebeurtenissen: true,         // vanaf ronde 2 elke ronde een andere gebeurtenis (false = uit)
  miniElke: 2,                  // elke zoveel rondes een minispel voor iedereen (0 = uit)
  miniPrijs: [150, 100, 50],    // prijzen voor de beste scores; alleen de bovenste helft krijgt een prijs, de winnaar ook een troef, de hekkensluiter dubbel
  uitkoopKeer: 1.5,             // troef Gouden handdruk: zoveel keer de prijs betaal je de eigenaar
  slingerVanaf: 2,     // zoveel plekken van een kleur heb je nodig om slingers op te hangen
  afwasVak: 8,         // rekent het spel zelf uit
  upgradeNaam: 'slinger',
  upgradeFactor: [2.5, 4.5, 6.5, 9],     // huur x factor bij 1-4 slingers
  specialHuur: [25, 50, 100, 200],     // huur bij 1-4 voertuigen in bezit

  // Aankleding en keuzes. Alles hieronder mag weg blijven; dan is de tafel turkoois en doet alles mee. In de maker kies je dit met knoppen.
  //   uiterlijk: { tafel: 'turkoois' },      // kleur van de tafel, het hele spel door: turkoois | nachtblauw | bosgroen | pruim
  //   feest: { jubilaris: 'Ria', begroeting: 'Welkom op het feest van Ria!', foto: '' },      // welkomstwoord (tot 240 tekens) en foto (als data:image/...) op het begin- en wachtscherm
  //   minispellen: ['quiz', 'kaarsjes', 'stop', 'onthoud', 'ballon'],      // alleen deze minispelen doen mee; leeg = allemaal
  //   troevenUit: ['graai'],              // deze troeven doen niet mee: stuur, vrijkaart, nogeen, taxi, feest, slinger, losknoop, corvee, graai, uitkoop
  //   gebeurtenissenUit: ['veildag'],     // deze gebeurtenissen niet: rommelmarkt, openhuis, drukte, veildag, ruilbeurs, jackpot, cadeautjes, rondje, stoelendans, taxatie

  // Pionnen en spelerskleuren, voor de zes plaatsen aan tafel (wie het eerst meedoet krijgt de eerste). Weglaten mag; dan is het zoals altijd.
  //   spelers: [{ kleur: '#c0182f', pion: 'feesthoed' }, { kleur: '#1a8560', pion: 'hogehoed' }, ... zes stuks],
  //   pionnen: feesthoed, hogehoed, kroon, pet, muts, strik, koksmuts, strohoed, bloemen, oren, koptelefoon, tovenaar

  // De kleurgroepen (3 tot 8, elk met 2 tot 4 plekken). Met naam: 'De jaren tachtig' erbij staat die naam boven de plekken van die kleur (bij Plekken en Bezit).
  groepen: {
    A: { kleur: '#a0dffc', upgrade: 50 },
    B: { kleur: '#66d493', upgrade: 50 },
    C: { kleur: '#fde255', upgrade: 100 },
    D: { kleur: '#fd9a4e', upgrade: 100 },
    E: { kleur: '#f76c90', upgrade: 150 },
    F: { kleur: '#a685e2', upgrade: 150 }
  },

  // De vakken, met de klok mee vanaf Start: 24, 32 of 40. De hoeken liggen vast (bij 32: 0 start, 8 afwas, 16 pot, 24 naarafwas), daartussen mag
  // elk vak straat, special, kaart, belasting of bonus (geld van de bank: { type: 'bonus', bedrag: 100 }) zijn. De precieze regels staan in
  // bordregels.js; klopt het bord niet, dan zegt het spel wat er mis is en ligt het gewone bord van 32 vakken klaar.
  vakken: [
    { type: 'start', naam: 'Start', ico: '🚀' },
    { type: 'straat', groep: 'A', naam: 'De Zolderkamer', ico: '🪜', prijs: 60, huur: 10 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'A', naam: 'De Garagebox', ico: '🔧', prijs: 60, huur: 10 },
    { type: 'straat', groep: 'A', naam: 'Het Eerste Kantoortje', ico: '🗄️', prijs: 80, huur: 12 },
    { type: 'special', naam: 'De Bakfiets', ico: '🚲', prijs: 150 },
    { type: 'straat', groep: 'B', naam: 'De Koffiehoek', ico: '☕', prijs: 100, huur: 15 },
    { type: 'straat', groep: 'B', naam: 'De Kantine', ico: '🥪', prijs: 100, huur: 15 },
    { type: 'afwas', naam: 'Afwasdienst', ico: '🧽' },
    { type: 'straat', groep: 'B', naam: 'Het Zonneterras', ico: '⛱️', prijs: 120, huur: 18 },
    { type: 'straat', groep: 'C', naam: 'De Werkplaats', ico: '🛠️', prijs: 160, huur: 24 },
    { type: 'kaart', stapel: 'verrassing', naam: 'Verrassing', ico: '🎁' },
    { type: 'straat', groep: 'C', naam: 'Het Magazijn', ico: '📦', prijs: 160, huur: 24 },
    { type: 'special', naam: 'De Partybus', ico: '🚌', prijs: 150 },
    { type: 'straat', groep: 'C', naam: 'De Showroom', ico: '✨', prijs: 180, huur: 27 },
    { type: 'belasting', naam: 'Bijdrage cadeaupot', ico: '💝', bedrag: 100 },
    { type: 'pot', naam: 'De Feestzaal', ico: '🥳' },
    { type: 'straat', groep: 'D', naam: 'De Vergaderzaal', ico: '🪑', prijs: 220, huur: 33 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'D', naam: 'De Bibliotheek', ico: '📚', prijs: 220, huur: 33 },
    { type: 'straat', groep: 'D', naam: 'Het Atelier', ico: '🎨', prijs: 240, huur: 36 },
    { type: 'special', naam: 'De Rondvaartboot', ico: '⛴️', prijs: 150 },
    { type: 'straat', groep: 'E', naam: 'De Daktuin', ico: '🌿', prijs: 280, huur: 42 },
    { type: 'straat', groep: 'E', naam: 'Het Paviljoen', ico: '🎪', prijs: 280, huur: 42 },
    { type: 'naarafwas', naam: 'Corvee!', ico: '🍽️' },
    { type: 'straat', groep: 'E', naam: 'De Sterrenwacht', ico: '🔭', prijs: 300, huur: 45 },
    { type: 'kaart', stapel: 'verrassing', naam: 'Verrassing', ico: '🎁' },
    { type: 'straat', groep: 'F', naam: 'Het Theater', ico: '🎭', prijs: 340, huur: 50 },
    { type: 'special', naam: 'De Luchtballon', ico: '🎈', prijs: 150 },
    { type: 'straat', groep: 'F', naam: 'De Balzaal', ico: '💃', prijs: 360, huur: 54 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'F', naam: 'Het Jubileumplein', ico: '🏆', prijs: 400, huur: 60 }
  ],

  // Quizvragen voor het minispel Quiz. Per vraag: vraag, 2 tot 4 opties en goed = het nummer van het goede
  // antwoord, geteld vanaf 0 (dus 0 is het eerste). Het spel husselt de antwoorden zelf.
  // Over de jubilaris schrijf je ze net zo; houd de vraag onder de 160 tekens en elk antwoord onder de 60:
  //   { vraag: 'Waar had Ria haar eerste werkdag?', opties: ['In de kantine', 'In het magazijn', 'Aan de balie'], goed: 1 },
  //   { vraag: 'Wat neemt Ria altijd mee op vakantie?', opties: ['Haar eigen kussen', 'Een pak hagelslag'], goed: 0 },
  // Makkelijker gaat het in de maker (maker.html, stap 3). Bij kaarten met 'van' maakt het spel zelf vragen: Wie vertelde dit verhaal?
  quiz: [
    { vraag: 'Hoeveel jaar getrouwd ben je bij een zilveren bruiloft?', opties: ['12,5 jaar', '25 jaar', '40 jaar', '50 jaar'], goed: 1 },
    { vraag: 'Welk jubileum hoort bij 50 jaar?', opties: ['Zilver', 'Goud', 'Diamant', 'Koper'], goed: 1 },
    { vraag: 'Welk jubileum vier je na 60 jaar huwelijk?', opties: ['Diamant', 'Zilver', 'Koper'], goed: 0 },
    { vraag: 'Hoeveel jaar is een lustrum?', opties: ['Vier', 'Vijf', 'Tien', 'Vijfentwintig'], goed: 1 },
    { vraag: 'Uit welk land komt champagne?', opties: ['Italië', 'Spanje', 'Frankrijk', 'België'], goed: 2 },
    { vraag: 'Wat betekent RSVP op een uitnodiging?', opties: ['Neem iets te eten mee', 'Laat weten of je komt', 'Kom in feestkleding'], goed: 1 },
    { vraag: 'Welk gas laat een feestballon zweven?', opties: ['Helium', 'Zuurstof', 'Koolzuur', 'Stikstof'], goed: 0 },
    { vraag: 'Hoeveel maanden zitten er in 12,5 jaar?', opties: ['125', '144', '150', '175'], goed: 2 },
    { vraag: 'Uit welk land komt de polka, die op veel feesten gedanst wordt?', opties: ['Tsjechië', 'Brazilië', 'Schotland', 'Griekenland'], goed: 0 },
    { vraag: 'Hoeveel kaarsjes blaas je in totaal uit als je van je 1e tot en met je 5e verjaardag elk jaar taart krijgt?', opties: ['5', '10', '15', '20'], goed: 2 }
  ],

  // Kaarten. anim: stuiter | draai | zweef | tril | groei
  // Effect (kies er een): geld: +/-bedrag | stappen: +/-n | naar: vaknummer | afwas: true | iedereen: bedrag | troef: true (een troef voor in de tas)
  // Optioneel: video: 'videos/naam.mp4' voor een kort animatiefilmpje in plaats van de emoji.
  kaarten: {
    herinnering: [
      { tekst: 'Weet je nog, die eerste taart? Iedereen trakteert je.', ico: '🎂', anim: 'stuiter', iedereen: 25 },
      { tekst: 'Je vindt een oude foto terug. Onbetaalbaar, maar toch: ontvang 100.', ico: '📸', anim: 'zweef', geld: 100 },
      { tekst: 'De legendarische barbecue. Jij betaalde de worstjes: betaal 50.', ico: '🌭', anim: 'tril', geld: -50 },
      { tekst: 'Terug naar waar het allemaal begon: ga naar Start.', ico: '🚀', anim: 'groei', naar: 0 },
      { tekst: 'Je hield een speech die niemand vergat. Ontvang 150.', ico: '🎤', anim: 'stuiter', geld: 150 },
      { tekst: 'Het uitje naar de Feestzaal: ga er direct naartoe.', ico: '🥳', anim: 'draai', naar: 16 },
      { tekst: 'Jubileumbonus! Ontvang 200.', ico: '💰', anim: 'groei', geld: 200 },
      { tekst: 'Jij vergat de slingers op te ruimen. Afwasdienst!', ico: '🧽', anim: 'tril', afwas: true },
      { tekst: 'Een oud-collega belt: die heeft nog iets van je liggen. Je krijgt een troef.', ico: '🔑', anim: 'stuiter', troef: true }
    ],
    verrassing: [
      { tekst: 'Confettikanon! Ga 3 vakken vooruit.', ico: '🎉', anim: 'stuiter', stappen: 3 },
      { tekst: 'De ballonnen ontsnappen. Ga 2 vakken terug.', ico: '🎈', anim: 'zweef', stappen: -2 },
      { tekst: 'Je wint de loterij van het feest. Ontvang 120.', ico: '🎟️', anim: 'draai', geld: 120 },
      { tekst: 'Je geeft een rondje. Betaal iedereen 20.', ico: '🥂', anim: 'tril', iedereen: -20 },
      { tekst: 'Het cadeau was duurder dan gedacht. Betaal 80.', ico: '🎁', anim: 'groei', geld: -80 },
      { tekst: 'Een ritje met de Luchtballon: ga er direct naartoe.', ico: '🎈', anim: 'zweef', naar: 28 },
      { tekst: 'Vuurwerk! Ontvang 60.', ico: '🎆', anim: 'groei', geld: 60 },
      { tekst: 'Polonaise! Ga 5 vakken vooruit.', ico: '💃', anim: 'draai', stappen: 5 },
      { tekst: 'Onder je stoel zit een envelop geplakt. Je krijgt een troef.', ico: '🎁', anim: 'groei', troef: true },
      { tekst: 'De goochelaar tovert iets uit de hoge hoed. Je krijgt een troef.', ico: '🎭', anim: 'draai', troef: true }
    ]
  }
};
