// Jubileumspel - het bord als 3D-speelgoeddiorama (three.js). Wordt gebruikt door game.js; zonder WebGL of internet
// meldt Bord3D.beschikbaar() 'nee' en gebruikt het spel gewoon het platte bord.
//
// Bord3D.maak(container, { config, kleuren, beeld, rustig, opVak }) -> Promise<bord>
//   extra (mag, hoeft niet): opGeluid(soort) met 'dobbel' | 'tik' | 'stap' | 'vlieg' | 'land'; opKapot() als het beeld wegvalt en niet terugkomt.
// bord: zetStand, rol, loop, spring, kijk, markeer, feest, stop, ruim (en meting() om de belasting te bekijken).
//
// Alles wat stilstaat zit in enkele grote samengevoegde vormen, zodat een telefoon maar weinig hoeft te tekenen.
// Er wordt alleen getekend als er iets beweegt; de draaimolen in het midden komt na een tijdje vanzelf tot rust.
const DRIE = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
let T = null;
try { T = await import(DRIE); } catch (e) { console.warn('3D-bord: three.js laadt niet', e); }

const K = { creme: '#f7f0df', navy: '#2b3a5c', inkt: '#263453', oranje: '#f09a3e', zalm: '#e76a5c', zand: '#efc258', salie: '#8fc09c', blauw: '#7fb0d2',
  lila: '#ae8bd0', hout: '#c68d57', donkerhout: '#8d5f3c', groen: '#63a673', donkergroen: '#47845b', gras: '#a9cc98', steen: '#e5d6b8', grijs: '#b9c3cf',
  wit: '#fffaf0', rood: '#d2493f', goud: '#f4b93a', roze: '#f3a6a0', licht: '#ffdf94', glas: '#bfe0ee' };
const FEEST = [K.zalm, K.zand, K.salie, K.blauw, K.oranje, K.lila];

// ---------------------------------------------------------------- maten van het bord (1 = ongeveer een pionnetje en een half)
const RB = 1.2, RD = 1.95;      // vak op de voorste en achterste rij: breedte en diepte
const ZB = 1.8, ZD = 1.6;       // vak aan de zijkant
const Y0 = 0.16, TOP = 0.27;    // bovenkant van de plank en van de tegels
const PLEIN = { x: 0, z: 2.32, bx: 2.75, bz: 1.62 };   // dansvloer waar de stenen rollen
const STEEN = 0.74;

const klem = (x, a, b) => Math.max(a, Math.min(b, x));
const zacht = f => f * f * (3 - 2 * f);
const wacht = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- Klei: verzamelt losse vormpjes in een enkele vorm met kleuren
class Klei {
  constructor(lamp) { this.p = []; this.n = []; this.k = []; this.v = []; this.i = []; this.basis = new T.Matrix4(); this.vak = -1; this.y0 = 0; this.lamp = lamp || null; this.dim = true; }
  // Zet de plek waar de volgende vormpjes komen; geldt ook voor de lampjes die erbij horen.
  plaats(x, y, z, s = 1, ry = 0, vak = -1) {
    this.basis.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s));
    this.vak = vak; this.y0 = y;
    if (this.lamp) { this.lamp.basis.copy(this.basis); this.lamp.vak = vak; }
    return this;
  }
  voeg(geo, kleur, x = 0, y = 0, z = 0, o = {}) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')),
      new T.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(this.basis);
    const nm = new T.Matrix3().getNormalMatrix(m), P = geo.attributes.position, Q = geo.attributes.normal, start = this.p.length / 3;
    const c = kleur instanceof T.Color ? kleur : new T.Color(kleur), w = new T.Vector3();
    for (let a = 0; a < P.count; a++) {
      w.fromBufferAttribute(P, a).applyMatrix4(m); this.p.push(w.x, w.y, w.z);
      const f = this.dim ? 0.80 + 0.20 * klem((w.y - this.y0) / 0.32, 0, 1) : 1;      // onderaan iets donkerder: dan staat alles steviger op tafel
      this.k.push(c.r * f, c.g * f, c.b * f); this.v.push(this.vak);
      w.fromBufferAttribute(Q, a).applyMatrix3(nm).normalize(); this.n.push(w.x, w.y, w.z);
    }
    if (geo.index) for (let a = 0; a < geo.index.count; a++) this.i.push(start + geo.index.getX(a));
    else for (let a = 0; a < P.count; a++) this.i.push(start + a);
    geo.dispose();
    return this;
  }
  // y is bij alle rechte vormen de onderkant
  doos(kl, w, h, d, x, y, z, o = {}) {
    let g;
    if (o.r) {
      g = new T.BoxGeometry(w, h, d, 3, 3, 3);
      const P = g.attributes.position, Q = g.attributes.normal, r = Math.min(o.r, w / 2, h / 2, d / 2), bi = [w / 2 - r, h / 2 - r, d / 2 - r], v = [0, 0, 0], half = [w / 2, h / 2, d / 2];
      for (let a = 0; a < P.count; a++) {
        ['getX', 'getY', 'getZ'].forEach((f, n) => { const q = P[f](a); v[n] = Math.abs(q) > half[n] - 1e-6 ? q : Math.sign(q) * bi[n]; });
        const e = v.map((q, n) => klem(q, -bi[n], bi[n])), u = v.map((q, n) => q - e[n]), l = Math.hypot(...u) || 1;
        P.setXYZ(a, e[0] + u[0] / l * r, e[1] + u[1] / l * r, e[2] + u[2] / l * r); Q.setXYZ(a, u[0] / l, u[1] / l, u[2] / l);
      }
    } else g = new T.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    return this.voeg(g, kl, x, y, z, o);
  }
  cil(kl, rb, ro, h, x, y, z, o = {}) { const g = new T.CylinderGeometry(rb, ro, h, o.n || 16, 1, !!o.open); g.translate(0, h / 2, 0); return this.voeg(g, kl, x, y, z, o); }
  bol(kl, r, x, y, z, o = {}) { return this.voeg(new T.SphereGeometry(r, o.n || 14, o.m || 10, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI), kl, x, y, z, o); }
  ring(kl, R, r, x, y, z, o = {}) { return this.voeg(new T.TorusGeometry(R, r, o.m || 6, o.n || 20, o.boog || Math.PI * 2), kl, x, y, z, o); }
  draai(kl, punten, x, y, z, o = {}) { return this.voeg(new T.LatheGeometry(punten.map(q => new T.Vector2(q[0], q[1])), o.n || 18), kl, x, y, z, o); }
  // zadeldak: de nok loopt van voor naar achter
  dak(kl, w, h, d, x, y, z, o = {}) { return this.plaat(kl, [[-w / 2, 0], [w / 2, 0], [0, h]], d, x, y, z, o); }
  // platte vorm (in x en y) met dikte d
  plaat(kl, punten, d, x, y, z, o = {}) {
    const s = new T.Shape(punten.map(q => new T.Vector2(q[0], q[1])));
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: !!o.bv, bevelSize: o.bv || 0, bevelThickness: o.bv || 0, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -d / 2);
    return this.voeg(g, kl, x, y, z, o);
  }
  // liggende plaat met ronde hoeken
  tegel(kl, w, d, h, r, x, y, z, o = {}) {
    const bv = o.bv == null ? 0.025 : o.bv, s = rondeVorm(w - bv * 2, d - bv * 2, Math.max(0.01, r - bv));
    if (o.rand) s.holes.push(rondeVorm(w - o.rand * 2, d - o.rand * 2, Math.max(0.02, r - o.rand)));
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.001, h - bv * 2), bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 5 });
    g.translate(0, 0, bv); g.rotateX(-Math.PI / 2);
    return this.voeg(g, kl, x, y, z, o);
  }
  // staafje of draadje tussen twee punten
  lijn(kl, a, b, r, o = {}) {
    const A = new T.Vector3(...a), B = new T.Vector3(...b), l = A.distanceTo(B), g = new T.CylinderGeometry(r, r, l, o.n || 6, 1, true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize())); A.add(B).multiplyScalar(0.5);
    return this.voeg(g, kl, A.x, A.y, A.z);
  }
  geometrie() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.k, 3)); g.setAttribute('vakNr', new T.Float32BufferAttribute(this.v, 1));
    g.setIndex(this.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}
function rondeVorm(w, d, r) {
  const s = new T.Shape(), a = w / 2, b = d / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  return s;
}

// ---------------------------------------------------------------- de gebouwtjes. Elk past in ongeveer 1 breed, 0,75 diep en 1 hoog; de voorkant wijst naar +z.
// k = klei, k.lamp = lichtgevende delen.
const raam = (k, x, y, z, w = 0.12, h = 0.14) => { k.doos(K.wit, w + 0.035, h + 0.035, 0.02, x, y - 0.0175, z); k.lamp.doos(K.licht, w, h, 0.026, x, y, z); };
const deur = (k, x, z, kl = K.navy, w = 0.15, h = 0.25) => { k.doos(K.wit, w + 0.04, h + 0.02, 0.02, x, 0, z); k.doos(kl, w, h, 0.03, x, 0, z); k.bol(K.goud, 0.013, x + w * 0.3, h * 0.45, z + 0.02, { n: 6, m: 4 }); };
const vlag = (k, x, y, z, kl, h = 0.25) => { k.cil(K.navy, 0.011, 0.011, h, x, y, z, { n: 6 }); k.plaat(kl, [[0, 0], [0.17, 0.05], [0, 0.1]], 0.012, x, y + h - 0.1, z); };
const kist = (k, s, x, y, z, ry = 0, kl = K.hout) => { k.doos(kl, s, s, s, x, y, z, { ry, r: 0.012 }); k.doos(K.steen, s * 0.22, s * 1.02, s * 1.02, x, y, z, { ry }); };
const plant = (k, x, y, z, s = 1, kl = K.groen) => { k.cil(K.zalm, 0.055 * s, 0.04 * s, 0.08 * s, x, y, z, { n: 8 }); k.bol(kl, 0.085 * s, x, y + 0.14 * s, z, { n: 8, m: 6 }); };
const boom = (k, x, y, z, s = 1, kl = K.groen) => { k.cil(K.donkerhout, 0.035 * s, 0.05 * s, 0.25 * s, x, y, z, { n: 7 }); k.bol(kl, 0.21 * s, x, y + 0.4 * s, z, { n: 10, m: 8 }); k.bol(kl, 0.14 * s, x + 0.1 * s, y + 0.55 * s, z + 0.03 * s, { n: 9, m: 7 }); };
const luifel = (k, w, x, y, z, d = 0.2, kl = K.zalm) => { const n = 7, b = w / n; for (let a = 0; a < n; a++) { const q = a % 2 ? K.wit : kl, X = x - w / 2 + b * (a + 0.5); k.doos(q, b, 0.025, d, X, y, z + d / 2, { rx: 0.45 }); k.cil(q, b / 2, b / 2, 0.02, X, y - d * 0.43, z + d * 0.93, { n: 10, rx: Math.PI / 2 }); } };
const wiel = (k, r, x, y, z, d = 0.05) => { k.cil(K.navy, r, r, d, x, y, z - d / 2, { rx: Math.PI / 2, n: 14 }); k.cil(K.wit, r * 0.5, r * 0.5, d + 0.012, x, y, z - d / 2 - 0.006, { rx: Math.PI / 2, n: 10 }); };
function basisHuis(k, muur, dakKl, w = 0.68, h = 0.4, d = 0.52) {
  k.doos(muur, w, h, d, 0, 0, 0, { r: 0.025 }); k.doos(K.steen, w + 0.04, 0.05, d + 0.04, 0, 0, 0);
  k.dak(muur, w, 0.32, d - 0.02, 0, h - 0.005, 0);
  const l = Math.hypot(w / 2, 0.32) + 0.07, hoek = Math.atan2(0.32, w / 2);
  [-1, 1].forEach(s => k.doos(dakKl, l, 0.05, d + 0.13, s * (w / 4 + 0.022), h + 0.135, 0, { rz: -s * hoek, r: 0.015 }));
}
const rondeZaal = (k, muur, dakKl) => { k.cil(muur, 0.4, 0.4, 0.34, 0, 0, 0, { n: 12 }); for (let a = 0; a < 12; a++) { const q = a % 2 ? K.wit : dakKl, g = new T.ConeGeometry(0.48, 0.36, 2, 1, true, a * Math.PI / 6, Math.PI / 6); k.voeg(g, q, 0, 0.52, 0); } k.cil(K.wit, 0.485, 0.485, 0.035, 0, 0.325, 0, { n: 24 }); };

const GEBOUW = {
  huis(k) { basisHuis(k, K.zand, K.zalm); deur(k, -0.14, 0.26, K.groen); raam(k, 0.16, 0.12, 0.26); raam(k, 0, 0.45, 0.25, 0.1, 0.1); k.doos(K.zalm, 0.1, 0.25, 0.1, 0.2, 0.55, -0.1); },
  zolder(k) { basisHuis(k, K.creme, K.blauw, 0.62, 0.34); raam(k, 0, 0.42, 0.25, 0.14, 0.12); deur(k, 0, 0.26, K.zalm);
    [-0.05, 0.05].forEach(x => k.lijn(K.donkerhout, [0.31 + x, 0, 0.36], [0.24 + x, 0.62, 0.27], 0.014)); for (let a = 1; a < 7; a++) k.lijn(K.hout, [0.255 - a * 0.01 + 0.005, a * 0.088, 0.36 - a * 0.013], [0.365 - a * 0.01, a * 0.088, 0.36 - a * 0.013], 0.011);
    kist(k, 0.15, -0.38, 0, 0.24, 0.3); },
  garage(k) { k.doos(K.zand, 0.8, 0.44, 0.52, 0, 0, -0.06, { r: 0.02 }); k.dak(K.zalm, 0.94, 0.24, 0.62, 0, 0.44, -0.06); k.doos(K.navy, 0.54, 0.34, 0.02, 0, 0, 0.21); for (let a = 0; a < 3; a++) k.doos(K.grijs, 0.54, 0.05, 0.03, 0, 0.33 - a * 0.056, 0.212);
    k.doos(K.zalm, 0.36, 0.11, 0.34, 0, 0.05, 0.26, { r: 0.04 }); k.doos(K.glas, 0.28, 0.1, 0.18, 0, 0.14, 0.2, { r: 0.03 }); [-0.13, 0.13].forEach(x => { k.cil(K.navy, 0.05, 0.05, 0.05, x - 0.025, 0.05, 0.37, { rz: -Math.PI / 2, n: 10 }); k.lamp.bol(K.licht, 0.025, x, 0.11, 0.43, { n: 7, m: 5 }); });
    [0, 1].forEach(a => k.ring(K.navy, 0.055, 0.025, 0.44, 0.03 + a * 0.05, 0.28, { rx: Math.PI / 2, n: 12 })); },
  kantoortje(k) { k.doos(K.wit, 0.36, 0.86, 0.4, 0, 0, -0.04, { r: 0.02 }); k.doos(K.zalm, 0.26, 0.56, 0.38, -0.29, 0, -0.03, { r: 0.02 }); k.doos(K.zand, 0.26, 0.64, 0.38, 0.29, 0, -0.03, { r: 0.02 }); k.doos(K.zalm, 0.4, 0.05, 0.44, 0, 0.86, -0.04, { r: 0.015 });
    for (let r = 0; r < 4; r++) [-0.09, 0.09].forEach(x => raam(k, x, 0.27 + r * 0.145, 0.165, 0.09, 0.08)); for (let r = 0; r < 3; r++) { raam(k, -0.29, 0.12 + r * 0.14, 0.165, 0.11, 0.07); raam(k, 0.29, 0.14 + r * 0.16, 0.165, 0.11, 0.08); } deur(k, 0, 0.17, K.blauw, 0.18, 0.2); vlag(k, 0.1, 0.9, -0.05, K.salie, 0.2); },
  bakfiets(k) { const z = 0.05; k.doos(K.hout, 0.38, 0.22, 0.3, -0.2, 0.13, z, { r: 0.02 }); k.doos(K.donkerhout, 0.41, 0.03, 0.33, -0.2, 0.34, z); [[K.zalm, -0.29, 0.02], [K.zand, -0.12, -0.03], [K.salie, -0.2, 0.08]].forEach(q => k.bol(q[0], 0.09, q[1], 0.4, z + q[2], { n: 9, m: 7 }));
    [[-0.32, 0.17], [-0.32, -0.17], [0.34, 0]].forEach((q, n) => { const r = n < 2 ? 0.11 : 0.16; k.ring(K.navy, r, 0.022, q[0], r + 0.02, z + q[1], { n: 18 }); k.cil(K.grijs, 0.02, 0.02, 0.05, q[0], r + 0.02, z + q[1] - 0.025, { rx: Math.PI / 2, n: 6 }); [0, 1, 2].forEach(a => k.doos(K.grijs, r * 1.9, 0.008, 0.008, q[0], r + 0.02, z + q[1], { rz: a * Math.PI / 3 })); });
    [[[0, 0.17, z], [0.34, 0.18, z]], [[0, 0.17, z], [0.2, 0.44, z]], [[0.34, 0.18, z], [0.2, 0.44, z]], [[0, 0.17, z], [-0.01, 0.52, z]]].forEach(l => k.lijn(K.salie, l[0], l[1], 0.02)); k.doos(K.navy, 0.15, 0.04, 0.09, 0.21, 0.45, z, { r: 0.015 }); k.lijn(K.navy, [0, 0.54, z - 0.13], [0, 0.54, z + 0.13], 0.018); },
  koffie(k) { k.doos(K.hout, 0.62, 0.28, 0.36, 0, 0, -0.1, { r: 0.02 }); k.doos(K.donkerhout, 0.7, 0.035, 0.42, 0, 0.28, -0.1); luifel(k, 0.6, 0, 0.27, 0.06, 0.2, K.salie);
    k.cil(K.blauw, 0.31, 0.24, 0.035, 0, 0.315, -0.1, { n: 22 }); k.draai(K.zalm, [[0, 0], [0.12, 0], [0.19, 0.08], [0.235, 0.29], [0.2, 0.29], [0.19, 0.25], [0, 0.25]], 0, 0.35, -0.1, { n: 22 }); k.cil(K.donkerhout, 0.195, 0.195, 0.012, 0, 0.6, -0.1, { n: 20 }); k.ring(K.zalm, 0.075, 0.024, 0.25, 0.5, -0.1, { n: 14 });
    [[0, 0.74, 0.05], [0.05, 0.84, 0.042], [-0.01, 0.92, 0.032]].forEach(q => k.lamp.bol(K.wit, q[2], q[0], q[1], -0.1, { n: 8, m: 6 })); },
  kantine(k) { k.doos(K.salie, 0.8, 0.3, 0.36, 0, 0, -0.1, { r: 0.02 }); k.doos(K.wit, 0.84, 0.035, 0.42, 0, 0.3, -0.1); luifel(k, 0.78, 0, 0.29, 0.06, 0.2, K.oranje);
    const y = 0.335; const lg = [[K.zand, 0.09, 0], [K.groen, 0.035, 0.03], [K.zalm, 0.04, 0], [K.wit, 0.03, 0.02], [K.zand, 0.1, 0]]; let h = y; lg.forEach(q => { k.plaat(q[0], [[-0.27 - q[2], -0.2 - q[2]], [0.27 + q[2], -0.2 - q[2]], [0, 0.22 + q[2]]], q[1], 0.05, h + q[1] / 2, -0.12, { rx: -Math.PI / 2, bv: 0.012 }); h += q[1] + 0.018; });
    k.cil(K.wit, 0.012, 0.012, 0.2, 0.05, h, -0.1, { n: 5 }); k.bol(K.zalm, 0.04, 0.05, h + 0.2, -0.1, { n: 8, m: 6 }); k.cil(K.blauw, 0.07, 0.055, 0.17, -0.31, y, -0.08, { n: 12 }); k.cil(K.zalm, 0.01, 0.01, 0.26, -0.3, y, -0.08, { n: 5, rz: 0.15 }); },
  afwas(k) { k.doos(K.blauw, 0.92, 0.34, 0.46, 0, 0, -0.05, { r: 0.03 }); k.doos(K.wit, 0.98, 0.05, 0.52, 0, 0.34, -0.05, { r: 0.02 }); k.doos(K.navy, 0.42, 0.02, 0.32, -0.2, 0.38, -0.05); [[-0.32, 0.4, 0.02, 0.09], [-0.18, 0.42, -0.08, 0.12], [-0.06, 0.4, 0.03, 0.08], [-0.2, 0.41, 0.07, 0.08], [-0.28, 0.5, -0.1, 0.06]].forEach(q => k.bol(K.wit, q[3], q[0], q[1], q[2], { n: 9, m: 7 }));
    k.lijn(K.grijs, [-0.2, 0.36, -0.26], [-0.2, 0.66, -0.26], 0.025); k.ring(K.grijs, 0.09, 0.024, -0.2, 0.66, -0.17, { ry: Math.PI / 2, boog: Math.PI, n: 10 }); for (let a = 0; a < 6; a++) k.cil(a % 2 ? K.wit : FEEST[a % 5], 0.17, 0.12, 0.028, 0.27, 0.39 + a * 0.035, -0.05, { n: 18 });
    k.doos(K.zand, 0.15, 0.06, 0.1, 0.02, 0.39, 0.12, { r: 0.02, ry: 0.3 }); k.lamp.bol('#d8f0ff', 0.05, -0.08, 0.72, 0, { n: 8, m: 6 }); k.lamp.bol('#d8f0ff', 0.03, 0.03, 0.82, 0.05, { n: 7, m: 5 }); [-0.23, 0.23].forEach(x => { k.doos(K.wit, 0.38, 0.24, 0.02, x, 0.05, 0.185); k.bol(K.navy, 0.02, x * 0.4, 0.2, 0.2, { n: 6, m: 4 }); }); },
  terras(k) { k.doos(K.hout, 0.94, 0.04, 0.72, 0, 0, 0, { r: 0.01 }); k.cil(K.navy, 0.022, 0.022, 0.8, 0, 0.03, -0.05, { n: 7 }); for (let a = 0; a < 8; a++) { const g = new T.ConeGeometry(0.47, 0.24, 1, 1, true, a * Math.PI / 4, Math.PI / 4); g.scale(1, 1, 1); k.voeg(g, [K.zalm, K.zand, K.salie, K.wit][a % 4], 0, 0.84, -0.05); } k.bol(K.goud, 0.035, 0, 0.98, -0.05, { n: 8, m: 6 }); k.cil(K.wit, 0.2, 0.2, 0.03, 0, 0.3, -0.05, { n: 18 });
    [[-0.3, 0.12, K.salie, 1], [0.3, 0.12, K.zalm, -1]].forEach(q => { k.doos(q[2], 0.17, 0.035, 0.17, q[0], 0.17, q[1], { r: 0.012 }); k.doos(q[2], 0.03, 0.2, 0.17, q[0] - q[3] * 0.08, 0.19, q[1], { r: 0.012 }); [-0.06, 0.06].forEach(a => [-0.06, 0.06].forEach(b => k.cil(K.navy, 0.01, 0.01, 0.16, q[0] + a, 0.02, q[1] + b, { n: 5 }))); }); k.cil(K.oranje, 0.03, 0.022, 0.08, 0.07, 0.33, 0.02, { n: 8 }); k.cil(K.blauw, 0.03, 0.022, 0.08, -0.07, 0.33, 0.02, { n: 8 }); },
  werkplaats(k) { k.doos(K.blauw, 0.74, 0.38, 0.48, 0, 0, -0.1, { r: 0.02 }); [-1, 0, 1].forEach(a => { k.plaat(K.zalm, [[-0.123, 0], [0.123, 0], [0.123, 0.18]], 0.48, a * 0.247, 0.38, -0.1); k.lamp.doos(K.licht, 0.01, 0.1, 0.36, a * 0.247 + 0.128, 0.41, -0.1); }); k.doos(K.navy, 0.3, 0.27, 0.02, -0.14, 0, 0.145); raam(k, 0.2, 0.13, 0.145, 0.17, 0.12);
    k.doos(K.donkerhout, 0.42, 0.05, 0.16, 0.18, 0.12, 0.29); [0.02, 0.34].forEach(x => k.doos(K.donkerhout, 0.04, 0.12, 0.13, x, 0, 0.29)); k.lijn(K.zand, [0.05, 0.19, 0.3], [0.3, 0.19, 0.27], 0.02); k.cil(K.zalm, 0.04, 0.04, 0.13, 0.3, 0.19, 0.205, { rx: Math.PI / 2, n: 10 });
    k.ring(K.goud, 0.12, 0.035, -0.3, 0.14, 0.24, { n: 16, m: 5 }); for (let a = 0; a < 8; a++) k.doos(K.goud, 0.05, 0.05, 0.06, -0.3 + Math.cos(a * Math.PI / 4) * 0.165, 0.115 + Math.sin(a * Math.PI / 4) * 0.165, 0.24, { rz: 0 }); },
  verrassing(k) { k.doos(K.zalm, 0.56, 0.44, 0.5, 0, 0, 0, { r: 0.03 }); k.doos(K.rood, 0.63, 0.13, 0.57, 0, 0.42, 0, { r: 0.03 }); k.doos(K.zand, 0.13, 0.565, 0.59, 0, 0, 0); k.doos(K.zand, 0.65, 0.565, 0.12, 0, 0, 0);
    [-1, 1].forEach(s => { k.ring(K.zand, 0.12, 0.04, s * 0.13, 0.65, 0, { rz: s * 0.4, sx: 1.25, sy: 0.85, n: 16 }); }); k.bol(K.goud, 0.065, 0, 0.6, 0.02, { n: 9, m: 7 }); k.doos(K.salie, 0.2, 0.16, 0.2, 0.36, 0, 0.24, { ry: 0.4, r: 0.02 }); k.doos(K.wit, 0.04, 0.17, 0.21, 0.36, 0, 0.24, { ry: 0.4 }); },
  magazijn(k) { k.doos(K.zalm, 0.86, 0.42, 0.46, 0, 0, -0.12, { r: 0.02 }); k.dak(K.blauw, 0.96, 0.22, 0.56, 0, 0.42, -0.12); k.doos(K.navy, 0.56, 0.33, 0.02, 0, 0, 0.115); [[-0.19, 0, 0.2, 0.17], [0, 0, 0.23, 0.17], [0.19, 0, 0.2, 0.17], [-0.09, 0.17, 0.2, 0.15], [0.34, 0, 0.31, 0.14]].forEach((q, n) => kist(k, q[3], q[0], q[1], q[2], (n % 3 - 1) * 0.15, n % 2 ? K.zand : K.hout)); k.lamp.bol(K.licht, 0.035, 0, 0.47, 0.18, { n: 8, m: 6 }); },
  partybus(k) { const z = 0.02; k.doos(K.zalm, 0.98, 0.2, 0.38, 0, 0.1, z, { r: 0.05 }); k.doos(K.zand, 0.94, 0.26, 0.36, -0.01, 0.27, z, { r: 0.05 }); k.doos(K.wit, 0.9, 0.04, 0.34, -0.01, 0.52, z, { r: 0.015 }); [-0.32, -0.14, 0.04, 0.22].forEach(x => { k.doos(K.navy, 0.15, 0.15, 0.37, x, 0.32, z, { r: 0.02 }); k.lamp.doos(K.licht, 0.12, 0.11, 0.385, x, 0.34, z); }); k.doos(K.glas, 0.1, 0.17, 0.32, 0.43, 0.3, z, { r: 0.02 });
    [-0.29, 0.29].forEach(x => [-0.19, 0.19].forEach(d => wiel(k, 0.1, x, 0.1, z + d))); FEEST.forEach((c, a) => k.lamp.bol(c, 0.03, -0.4 + a * 0.155, 0.585, z + 0.12, { n: 7, m: 5 })); k.lamp.bol(K.licht, 0.035, 0.49, 0.2, z + 0.11, { n: 7, m: 5 }); k.bol(K.grijs, 0.09, -0.15, 0.64, z - 0.05, { n: 8, m: 6 }); },
  showroom(k) { k.doos(K.wit, 0.8, 0.56, 0.46, 0, 0, -0.1, { r: 0.02 }); k.doos(K.zand, 0.86, 0.13, 0.52, 0, 0.52, -0.1, { r: 0.02 }); k.doos(K.navy, 0.46, 0.28, 0.02, 0.12, 0.06, 0.135); k.lamp.doos('#cfeaf5', 0.42, 0.24, 0.026, 0.12, 0.08, 0.135); deur(k, -0.25, 0.135, K.salie, 0.15, 0.28); luifel(k, 0.8, 0, 0.45, 0.12, 0.2, K.zalm); ster(k, 0.12, 0, 0.8, -0.08); k.cil(K.goud, 0.05, 0.05, 0.05, 0.12, 0.08, 0.16, { n: 10 }); k.bol(K.zalm, 0.05, 0.12, 0.17, 0.17, { n: 8, m: 6 }); },
  cadeaupot(k) { k.bol(K.roze, 0.33, 0, 0.42, -0.02, { sx: 1.18, sy: 0.92, n: 20, m: 14 }); k.cil('#ee8f88', 0.12, 0.13, 0.13, 0.33, 0.42, 0.02, { rz: -Math.PI / 2, n: 14 }); [-0.045, 0.045].forEach(z => k.bol(K.navy, 0.022, 0.462, 0.43, z + 0.02, { n: 6, m: 5 })); [-0.13, 0.13].forEach(z => { k.cil('#ee8f88', 0.0, 0.09, 0.14, 0.17, 0.66, z, { rz: -0.35, rx: z * 2, n: 8 }); k.bol(K.navy, 0.03, 0.285, 0.55, z * 1.05, { n: 8, m: 6 }); [-0.17, 0.17].forEach(x => k.cil('#ee8f88', 0.075, 0.065, 0.18, x, 0, z, { n: 9 })); });
    k.doos(K.navy, 0.16, 0.02, 0.05, -0.05, 0.715, -0.02); k.cil(K.goud, 0.12, 0.12, 0.035, -0.05, 0.83, -0.037, { rx: Math.PI / 2, n: 18 }); k.ring('#ee8f88', 0.05, 0.016, -0.42, 0.48, -0.02, { n: 12 }); hart(k, 0.11, -0.04, 0.42, 0.29); },
  feestzaal(k) { k.cil(K.steen, 0.5, 0.52, 0.06, 0, 0, 0, { n: 20 }); k.basis.multiply(new T.Matrix4().makeTranslation(0, 0.06, 0)); k.lamp.basis.copy(k.basis); rondeZaal(k, K.creme, K.lila); for (let a = -2; a <= 2; a++) { const h = a * 0.5; if (a) raam(k, Math.sin(h) * 0.395, 0.1, Math.cos(h) * 0.395 - 0.01, 0.1, 0.15); } deur(k, 0, 0.395, K.zalm, 0.18, 0.25); k.cil(K.goud, 0.05, 0.06, 0.07, 0, 0.67, 0, { n: 10 }); vlag(k, 0, 0.72, 0, K.zalm, 0.26);
    [[-0.4, K.zalm], [0.4, K.blauw]].forEach(q => { k.lijn(K.wit, [q[0], 0, 0.3], [q[0] * 1.05, 0.5, 0.3], 0.006, { n: 4 }); k.bol(q[1], 0.1, q[0] * 1.05, 0.58, 0.3, { sy: 1.15, n: 11, m: 8 }); }); },
  vergaderzaal(k) { k.doos(K.lila, 0.9, 0.04, 0.72, 0, 0, 0, { r: 0.01 }); k.doos(K.creme, 0.9, 0.62, 0.05, 0, 0.03, -0.32, { r: 0.015 }); k.doos(K.donkerhout, 0.44, 0.3, 0.03, 0, 0.24, -0.285); k.lamp.doos(K.wit, 0.39, 0.25, 0.035, 0, 0.265, -0.285); [0.1, 0.17, 0.13].forEach((h, a) => k.doos([K.zalm, K.salie, K.blauw][a], 0.07, h, 0.02, -0.1 + a * 0.1, 0.285, -0.26));
    k.tegel(K.hout, 0.62, 0.28, 0.045, 0.13, 0, 0.23, 0.05); [-0.18, 0.18].forEach(x => k.cil(K.navy, 0.03, 0.05, 0.2, x, 0.03, 0.05, { n: 8 })); [[-0.19, 0.27, K.zalm], [0.02, 0.27, K.zand], [0.22, 0.27, K.salie], [-0.4, 0.05, K.blauw], [0.4, 0.05, K.oranje]].forEach(q => { k.cil(q[2], 0.07, 0.07, 0.04, q[0], 0.15, q[1], { n: 10 }); k.cil(K.navy, 0.015, 0.05, 0.13, q[0], 0.03, q[1], { n: 6 }); }); },
  bibliotheek(k) { k.doos(K.hout, 0.9, 0.05, 0.42, 0, 0, 0, { r: 0.012 }); [[-0.33, 0.16, 0.68, K.zalm, 0], [-0.17, 0.13, 0.56, K.zand, 0], [-0.02, 0.15, 0.74, K.blauw, 0], [0.13, 0.12, 0.6, K.salie, 0], [0.31, 0.15, 0.62, K.lila, -0.2]].forEach(b => { k.doos(b[3], b[1], b[2], 0.34, b[0], 0.05, 0, { rz: b[4], r: 0.015 }); k.doos(K.wit, b[1] * 0.72, 0.012, 0.3, b[0] - Math.sin(b[4]) * (b[2]), 0.05 + b[2] * Math.cos(b[4]) - 0.002, -0.01, { rz: b[4] }); [0.16, 0.8].forEach(h => k.doos(K.goud, b[1] * 1.03, 0.025, 0.345, b[0] - Math.sin(b[4]) * b[2] * h, 0.05 + b[2] * h * Math.cos(b[4]), 0, { rz: b[4] })); });
    k.doos(K.wit, 0.3, 0.04, 0.2, 0.05, 0.02, 0.32, { ry: 0.2 }); k.doos(K.zalm, 0.32, 0.025, 0.22, 0.05, 0, 0.32, { ry: 0.2 }); },
  atelier(k) { [[-0.24, 0.2, 0.02, 0.8], [0.24, 0.2, -0.02, 0.8]].forEach(l => k.lijn(K.donkerhout, [l[0], 0, l[1]], [l[2], 0.92, -0.08], 0.022)); k.lijn(K.donkerhout, [0, 0, -0.32], [0, 0.88, -0.09], 0.02); k.doos(K.hout, 0.6, 0.04, 0.09, 0, 0.26, 0.14); k.doos(K.hout, 0.6, 0.5, 0.03, 0, 0.3, 0.1, { rx: -0.25 }); k.doos(K.wit, 0.54, 0.44, 0.035, 0, 0.33, 0.1, { rx: -0.25 });
    [[K.blauw, -0.12, 0.2, 0.1], [K.zand, 0.13, 0.33, 0.07], [K.salie, 0.05, 0.1, 0.12], [K.zalm, -0.13, 0.36, 0.06]].forEach(q => k.cil(q[0], q[3], q[3], 0.012, q[1], 0.33 + q[2] * Math.cos(0.25), 0.122 - q[2] * 0.25, { rx: Math.PI / 2 - 0.25, n: 14 })); [[K.zalm, -0.38], [K.blauw, 0.38]].forEach(q => { k.cil(K.grijs, 0.07, 0.07, 0.12, q[1], 0, 0.22, { n: 12 }); k.cil(q[0], 0.062, 0.062, 0.008, q[1], 0.118, 0.22, { n: 12 }); }); k.lijn(K.zand, [0.38, 0.1, 0.22], [0.46, 0.38, 0.2], 0.012); },
  boot(k) { k.tegel(K.blauw, 1.06, 0.74, 0.05, 0.2, 0, 0, 0); [[-0.35, 0.3], [0.2, 0.32], [0.4, -0.3]].forEach(q => k.doos(K.wit, 0.18, 0.012, 0.025, q[0], 0.048, q[1])); const romp = [[-0.42, 0.2], [0.5, 0.24], [0.36, 0], [-0.34, 0]]; k.plaat(K.salie, romp, 0.26, 0, 0.04, 0, { bv: 0.035 }); k.doos(K.zalm, 0.86, 0.045, 0.35, 0.02, 0.23, 0, { r: 0.02 }); k.doos(K.zand, 0.54, 0.16, 0.25, -0.07, 0.27, 0, { r: 0.025 }); k.doos(K.wit, 0.6, 0.03, 0.3, -0.07, 0.43, 0, { r: 0.012 }); [-0.26, -0.12, 0.02, 0.14].forEach(x => k.lamp.cil(K.licht, 0.042, 0.042, 0.02, x, 0.35, 0.12, { rx: Math.PI / 2, n: 10 }));
    k.doos(K.wit, 0.18, 0.12, 0.18, 0.05, 0.46, 0, { r: 0.02 }); k.cil(K.zalm, 0.06, 0.06, 0.2, -0.16, 0.45, 0, { n: 12, rz: 0.08 }); k.cil(K.navy, 0.063, 0.063, 0.045, -0.175, 0.62, 0, { n: 12, rz: 0.08 }); vlag(k, 0.42, 0.26, 0, K.oranje, 0.28); },
  daktuin(k) { k.doos(K.creme, 0.84, 0.34, 0.56, 0, 0, -0.04, { r: 0.02 }); [-0.26, 0, 0.26].forEach(x => raam(k, x, 0.11, 0.245, 0.14, 0.13)); k.doos(K.hout, 0.92, 0.06, 0.64, 0, 0.34, -0.04, { r: 0.015 }); k.doos(K.gras, 0.84, 0.03, 0.56, 0, 0.39, -0.04); boom(k, -0.25, 0.41, -0.12, 0.72); boom(k, 0.28, 0.41, -0.16, 0.6, K.donkergroen); [[0, 0.02], [0.14, 0.08], [-0.08, 0.13], [-0.3, 0.14], [0.3, 0.1]].forEach((q, n) => { k.cil(K.groen, 0.01, 0.01, 0.1, q[0], 0.41, q[1], { n: 5 }); k.bol(FEEST[n], 0.045, q[0], 0.53, q[1], { n: 7, m: 5 }); }); [-0.36, 0.36].forEach(x => k.bol(K.groen, 0.09, x, 0.34, 0.26, { n: 8, m: 6, sy: 1.4 })); },
  paviljoen(k) { k.cil(K.steen, 0.45, 0.48, 0.07, 0, 0, 0, { n: 8 }); for (let a = 0; a < 8; a++) { const h = (a + 0.5) * Math.PI / 4, x = Math.sin(h) * 0.38, z = Math.cos(h) * 0.38; k.cil(K.wit, 0.022, 0.022, 0.4, x, 0.07, z, { n: 7 }); const g = new T.ConeGeometry(0.52, 0.32, 1, 1, true, a * Math.PI / 4, Math.PI / 4); k.voeg(g, [K.zalm, K.wit, K.salie, K.zand][a % 4], 0, 0.62, 0); const g2 = new T.CylinderGeometry(0.515, 0.515, 0.07, 1, 1, true, a * Math.PI / 4, Math.PI / 4); k.voeg(g2, [K.zalm, K.wit, K.salie, K.zand][a % 4], 0, 0.43, 0); }
    vlag(k, 0, 0.76, 0, K.blauw, 0.24); k.lamp.bol(K.licht, 0.06, 0, 0.42, 0, { n: 10, m: 8 }); k.cil(K.zand, 0.12, 0.14, 0.12, 0, 0.07, 0, { n: 12 }); },
  corvee(k) { k.doos(K.hout, 0.92, 0.05, 0.56, 0, 0.2, -0.02, { r: 0.015 }); [[-0.4, 0.2], [0.4, 0.2], [-0.4, -0.24], [0.4, -0.24]].forEach(q => k.cil(K.donkerhout, 0.03, 0.03, 0.2, q[0], 0, q[1], { n: 7 })); const kl = [K.salie, K.wit, K.zalm, K.blauw, K.wit, K.zand]; [[-0.24, 0, 9], [0.12, -0.1, 6]].forEach((s, m) => { for (let a = 0; a < s[2]; a++) k.cil(kl[(a + m) % 6], 0.2, 0.13, 0.034, s[0] + Math.sin(a * 2.1) * 0.018, 0.25 + a * 0.04, s[1] - 0.02, { n: 18 }); });
    [[0.36, 0.08], [0.3, 0.2]].forEach(q => { k.cil(K.glas, 0.055, 0.045, 0.15, q[0], 0.25, q[1] - 0.05, { n: 10 }); }); k.cil(K.salie, 0.13, 0.1, 0.14, 0.12, 0, 0.33, { n: 14 }); k.bol(K.wit, 0.08, 0.1, 0.15, 0.33, { n: 8, m: 6 }); k.bol(K.wit, 0.06, 0.17, 0.16, 0.36, { n: 8, m: 6 }); },
  sterrenwacht(k) { const recht = k.basis.clone(); k.cil(K.creme, 0.35, 0.38, 0.36, 0, 0, 0, { n: 20 }); k.basis.multiply(new T.Matrix4().makeRotationY(-0.75)); k.lamp.basis.copy(k.basis); k.cil(K.blauw, 0.385, 0.385, 0.05, 0, 0.35, 0, { n: 22 }); k.bol(K.navy, 0.35, 0, 0.39, 0, { half: true, n: 22, m: 14 }); [-0.075, 0.075].forEach(x => k.ring(K.goud, 0.352, 0.014, x, 0.39, 0, { ry: Math.PI / 2, boog: Math.PI * 0.75, n: 16 })); const h = 0.75; k.cil(K.zand, 0.075, 0.09, 0.3, 0, 0.5, 0.16, { rx: h, n: 14 }); k.cil(K.zalm, 0.1, 0.1, 0.1, 0, 0.71, 0.36, { rx: h, n: 14 }); k.lamp.cil(K.glas, 0.08, 0.08, 0.012, 0, 0.782, 0.427, { rx: h, n: 14 }); k.basis.copy(recht); k.lamp.basis.copy(recht);
    deur(k, 0, 0.375, K.zalm, 0.15, 0.23); [[-0.2, 0.32], [0.2, 0.32]].forEach(q => raam(k, q[0], 0.12, q[1], 0.09, 0.11)); [[-0.34, 0.78, 0.045], [0.32, 0.86, 0.04], [-0.14, 0.95, 0.03]].forEach(q => k.lamp.voeg(new T.OctahedronGeometry(q[2]), K.goud, q[0], q[1], 0.05)); },
  theater(k) { k.doos(K.blauw, 0.94, 0.62, 0.42, 0, 0, -0.12, { r: 0.03 }); k.cil(K.blauw, 0.36, 0.36, 0.42, 0, 0.58, -0.33, { rx: Math.PI / 2, n: 24 }); k.cil(K.goud, 0.31, 0.31, 0.02, 0, 0.56, 0.09, { rx: Math.PI / 2, n: 24 }); k.doos(K.navy, 0.68, 0.5, 0.02, 0, 0.1, 0.1); k.lamp.doos('#ffe9b8', 0.62, 0.44, 0.022, 0, 0.12, 0.102); k.doos(K.hout, 0.86, 0.1, 0.3, 0, 0, 0.2, { r: 0.015 });
    [-1, 1].forEach(s => { [0, 1, 2].forEach(a => k.cil(a % 2 ? K.rood : K.zalm, 0.04 - a * 0.006, 0.05 - a * 0.004, 0.48 - a * 0.02, s * (0.3 - a * 0.065), 0.1, 0.13, { n: 9 })); }); for (let a = -2; a <= 2; a++) k.bol(K.zalm, 0.09, a * 0.14, 0.58 - 0.02 * (2 - Math.abs(a)), 0.13, { n: 9, m: 7, sz: 0.5 }); k.bol(K.wit, 0.055, 0, 0.77, 0.12, { sz: 0.5 }); [-0.13, 0.13].forEach((x, n) => { k.cil([K.zand, K.salie][n], 0.03, 0.055, 0.14, x, 0.1, 0.26, { n: 8 }); k.bol(K.creme, 0.045, x, 0.28, 0.26, { n: 8, m: 6 }); }); [-0.3, -0.1, 0.1, 0.3].forEach(x => k.lamp.bol(K.licht, 0.025, x, 0.115, 0.34, { n: 6, m: 5 })); },
  ballon(k) { const y = 0.72; for (let a = 0; a < 10; a++) { const g = new T.SphereGeometry(0.36, 2, 12, a * Math.PI / 5, Math.PI / 5), P = g.attributes.position; for (let b = 0; b < P.count; b++) { const q = P.getY(b); if (q < 0) { const f = 1 - 0.55 * Math.pow(-q / 0.36, 2); P.setXYZ(b, P.getX(b) * f, q * 1.25, P.getZ(b) * f); } } g.computeVertexNormals(); k.voeg(g, [K.zalm, K.zand, K.salie, K.blauw, K.oranje][a % 5], 0, y, 0); }
    k.doos(K.hout, 0.18, 0.13, 0.18, 0, 0.06, 0, { r: 0.02 }); k.doos(K.donkerhout, 0.2, 0.03, 0.2, 0, 0.18, 0, { r: 0.01 }); [-1, 1].forEach(a => [-1, 1].forEach(b => k.lijn(K.navy, [a * 0.08, 0.2, b * 0.08], [a * 0.11, 0.36, b * 0.11], 0.007, { n: 4 }))); k.lamp.cil(K.oranje, 0, 0.035, 0.08, 0, 0.24, 0, { n: 7 }); [[-0.3, 0.25], [0.32, 0.2]].forEach(q => { k.lijn(K.wit, [q[0] * 0.3, 0.12, q[1] * 0.3], [q[0], 0, q[1]], 0.006, { n: 4 }); k.bol(K.zand, 0.05, q[0], 0.03, q[1], { n: 7, m: 5 }); }); },
  balzaal(k) { k.cil(K.lila, 0.5, 0.52, 0.06, 0, 0, 0.02, { n: 26 }); k.cil(K.creme, 0.42, 0.42, 0.012, 0, 0.055, 0.02, { n: 24 }); [-0.36, 0.36].forEach(x => { k.cil(K.wit, 0.045, 0.05, 0.6, x, 0.05, -0.16, { n: 10 }); k.doos(K.goud, 0.13, 0.04, 0.13, x, 0.64, -0.16); }); k.ring(K.lila, 0.36, 0.05, 0, 0.66, -0.16, { boog: Math.PI, n: 18 }); k.lijn(K.goud, [0, 1.0, -0.16], [0, 0.84, -0.16], 0.01); k.ring(K.goud, 0.12, 0.014, 0, 0.8, -0.16, { rx: Math.PI / 2, n: 14 }); for (let a = 0; a < 6; a++) k.lamp.bol(K.licht, 0.03, Math.sin(a * 1.05) * 0.12, 0.84, -0.16 + Math.cos(a * 1.05) * 0.12, { n: 7, m: 5 });
    [[-0.075, K.navy, 0], [0.075, K.zalm, 1]].forEach(q => { if (q[2]) k.cil(q[1], 0.05, 0.15, 0.2, q[0] + 0.02, 0.065, 0.1, { n: 12 }); else { k.cil(q[1], 0.055, 0.05, 0.2, q[0], 0.065, 0.1, { n: 8 }); } k.cil(q[1], 0.045, 0.06, 0.12, q[0], 0.24, 0.1, { n: 9 }); k.bol('#f2c9a5', 0.06, q[0], 0.42, 0.1, { n: 10, m: 8 }); k.bol(K.donkerhout, 0.062, q[0], 0.435, 0.085, { n: 9, m: 7 }); }); k.lijn(K.zalm, [0.1, 0.33, 0.12], [-0.12, 0.36, 0.17], 0.02); k.lijn(K.navy, [-0.1, 0.33, 0.12], [0.16, 0.36, 0.18], 0.02); },
  plein(k) { k.cil(K.steen, 0.46, 0.48, 0.05, 0, 0, 0, { n: 22 }); [0, 1].forEach(a => k.cil(a ? K.wit : K.blauw, 0.27 - a * 0.06, 0.29 - a * 0.06, 0.09, 0, 0.05 + a * 0.09, 0, { n: 16 })); const y = 0.23; k.draai(K.goud, [[0, 0], [0.13, 0], [0.12, 0.04], [0.045, 0.09], [0.04, 0.16], [0.1, 0.2], [0.2, 0.32], [0.235, 0.5], [0.205, 0.5], [0.17, 0.4], [0, 0.36]], 0, y, 0, { n: 22 }); [-1, 1].forEach(s => k.ring(K.goud, 0.1, 0.025, s * 0.25, y + 0.36, 0, { n: 14 })); ster(k, 0.09, 0, y + 0.36, 0.22, K.wit); FEEST.forEach((c, a) => { const h = a * Math.PI / 3 + 0.3; k.bol(c, 0.05, Math.sin(h) * 0.39, 0.09, Math.cos(h) * 0.39, { n: 7, m: 5 }); }); },
  start(k) { k.cil(K.steen, 0.4, 0.43, 0.07, 0, 0, 0, { n: 20 }); k.cil(K.zalm, 0.3, 0.3, 0.012, 0, 0.065, 0, { n: 20 }); const y = 0.2; k.draai(K.wit, [[0.1, 0], [0.16, 0.12], [0.175, 0.3], [0.15, 0.46]], 0, y, 0, { n: 18 }); k.draai(K.zalm, [[0.151, 0.46], [0.11, 0.58], [0.05, 0.68], [0, 0.73]], 0, y, 0, { n: 18 }); k.ring(K.navy, 0.065, 0.02, 0, y + 0.34, 0.165, { n: 16 }); k.lamp.cil('#a8dcf5', 0.06, 0.06, 0.02, 0, y + 0.34, 0.155, { rx: Math.PI / 2, n: 14 }); for (let a = 0; a < 3; a++) { const h = a * Math.PI * 2 / 3; k.plaat([K.zalm, K.zand, K.salie][a], [[0.12, 0.16], [0.3, -0.06], [0.3, -0.13], [0.1, 0]], 0.035, 0, y + 0.02, 0, { ry: h + Math.PI / 2 * 0.35 }); } k.cil(K.navy, 0.09, 0.11, 0.05, 0, y - 0.04, 0, { n: 14 }); k.lamp.cil(K.oranje, 0.075, 0.0, 0.14, 0, 0.05, 0, { n: 10 }); [[-0.3, 0.12, 0.09], [0.32, 0.08, 0.08], [-0.2, 0.28, 0.07], [0.2, 0.3, 0.075], [0.02, 0.36, 0.06], [-0.32, -0.12, 0.07]].forEach(q => k.bol(K.wit, q[2], q[0], 0.09, q[1], { n: 8, m: 6 })); },
  herinnering(k) { k.cil(K.navy, 0.03, 0.03, 0.2, 0, 0.12, 0, { n: 8 }); [0, 2.1, 4.2].forEach(h => k.lijn(K.navy, [0, 0.22, 0], [Math.sin(h) * 0.24, 0, Math.cos(h) * 0.24], 0.02)); k.doos(K.zalm, 0.72, 0.44, 0.24, 0, 0.26, 0, { r: 0.05 }); k.doos(K.wit, 0.73, 0.13, 0.25, 0, 0.52, 0, { r: 0.03 }); k.doos(K.wit, 0.26, 0.1, 0.2, 0, 0.68, 0, { r: 0.03 }); k.doos(K.zand, 0.12, 0.05, 0.12, -0.25, 0.65, 0, { r: 0.015 }); k.cil(K.wit, 0.18, 0.18, 0.08, 0, 0.45, 0.11, { rx: Math.PI / 2, n: 22 }); k.cil(K.navy, 0.145, 0.145, 0.1, 0, 0.45, 0.11, { rx: Math.PI / 2, n: 20 }); k.cil(K.blauw, 0.1, 0.1, 0.012, 0, 0.45, 0.206, { rx: Math.PI / 2, n: 18 }); k.lamp.bol(K.wit, 0.025, -0.04, 0.5, 0.215, { n: 6, m: 5 }); k.lamp.doos(K.licht, 0.12, 0.06, 0.02, 0.25, 0.56, 0.12); [[-0.36, 0.28, 0.3], [0.34, 0.3, -0.25]].forEach(q => { k.doos(K.wit, 0.17, 0.02, 0.2, q[0], 0, q[1], { ry: q[2] }); k.doos(K.salie, 0.13, 0.024, 0.12, q[0], 0, q[1] - 0.015, { ry: q[2] }); }); },
  taart(k) { k.cil(K.wit, 0.46, 0.4, 0.04, 0, 0, 0, { n: 24 }); [[0.38, 0.24, 0.04, K.salie], [0.27, 0.2, 0.28, K.zalm]].forEach(q => { k.cil(q[3], q[0], q[0], q[1], 0, q[2], 0, { n: 24 }); k.cil(K.wit, q[0] + 0.015, q[0] + 0.015, 0.05, 0, q[2] + q[1] - 0.04, 0, { n: 24 }); for (let a = 0; a < 12; a++) k.bol(K.wit, 0.035, Math.sin(a * Math.PI / 6) * q[0], q[2] + q[1] - 0.05, Math.cos(a * Math.PI / 6) * q[0], { n: 7, m: 5, sy: 1.6 }); }); [-0.13, 0, 0.13].forEach((x, a) => { k.cil(FEEST[a + 1], 0.02, 0.02, 0.15, x, 0.48, 0, { n: 7 }); k.lamp.bol(K.oranje, 0.03, x, 0.67, 0, { n: 7, m: 6, sy: 1.6 }); }); },
  knaller(k) { const h = 0.55; for (let a = 0; a < 4; a++) k.cil([K.zalm, K.zand, K.salie, K.wit][a], 0.075 * (a + 2) * 0.62, 0.075 * (a + 1) * 0.62, 0.15, -0.16 + Math.sin(h) * 0.14 * a - 0.02, 0.05 + Math.cos(h) * 0.14 * a, 0, { rz: -h, n: 16 }); for (let a = 0; a < 16; a++) k.lamp.doos(FEEST[a % 6], 0.05, 0.05, 0.012, 0.18 + Math.sin(a * 2.4) * 0.24, 0.62 + (a % 5) * 0.08, Math.cos(a * 1.7) * 0.22, { rx: a, rz: a * 1.3 }); },
  ster(k) { k.cil(K.steen, 0.3, 0.34, 0.08, 0, 0, 0, { n: 18 }); k.cil(K.goud, 0.03, 0.03, 0.2, 0, 0.08, 0, { n: 8 }); ster(k, 0.36, 0, 0.58, 0); },
  hamer(k) { k.cil(K.salie, 0.3, 0.33, 0.1, -0.12, 0, 0.05, { n: 20 }); k.lijn(K.hout, [0.38, 0.2, 0.1], [-0.12, 0.42, 0], 0.04, { n: 10 }); k.cil(K.zalm, 0.14, 0.14, 0.4, -0.02, 0.24, 0, { rz: 0.42, n: 16 }); [0.05, 0.33].forEach(y => k.cil(K.zand, 0.15, 0.15, 0.04, -0.02 - Math.sin(0.42) * y, 0.24 + Math.cos(0.42) * y, 0, { rz: 0.42, n: 16 })); },
  geld(k) { [[-0.22, 0.05, 7], [0.16, -0.08, 10], [0.12, 0.24, 4]].forEach((s, m) => { for (let a = 0; a < s[2]; a++) k.cil(a % 2 ? K.goud : K.zand, 0.19, 0.19, 0.05, s[0] + Math.sin(a * 2 + m) * 0.012, a * 0.055, s[1], { n: 18 }); }); },
  worst(k) { k.cil(K.wit, 0.46, 0.38, 0.05, 0, 0, 0, { n: 22 }); [-0.1, 0.1].forEach(z => k.voeg(new T.CapsuleGeometry(0.13, 0.46, 4, 10), K.zand, 0, 0.18, z, { rz: Math.PI / 2 })); k.voeg(new T.CapsuleGeometry(0.095, 0.62, 4, 12), K.zalm, 0, 0.29, 0, { rz: Math.PI / 2 }); for (let a = 0; a < 7; a++) k.bol(K.goud, 0.035, -0.27 + a * 0.09, 0.385, a % 2 ? 0.03 : -0.03, { n: 7, m: 5 }); },
  microfoon(k) { k.cil(K.navy, 0.26, 0.29, 0.06, 0, 0, 0, { n: 20 }); k.cil(K.grijs, 0.025, 0.025, 0.3, 0, 0.06, 0, { n: 8 }); k.ring(K.navy, 0.21, 0.024, 0, 0.58, 0, { rz: Math.PI, boog: Math.PI, n: 16 }); k.voeg(new T.CapsuleGeometry(0.15, 0.24, 5, 16), K.zalm, 0, 0.62, 0); [0.52, 0.62, 0.72].forEach((y, a) => k.cil([K.salie, K.zand, K.wit][a], 0.158, 0.158, 0.035, 0, y - 0.02, 0, { n: 18 })); },
  lot(k) { k.doos(K.zalm, 0.86, 0.42, 0.05, 0, 0.1, 0, { rx: -0.2, r: 0.02 }); k.doos(K.zand, 0.5, 0.36, 0.06, 0, 0.13, 0, { rx: -0.2 }); ster(k, 0.13, 0, 0.32, 0.0, K.zalm); k.doos(K.navy, 0.6, 0.1, 0.2, 0, 0, 0, { r: 0.02 }); },
  vuurwerk(k) { k.doos(K.navy, 0.5, 0.12, 0.3, 0, 0, 0, { r: 0.02 }); [-0.16, 0, 0.16].forEach((x, a) => { k.cil(FEEST[a], 0.055, 0.055, 0.32, x, 0.1, 0, { n: 10 }); k.cil(K.wit, 0, 0.08, 0.1, x, 0.42, 0, { n: 10 }); }); knal(k.lamp, 0, 0.86, 0, 0.26, FEEST); },
  dans(k) { k.cil(K.zand, 0.42, 0.45, 0.07, 0, 0, 0, { n: 20 }); [[-0.2, K.zand], [0.18, K.salie]].forEach((q, n) => { k.bol(q[1], 0.12, q[0], 0.2 + n * 0.05, 0, { sx: 1.25, sz: 0.7, rz: 0.3 }); k.cil(K.navy, 0.02, 0.02, 0.5, q[0] + 0.12, 0.22 + n * 0.05, 0, { n: 7 }); }); k.doos(K.zalm, 0.42, 0.12, 0.05, 0.11, 0.68, 0, { rz: 0.12 }); },
  dobbel(k) { [[-0.18, 0.4, K.zalm, 0.3], [0.24, 0.32, K.blauw, -0.4]].forEach(q => { k.doos(q[2], q[1], q[1], q[1], q[0], 0, 0.02, { ry: q[3], r: 0.06 }); k.cil(K.wit, 0.045, 0.045, 0.012, q[0], q[1] - 0.004, 0.02, { n: 10 }); }); },
  trofee(k) { GEBOUW.plein(k); },
  sleutel(k) { k.cil(K.steen, 0.3, 0.34, 0.07, 0, 0, 0, { n: 18 }); k.ring(K.goud, 0.15, 0.05, 0, 0.72, 0, { n: 18 }); k.cil(K.goud, 0.045, 0.045, 0.52, 0, 0.06, 0, { n: 10 }); [0.14, 0.27].forEach(y => k.doos(K.goud, 0.16, 0.07, 0.06, 0.09, y, 0)); },
  hart(k) { k.cil(K.steen, 0.3, 0.34, 0.07, 0, 0, 0, { n: 18 }); hart(k, 0.38, 0, 0.5, 0, 0.16); },
  slinger(k) { [-0.42, 0.42].forEach(x => { k.cil(K.wit, 0.025, 0.03, 0.8, x, 0, 0, { n: 8 }); k.bol(K.goud, 0.045, x, 0.82, 0, { n: 8, m: 6 }); }); for (let a = 0; a < 7; a++) { const f = (a + 0.5) / 7, y = 0.78 - Math.sin(f * Math.PI) * 0.16; k.plaat(FEEST[a % 6], [[-0.055, 0], [0.055, 0], [0, -0.17]], 0.012, -0.42 + f * 0.84, y, 0); } },
  klok(k) { [-0.2, 0.2].forEach(x => { k.cil(K.navy, 0.03, 0.03, 0.16, x, 0, 0, { rz: -x, n: 7 }); k.bol(x < 0 ? K.zalm : K.salie, 0.14, x, 0.78, 0, { half: true, rz: -x * 2.6 }); }); k.cil(K.zand, 0.36, 0.36, 0.18, 0, 0.46, -0.09, { rx: Math.PI / 2, n: 26 }); k.cil(K.wit, 0.3, 0.3, 0.19, 0, 0.46, -0.09, { rx: Math.PI / 2, n: 24 }); k.lijn(K.navy, [0, 0.46, 0.11], [0, 0.68, 0.11], 0.018); k.lijn(K.navy, [0, 0.46, 0.11], [-0.13, 0.38, 0.11], 0.02); }
};
// welke tekening (img/vak/<naam>.webp) hoort bij welk gebouwtje, voor zover de naam anders is
const OOKALS = { 'p-taart': 'taart', 'p-glazen': 'feestzaal', 'p-knaller': 'knaller', 'p-ster': 'ster', 'p-ballon': 'ballon', 'p-hoed': 'paviljoen' };
const SOORT = { start: 'start', kaart: 'verrassing', afwas: 'afwas', naarafwas: 'corvee', pot: 'feestzaal', belasting: 'cadeaupot', special: 'partybus', straat: 'huis' };
function ster(k, r, x, y, z, kl = K.goud) { const p = []; for (let a = 0; a < 10; a++) { const h = a * Math.PI / 5, q = a % 2 ? r * 0.48 : r; p.push([Math.sin(h) * q, Math.cos(h) * q]); } k.plaat(kl, p, r * 0.22, x, y, z, { bv: r * 0.09 }); }
function hart(k, r, x, y, z, d = 0.03) {
  const p = []; for (let a = 0; a < 22; a++) { const t = a / 22 * Math.PI * 2; p.push([r * Math.pow(Math.sin(t), 3), r * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]); }
  k.plaat(K.rood, p, d, x, y, z, { bv: r * 0.08 });
}
// een stilstaande vuurpijl: straaltjes met een bolletje aan het eind
function knal(l, x, y, z, r, kl) {
  for (let a = 0; a < 14; a++) {
    const h = a * 2.4, u = 1 - 2 * (a + 0.5) / 14, s = Math.sqrt(1 - u * u), q = [Math.cos(h) * s, u, Math.sin(h) * s], c = kl[a % kl.length];
    l.lijn(c, [x + q[0] * r * 0.35, y + q[1] * r * 0.35, z + q[2] * r * 0.35], [x + q[0] * r, y + q[1] * r, z + q[2] * r], 0.01, { n: 4 }); l.bol(c, 0.024, x + q[0] * r, y + q[1] * r, z + q[2] * r, { n: 6, m: 4 });
  }
}

// ---------------------------------------------------------------- waar ligt welk vak (Start rechtsonder, daarna met de klok mee)
function maakVakken(C) {
  const N = C.vakken.length, z = N / 4, bx = (z - 1) * RB / 2 + ZB / 2, bz = (z - 1) * ZD / 2 + RD / 2;
  const lijst = C.vakken.map((v, i) => {
    const kant = Math.floor(i / z), n = i % z, hoek = n === 0, V = { i, v, hoek, kant };
    const px = (z - 1) * RB / 2 - (n - 0.5) * RB, pz = (z - 1) * ZD / 2 - (n - 0.5) * ZD;
    if (hoek) Object.assign(V, { x: kant === 0 || kant === 3 ? bx : -bx, z: kant < 2 ? bz : -bz, w: ZB, d: RD });
    else if (kant === 0) Object.assign(V, { x: px, z: bz, w: RB, d: RD });
    else if (kant === 1) Object.assign(V, { x: -bx, z: pz, w: ZB, d: ZD });
    else if (kant === 2) Object.assign(V, { x: -px, z: -bz, w: RB, d: RD });
    else Object.assign(V, { x: bx, z: -pz, w: ZB, d: ZD });
    V.zij = !hoek && kant % 2 === 1;
    // bouwplek: op de rijen achter het naamplaatje, aan de zijkanten aan de buitenkant van het bord
    if (V.zij) { const s = kant === 1 ? -1 : 1; V.bouw = { x: V.x + s * 0.49, z: V.z - 0.02, w: 0.76, d: 1.42, s: 0.83 }; V.pion = { x: V.x - s * 0.41, z: V.z - 0.4 }; V.links = kant === 1; }
    else if (hoek) { V.bouw = { x: V.x, z: V.z - 0.42, w: 1.62, d: 0.96, s: 1.18 }; V.pion = { x: V.x, z: V.z + 0.3 }; }
    else { V.bouw = { x: V.x, z: V.z - 0.5, w: 1.06, d: 0.82, s: 0.98 }; V.pion = { x: V.x, z: V.z + 0.06 }; }
    return V;
  });
  return { lijst, N, hx: bx + ZB / 2, hz: bz + RD / 2, mx: bx - ZB / 2, mz: bz - RD / 2 };
}

// ---------------------------------------------------------------- de naamplaatjes: een grote tekening voor alle vakken samen
const LETTER = 'ui-rounded,"SF Pro Rounded","Segoe UI Variable Display","Segoe UI",system-ui,Roboto,"Helvetica Neue",Arial,sans-serif';
const kortNaam = v => String(v.kort || String(v.naam || '').replace(/^(De|Het|Een) /, ''));
const laadBeeld = url => new Promise(r => { if (!url) return r(null); const b = new Image(), t = setTimeout(() => r(null), 6000); b.onload = () => { clearTimeout(t); r(b); }; let nog = 2; b.onerror = () => { if (nog--) return setTimeout(() => { b.src = url + (url.includes('?') ? '&' : '?') + 'n=' + nog; }, 400); clearTimeout(t); r(null); }; b.src = url; });
function rechthoek(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
// Schrijft een naam zo groot mogelijk in een vlak: op 1 of 2 regels, zonder een woord te breken.
// Een lange naam mag een beetje smaller getekend worden (hoogstens 20%), zodat de letters hoger en beter leesbaar blijven.
function pasTekst(c, tekst, x, y, w, h, maxL, gewicht = 700) {
  const woorden = tekst.split(/\s+/).filter(Boolean), keuzes = [[tekst]];
  for (let a = 1; a < woorden.length; a++) keuzes.push([woorden.slice(0, a).join(' '), woorden.slice(a).join(' ')]);
  let best = null;
  keuzes.forEach(r => { c.font = gewicht + ' 100px ' + LETTER; const b = Math.max(...r.map(q => c.measureText(q).width)) || 1, l = Math.min(maxL, w / (b * 0.8) * 100, h / (r.length * 1.08)); const smal = Math.min(1, w / (b * l / 100)), punt = l * Math.sqrt(smal); if (!best || punt > best.punt * 1.02) best = { l, r, smal, punt }; });
  c.font = gewicht + ' ' + best.l + 'px ' + LETTER; c.textAlign = 'center'; c.textBaseline = 'middle';
  best.r.forEach((q, n) => { c.save(); c.translate(x + w / 2, y + h / 2 + (n - (best.r.length - 1) / 2) * best.l * 1.06 + best.l * 0.04); c.scale(best.smal, 1); c.fillText(q, 0, 0); c.restore(); });
}
const TINT = { start: ['#fbe3a6', K.oranje], afwas: ['#d3e8f2', K.blauw], pot: ['#e9dcf4', K.lila], naarafwas: ['#f9d4cc', K.zalm], belasting: ['#fadad5', K.zalm], special: ['#dfeaf0', K.navy] };
async function maakLabels(B, C, beeld, max, S) {
  const breed = Math.min(max, 2048 * S / 200), cel = []; let x = 0, y = 0, rij = 0;
  [...B.lijst].sort((a, b) => b.d - a.d || b.w - a.w).forEach(V => { const w = Math.round(V.w * S), h = Math.round(V.d * S); if (x + w > breed) { x = 0; y += rij; rij = 0; } cel[V.i] = { x, y, w, h }; x += w; rij = Math.max(rij, h); });
  const doek = document.createElement('canvas'); doek.width = breed; doek.height = y + rij;
  const c = doek.getContext('2d'), M = (C.munt || '');
  const beelden = {}; await Promise.all([...new Set(C.vakken.map(v => v.ico))].map(async e => { beelden[e] = await laadBeeld(beeld(e)); }));
  B.lijst.forEach(V => {
    const v = V.v, q = cel[V.i], u = S; c.save(); c.beginPath(); c.rect(q.x, q.y, q.w, q.h); c.clip(); c.translate(q.x, q.y);
    const g = v.groep && C.groepen[v.groep], T2 = v.type === 'kaart' ? (v.stapel === 'verrassing' ? ['#fbe6bd', K.oranje] : ['#dcefdc', K.salie]) : TINT[v.type] || ['#fbf5e6', K.navy], kl = g ? g.kleur : T2[1];
    c.fillStyle = g ? '#fbf5e6' : T2[0]; c.fillRect(0, 0, q.w, q.h);
    // vlak voor het naamplaatje
    const nx = V.zij ? (V.links ? 0.82 * u : 0) : 0, nw = V.zij ? 0.98 * u : q.w, ny = V.zij ? 0 : V.hoek ? 1.02 * u : 0.88 * u, nh = q.h - ny, prijs = v.prijs ? M + v.prijs : v.type === 'belasting' && v.bedrag ? M + v.bedrag : '';
    const ico = (V.hoek ? 0.0 : V.zij ? 0.56 : 0.44) * u, band = 0.24 * u, bm = 0.095 * u;
    if (!V.hoek) {
      const b = beelden[v.ico], ix = nx + nw / 2 - ico / 2, iy = ny + (V.zij ? 0.09 * u : 0);
      if (b) { const f = Math.min(ico / b.width, ico / b.height); c.drawImage(b, ix + (ico - b.width * f) / 2, iy + (ico - b.height * f) / 2, b.width * f, b.height * f); }
      else if (v.ico) { c.font = ico * 0.8 + 'px "Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = K.inkt; c.fillText(v.ico, ix + ico / 2, iy + ico / 2); }
    }
    // band in de kleur van de groep, met de prijs erop
    c.fillStyle = kl; rechthoek(c, nx + (V.links ? 0.04 * u : bm), q.h - bm - band, nw - (V.zij ? 0.135 * u : bm * 2), band, 0.075 * u); c.fill();
    const donker = !g && v.type === 'special';
    if (prijs) { c.fillStyle = donker ? K.creme : K.inkt; pasTekst(c, prijs, nx + (V.links ? 0.04 * u : bm), q.h - bm - band, nw - (V.zij ? 0.135 * u : bm * 2), band * 1.02, 0.2 * u, 800); }
    else { c.fillStyle = '#fffdf6'; for (let a = -1; a <= 1; a++) { c.beginPath(); c.arc(nx + nw / 2 + a * 0.13 * u, q.h - bm - band / 2, 0.032 * u, 0, 7); c.fill(); } }
    const ty = ny + (V.hoek ? 0.12 * u : V.zij ? 0.66 * u : ico), th = q.h - bm - band - ty - 0.01 * u;
    c.fillStyle = K.inkt; pasTekst(c, kortNaam(v), nx + (V.zij && V.links ? 0.03 : 0.11) * u, ty, nw - (V.zij ? 0.14 : 0.22) * u, th, (V.hoek ? 0.3 : 0.235) * u);
    c.restore();
  });
  return { doek, cel };
}
// De vloer van het plein: gras, paden, dansvloer en de naam van het spel.
function maakVloer(B, C, S) {
  const W = B.mx * 2 + 0.1, D = B.mz * 2 + 0.1, doek = document.createElement('canvas'); doek.width = Math.round(W * S); doek.height = Math.round(D * S);
  const c = doek.getContext('2d'); c.scale(S, S); c.fillStyle = '#b5d3a0'; c.fillRect(0, 0, W, D);
  let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
  for (let a = 0; a < 420; a++) { c.fillStyle = r() < 0.5 ? '#a8c993' : '#c1dcab'; c.beginPath(); c.arc(r() * W, r() * D, 0.03 + r() * 0.09, 0, 7); c.fill(); }
  const X = x => x + W / 2, Z = q => q + D / 2;
  // pad rondom de taart en naar de vier kanten
  c.fillStyle = '#ecdcb9'; c.beginPath(); c.arc(X(0), Z(B.taartZ), 2.85, 0, 7); c.fill(); c.fillRect(X(-0.5), 0, 1, D); c.fillRect(0, Z(B.taartZ) - 0.45, W, 0.9);
  c.fillStyle = '#e0cda5'; for (let a = 0; a < 40; a++) { const h = a * Math.PI / 20; c.beginPath(); c.arc(X(Math.sin(h) * 2.62), Z(B.taartZ + Math.cos(h) * 2.62), 0.07, 0, 7); c.fill(); }
  // dansvloer
  const px = X(-PLEIN.bx - 0.35), pz = Z(PLEIN.z - PLEIN.bz - 0.3), pw = PLEIN.bx * 2 + 0.7, pd = PLEIN.bz * 2 + 0.6;
  c.fillStyle = K.navy; rechthoek(c, px - 0.14, pz - 0.14, pw + 0.28, pd + 0.28, 0.5); c.fill(); c.save(); rechthoek(c, px, pz, pw, pd, 0.4); c.clip();
  const n = 8, m = 5; for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { c.fillStyle = (a + b) % 2 ? '#f8efdb' : '#f1d9ae'; c.fillRect(px + a * pw / n, pz + b * pd / m, pw / n + 0.01, pd / m + 0.01); }
  c.restore();
  // naamlint
  const ly = Z(B.mz - 0.85), lw = Math.min(W - 0.5, 7.6), lh = 0.74, lx = X(0) - lw / 2;
  c.fillStyle = K.rood; [[-1, lx], [1, lx + lw]].forEach(([s, q]) => { c.beginPath(); c.moveTo(q - s * 0.3, ly - lh / 2 + 0.12); c.lineTo(q + s * 0.22, ly - lh / 2 + 0.12); c.lineTo(q + s * 0.04, ly + 0.1); c.lineTo(q + s * 0.22, ly + lh / 2 + 0.12); c.lineTo(q - s * 0.3, ly + lh / 2 + 0.12); c.fill(); });
  c.fillStyle = K.zalm; rechthoek(c, lx, ly - lh / 2, lw, lh, 0.1); c.fill(); c.fillStyle = '#fffaf0'; pasTekst(c, String(C.titel || 'Jubileumspel'), lx + 0.25, ly - lh / 2, lw - 0.5, lh, 0.56, 800);
  return { doek, W, D };
}
// Het tafelkleed: een stukje stof met stippen dat zich herhaalt.
function maakKleed() {
  const s = 256, doek = document.createElement('canvas'); doek.width = doek.height = s; const c = doek.getContext('2d');
  c.fillStyle = '#43598c'; c.fillRect(0, 0, s, s); c.fillStyle = '#5871a8'; [[0.25, 0.25], [0.75, 0.75]].forEach(p => { c.beginPath(); c.arc(p[0] * s, p[1] * s, 17, 0, 7); c.fill(); });
  c.strokeStyle = '#ffffff0a'; for (let a = 0; a < s; a += 8) { c.beginPath(); c.moveTo(a, 0); c.lineTo(a, s); c.moveTo(0, a); c.lineTo(s, a); c.stroke(); }
  return doek;
}

// ---------------------------------------------------------------- vaste decorstukken
function bouwDecor(k, B) {
  k.dim = false;
  k.tegel(K.hout, B.hx * 2 + 0.75, B.hz * 2 + 0.75, 0.2, 0.55, 0, -0.1, 0, { bv: 0.06 });
  k.tegel(K.navy, B.hx * 2 + 0.36, B.hz * 2 + 0.36, 0.1, 0.42, 0, 0.055, 0, { bv: 0.02 });
  k.tegel(K.creme, B.mx * 2 + 0.02, B.mz * 2 + 0.02, 0.06, 0.12, 0, 0.13, 0, { bv: 0.01 });
  k.dim = true;
  const z0 = B.taartZ;
  // bomen, struiken en lantaarns op het gras
  [[-3.65, B.mz - 1.7, 1.3], [3.7, B.mz - 1.75, 1.15, K.donkergroen], [-3.75, -B.mz + 1.05, 1.1, K.donkergroen], [3.75, -B.mz + 1.05, 1.15], [-3.75, z0 + 1.75, 1.05], [3.75, z0 + 1.7, 1.2, K.donkergroen], [-2.75, -B.mz + 0.62, 0.75], [2.85, -B.mz + 0.62, 0.8]].forEach(q => { k.plaats(0, 0.19, 0); boom(k, q[0], 0, q[1], q[2], q[3]); });
  [[-3.85, 1.4], [3.85, 1.6], [-3.8, 3.1], [3.85, 3.2], [-1.75, -B.mz + 0.42], [1.85, -B.mz + 0.42]].forEach((q, n) => { k.plaats(q[0], 0.19, q[1]); k.bol(n % 2 ? K.groen : K.donkergroen, 0.2, 0, 0.1, 0, { n: 9, m: 7 }); k.bol(K.groen, 0.14, 0.17, 0.07, 0.06, { n: 8, m: 6 }); for (let a = 0; a < 3; a++) k.bol(FEEST[(a + n) % 6], 0.045, -0.1 + a * 0.12, 0.23 - (a % 2) * 0.04, 0.1, { n: 6, m: 5 }); });
  // lichtsnoeren van de palen naar de top van de taart
  k.plaats(0, 0.19, 0);
  [[-3.45, z0 - 1.75], [3.45, z0 - 1.75], [-3.45, z0 + 1.95], [3.45, z0 + 1.95]].forEach((p, m) => {
    k.cil(K.wit, 0.04, 0.055, 1.35, p[0], 0, p[1], { n: 8 }); k.bol(K.goud, 0.08, p[0], 1.4, p[1], { n: 9, m: 7 });
    const e = [Math.sign(p[0]) * 0.3, 2.2, z0 + Math.sign(p[1] - z0) * 0.25]; let vorig = null;
    for (let a = 0; a <= 12; a++) { const f = a / 12, q = [p[0] + (e[0] - p[0]) * f, 1.4 + (e[1] - 1.4) * f - Math.sin(f * Math.PI) * 0.34, p[1] + (e[2] - p[1]) * f]; if (vorig) k.lijn(K.navy, vorig, q, 0.01, { n: 4 }); if (a && a < 12) k.lamp.bol((a + m) % 3 ? K.licht : FEEST[(a + m) % 6], 0.055, q[0], q[1] - 0.05, q[2], { n: 7, m: 6 }); vorig = q; }
  });
  // onderste laag van de taart (de draaimolen erbovenop draait los)
  k.plaats(0, 0.19, z0); k.cil(K.wit, 2.3, 2.34, 0.07, 0, 0, 0, { n: 48 }); k.cil('#f6d9a8', 2.06, 2.06, 0.42, 0, 0.06, 0, { n: 48 }); k.cil(K.zalm, 2.08, 2.08, 0.075, 0, 0.2, 0, { n: 48 }); k.cil(K.wit, 2.12, 2.12, 0.09, 0, 0.45, 0, { n: 48 }); k.ring(K.wit, 2.06, 0.07, 0, 0.49, 0, { rx: Math.PI / 2, n: 48 });
  for (let a = 0; a < 30; a++) { const h = a * Math.PI / 15, l = [0.1, 0.17, 0.13, 0.2, 0.08][a % 5]; k.cil(K.wit, 0.085, 0.085, l, Math.sin(h) * 2.045, 0.46 - l, Math.cos(h) * 2.045, { n: 8 }); k.bol(K.wit, 0.085, Math.sin(h) * 2.045, 0.46 - l, Math.cos(h) * 2.045, { n: 8, m: 6 }); if (a % 2) k.bol(FEEST[a % 6], 0.07, Math.sin(h) * 2.19, 0.12, Math.cos(h) * 2.19, { n: 7, m: 5 }); }
  // op tafel rond het bord: gebakje, bekers, cadeautjes, ballonnen, hoedjes
  const X = B.hx + 1.1, tafel = (x, z, s = 1, r = 0) => k.plaats(x, -0.1, z, s, r);
  const bord = (x, z) => { tafel(x, z, 1.5); k.cil(K.wit, 0.72, 0.5, 0.06, 0, 0, 0, { n: 28 }); k.cil(K.blauw, 0.52, 0.52, 0.012, 0, 0.055, 0, { n: 26 }); k.cil(K.wit, 0.48, 0.48, 0.016, 0, 0.055, 0, { n: 26 }); [[K.zand, 0], [K.zalm, 0.13], [K.zand, 0.2], [K.wit, 0.33]].forEach(q => k.plaat(q[0], [[-0.2, -0.3], [0.2, -0.3], [0, 0.35]], q[0] === K.zalm || q[0] === K.wit ? 0.07 : 0.13, 0, 0.14 + q[1], 0, { rx: -Math.PI / 2 })); k.bol(K.rood, 0.08, 0, 0.55, 0.1, { n: 10, m: 8 }); };
  const beker = (x, z, kl) => { tafel(x, z, 1.5); k.cil(kl, 0.24, 0.17, 0.5, 0, 0, 0, { n: 18, open: true }); k.cil(K.wit, 0.25, 0.25, 0.04, 0, 0.47, 0, { n: 18 }); k.cil(K.oranje, 0.21, 0.21, 0.01, 0, 0.51, 0, { n: 18 }); k.cil(K.wit, 0.02, 0.02, 0.6, 0.08, 0.2, 0, { rz: -0.25, n: 6 }); };
  const hoed = (x, z, kl, r) => { tafel(x, z, 1.6, r); for (let a = 0; a < 4; a++) k.cil(a % 2 ? K.wit : kl, 0.3 - (a + 1) * 0.075, 0.3 - a * 0.075, 0.17, 0, a * 0.17, 0, { n: 16 }); k.bol(K.goud, 0.08, 0, 0.7, 0, { n: 9, m: 7 }); };
  const pak = (x, z, s, kl, r) => { tafel(x, z, s, r); k.doos(kl, 0.8, 0.6, 0.8, 0, 0, 0, { r: 0.04 }); k.doos(K.wit, 0.16, 0.615, 0.815, 0, 0, 0); k.doos(K.wit, 0.815, 0.615, 0.16, 0, 0, 0); [-1, 1].forEach(q => k.ring(K.wit, 0.14, 0.045, q * 0.14, 0.7, 0, { rz: q * 0.4 })); };
  const ballon = (x, z, h, kl) => { tafel(x, z); k.lijn(K.wit, [0, 0, 0], [0.1, h, 0], 0.012, { n: 4 }); k.bol(kl, 0.55, 0.1, h + 0.6, 0, { sy: 1.18, n: 20, m: 14 }); k.cil(kl, 0, 0.08, 0.1, 0.1, h - 0.08, 0, { n: 8 }); };
  bord(X + 1.5, 1.2); beker(X + 0.9, 3.7, K.zalm); hoed(X + 3.1, 3.6, K.salie, 0.4); pak(X + 1.6, -2.4, 1.7, K.zalm, 0.4); pak(X + 3.2, -1.2, 1.1, K.zand, -0.3); ballon(X + 1.3, -5.6, 1.2, K.zalm); ballon(X + 2.6, -6.2, 2.1, K.zand); ballon(X + 0.3, -7.2, 2.0, K.blauw);
  bord(-X - 1.4, 3.4); beker(-X - 1.0, 0.9, K.blauw); hoed(-X - 1.6, -1.5, K.zalm, -0.3); pak(-X - 3.1, 0.6, 1.4, K.blauw, 0.5); pak(-X - 1.9, -4.2, 1.5, K.lila, 0.2); ballon(-X - 1.4, -6.6, 1.4, K.salie); ballon(-X - 0.2, -7.6, 2.2, K.oranje); ballon(-X - 2.8, -6.0, 2.2, K.lila);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  k.plaats(0, -0.085, 0);
  for (let a = 0; a < 230; a++) { const x = (r() - 0.5) * 30, z = (r() - 0.5) * 24; if (Math.abs(x) < B.hx + 0.6 && Math.abs(z) < B.hz + 0.6) continue; k.doos(FEEST[a % 6], 0.13, 0.015, 0.09, x, 0, z, { ry: r() * 6 }); }
}
// De draaimolen op de taart: paardjes en cadeautjes onder een gestreept dak, met kaarsjes erbovenop.
function bouwMolen(k) {
  k.cil(K.lila, 1.92, 1.97, 0.09, 0, 0, 0, { n: 44 }); k.cil('#fbeed2', 1.84, 1.84, 0.012, 0, 0.085, 0, { n: 44 }); k.cil(K.zand, 0.55, 0.62, 0.95, 0, 0.09, 0, { n: 16 }); for (let a = 0; a < 8; a++) { const h = a * Math.PI / 4; k.lamp.doos('#fff0c4', 0.18, 0.42, 0.02, Math.sin(h) * 0.585, 0.32, Math.cos(h) * 0.585, { ry: h }); }
  for (let a = 0; a < 8; a++) {
    const h = a * Math.PI / 4, x = Math.sin(h) * 1.47, z = Math.cos(h) * 1.47, y = 0.2 + (a % 2) * 0.16, r = h + Math.PI / 2, kl = FEEST[a % 6];
    k.cil(K.goud, 0.024, 0.024, 0.95 + (a % 2) * 0.1, x, 0.09, z, { n: 8 }); k.bol(K.goud, 0.05, x, 1.07 + (a % 2) * 0.1, z, { n: 8, m: 6 });
    k.lijn(K.wit, [x, 1.05 + (a % 2) * 0.1, z], [Math.sin(h) * 1.05, 1.03, Math.cos(h) * 1.05], 0.014, { n: 5 });
    const oud = k.basis.clone(); k.basis.setPosition(new T.Vector3(x, y, z).applyMatrix4(oud)); k.basis.multiply(new T.Matrix4().makeRotationY(r)); k.basis.scale(new T.Vector3(1.12, 1.12, 1.12));
    // paardje (kijkt naar +z in zijn eigen richting)
    k.bol(kl, 0.17, 0, 0.17, 0, { sz: 1.55, sy: 0.92, n: 12, m: 9 }); k.bol(kl, 0.1, 0, 0.32, 0.23, { sy: 1.5, n: 9, m: 7 }); k.bol(kl, 0.095, 0, 0.45, 0.31, { sz: 1.5, n: 9, m: 7 }); [-0.05, 0.05].forEach(q => k.cil(kl, 0, 0.03, 0.09, q, 0.51, 0.25, { n: 6 })); k.bol(K.wit, 0.07, 0, 0.42, 0.18, { sy: 1.7, sx: 0.5, n: 7, m: 5 }); k.bol(K.wit, 0.07, 0, 0.18, -0.3, { sy: 1.7, n: 7, m: 5 });
    k.doos(K.wit, 0.3, 0.05, 0.2, 0, 0.29, -0.02, { r: 0.02 }); [[-0.09, 0.15, 0.5], [0.09, 0.15, 0.2], [-0.09, -0.17, -0.5], [0.09, -0.17, -0.2]].forEach(q => k.cil(kl, 0.036, 0.028, 0.23, q[0], -0.1, q[1] + q[2] * 0.12, { rx: -q[2] * 0.7, n: 7 }));
    k.basis.copy(oud);
  }
  const R = 1.1; for (let a = 0; a < 20; a++) { const s = Math.PI / 10, g = new T.ConeGeometry(R, 0.52, 2, 2, true, a * s, s); k.voeg(g, a % 2 ? K.wit : K.zalm, 0, 1.28, 0); const h = (a + 0.5) * s; k.cil(a % 2 ? K.zalm : K.wit, 0.172, 0.172, 0.03, Math.sin(h) * (R - 0.02), 1.02, Math.cos(h) * (R - 0.02), { rx: Math.PI / 2, ry: h, n: 14 }); if (a % 2) k.lamp.bol(K.licht, 0.042, Math.sin(h) * R, 1.06, Math.cos(h) * R, { n: 7, m: 5 }); }
  k.ring(K.goud, R, 0.03, 0, 1.025, 0, { rx: Math.PI / 2, n: 40 });
  // bovenste taartlaag met kaarsjes
  k.basis.multiply(new T.Matrix4().makeTranslation(0, -0.37, 0)); k.lamp.basis.copy(k.basis);
  k.cil(K.salie, 0.44, 0.46, 0.32, 0, 1.7, 0, { n: 26 }); k.cil(K.wit, 0.47, 0.47, 0.07, 0, 1.98, 0, { n: 26 }); for (let a = 0; a < 12; a++) k.bol(K.wit, 0.055, Math.sin(a * Math.PI / 6) * 0.45, 1.96, Math.cos(a * Math.PI / 6) * 0.45, { n: 7, m: 5, sy: 1.5 });
  for (let a = 0; a < 6; a++) { const h = a * Math.PI / 3, x = Math.sin(h) * 0.3, z = Math.cos(h) * 0.3; k.cil(FEEST[a], 0.038, 0.038, 0.26, x, 2.04, z, { n: 8 }); k.lamp.bol(K.oranje, 0.055, x, 2.39, z, { sy: 1.7, n: 8, m: 7 }); k.lamp.bol('#fff3b8', 0.032, x, 2.37, z, { sy: 1.6, n: 7, m: 6 }); }
  k.cil(K.goud, 0.025, 0.025, 0.36, 0, 2.04, 0, { n: 7 }); ster(k, 0.21, 0, 2.54, 0);
}
// Slingers, lampjes, vlaggen en vuurwerkje: hoe meer slingers er hangen, hoe feestelijker de plek.
function versier(k, V, level, kleur) {
  const b = V.bouw, hw = b.w / 2 - 0.02, hd = b.d / 2 - 0.02, top = V.zij ? 0.86 : 0.8;
  k.plaats(b.x, TOP + 0.03, b.z, 1, 0, V.i);
  const voor = V.zij ? hd - 0.12 : hd, achter = V.zij ? -hd + 0.12 : -hd, P = [[-hw, voor], [hw, voor], [hw, achter], [-hw, achter]];
  const snoer = (p, q, h, doe, n, zak) => { let v = null; for (let a = 0; a <= n; a++) { const f = a / n, y = h - Math.sin(f * Math.PI) * zak, pt = [p[0] + (q[0] - p[0]) * f, y, p[1] + (q[1] - p[1]) * f]; if (v) k.lijn(K.wit, v, pt, 0.008, { n: 3 }); if (a < n) doe(f + 0.5 / n, a, p, q, h - Math.sin((f + 0.5 / n) * Math.PI) * zak); v = pt; } };
  P.slice(0, level > 1 ? 4 : 2).forEach(p => { k.cil(K.wit, 0.018, 0.022, top, p[0], 0, p[1], { n: 6 }); k.bol(level > 2 ? kleur : K.goud, 0.035, p[0], top + 0.01, p[1], { n: 7, m: 5 }); });
  const vlagjes = (f, a, p, q, y) => k.plaat(FEEST[(a * 2 + 1 + (a > 2 ? 1 : 0)) % 6], [[-0.062, 0], [0.062, 0], [0, -0.15]], 0.012, p[0] + (q[0] - p[0]) * f, y, p[1] + (q[1] - p[1]) * f, { ry: Math.atan2(-(q[1] - p[1]), q[0] - p[0]) });
  const lampjes = (f, a, p, q, y) => k.lamp.bol(a % 2 ? K.licht : '#fff3cf', 0.033, p[0] + (q[0] - p[0]) * f, y - 0.03, p[1] + (q[1] - p[1]) * f, { n: 6, m: 5 });
  snoer(P[0], P[1], top, vlagjes, 6, 0.1);
  if (level > 1) { snoer(P[1], P[2], top, lampjes, 5, 0.07); snoer(P[3], P[0], top, lampjes, 5, 0.07); snoer(P[2], P[3], top, vlagjes, 6, 0.06); snoer(P[0], P[1], top * 0.34, lampjes, 6, 0.03); }
  if (level > 2) { P.forEach((p, n) => { k.cil(K.navy, 0.012, 0.012, 0.26, p[0], top, p[1], { n: 5 }); k.plaat(n % 2 ? kleur : K.goud, [[0, 0], [0.2, 0.06], [0, 0.12]], 0.014, p[0], top + 0.13, p[1]); });
    [[0, 0.98, K.zalm], [0.13, 1.1, K.zand], [-0.1, 1.15, K.blauw]].forEach(q => { k.lijn(K.wit, [hw * 0.8, top * 0.8, achter * 0.7], [hw * 0.8 + q[0], q[1], achter * 0.7], 0.005, { n: 3 }); k.bol(q[2], 0.1, hw * 0.8 + q[0], q[1] + 0.1, achter * 0.7, { sy: 1.15, n: 11, m: 8 }); }); }
  if (level > 3) { const o = V.zij ? 0.28 : 0; knal(k.lamp, -hw * 0.55, 1.42 - o, achter * 0.4, 0.27, [K.goud, K.zalm, '#fff3cf']); knal(k.lamp, hw * 0.15, 1.72 - o * 1.3, 0, 0.2, [K.blauw, '#fff3cf', K.lila]); k.lijn('#fff3cf', [-hw * 0.55, top * 0.9, achter * 0.4], [-hw * 0.55, 1.2 - o, achter * 0.4], 0.008, { n: 4 }); }
}
// Pion: een stevig figuurtje in de kleur van de speler, met elk een eigen hoofddeksel.
function bouwPion(k, kleur, nr) {
  const c = new T.Color(kleur), donker = c.clone().multiplyScalar(0.62);
  k.cil(donker, 0.2, 0.215, 0.05, 0, 0, 0, { n: 24 });
  k.draai(c, [[0.18, 0.05], [0.185, 0.1], [0.15, 0.22], [0.125, 0.34], [0.1, 0.4], [0, 0.42]], 0, 0, 0, { n: 24 });
  [-1, 1].forEach(s => { k.voeg(new T.CapsuleGeometry(0.036, 0.11, 3, 8), c, s * 0.155, 0.27, 0.03, { rz: s * 0.55, rx: -0.3 }); k.bol('#f6d3b0', 0.04, s * 0.195, 0.2, 0.055, { n: 8, m: 6 }); });
  k.doos(K.wit, 0.04, 0.17, 0.02, 0, 0.14, 0.147, { rx: -0.19 }); [0.19, 0.25].forEach(y => k.bol(K.navy, 0.013, 0, y, 0.165 - (y - 0.19) * 0.2, { n: 6, m: 4 }));
  const y = 0.5; k.bol('#f9dcbd', 0.145, 0, y, 0, { n: 20, m: 14 });
  [-1, 1].forEach(s => { k.bol(K.inkt, 0.02, s * 0.052, y + 0.015, 0.134, { n: 8, m: 6 }); k.bol('#f0a08c', 0.024, s * 0.088, y - 0.032, 0.11, { n: 7, m: 5, sz: 0.5 }); });
  k.ring(K.inkt, 0.035, 0.008, 0, y - 0.022, 0.138, { rz: Math.PI, boog: Math.PI, m: 4, n: 8 });
  const h = y + 0.09, m = nr % 6;
  if (m === 0) { for (let a = 0; a < 3; a++) k.cil(a % 2 ? K.zand : c, 0.13 - (a + 1) * 0.042, 0.13 - a * 0.042, 0.1, 0, h + a * 0.1, 0, { n: 18 }); k.bol(K.goud, 0.04, 0, h + 0.31, 0, { n: 9, m: 7 }); }
  else if (m === 1) { k.cil(c, 0.19, 0.19, 0.022, 0, h, 0, { n: 22 }); k.cil(c, 0.125, 0.115, 0.17, 0, h, 0, { n: 20 }); k.cil(K.wit, 0.122, 0.12, 0.04, 0, h + 0.025, 0, { n: 20 }); }
  else if (m === 2) { k.cil(K.goud, 0.125, 0.115, 0.07, 0, h, 0, { n: 18 }); for (let a = 0; a < 6; a++) { const q = a * Math.PI / 3; k.cil(K.goud, 0, 0.045, 0.09, Math.sin(q) * 0.105, h + 0.06, Math.cos(q) * 0.105, { n: 7 }); k.bol(c, 0.022, Math.sin(q) * 0.105, h + 0.155, Math.cos(q) * 0.105, { n: 7, m: 5 }); } }
  else if (m === 3) { k.bol(c, 0.15, 0, y + 0.055, -0.03, { half: true, n: 20, m: 10, rx: -0.22 }); k.cil(c, 0.1, 0.1, 0.02, 0, y + 0.1, 0.085, { n: 18, rx: -0.2 }); k.bol(K.wit, 0.03, 0, y + 0.205, -0.055, { n: 7, m: 5 }); }
  else if (m === 4) { k.bol(c, 0.156, 0, y + 0.035, -0.01, { half: true, n: 20, m: 10 }); k.ring(K.wit, 0.146, 0.03, 0, y + 0.05, -0.008, { rx: Math.PI / 2, n: 22 }); k.bol(K.wit, 0.055, 0, y + 0.21, -0.01, { n: 10, m: 8 }); }
  else { k.bol(K.donkerhout, 0.152, 0, y + 0.022, -0.022, { n: 18, m: 12, sy: 0.98 }); [-1, 1].forEach(s => k.bol(c, 0.075, s * 0.085, y + 0.17, 0.0, { sy: 0.8, sz: 0.55, n: 10, m: 8 })); k.bol(K.wit, 0.034, 0, y + 0.165, 0.02, { n: 8, m: 6 }); }
}
function bouwSteen(k, s) {
  k.dim = false; k.doos('#fffaf0', s, s, s, 0, -s / 2, 0, { r: s * 0.17 });
  // ogen: 1 boven (+y), 6 onder, 2 voor (+z), 5 achter, 3 rechts (+x), 4 links
  const o = s * 0.25, P = { 1: [[0, 0]], 2: [[-o, -o], [o, o]], 3: [[-o, -o], [0, 0], [o, o]], 4: [[-o, -o], [o, o], [-o, o], [o, -o]], 5: [[-o, -o], [o, o], [-o, o], [o, -o], [0, 0]], 6: [[-o, -o], [-o, 0], [-o, o], [o, -o], [o, 0], [o, o]] };
  Object.entries(VLAK).forEach(([n, f]) => P[n].forEach(q => {
    const g = new T.CylinderGeometry(s * (n === '1' ? 0.125 : 0.088), s * (n === '1' ? 0.125 : 0.088), 0.012, 16); g.translate(q[0], s / 2, q[1]); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...f)));
    k.voeg(g, n === '1' ? K.rood : K.navy);
  }));
}
const VLAK = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };

// ---------------------------------------------------------------- dobbelstenen: een kleine botsberekening
// De worp wordt vooraf uitgerekend (vallen, stuiteren, tollen, tegen de rand en tegen elkaar). Pas daarna wordt bepaald hoe de ogen op
// de steen zitten, zodat precies de gevraagde ogen boven eindigen zonder dat de steen op het eind nog zichtbaar omklapt.
function gooi(vloer, s) {
  const H = s / 2, I = s * s / 6, dt = 1 / 240, G = 24, hoeken = []; for (let a = 0; a < 8; a++) hoeken.push(new T.Vector3(a & 1 ? H : -H, a & 2 ? H : -H, a & 4 ? H : -H));
  const R = (a, b) => a + Math.random() * (b - a), r = new T.Vector3(), vc = new T.Vector3(), t = new T.Vector3(), rn = new T.Vector3(), dq = new T.Quaternion(), J = new T.Vector3();
  const as = Object.values(VLAK).map(q => new T.Vector3(...q)), opp = new T.Vector3();
  const boven = d => { let best = null, m = -2; as.forEach(q => { const y = opp.copy(q).applyQuaternion(d.q).y; if (y > m) { m = y; best = q; } }); return { as: best, y: m }; };
  let reserve = null;
  for (let poging = 0; poging < 60; poging++) {
    const kant = Math.random() < 0.5 ? -1 : 1;
    const st = [0, 1].map(n => ({ p: new T.Vector3(kant * R(2.5, 2.9), vloer + R(1.9, 2.6) + n * 0.5, PLEIN.z + R(0.2, 0.7) + (n ? -0.95 : 0.35)), v: new T.Vector3(-kant * R(5.4, 8.2), R(0, 2.2), R(-2.4, 1.2)), q: new T.Quaternion().setFromEuler(new T.Euler(R(0, 6), R(0, 6), R(0, 6))), w: new T.Vector3(R(-11, 11), R(-6, 6), kant * R(10, 19)), pad: [] }));
    const tik = []; let rust = 0, eind = 0;
    for (let a = 0; a < 560; a++) {
      for (const d of st) {
        d.v.y -= G * dt; d.p.addScaledVector(d.v, dt); dq.set(d.w.x * dt / 2, d.w.y * dt / 2, d.w.z * dt / 2, 0).multiply(d.q); d.q.set(d.q.x + dq.x, d.q.y + dq.y, d.q.z + dq.z, d.q.w + dq.w).normalize();
        let diep = 0;
        if (d.p.y - vloer < s) for (const h of hoeken) {
          r.copy(h).applyQuaternion(d.q); const y = d.p.y + r.y - vloer; if (y >= 0) continue; diep = Math.max(diep, -y);
          vc.copy(d.w).cross(r).add(d.v); if (vc.y >= 0) continue;
          const e = vc.y < -1.1 ? 0.5 : 0; if (vc.y < -2.2) tik.push(a * dt);
          rn.set(-r.z, 0, r.x); const j = -(1 + e) * vc.y / (1 + rn.lengthSq() / I); J.set(0, j, 0); d.v.add(J); d.w.addScaledVector(t.copy(r).cross(J), 1 / I);
          vc.copy(d.w).cross(r).add(d.v); vc.y = 0; const g = vc.length(); if (g > 1e-4) { vc.multiplyScalar(1 / g); rn.copy(r).cross(vc); J.copy(vc).multiplyScalar(-Math.min(0.5 * j, g / (1 + rn.lengthSq() / I))); d.v.add(J); d.w.addScaledVector(t.copy(r).cross(J), 1 / I); }
        }
        if (diep) { d.p.y += diep * 0.35; d.w.multiplyScalar(0.994); d.v.x *= 0.997; d.v.z *= 0.997; }
        [['x', 0, PLEIN.bx - H], ['z', PLEIN.z, PLEIN.bz - H]].forEach(([k, m, g]) => { const u = d.p[k] - m; if (Math.abs(u) > g && u * d.v[k] > 0) { d.v[k] *= -0.55; d.w.multiplyScalar(0.8); } });
      }
      const [A, Bd] = st, l = t.copy(Bd.p).sub(A.p).length(); if (l < s * 1.25) { t.multiplyScalar(1 / l); const g = r.copy(Bd.v).sub(A.v).dot(t); if (g < 0) { A.v.addScaledVector(t, g * 0.75); Bd.v.addScaledVector(t, -g * 0.75); if (g < -1) tik.push(a * dt); } A.p.addScaledVector(t, -(s * 1.25 - l) * 0.1); Bd.p.addScaledVector(t, (s * 1.25 - l) * 0.1); }
      if (a % 4 === 0) st.forEach(d => d.pad.push([d.p.x, d.p.y, d.p.z, d.q.x, d.q.y, d.q.z, d.q.w]));
      rust = st.every(d => d.v.lengthSq() < 0.03 && d.w.lengthSq() < 0.12 && boven(d).y > 0.998) ? rust + 1 : 0; if (rust > 10) { eind = a * dt; break; }
    }
    const los = st[0].p.distanceTo(st[1].p) > s * 1.42, vlak = st.map(boven), binnen = st.every(d => Math.abs(d.p.x) < PLEIN.bx - 0.3 && Math.abs(d.p.z - PLEIN.z) < PLEIN.bz - 0.3), goed = vlak.every(q => q.y > 0.9);
    const uit = { st, tik, vlak, duur: eind || 560 * dt }; if (goed && los) reserve = reserve || uit;
    if (eind > 1.4 && eind < 2.15 && los && binnen) return uit;
  }
  return reserve;
}

// ================================================================ het bord zelf
async function maakBord(container, opties) {
  const C = opties.config, KLEUREN = opties.kleuren || ['#dd5f52', '#2f8f83', '#e59a2f', '#4a7fc1', '#8a68bd', '#6c9f45'], rustig = !!opties.rustig;
  const beeld = opties.beeld || (() => null), geluid = s => { try { opties.opGeluid && opties.opGeluid(s); } catch (e) {} }, achter = /^#[0-9a-f]{6}$/i.test(opties.achtergrond || '') ? opties.achtergrond : '#243250';
  const B = maakVakken(C), N = B.N; B.taartZ = -B.mz + 3.05;
  const breedScherm = () => container.clientWidth > container.clientHeight;
  const doek = document.createElement('canvas'); doek.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none;-webkit-user-select:none;user-select:none;cursor:grab';
  doek.setAttribute('role', 'img'); doek.setAttribute('aria-label', 'Speelbord van ' + (C.titel || 'het Jubileumspel'));
  const R = new T.WebGLRenderer({ canvas: doek, antialias: true, powerPreference: 'high-performance', stencil: false });
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = T.NoToneMapping; R.info.autoReset = false;
  const mobiel = Math.min(screen.width, screen.height) < 700, weg = [], bewaar = x => (weg.push(x), x);
  const wereld = new T.Scene(); wereld.background = new T.Color(achter);
  const oog = new T.PerspectiveCamera(30, 1, 1, 90);

  // ---- toestand van de tekenlus
  let beeldNr = 0, vorig = 0, schaduwNodig = true, sfeerTot = 0, sfeer = 0, wijzer = 0, kwaliteit = 1, pr = 1, traagTel = 0, schaduwTel = 0, afbreekNr = 0;
  let camBezig = false, pionBezig = false, kapot = false, kapotKlok = 0, klaar = false;
  const tijd = () => performance.now() / 1000, loopt = new Set();

  // ---- licht: een warme lamp van linksvoor, zacht licht van boven en een kleine studio voor de glans op het plastic
  const zon = new T.DirectionalLight('#ffedd6', 2.0); zon.position.set(-7.5, 15, 7); zon.castShadow = true; zon.shadow.mapSize.set(2048, 2048);
  Object.assign(zon.shadow.camera, { left: -9.2, right: 9.2, top: 9.6, bottom: -9.6, near: 3, far: 32 }); zon.shadow.bias = -0.0006; zon.shadow.normalBias = 0.025; zon.shadow.radius = 3.5;
  wereld.add(zon, zon.target, new T.HemisphereLight('#fff6e8', '#a58a86', 0.92));
  let studio = null;
  function maakStudio() {
    const s = new T.Scene(), p = new T.PMREMGenerator(R), vlak = (kl, f, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(kl).multiplyScalar(f), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = new T.Color('#8d8a94'); vlak('#fff2dc', 7, 6, 4, -5, 8, 4); vlak('#dfeaff', 3, 5, 5, 7, 5, -3); vlak('#ffd9b0', 1.4, 12, 3, 0, 2, 10); vlak('#6b5a55', 0.6, 20, 20, 0, -6, 0);
    if (studio) studio.dispose(); studio = p.fromScene(s, 0.035); wereld.environment = studio.texture; wereld.environmentIntensity = 0.38;
    s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); p.dispose();
  }
  maakStudio();

  // ---- materialen. uPop laat losse plekken even opveren, ook al zitten alle gebouwen in een enkele vorm.
  const uPop = { value: Array.from({ length: N + 1 }, () => new T.Vector3(1, 1, 0)) }, uMid = { value: [...B.lijst.map(V => new T.Vector2(V.bouw.x, V.bouw.z)), new T.Vector2()] }, uTijd = { value: 0 };
  const POP = '#include <begin_vertex>\n int vi=int(vakNr+0.5); if(vakNr<-0.5) vi=' + N + '; vec3 pp=uPop[vi]; vec2 pm=uMid[vi]; transformed.xz=pm+(transformed.xz-pm)*pp.x; transformed.y=' + TOP.toFixed(3) + '+(transformed.y-' + TOP.toFixed(3) + ')*pp.y+pp.z;';
  const veer = (m, lamp) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, { uPop, uMid, uTijd }); s.vertexShader = 'attribute float vakNr; uniform vec3 uPop[' + (N + 1) + ']; uniform vec2 uMid[' + (N + 1) + '];\n' + (lamp ? 'varying float vFlik; uniform float uTijd;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', POP + (lamp ? ' vFlik=0.94+0.1*sin(uTijd*4.0+floor(position.x*3.0)*2.1+floor(position.z*3.0)*1.3);' : ''));
    if (lamp) s.fragmentShader = 'varying float vFlik;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=vFlik;'); }; m.customProgramCacheKey = () => 'veer' + (lamp ? 1 : 0); return bewaar(m); };
  const mKlei = veer(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, side: T.DoubleSide })), mLamp = veer(new T.MeshBasicMaterial({ vertexColors: true }), true);
  const mLos = bewaar(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }));
  const mGloei = bewaar(new T.MeshBasicMaterial({ color: '#ffd45e', transparent: true, opacity: 0.9, depthWrite: false }));
  const vast = (klei, mat, schaduw) => { const m = new T.Mesh(klei.geometrie(), mat); m.castShadow = schaduw; m.receiveShadow = schaduw; m.frustumCulled = false; wereld.add(m); return m; };
  const plaatje = (dk) => { const t = bewaar(new T.CanvasTexture(dk)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); return t; };

  // ---- tafelkleed, plank, tegels, gebouwen
  const gKleed = bewaar(new T.PlaneGeometry(64, 64)); gKleed.rotateX(-Math.PI / 2);
  const tStof = plaatje(maakKleed()); tStof.wrapS = tStof.wrapT = T.RepeatWrapping; tStof.repeat.set(26, 26);
  // naar buiten toe loopt het kleed over in de achtergrondkleur van de bladzijde
  const mKleed = bewaar(new T.MeshBasicMaterial({ map: tStof })); mKleed.onBeforeCompile = s => { s.uniforms.uAchter = { value: new T.Color(achter) }; s.vertexShader = 'varying vec2 vTafel;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTafel=position.xz;'); s.fragmentShader = 'varying vec2 vTafel; uniform vec3 uAchter;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,uAchter,smoothstep(8.0,19.0,length(vTafel*vec2(0.8,1.0))));'); };
  const kleed = new T.Mesh(gKleed, mKleed); kleed.position.y = -0.1; wereld.add(kleed);
  const opKleed = new T.Mesh(gKleed, bewaar(new T.ShadowMaterial({ color: '#0d1730', opacity: 0.42 }))); opKleed.position.y = -0.095; opKleed.receiveShadow = true; wereld.add(opKleed);
  const lamp = new Klei(), klei = new Klei(lamp);
  bouwDecor(klei, B);
  B.lijst.forEach(V => {
    const v = V.v, b = V.bouw, url = String(beeld(v.ico) || ''), naam = (url.match(/([\w-]+)\.\w+(?:\?.*)?$/) || [])[1], doe = GEBOUW[naam] || GEBOUW[OOKALS[naam]] || GEBOUW[SOORT[v.type]] || GEBOUW.huis;
    klei.plaats(0, 0, 0); klei.dim = false; klei.tegel('#f4ead2', V.w - 0.05, V.d - 0.05, TOP - Y0 + 0.02, 0.13, V.x, Y0 - 0.02, V.z, { bv: 0.022 });
    klei.tegel(v.type === 'straat' || v.type === 'special' ? '#b9d6a2' : '#eadcbb', b.w, b.d, 0.03, 0.1, b.x, TOP, b.z, { bv: 0.008 }); klei.dim = true;
    const over = new T.Matrix4(); klei.plaats(b.x, TOP + 0.03, b.z, b.s, 0, V.i); over.copy(klei.basis); doe(klei); klei.basis.copy(over);
  });
  klei.plaats(0, 0, 0);
  const gebouwen = vast(klei, mKlei, true), lampen = vast(lamp, mLamp, false);
  // naamplaatjes
  const S = Math.min(R.capabilities.maxTextureSize, 4096) >= 4096 && !mobiel ? 300 : 210, { doek: ld, cel } = await maakLabels(B, C, beeld, S === 300 ? 3072 : 2150, S), lp = [], lu = [], ln = [], li = [];
  B.lijst.forEach(V => {
    const g = new T.ShapeGeometry(rondeVorm(V.w - 0.095, V.d - 0.095, 0.11), 5), P = g.attributes.position, q = cel[V.i], s0 = lp.length / 3;
    for (let a = 0; a < P.count; a++) { const x = P.getX(a), y = P.getY(a); lp.push(V.x + x, TOP + 0.0025, V.z - y); ln.push(0, 1, 0); lu.push((q.x + (x / V.w + 0.5) * q.w) / ld.width, 1 - (q.y + (0.5 - y / V.d) * q.h) / ld.height); }
    for (let a = 0; a < g.index.count; a++) li.push(s0 + g.index.getX(a)); g.dispose();
  });
  const gLabel = bewaar(new T.BufferGeometry()); gLabel.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); gLabel.setAttribute('normal', new T.Float32BufferAttribute(ln, 3)); gLabel.setAttribute('uv', new T.Float32BufferAttribute(lu, 2)); gLabel.setIndex(li);
  const labels = new T.Mesh(gLabel, bewaar(new T.MeshStandardMaterial({ map: plaatje(ld), roughness: 0.75 }))); labels.receiveShadow = true; wereld.add(labels);
  const vl = maakVloer(B, C, mobiel ? 110 : 160), gVloer = bewaar(new T.PlaneGeometry(vl.W - 0.1, vl.D - 0.1)); gVloer.rotateX(-Math.PI / 2);
  const vloer = new T.Mesh(gVloer, bewaar(new T.MeshStandardMaterial({ map: plaatje(vl.doek), roughness: 0.8 }))); vloer.position.y = 0.193; vloer.receiveShadow = true; wereld.add(vloer);
  // jubileumgetal op de taart, als dat in de titel of ondertitel staat
  const getal = (String(C.ondertitel || '') + ' ' + String(C.titel || '')).match(/\d+/);
  if (getal) {
    const d = document.createElement('canvas'); d.width = d.height = 256; const c = d.getContext('2d'); c.fillStyle = K.goud; c.beginPath(); c.arc(128, 128, 127, 0, 7); c.fill(); c.fillStyle = '#fff6df'; c.beginPath(); c.arc(128, 128, 106, 0, 7); c.fill(); c.fillStyle = K.rood; pasTekst(c, getal[0], 40, 48, 176, 160, 150, 800);
    const m = new T.Mesh(bewaar(new T.CircleGeometry(0.56, 36)), bewaar(new T.MeshStandardMaterial({ map: plaatje(d), roughness: 0.5 }))); m.position.set(0, 0.68, B.taartZ + 2.38); m.rotation.x = -0.72; wereld.add(m);
  }
  // draaimolen
  const mlamp = new Klei(), mklei = new Klei(mlamp); bouwMolen(mklei);
  const molen = new T.Group(); [[mklei, mKlei, true], [mlamp, mLamp, false]].forEach(q => { const m = new T.Mesh(bewaar(q[0].geometrie()), q[1]); m.castShadow = m.receiveShadow = q[2]; m.frustumCulled = false; molen.add(m); }); molen.position.set(0, 0.74, B.taartZ); wereld.add(molen);
  // feestgasten die rond de taart dansen
  const gk = new Klei(); gk.cil('#ffffff', 0.05, 0.14, 0.27, 0, 0, 0, { n: 12 }); gk.bol('#ffffff', 0.1, 0, 0.35, 0, { n: 12, m: 9 }); const gh = new Klei(); gh.cil('#ffffff', 0, 0.085, 0.17, 0, 0.42, 0, { n: 10 }); gh.bol('#ffffff', 0.028, 0, 0.6, 0, { n: 6, m: 5 });
  const plekken = []; for (let a = 0; a < 14; a++) { const h = 0.62 + a / 13 * (Math.PI * 2 - 1.24); plekken.push([Math.sin(h) * (2.72 + (a % 3) * 0.13), B.taartZ + Math.cos(h) * (2.6 + (a % 2) * 0.12), a]); }
  const gasten = [gk, gh].map((q, m) => { const g = new T.InstancedMesh(bewaar(q.geometrie()), mLos, plekken.length); plekken.forEach((p, a) => g.setColorAt(a, new T.Color(FEEST[(a + m * 2) % 6]))); g.frustumCulled = false; wereld.add(g); return g; });
  const Mt = new T.Matrix4(), Qt = new T.Quaternion(), Et = new T.Euler(), Pt = new T.Vector3(), St = new T.Vector3();
  function zetGasten(t) { plekken.forEach((p, a) => { const f = Math.abs(Math.sin(t * 3.1 + a * 1.7)); Mt.compose(Pt.set(p[0], 0.195 + f * 0.13, p[1]), Qt.setFromEuler(Et.set(0, Math.sin(t * 1.3 + a) * 0.8, Math.sin(t * 3.1 + a * 1.7) * 0.13)), St.set(1.05, 1.0 + (f - 0.4) * 0.12, 1.05)); gasten.forEach(g => g.setMatrixAt(a, Mt)); }); gasten.forEach(g => { g.instanceMatrix.needsUpdate = true; }); }
  zetGasten(0);

  // ---- eigendom en versiering: een vorm die opnieuw gemaakt wordt als er iets verandert
  let eigen = null, eigenLicht = null, eigenSleutel = '';
  let stand = { owner: {}, level: {}, players: [] }, ik = null, beurt = null;
  const kleurVan = pid => { const p = stand.players.find(q => q.id === pid); return KLEUREN[(p ? p.k || 0 : 0) % KLEUREN.length]; };
  function zetEigendom() {
    const sl = B.lijst.map(V => (stand.owner[V.i] != null ? kleurVan(stand.owner[V.i]) : '') + (stand.level[V.i] || 0)).join('|');
    if (sl === eigenSleutel) return false;
    const eerst = eigenSleutel === '', oud = eigenSleutel.split('|'), nieuw = sl.split('|'), anders = []; eigenSleutel = sl;
    [eigen, eigenLicht].forEach(m => { if (m) { wereld.remove(m); m.geometry.dispose(); } }); eigen = eigenLicht = null;
    const l = new Klei(), k = new Klei(l);
    B.lijst.forEach((V, n) => {
      if (!eerst && oud[n] !== nieuw[n]) anders.push(n);
      const o = stand.owner[V.i]; if (o == null) return;
      const kl = kleurVan(o), b = V.bouw;
      k.plaats(0, 0, 0); k.dim = false; k.tegel(kl, V.w - 0.045, V.d - 0.045, 0.045, 0.13, V.x, TOP - 0.008, V.z, { rand: 0.062, bv: 0.008 }); k.tegel(kl, b.w + 0.01, b.d + 0.01, 0.034, 0.1, b.x, TOP + 0.002, b.z, { bv: 0.01 }); k.dim = true;
      if (stand.level[V.i]) versier(k, V, Math.min(4, stand.level[V.i]), kl);
      else { k.plaats(b.x, TOP + 0.03, b.z, 1, 0, V.i); const x = b.w / 2 - 0.07, z = V.zij ? 0.45 : b.d / 2 - 0.07; k.cil(K.wit, 0.016, 0.02, 0.6, x, 0, z, { n: 7 }); k.bol(K.goud, 0.028, x, 0.62, z, { n: 7, m: 5 }); k.plaat(kl, [[0, 0], [-0.27, 0.03], [-0.2, 0.09], [-0.27, 0.16], [0, 0.18]], 0.018, x, 0.4, z); }
    });
    if (k.p.length) eigen = vast(k, mKlei, true); if (l.p.length) eigenLicht = vast(l, mLamp, false);
    if (!rustig) anders.forEach(n => { pop(n); const V = B.lijst[n]; if (parseInt(nieuw[n].slice(7) || 0, 10) > parseInt(oud[n].slice(7) || 0, 10)) knalletje(V.bouw.x, 1.6, V.bouw.z, 26, FEEST); else if (nieuw[n].length > 1) knalletje(V.bouw.x, 0.9, V.bouw.z, 14, [nieuw[n].slice(0, 7), K.wit]); });
    schaduwNodig = true; return true;
  }
  const veren = new Map();
  function pop(i) { veren.set(i, tijd()); vraag(); }

  // ---- snippers en vonken
  const MAX = 640, snip = new T.InstancedMesh(bewaar(new T.PlaneGeometry(0.11, 0.075)), bewaar(new T.MeshBasicMaterial({ side: T.DoubleSide })), MAX), stukjes = []; snip.frustumCulled = false; snip.count = 0; snip.setColorAt(0, new T.Color('#fff')); wereld.add(snip);
  const hulpKl = new T.Color();
  function stuk(x, y, z, vx, vy, vz, kl, leven, zw = 5, rem = 1.4, s = 1) { if (stukjes.length < MAX) stukjes.push({ x, y, z, vx, vy, vz, kl, t: 0, leven, zw, rem, s, a: Math.random() * 6, b: Math.random() * 6, w: 3 + Math.random() * 8 }); }
  function knalletje(x, y, z, n, kl, kracht = 2.2) { if (rustig || document.hidden) return; for (let a = 0; a < n; a++) { const h = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), q = kracht * (0.6 + Math.random() * 0.6); stuk(x, y, z, Math.cos(h) * s * q, u * q + 1, Math.sin(h) * s * q, kl[a % kl.length], 0.9 + Math.random() * 0.8, 4, 1.8); } vraag(); }
  function stapStukjes(dt) {
    let n = 0;
    for (let a = stukjes.length - 1; a >= 0; a--) if ((stukjes[a].t += dt) > stukjes[a].leven) stukjes.splice(a, 1);
    stukjes.forEach(q => { const f = Math.exp(-q.rem * dt); q.vx *= f; q.vz *= f; q.vy = q.vy * f - q.zw * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.3 && q.vy < 0 && Math.abs(q.x) < B.hx) { q.y = 0.3; q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; } q.a += q.w * dt; const s = q.s * Math.min(1, (q.leven - q.t) * 3); Mt.compose(Pt.set(q.x, q.y, q.z), Qt.setFromEuler(Et.set(q.a, q.b, q.a * 0.7)), St.set(s, s, s)); snip.setMatrixAt(n, Mt); snip.setColorAt(n, hulpKl.set(q.kl)); n++; });
    snip.count = n; snip.instanceMatrix.needsUpdate = true; snip.instanceColor.needsUpdate = true;
  }

  // ---- pionnen
  const pionnen = new Map();
  const gRing = bewaar(new T.TorusGeometry(0.27, 0.028, 8, 32)); gRing.rotateX(Math.PI / 2);
  const beurtRing = new T.Mesh(gRing, mGloei), pijl = new T.Mesh(bewaar(new T.ConeGeometry(0.1, 0.17, 4)), mGloei); pijl.rotation.x = Math.PI; beurtRing.visible = pijl.visible = false; wereld.add(beurtRing, pijl);
  const ikRing = new T.Mesh(bewaar(new T.RingGeometry(0.215, 0.25, 32).rotateX(-Math.PI / 2)), bewaar(new T.MeshBasicMaterial({ color: '#fffaf0' }))); ikRing.visible = false; wereld.add(ikRing);
  function pionVan(p) {
    let q = pionnen.get(p.id); if (q && q.k === p.k) return q;
    if (q) { wereld.remove(q.g); q.m.geometry.dispose(); }
    const k = new Klei(); bouwPion(k, KLEUREN[(p.k || 0) % KLEUREN.length], p.k || 0);
    const m = new T.Mesh(k.geometrie(), mLos); m.castShadow = true; m.receiveShadow = true; const g = new T.Group(); g.add(m); wereld.add(g);
    q = { id: p.id, k: p.k, g, m, vak: p.pos, doel: new T.Vector3(), maat: 1, bezig: false, nieuw: true }; pionnen.set(p.id, q); return q;
  }
  // Plekjes op een vak: een alleen in het midden, meer netjes in rijtjes naast elkaar.
  function schik(direct) {
    B.lijst.forEach(V => {
      const l = [...pionnen.values()].filter(q => q.vak === V.i && q.g.visible).sort((a, b) => a.k - b.k), n = l.length; if (!n) return;
      const kol = n < 4 ? n : Math.ceil(n / 2), rijen = Math.ceil(n / kol), maat = n < 3 ? 1.14 : 0.92, dx = (V.zij ? 0.43 : 0.47) * (n > 2 ? 0.86 : 1);
      l.forEach((q, a) => { const r = Math.floor(a / kol), inRij = r === rijen - 1 ? n - r * kol : kol; q.doel.set(V.pion.x + (a % kol - (inRij - 1) / 2) * dx, TOP, V.pion.z + (r - (rijen - 1) / 2) * 0.36); q.maat = maat; if ((direct || q.nieuw) && !q.bezig) { q.g.position.copy(q.doel); q.g.scale.setScalar(maat); } q.nieuw = false; });
    });
    vraag();
  }
  // ---- dobbelstenen
  const sk = new Klei(); bouwSteen(sk, STEEN); const gSteen = bewaar(sk.geometrie()), VLOER = 0.195;
  const mSteen = bewaar(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 }));
  const stenen = [0, 1].map(n => { const m = new T.Mesh(gSteen, mSteen); m.castShadow = m.receiveShadow = true; m.position.set(-0.62 + n * 1.24, VLOER + STEEN / 2, PLEIN.z + 0.1); m.rotation.y = n ? -0.35 : 0.3; wereld.add(m); return m; });
  const Y = new T.Vector3(0, 1, 0), alsBoven = (oog1, a) => new T.Quaternion().setFromUnitVectors(new T.Vector3(...VLAK[klem(oog1 | 0, 1, 6)]), a);
  let rolt = false, ogen = [0, 0];
  function legStenen(d) { if (d[0] === ogen[0] && d[1] === ogen[1]) return; ogen = [d[0], d[1]]; stenen.forEach((m, n) => { m.quaternion.setFromAxisAngle(Y, n ? -0.35 : 0.3).multiply(alsBoven(d[n], Y)); m.position.y = VLOER + STEEN / 2; }); schaduwNodig = true; }
  legStenen([1, 1]);

  // ---- oplichtende vakken
  let merk = [], merkDelen = [];
  const mMerk = bewaar(new T.MeshBasicMaterial({ color: '#ffc52e' })), mGloed = bewaar(new T.MeshBasicMaterial({ color: '#ffd75e', transparent: true, depthWrite: false })), mDof = bewaar(new T.MeshBasicMaterial({ color: '#1d2a4a', transparent: true, opacity: 0.5, depthWrite: false }));
  const markeerWeg = () => { merkDelen.forEach(m => { wereld.remove(m); m.geometry.dispose(); }); merkDelen = []; };
  function markeer(lijst) {
    merk = (lijst || []).filter(i => B.lijst[i]); markeerWeg();
    if (merk.length) {
      const rand = new Klei(), pijlen = new Klei(), gloed = new Klei(), dof = new Klei();
      B.lijst.forEach(V => {
        if (!merk.includes(V.i)) return dof.tegel('#ffffff', V.w - 0.03, V.d - 0.03, 0.01, 0.13, V.x, TOP + 0.045, V.z, { bv: 0 });
        rand.tegel('#ffffff', V.w + 0.06, V.d + 0.06, 0.12, 0.17, V.x, TOP - 0.02, V.z, { rand: 0.13, bv: 0.02 }); gloed.tegel('#ffffff', V.w - 0.1, V.d - 0.1, 0.01, 0.1, V.x, TOP + 0.04, V.z, { bv: 0 });
        pijlen.voeg(new T.ConeGeometry(0.27, 0.36, 4), '#ffffff', V.bouw.x, 1.62, V.bouw.z, { rx: Math.PI }); pijlen.doos('#ffffff', 0.17, 0.26, 0.17, V.bouw.x, 1.78, V.bouw.z, { ry: Math.PI / 4 });
      });
      merkDelen = [[rand, mMerk], [pijlen, mMerk], [gloed, mGloed], [dof, mDof]].filter(q => q[0].p.length).map(q => { const m = new T.Mesh(q[0].geometrie(), q[1]); m.frustumCulled = false; m.userData.pijl = q[0] === pijlen; wereld.add(m); return m; });
    }
    actief(); vraag();
  }

  // ================================================================ camera
  const cam = { x: 0, y: 0, z: 0, d: 30, el: 1, az: 0 }, naar = { x: 0, y: 0, z: 0, d: 30, el: 1, az: 0 };
  let modus = 'overzicht', modusArg = null, vanZelf = true, volg = null, traag = 3.2, overzichtD = 30, pauze = false;
  const richt = (s, c = oog) => { const e = Math.cos(s.el) * s.d; c.position.set(s.x + Math.sin(s.az) * e, s.y + Math.sin(s.el) * s.d, s.z + Math.cos(s.az) * e); c.lookAt(s.x, s.y, s.z); c.updateMatrixWorld(); };
  // Zoekt de afstand waarbij het hele bord (met de gebouwen) net in beeld past.
  function pasIn(s, punten, m) {
    const v = new T.Vector3(); s.d = 30;
    for (let a = 0; a < 7; a++) {
      richt(s); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; punten.forEach(p => { v.set(...p).project(oog); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      const h = Math.tan(oog.fov * Math.PI / 360) * s.d; s.z -= (y0 + y1) / 2 * h / Math.sin(s.el); s.x += (x0 + x1) / 2 * h * oog.aspect; s.d *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / m;
    }
    richt(cam); return s;
  }
  const afstand = (breed, hoog) => { const h = Math.tan(oog.fov * Math.PI / 360); return Math.max(breed / 2 / (h * oog.aspect), hoog / 2 / h); };
  function kader(wat, arg) {
    const breed = oog.aspect > 1.05;
    if (wat === 'overzicht') { const x = B.hx + 0.3, z = B.hz + 0.3, p = []; [-x, x].forEach(a => { [-z, z].forEach(b => p.push([a, 0, b])); p.push([a, breed ? 1.35 : 1.0, -B.hz + 0.45]); }); const s = pasIn({ x: 0, y: 0, z: 0, az: 0, el: breed ? 0.95 : 1.1 }, p, 0.985); overzichtD = s.d; return s; }
    if (wat === 'stenen') return { x: 0, y: 0.2, z: PLEIN.z + 0.1, d: afstand(6.9, breed ? 5.6 : 7.4), el: 1.02, az: 0 };
    let q = null; if (wat === 'speler') { const p = pionnen.get(arg); if (p) q = p.bezig ? p.g.position : p.doel; } else if (B.lijst[arg]) q = { x: B.lijst[arg].x, z: B.lijst[arg].z };
    if (!q) return kader('overzicht');
    // iets naar het midden van het bord kijken: dan zie je ook wat er verderop staat
    return { x: klem(q.x, -B.hx + 1.6, B.hx - 1.6), y: 0.25, z: klem(q.z + 0.12, -B.hz + 1.5, B.hz - (breed ? 1.6 : 2.15)), d: afstand(4.5, breed ? 5.4 : 5.6), el: breed ? 0.84 : 0.88, az: klem(q.x / 6, -1, 1) * 0.13 };
  }
  function kijkNaar(wat, arg, zelf) { modus = wat; modusArg = arg; vanZelf = !!zelf; if (wat === 'vrij') { Object.assign(naar, cam); return; } Object.assign(naar, kader(wat, arg)); traag = 3.2; if (rustig || document.hidden) Object.assign(cam, naar); actief(); vraag(); }
  const scherpte = (w, h) => { const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.9e6 / (w * h))); return Math.max(d * kwaliteit, Math.min(d, 1)); };
  function maat() {
    const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
    pr = scherpte(w, h); R.setPixelRatio(pr); R.setSize(w, h, false); oog.aspect = w / h; oog.fov = 28; oog.updateProjectionMatrix();
    const vrij = modus === 'vrij'; if (vrij) kader('overzicht'); else { Object.assign(naar, kader(modus, modusArg)); Object.assign(cam, naar); } schaduwNodig = true; vraag();
  }

  // ---- vinger en muis. Een vinger draait en kantelt, twee vingers zoomen en schuiven; een korte tik kiest een vak.
  const vingers = new Map(); let tikVan = null, knijp = null; const straal = new T.Raycaster(), ndc = new T.Vector2();
  function vakOp(cx, cy) {
    const r = doek.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); straal.setFromCamera(ndc, oog); const bak = new T.Box3(), p = new T.Vector3(); let best = -1, bd = 1e9;
    B.lijst.forEach(V => { const b = V.bouw; bak.min.set(b.x - b.w / 2, TOP, b.z - b.d * 0.4); bak.max.set(b.x + b.w / 2, TOP + 0.75, b.z + b.d * 0.4); if (straal.ray.intersectBox(bak, p)) { const d = p.distanceTo(straal.ray.origin); if (d < bd) { bd = d; best = V.i; } } });
    const g = straal.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -TOP), p); if (!g) return best;
    const afst = V => Math.hypot(Math.max(0, Math.abs(p.x - V.x) - V.w / 2), Math.max(0, Math.abs(p.z - V.z) - V.d / 2));
    if (merk.length && !merk.includes(best)) { const m = merk.map(i => [afst(B.lijst[i]), i]).sort((a, b) => a[0] - b[0])[0]; if (m[0] < 0.35) return m[1]; }
    const opTegel = B.lijst.map(V => [afst(V), V.i]).sort((a, b) => a[0] - b[0])[0];
    if (opTegel[0] === 0) return best >= 0 && bd < p.distanceTo(straal.ray.origin) ? best : opTegel[1];
    return best >= 0 ? best : opTegel[0] < 0.3 ? opTegel[1] : -1;
  }
  const eigenHand = () => { if (modus !== 'vrij') { modus = 'vrij'; vanZelf = false; Object.assign(naar, cam); } volg = volg && null; traag = 14; };
  const grens = () => { naar.el = klem(naar.el, 0.42, 1.5); naar.d = klem(naar.d, afstand(2.4, 2.4), overzichtD * 1.3); naar.x = klem(naar.x, -B.hx, B.hx); naar.z = klem(naar.z, -B.hz, B.hz); };
  const schuif = (dx, dy) => { const f = 2 * Math.tan(oog.fov * Math.PI / 360) * naar.d / container.clientHeight, c = Math.cos(naar.az), s = Math.sin(naar.az), u = -dx * f, v = -dy * f / Math.sin(naar.el); naar.x += u * c + v * s; naar.z += -u * s + v * c; };
  // zoomt zo dat het punt onder de vinger of muis op zijn plek blijft
  function zoom(f, cx, cy) { const r = doek.getBoundingClientRect(), oud = naar.d; naar.d = klem(naar.d * f, afstand(2.4, 2.4), overzichtD * 1.3); const g = 1 - naar.d / oud; const dx = cx - r.left - r.width / 2, dy = cy - r.top - r.height / 2, d = naar.d; naar.d = oud; schuif(-dx * g, -dy * g); naar.d = d; }
  const H = {
    pointerdown(e) { if (e.pointerType === 'mouse' && e.button > 2) return; vingers.set(e.pointerId, { x: e.clientX, y: e.clientY, kn: e.button, sh: e.shiftKey }); try { doek.setPointerCapture(e.pointerId); } catch (x) {} if (vingers.size === 1) tikVan = { x: e.clientX, y: e.clientY, t: e.timeStamp, ver: false }; else tikVan = null; knijp = null; doek.style.cursor = 'grabbing'; actief(); },
    pointermove(e) {
      const v = vingers.get(e.pointerId); if (!v) return; const dx = e.clientX - v.x, dy = e.clientY - v.y;
      if (tikVan && !tikVan.ver) { if (Math.hypot(e.clientX - tikVan.x, e.clientY - tikVan.y) < (e.pointerType === 'mouse' ? 5 : 11)) return; tikVan.ver = true; v.x = e.clientX; v.y = e.clientY; return; }
      v.x = e.clientX; v.y = e.clientY; eigenHand();
      if (vingers.size === 1) { if (v.kn === 2 || v.kn === 1 || v.sh) schuif(dx, dy); else { naar.az -= dx * 0.0062; naar.el += dy * 0.0055; } }
      else if (vingers.size === 2) { const [a, b] = [...vingers.values()], l = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (knijp) { zoom(klem(knijp.l / Math.max(l, 10), 0.7, 1.4), mx, my); schuif(mx - knijp.x, my - knijp.y); } knijp = { l, x: mx, y: my }; }
      grens(); actief(); vraag();
    },
    pointerup(e) { const v = vingers.get(e.pointerId); vingers.delete(e.pointerId); knijp = null; if (!vingers.size) doek.style.cursor = 'grab'; if (v && tikVan && !tikVan.ver && !v.kn && e.timeStamp - tikVan.t < 900) { const i = vakOp(tikVan.x, tikVan.y); if (i >= 0 && opties.opVak) opties.opVak(i); } if (!vingers.size) tikVan = null; },
    pointercancel(e) { vingers.delete(e.pointerId); knijp = null; tikVan = null; },
    wheel(e) { e.preventDefault(); eigenHand(); zoom(Math.exp(klem(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016), e.clientX, e.clientY); grens(); actief(); vraag(); },
    contextmenu(e) { e.preventDefault(); },
    webglcontextlost(e) { e.preventDefault(); kapot = true; stop(); clearTimeout(kapotKlok); kapotKlok = setTimeout(() => { if (kapot && !klaar && opties.opKapot) opties.opKapot(); }, 5000); },
    webglcontextrestored() { kapot = false; clearTimeout(kapotKlok); maakStudio(); schaduwNodig = true; vraag(); }
  };
  Object.entries(H).forEach(([n, f]) => doek.addEventListener(n, f, { passive: false }));

  // ================================================================ beweging
  // Elke beweging heeft een vaste duur en lost altijd op: op het scherm via de tekenlus, en anders (verborgen tabblad) via een gewone klok.
  function beweeg(duur, stap, eind) {
    return new Promise(r => {
      const b = { t0: tijd(), duur, stap, klaar: false }; b.af = () => { if (b.klaar) return; b.klaar = true; clearTimeout(b.klok); loopt.delete(b); try { stap(1); eind && eind(); } finally { r(); } };
      if (document.hidden || kapot || klaar || duur <= 0) return b.af();
      b.klok = setTimeout(b.af, duur * 1000 + 350); loopt.add(b); vraag();
    });
  }
  const actief = () => { sfeerTot = tijd() + 40; };
  function vraag() { if (!beeldNr && !klaar && !kapot && !document.hidden) beeldNr = requestAnimationFrame(teken); }
  function teken() {
    beeldNr = 0; if (klaar || kapot || document.hidden) return;
    const t = tijd(), echt = t - vorig, dt = Math.min(0.05, echt || 0.016);
    let druk = loopt.size > 0 || stukjes.length > 0 || veren.size > 0 || vingers.size > 0;
    // alleen de sfeer beweegt: dan is dertig keer per seconde genoeg
    if (!druk && !camBezig && !pionBezig && t - vorig < 0.03) return vraag();
    vorig = t;
    [...loopt].forEach(b => { const f = (t - b.t0) / b.duur; if (f >= 1) b.af(); else b.stap(Math.max(0, f)); });
    if (loopt.size) schaduwNodig = true;
    if (volg) { const q = volg.g.position, d = kader('speler', volg.id); naar.x = d.x; naar.z = d.z; naar.y = d.y + klem(q.y - TOP, 0, 3) * 0.18; naar.d = d.d * (1 + klem(q.y - TOP - 0.8, 0, 3) * 0.17); naar.az = d.az; naar.el = d.el; }
    let v = 0; const f = 1 - Math.exp(-traag * Math.min(0.25, echt || 0.016)); ['x', 'y', 'z', 'd', 'el', 'az'].forEach(n => { const u = naar[n] - cam[n]; v = Math.max(v, Math.abs(u) / (n === 'd' ? 8 : 1)); cam[n] += u * f; }); camBezig = v > 0.0008; if (!camBezig) Object.assign(cam, naar); richt(cam);
    pionBezig = false; pionnen.forEach(q => { if (q.bezig || !q.g.visible) return; const a = q.g.position.distanceTo(q.doel); if (a > 0.004) { q.g.position.lerp(q.doel, 1 - Math.exp(-11 * dt)); pionBezig = schaduwNodig = true; } else q.g.position.copy(q.doel); const s = q.g.scale.x + (q.maat - q.g.scale.x) * (1 - Math.exp(-11 * dt)); q.g.scale.setScalar(s); });
    veren.forEach((t0, i) => { const a = t - t0, p = uPop.value[i]; if (a > 0.85) { p.set(1, 1, 0); veren.delete(i); } else { const s = Math.exp(-5 * a) * Math.cos(a * 15); p.set(1 + s * 0.16, 1 - s * 0.55, 0); } });
    if (stukjes.length || snip.count) stapStukjes(dt);
    // sfeer: draaimolen, gasten, lampjes, luchtballon. Dooft langzaam uit als er een tijd niets gebeurt.
    const wil = !rustig && t < sfeerTot ? 1 : 0; sfeer += (wil - sfeer) * (1 - Math.exp(-1.6 * dt)); if (sfeer < 0.01 && !wil) sfeer = 0;
    if (sfeer) { wijzer += dt * sfeer; uTijd.value = wijzer; molen.rotation.y = wijzer * 0.42; zetGasten(wijzer); zweef.forEach(i => { if (!veren.has(i)) uPop.value[i].z = 0.035 + Math.sin(wijzer * 1.7 + i) * 0.035; }); }
    const p = beurt && pionnen.get(beurt), z = !!p && p.g.visible; beurtRing.visible = pijl.visible = z; if (z) { const q = p.g.position; beurtRing.position.set(q.x, TOP + 0.03, q.z); beurtRing.scale.setScalar(p.maat * (1 + 0.07 * Math.sin(wijzer * 4))); pijl.position.set(q.x, q.y + 1.06 * p.maat + 0.05 * Math.sin(wijzer * 4), q.z); pijl.rotation.y = wijzer * 1.6; pijl.visible = !p.bezig; }
    const m = ik && pionnen.get(ik); ikRing.visible = !!m && m.g.visible && !m.bezig; if (ikRing.visible) { ikRing.position.set(m.g.position.x, TOP + 0.012, m.g.position.z); ikRing.scale.setScalar(m.maat * 1.02); }
    if (merkDelen.length) { mGloed.opacity = 0.2 + 0.14 * Math.sin(wijzer * 4.5); merkDelen.forEach(m => { if (m.userData.pijl) m.position.y = 0.1 * Math.sin(wijzer * 4.5); }); }
    // op een traag toestel hoeven de schaduwen niet elk beeld opnieuw
    if (schaduwNodig && (kwaliteit > 0.7 || !druk || ++schaduwTel % 3 === 0)) { R.shadowMap.needsUpdate = true; schaduwNodig = false; }
    R.info.reset(); R.render(wereld, oog);
    // te langzaam op dit toestel? dan een tikje minder scherp tekenen
    if (druk && echt < 0.4) { traagTel = klem(traagTel + (echt > 0.03 ? 1 : -0.7), 0, 60); if (traagTel > 40 && kwaliteit > 0.55) { traagTel = 0; kwaliteit *= 0.82; if (kwaliteit < 0.7 && zon.shadow.mapSize.x > 1024) { zon.shadow.mapSize.set(1024, 1024); if (zon.shadow.map) { zon.shadow.map.dispose(); zon.shadow.map = null; } } const a = { ...naar }, b = { ...cam }; pr = scherpte(container.clientWidth, container.clientHeight); R.setPixelRatio(pr); Object.assign(naar, a); Object.assign(cam, b); schaduwNodig = true; } }
    if (druk || camBezig || pionBezig || sfeer || wil || loopt.size) vraag();
  }
  const zweef = B.lijst.filter(V => /\/ballon\./.test(String(beeld(V.v.ico)))).map(V => V.i);
  const zicht = () => { if (document.hidden) { [...loopt].forEach(b => b.af()); if (beeldNr) { cancelAnimationFrame(beeldNr); beeldNr = 0; } } else { schaduwNodig = true; actief(); vraag(); } };
  document.addEventListener('visibilitychange', zicht);
  const kijker = new ResizeObserver(() => maat()); kijker.observe(container);

  // ---- de bewegingen van het spel
  async function rol(d) {
    const doel = [klem(d[0] | 0, 1, 6), klem(d[1] | 0, 1, 6)], nr = afbreekNr; ogen = doel.slice(); actief();
    const leg = () => { rolt = false; schaduwNodig = true; vraag(); };
    rolt = true; const w = gooi(VLOER, STEEN);
    if (!w) { ogen = [0, 0]; legStenen(doel); return leg(); }
    const corr = w.vlak.map((q, n) => alsBoven(doel[n], q.as)), eind = w.st.map((s, n) => { const q = new T.Quaternion(...s.pad[s.pad.length - 1].slice(3)), a = w.vlak[n].as.clone().applyQuaternion(q); return { q: new T.Quaternion().setFromUnitVectors(a, Y).multiply(q).multiply(corr[n]), p: new T.Vector3(s.p.x, VLOER + STEEN / 2, s.p.z) }; });
    const rust = () => stenen.forEach((m, n) => { m.position.copy(eind[n].p); m.quaternion.copy(eind[n].q).normalize(); m.scale.setScalar(1); });
    if (document.hidden) { rust(); return leg(); }
    if (modus !== 'vrij') kijkNaar('stenen', null, true); geluid('dobbel');
    if (rustig) { await beweeg(0.45, f => { rust(); stenen.forEach(m => m.scale.setScalar(0.6 + 0.4 * zacht(f))); }, rust); await beweeg(nr === afbreekNr ? 0.5 : 0, () => {}); return leg(); }
    let tk = 0; const tikken = w.tik.filter((q, n, l) => !n || q - l[n - 1] > 0.05), qa = new T.Quaternion(), qb = new T.Quaternion();
    await beweeg(w.duur, f => {
      const s = f * w.duur; while (tk < tikken.length && tikken[tk] < s) { tk++; if (f < 1) geluid('tik'); }
      stenen.forEach((m, n) => { const pad = w.st[n].pad, x = Math.min(pad.length - 1.001, s * 60), a = pad[Math.floor(x)], b = pad[Math.floor(x) + 1] || a, u = x % 1; m.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u); m.quaternion.slerpQuaternions(qa.fromArray(a, 3), qb.fromArray(b, 3), u).multiply(corr[n]); const e = klem((f - 0.9) / 0.1, 0, 1); if (e) { m.quaternion.slerp(eind[n].q, e); m.position.lerp(eind[n].p, e); } });
    }, rust);
    // even laten zien wat er ligt: beide stenen veren een keer op
    if (nr === afbreekNr) await beweeg(0.55, f => stenen.forEach((m, n) => { const s = 1 + 0.13 * Math.sin(Math.min(1, f * 1.8) * Math.PI); m.scale.setScalar(s); m.position.y = VLOER + STEEN / 2 * s; }), rust);
    leg();
  }
  const punt = i => new T.Vector3(B.lijst[i].pion.x, TOP, B.lijst[i].pion.z);
  const keer = (q, dx, dz) => { q.kijk = Math.atan2(dx, dz); };
  function landing(q, d = 0.26) { return beweeg(d, f => { const s = Math.exp(-3.4 * f) * Math.cos(f * 9) * (1 - f); q.m.scale.set(1 + 0.24 * s, 1 - 0.34 * s, 1 + 0.24 * s); }, () => q.m.scale.set(1, 1, 1)); }
  function klaarMet(q, i) { q.bezig = false; q.vak = i; q.m.rotation.set(0, 0, 0); q.m.position.set(0, 0, 0); q.m.scale.set(1, 1, 1); schik(document.hidden || klaar); if (document.hidden) q.g.position.copy(q.doel); if (volg === q) { volg = null; if (modus === 'speler') Object.assign(naar, kader('speler', q.id)); } schaduwNodig = true; vraag(); }
  // Welk vak telt tijdens een beweging: de pion hoort nergens bij tot hij geland is, zodat de anderen vast ruimte maken.
  async function loop(pid, van, stappen) {
    const n = klem(Math.trunc(stappen) || 0, -N, N), eind = ((van + n) % N + N) % N, q = pionnen.get(pid), nr = afbreekNr; if (!q || !n) { if (q) { q.vak = eind; schik(true); } return eind; }
    q.bezig = true; q.vak = -1; q.g.position.copy(punt(van)); schik(); actief();
    if (modus !== 'vrij' || vanZelf) { modus = 'speler'; modusArg = pid; vanZelf = true; } volg = modus === 'speler' ? q : null; traag = 4.2;
    const m = Math.abs(n), r = Math.sign(n), per = rustig ? 0.1 : klem(3.3 / m, 0.2, 0.33); let nu = van;
    if (!rustig) await beweeg(nr === afbreekNr ? 0.28 : 0, f => { const s = Math.sin(f * Math.PI); q.m.scale.set(1 + 0.12 * s, 1 - 0.2 * s, 1 + 0.12 * s); });
    for (let a = 0; a < m && nr === afbreekNr && !klaar && !document.hidden; a++) {
      const v = ((nu + r) % N + N) % N, A = punt(nu), Z = punt(v); keer(q, Z.x - A.x, Z.z - A.z); const h0 = q.m.rotation.y;
      let dh = q.kijk * 0.75 - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      await beweeg(per, f => {
        const u = rustig ? zacht(f) : klem((f - 0.1) / 0.8, 0, 1); q.g.position.lerpVectors(A, Z, u); q.m.rotation.y = h0 + dh * Math.min(1, f * 2.5);
        if (rustig) return; q.g.position.y = TOP + Math.sin(u * Math.PI) * 0.62; const p = f < 0.1 ? f / 0.1 : f > 0.9 ? (1 - f) / 0.1 : 1, s = p < 1 ? 1 - 0.24 * (1 - p) : 1 + 0.16 * Math.abs(Math.cos(u * Math.PI)); q.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); q.m.rotation.x = 0.2 * Math.cos(u * Math.PI) * (p === 1 ? 1 : 0);
      }); nu = v; geluid('stap');
    }
    q.g.position.copy(punt(eind));
    if (nr === afbreekNr && !rustig) { const h = q.m.rotation.y; stof(eind); await Promise.all([landing(q, 0.4), beweeg(0.32, f => { q.m.rotation.y = h * (1 - zacht(f)); })]); }
    klaarMet(q, eind); return eind;
  }
  function stof(i) { if (rustig || document.hidden) return; const p = punt(i); for (let a = 0; a < 9; a++) { const h = a * 0.698; stuk(p.x + Math.cos(h) * 0.15, TOP + 0.05, p.z + Math.sin(h) * 0.15, Math.cos(h) * 1.1, 0.8, Math.sin(h) * 1.1, a % 2 ? '#fffaf0' : '#f1d9ae', 0.5, 2, 3, 0.8); } }
  async function spring(pid, van, naarVak, hoe) {
    const eind = B.lijst[naarVak] ? naarVak : van, q = pionnen.get(pid), nr = afbreekNr; if (!q || van === eind) { if (q) { q.vak = eind; schik(true); } return eind; }
    const A = punt(van), Z = punt(eind), af = hoe === 'afwas', ver = A.distanceTo(Z); q.bezig = true; q.vak = -1; q.g.position.copy(A); schik(); actief();
    if (modus !== 'vrij' || vanZelf) { modus = 'speler'; modusArg = pid; vanZelf = true; } volg = modus === 'speler' ? q : null; traag = 5;
    if (rustig) await beweeg(0.5, f => q.g.position.lerpVectors(A, Z, zacht(f)));
    else {
      await beweeg(0.3, f => { const s = 1 - 0.32 * Math.sin(f * Math.PI * 0.6); q.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }); geluid('vlieg'); let spat = 0;
      const hoog = 1.9 + ver * 0.1, draai = (af ? 2 : 1) * Math.PI * 2 * (Z.x < A.x ? 1 : -1);
      if (nr === afbreekNr) await beweeg(klem(0.75 + ver * 0.05, 0.85, 1.4), f => {
        const u = zacht(f) * 0.6 + f * 0.4; q.g.position.lerpVectors(A, Z, u); q.g.position.y = TOP + 4 * hoog * f * (1 - f); const s = 1 + 0.2 * Math.abs(1 - 2 * f); q.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
        // draaien om het midden van het figuurtje, niet om zijn voeten
        const h = draai * zacht(f); q.m.rotation.set(0, af ? 0 : h, af ? h : 0.18 * Math.sin(f * Math.PI)); q.m.position.set(af ? Math.sin(h) * 0.35 : 0, af ? 0.35 - Math.cos(h) * 0.35 : 0, 0);
        if (f > spat && f < 1) { spat += 0.045; const p = q.g.position; stuk(p.x, p.y + 0.3, p.z, (Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8, af ? ['#e8f6ff', '#bfe0ee'][Math.random() * 2 | 0] : FEEST[Math.random() * 6 | 0], 0.8, af ? -0.6 : 2.5, 2, 1); }
      }, () => { q.m.rotation.set(0, 0, 0); q.m.position.set(0, 0, 0); });
      q.g.position.copy(Z); geluid('land'); if (nr === afbreekNr) { knalletje(Z.x, TOP + 0.35, Z.z, 16, af ? ['#e8f6ff', '#bfe0ee', '#ffffff'] : FEEST, 1.5); await landing(q, 0.45); }
    }
    q.g.position.copy(Z); klaarMet(q, eind); return eind;
  }
    function feest() {
    actief(); if (rustig || document.hidden) return; if (modus !== 'vrij') kijkNaar('overzicht', null, true); const nr = afbreekNr;
    for (let a = 0; a < 260; a++) stuk((Math.random() - 0.5) * 13, 5 + Math.random() * 7, (Math.random() - 0.5) * 14, 0, -0.5, 0, FEEST[a % 6], 4.5 + Math.random() * 2.5, 1.7, 1.2, 2.7);
    for (let a = 0; a < 9; a++) beweeg(0.2 + a * 0.55, () => {}, () => { if (nr !== afbreekNr || klaar || document.hidden) return; const x = (Math.random() - 0.5) * 8, z = -4 + Math.random() * 6, y = 3 + Math.random() * 1.4; for (let b = 0; b < 42; b++) { const h = b * 2.4, u = 1 - 2 * (b + 0.5) / 42, s = Math.sqrt(1 - u * u); stuk(x, y, z, Math.cos(h) * s * 6.5, u * 6.5, Math.sin(h) * s * 6.5, [FEEST[a % 6], K.goud, '#fff3cf'][b % 3], 1.5, 1.4, 2.4, 2.6); } pionnen.forEach(q => { if (!q.bezig && q.g.visible) landing(q, 0.5); }); });
    vraag();
  }
  function stop() { afbreekNr++; volg = null; for (let r = 0; r < 4; r++) [...loopt].forEach(b => b.af()); stukjes.length = 0; snip.count = 0; veren.forEach((t, i) => uPop.value[i].set(1, 1, 0)); veren.clear(); Object.assign(cam, naar); schaduwNodig = true; vraag(); }

  function zetStand(V, ikId) {
    if (!V || !Array.isArray(V.players)) return; const wasBeurt = beurt; stand = { owner: V.owner || {}, level: V.level || {}, players: V.players }; ik = ikId || null;
    zetEigendom(); const er = new Set();
    V.players.forEach(p => { er.add(p.id); const q = pionVan(p); q.g.visible = !p.bankrupt; if (!q.bezig && B.lijst[p.pos]) q.vak = p.pos; });
    [...pionnen.values()].forEach(q => { if (!er.has(q.id)) { wereld.remove(q.g); q.m.geometry.dispose(); pionnen.delete(q.id); } });
    schik(rustig || document.hidden); const cur = V.phase === 'end' ? null : V.players[V.turn]; beurt = cur && !cur.bankrupt ? cur.id : null; if (!rolt && Array.isArray(V.dice)) legStenen(V.dice);
    // nieuwe beurt en niemand heeft de camera zelf ergens op gericht: terug naar het hele bord
    if (wasBeurt !== beurt && vanZelf && modus !== 'overzicht' && !volg && !rolt) kijkNaar('overzicht', null, true);
    else if (modus === 'speler' && !volg) Object.assign(naar, kader('speler', modusArg));
    schaduwNodig = true; actief(); vraag();
  }
  function ruim() {
    if (klaar) return; stop(); klaar = true; clearTimeout(kapotKlok); cancelAnimationFrame(beeldNr); kijker.disconnect(); document.removeEventListener('visibilitychange', zicht); Object.entries(H).forEach(([n, f]) => doek.removeEventListener(n, f));
    markeerWeg(); [gebouwen, lampen, eigen, eigenLicht].forEach(m => m && m.geometry.dispose()); pionnen.forEach(q => q.m.geometry.dispose()); pionnen.clear(); [...gasten, snip].forEach(g => g.dispose()); weg.forEach(x => x.dispose && x.dispose()); if (studio) studio.dispose(); if (zon.shadow.map) zon.shadow.map.dispose(); zon.dispose();
    R.dispose(); R.forceContextLoss(); doek.remove(); wereld.clear();
  }

  container.appendChild(doek); maat(); richt(cam); await R.compileAsync(wereld, oog).catch(() => {}); actief(); vraag();
  return { zetStand, rol, loop, spring, markeer, feest, stop, ruim, kijk: (wat, arg) => { volg = null; kijkNaar(wat, arg, false); },
    // voor tests en metingen
    meting: () => ({ tekenopdrachten: R.info.render.calls, driehoeken: R.info.render.triangles, texturen: R.info.memory.textures, vormen: R.info.memory.geometries, pixelratio: +pr.toFixed(2), kwaliteit: +kwaliteit.toFixed(2), bezig: loopt.size, tekent: !!beeldNr, modus, ogen: stenen.map(m => { let b = 0, h = -2; Object.entries(VLAK).forEach(([n, f]) => { const y = new T.Vector3(...f).applyQuaternion(m.quaternion).y; if (y > h) { h = y; b = +n; } }); return b; }), scheef: Math.max(...stenen.map(m => 1 - Math.max(...Object.values(VLAK).map(f => new T.Vector3(...f).applyQuaternion(m.quaternion).y)))), pionnen: Object.fromEntries([...pionnen].map(([i, q]) => [i, q.vak])) }),
    schermplek: i => { const V = B.lijst[i], v = new T.Vector3(V.pion.x, TOP, V.pion.z).project(oog), r = doek.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, doek };
}

let webgl = null;
window.Bord3D = {
  beschikbaar() { if (!T) return false; if (webgl == null) { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); webgl = !!g; const w = g && g.getExtension('WEBGL_lose_context'); if (w) w.loseContext(); } catch (e) { webgl = false; } } return webgl; },
  maak: (container, opties) => window.Bord3D.beschikbaar() ? maakBord(container, opties || {}) : Promise.reject(new Error('3D is hier niet beschikbaar'))
};
window.dispatchEvent(new Event('bord3d-klaar'));
