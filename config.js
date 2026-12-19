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
  finaleHuur: 2,       // in de laatste ronde telt alle huur zoveel keer
  duurderPer: 10,      // zonder rondelimiet: elke zoveel rondes komt er een keer de huur bij (0 = uit)
  doorstart: 300,      // wie failliet gaat in een spel met rondelimiet, begint opnieuw met dit bedrag
  steun: 100,          // extra bij Start voor de speler die het minst waard is (0 = uit)
  afkoop: 50,          // de afwasdienst afkopen kost dit bedrag (gaat in de cadeaupot)
  slingerVanaf: 2,     // zoveel plekken van een kleur heb je nodig om slingers op te hangen
  afwasVak: 8,
  upgradeNaam: 'slinger',
  upgradeFactor: [3, 7, 12, 18],       // huur x factor bij 1-4 slingers
  specialHuur: [25, 50, 100, 200],     // huur bij 1-4 voertuigen in bezit

  groepen: {
    A: { kleur: '#91b5cd', upgrade: 50 },
    B: { kleur: '#99c0a5', upgrade: 50 },
    C: { kleur: '#ecc66e', upgrade: 100 },
    D: { kleur: '#f0a868', upgrade: 100 },
    E: { kleur: '#e8776a', upgrade: 150 },
    F: { kleur: '#b79ad1', upgrade: 150 }
  },

  // 32 vakken, met de klok mee vanaf Start. De hoeken zijn 0, 8, 16 en 24.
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

  // Kaarten. anim: stuiter | draai | zweef | tril | groei
  // Effect (kies er een): geld: +/-bedrag | stappen: +/-n | naar: vaknummer | afwas: true | iedereen: bedrag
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
      { tekst: 'Jij vergat de slingers op te ruimen. Afwasdienst!', ico: '🧽', anim: 'tril', afwas: true }
    ],
    verrassing: [
      { tekst: 'Confettikanon! Ga 3 vakken vooruit.', ico: '🎉', anim: 'stuiter', stappen: 3 },
      { tekst: 'De ballonnen ontsnappen. Ga 2 vakken terug.', ico: '🎈', anim: 'zweef', stappen: -2 },
      { tekst: 'Je wint de loterij van het feest. Ontvang 120.', ico: '🎟️', anim: 'draai', geld: 120 },
      { tekst: 'Je geeft een rondje. Betaal iedereen 20.', ico: '🥂', anim: 'tril', iedereen: -20 },
      { tekst: 'Het cadeau was duurder dan gedacht. Betaal 80.', ico: '🎁', anim: 'groei', geld: -80 },
      { tekst: 'Een ritje met de Luchtballon: ga er direct naartoe.', ico: '🎈', anim: 'zweef', naar: 28 },
      { tekst: 'Vuurwerk! Ontvang 60.', ico: '🎆', anim: 'groei', geld: 60 },
      { tekst: 'Polonaise! Ga 5 vakken vooruit.', ico: '💃', anim: 'draai', stappen: 5 }
    ]
  }
};
