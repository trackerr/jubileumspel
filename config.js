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
  afwasVak: 8,
  upgradeNaam: 'slinger',
  upgradeFactor: [5, 14, 28, 40],      // huur x factor bij 1-4 slingers
  specialHuur: [25, 50, 100, 200],     // huur bij 1-4 voertuigen in bezit

  groepen: {
    A: { kleur: '#9b5de5', upgrade: 50 },
    B: { kleur: '#00bbf9', upgrade: 50 },
    C: { kleur: '#f15bb5', upgrade: 100 },
    D: { kleur: '#fb8500', upgrade: 100 },
    E: { kleur: '#e63946', upgrade: 150 },
    F: { kleur: '#2a9d8f', upgrade: 150 }
  },

  // 32 vakken, met de klok mee vanaf Start. De hoeken zijn 0, 8, 16 en 24.
  vakken: [
    { type: 'start', naam: 'Start', ico: '🚀' },
    { type: 'straat', groep: 'A', naam: 'De Zolderkamer', ico: '🪜', prijs: 60, huur: 6 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'A', naam: 'De Garagebox', ico: '🔧', prijs: 60, huur: 6 },
    { type: 'straat', groep: 'A', naam: 'Het Eerste Kantoortje', ico: '🗄️', prijs: 80, huur: 8 },
    { type: 'special', naam: 'De Bakfiets', ico: '🚲', prijs: 150 },
    { type: 'straat', groep: 'B', naam: 'De Koffiehoek', ico: '☕', prijs: 100, huur: 10 },
    { type: 'straat', groep: 'B', naam: 'De Kantine', ico: '🥪', prijs: 100, huur: 10 },
    { type: 'afwas', naam: 'Afwasdienst', ico: '🧽' },
    { type: 'straat', groep: 'B', naam: 'Het Zonneterras', ico: '⛱️', prijs: 120, huur: 12 },
    { type: 'straat', groep: 'C', naam: 'De Werkplaats', ico: '🛠️', prijs: 160, huur: 16 },
    { type: 'kaart', stapel: 'verrassing', naam: 'Verrassing', ico: '🎁' },
    { type: 'straat', groep: 'C', naam: 'Het Magazijn', ico: '📦', prijs: 160, huur: 16 },
    { type: 'special', naam: 'De Partybus', ico: '🚌', prijs: 150 },
    { type: 'straat', groep: 'C', naam: 'De Showroom', ico: '✨', prijs: 180, huur: 18 },
    { type: 'belasting', naam: 'Bijdrage cadeaupot', ico: '💝', bedrag: 100 },
    { type: 'pot', naam: 'De Feestzaal', ico: '🥳' },
    { type: 'straat', groep: 'D', naam: 'De Vergaderzaal', ico: '🪑', prijs: 220, huur: 22 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'D', naam: 'De Bibliotheek', ico: '📚', prijs: 220, huur: 22 },
    { type: 'straat', groep: 'D', naam: 'Het Atelier', ico: '🎨', prijs: 240, huur: 24 },
    { type: 'special', naam: 'De Rondvaartboot', ico: '⛴️', prijs: 150 },
    { type: 'straat', groep: 'E', naam: 'De Daktuin', ico: '🌿', prijs: 280, huur: 28 },
    { type: 'straat', groep: 'E', naam: 'Het Paviljoen', ico: '🎪', prijs: 280, huur: 28 },
    { type: 'naarafwas', naam: 'Corvee!', ico: '🍽️' },
    { type: 'straat', groep: 'E', naam: 'De Sterrenwacht', ico: '🔭', prijs: 300, huur: 30 },
    { type: 'kaart', stapel: 'verrassing', naam: 'Verrassing', ico: '🎁' },
    { type: 'straat', groep: 'F', naam: 'Het Theater', ico: '🎭', prijs: 340, huur: 34 },
    { type: 'special', naam: 'De Luchtballon', ico: '🎈', prijs: 150 },
    { type: 'straat', groep: 'F', naam: 'De Balzaal', ico: '💃', prijs: 360, huur: 36 },
    { type: 'kaart', stapel: 'herinnering', naam: 'Herinnering', ico: '📸' },
    { type: 'straat', groep: 'F', naam: 'Het Jubileumplein', ico: '🏆', prijs: 400, huur: 40 }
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
