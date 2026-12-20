// Maqueta de ejemplo: "Casa Las Encinas", vivienda de dos pisos con garaje, piscina y jardín.
// Generada por código (no necesita archivos). Unidades: metros, eje Y hacia arriba.
// Frente hacia +Z (calle), jardín y piscina hacia -Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Niveles
const N1 = 0;          // nivel de piso terminado, primer piso
const N2 = 3.0;        // segundo piso
const LOSA = 0.25;     // espesor de losa
const H1 = N2 - LOSA;  // altura libre primer piso (2,75)
const H2 = 2.75;       // altura libre segundo piso
const TECHO = N2 + H2; // cara inferior de la losa de techo (5,75)
const EXT = 0.25;      // espesor muro exterior
const INT = 0.12;      // espesor tabique

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const mat = {
  estuco: M(0xf3f1ec, { roughness: 0.95 }),
  muro: M(0xf6f4ef, { roughness: 0.95 }),
  cielo: M(0xfaf9f6, { roughness: 1 }),
  revestimiento: M(0x8f6440, { roughness: 0.75 }),
  piedra: M(0x8c857a, { roughness: 1 }),
  hormigon: M(0xb9b6ae, { roughness: 1 }),
  porcelanato: M(0xd9d5cd, { roughness: 0.55 }),
  roble: M(0xc39a6b, { roughness: 0.6 }),
  ceramica: M(0xe7e5df, { roughness: 0.35 }),
  ceramicaOscura: M(0x5b5e62, { roughness: 0.4 }),
  marco: M(0x2a2b2f, { roughness: 0.5, metalness: 0.3 }),
  vidrio: new THREE.MeshPhysicalMaterial({ color: 0xb7d3de, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, depthWrite: false }),
  espejo: M(0xc9d3d8, { roughness: 0.05, metalness: 0.9 }),
  madera: M(0x9b7550, { roughness: 0.6 }),
  maderaOscura: M(0x5a3f2b, { roughness: 0.6 }),
  deck: M(0x8a6a4b, { roughness: 0.9 }),
  blanco: M(0xf4f3ef, { roughness: 0.5 }),
  laca: M(0xe9e6df, { roughness: 0.4 }),
  meson: M(0x3a3a3c, { roughness: 0.3 }),
  acero: M(0x9aa0a6, { roughness: 0.35, metalness: 0.7 }),
  negro: M(0x1d1e21, { roughness: 0.5 }),
  telaClara: M(0xd8d0c2, { roughness: 1 }),
  telaSalvia: M(0x6f7f6c, { roughness: 1 }),
  telaAzul: M(0x41556b, { roughness: 1 }),
  cuero: M(0x7b4a2c, { roughness: 0.7 }),
  alfombra: M(0xb9ad99, { roughness: 1 }),
  ropaCama: M(0xf1eee7, { roughness: 1 }),
  pasto: M(0x86a76b, { roughness: 1 }),
  seto: M(0x4d7742, { roughness: 1 }),
  hoja: M(0x5f8a4b, { roughness: 1 }),
  hojaOscura: M(0x3f6638, { roughness: 1 }),
  tronco: M(0x6b5140, { roughness: 1 }),
  grava: M(0xcfc8ba, { roughness: 1 }),
  adoquin: M(0xa7a196, { roughness: 1 }),
  agua: new THREE.MeshPhysicalMaterial({ color: 0x57b3cc, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.85 }),
  azulejo: M(0x9fd0de, { roughness: 0.3 }),
  solar: M(0x1f2a3a, { roughness: 0.2, metalness: 0.5 }),
  auto1: M(0x2e4a5c, { roughness: 0.25, metalness: 0.6 }),
  auto2: M(0xb9bdc1, { roughness: 0.25, metalness: 0.6 }),
  llanta: M(0x222222, { roughness: 0.9 }),
  luz: new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe2a8, emissiveIntensity: 0.6 }),
  planta: M(0x4f7d45, { roughness: 1 }),
  macetero: M(0x6c6a66, { roughness: 0.9 }),
};

// ---------- Primitivas ----------

let raiz;
/** Caja con la base en y0 (más fácil de pensar en arquitectura). */
function b(w, h, d, material, x, y0, z, padre = raiz) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y0 + h / 2, z);
  padre.add(m);
  return m;
}
/** Caja dada por sus esquinas en planta. */
function rect(x0, x1, z0, z1, y0, h, material, padre = raiz) {
  return b(Math.abs(x1 - x0), h, Math.abs(z1 - z0), material, (x0 + x1) / 2, y0, (z0 + z1) / 2, padre);
}
function cil(r, h, material, x, y0, z, seg = 16, padre = raiz) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
  m.position.set(x, y0 + h / 2, z);
  padre.add(m);
  return m;
}

/**
 * Muro recto de (x0,z0) a (x1,z1) entre y0 e y0+alto.
 * aberturas: [{desde, hasta, abajo, arriba, tipo: 'ventana'|'puerta'|'vano', hoja: 1|-1, montantes}]
 * (desde/hasta medidos desde el inicio del muro; abajo/arriba desde y0)
 */
function muro(x0, z0, x1, z1, { y0 = 0, alto = H1, esp = INT, material = mat.muro, aberturas = [] } = {}) {
  const dx = x1 - x0, dz = z1 - z0;
  const largo = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set(x0, y0, z0);
  g.rotation.y = -Math.atan2(dz, dx);
  raiz.add(g);
  const tramo = (a, c, ya, yb) => {
    if (c - a > 0.001 && yb - ya > 0.001) b(c - a, yb - ya, esp, material, (a + c) / 2, ya, 0, g);
  };
  let cursor = 0;
  for (const o of [...aberturas].sort((p, q) => p.desde - q.desde)) {
    const arriba = Math.min(o.arriba ?? 2.2, alto);
    const abajo = o.abajo ?? 0;
    tramo(cursor, o.desde, 0, alto);
    tramo(o.desde, o.hasta, 0, abajo);
    tramo(o.desde, o.hasta, arriba, alto);
    const w = o.hasta - o.desde, cx = (o.desde + o.hasta) / 2;
    const tipo = o.tipo || 'ventana';
    if (tipo === 'ventana') {
      // Marco perimetral, montantes y vidrio
      const f = 0.05;
      b(w, f, esp * 0.5, mat.marco, cx, abajo, 0, g);
      b(w, f, esp * 0.5, mat.marco, cx, arriba - f, 0, g);
      b(f, arriba - abajo, esp * 0.5, mat.marco, o.desde + f / 2, abajo, 0, g);
      b(f, arriba - abajo, esp * 0.5, mat.marco, o.hasta - f / 2, abajo, 0, g);
      const n = o.montantes ?? Math.max(0, Math.ceil(w / 1.6) - 1);
      for (let i = 1; i <= n; i++) b(0.04, arriba - abajo, esp * 0.45, mat.marco, o.desde + (w * i) / (n + 1), abajo, 0, g);
      if (o.travesano) b(w, 0.04, esp * 0.45, mat.marco, cx, o.travesano, 0, g);
      b(w - 0.02, arriba - abajo - 0.02, 0.02, mat.vidrio, cx, abajo + 0.01, 0, g);
      if (abajo > 0.3) b(w + 0.06, 0.03, esp + 0.06, mat.marco, cx, abajo - 0.03, 0, g); // alféizar
    } else if (tipo === 'puerta') {
      const f = 0.04;
      const marco = o.marco || mat.blanco;
      b(f, arriba, esp + 0.02, marco, o.desde + f / 2, 0, 0, g);
      b(f, arriba, esp + 0.02, marco, o.hasta - f / 2, 0, 0, g);
      b(w, f, esp + 0.02, marco, cx, arriba - f, 0, g);
      if (o.hoja) {
        // Hoja abierta en 90°, pegada al muro
        const lado = o.hoja;
        const hw = w - 2 * f;
        b(0.04, arriba - f - 0.01, hw, o.materialHoja || mat.laca, o.desde + f + 0.02, 0.01, lado * (hw / 2 + esp / 2), g);
      }
    }
    cursor = o.hasta;
  }
  tramo(cursor, largo, 0, alto);
  return g;
}
const V = (desde, hasta, abajo = 0.9, arriba = 2.2, extra = {}) => ({ desde, hasta, abajo, arriba, tipo: 'ventana', ...extra });
const P = (desde, ancho = 0.9, hoja = 1, extra = {}) => ({ desde, hasta: desde + ancho, abajo: 0, arriba: 2.15, tipo: 'puerta', hoja, ...extra });
const VANO = (desde, hasta, arriba = 2.4) => ({ desde, hasta, abajo: 0, arriba, tipo: 'vano' });

/** Marcador invisible con el nombre de un espacio (lo lee la leyenda automática). */
function espacio(nombre, x, y, z) {
  const o = new THREE.Object3D();
  o.name = nombre;
  o.position.set(x, y + 1.3, z);
  raiz.add(o);
}

// ---------- Mobiliario ----------

function sofa(x, z, largo, fondo, rot, tela = mat.telaClara, y = N1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(largo, 0.22, fondo, mat.negro, 0, 0.06, 0, g);
  b(largo - 0.1, 0.18, fondo - 0.2, tela, 0, 0.26, 0.08, g);
  b(largo, 0.42, 0.2, tela, 0, 0.26, -fondo / 2 + 0.1, g);
  b(0.18, 0.3, fondo, tela, -largo / 2 + 0.09, 0.26, 0, g);
  b(0.18, 0.3, fondo, tela, largo / 2 - 0.09, 0.26, 0, g);
  return g;
}
function sillon(x, z, rot, tela = mat.cuero, y = N1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(0.8, 0.4, 0.8, tela, 0, 0.05, 0, g);
  b(0.8, 0.4, 0.15, tela, 0, 0.45, -0.32, g);
  for (const sx of [-1, 1]) b(0.06, 0.05, 0.7, mat.acero, sx * 0.34, 0, 0, g);
}
function mesa(x, z, w, d, y = N1, h = 0.75, tablero = mat.madera, pata = mat.negro) {
  b(w, 0.04, d, tablero, x, y + h - 0.04, z);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b(0.05, h - 0.04, 0.05, pata, x + sx * (w / 2 - 0.08), y, z + sz * (d / 2 - 0.08));
}
function silla(x, z, rot, y = N1, tela = mat.telaClara) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(0.45, 0.05, 0.45, mat.madera, 0, 0.44, 0, g);
  b(0.45, 0.42, 0.04, mat.madera, 0, 0.49, -0.21, g);
  b(0.4, 0.04, 0.4, tela, 0, 0.49, 0.01, g);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b(0.03, 0.44, 0.03, mat.negro, sx * 0.19, 0, sz * 0.19, g);
}
function cama(x, z, ancho, rot, y, ropa = mat.ropaCama) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(ancho + 0.1, 0.3, 2.1, mat.madera, 0, 0, 0, g);
  b(ancho, 0.22, 2.0, ropa, 0, 0.3, 0.02, g);
  b(ancho * 0.98, 0.04, 1.3, mat.telaSalvia, 0, 0.52, 0.32, g); // pie de cama
  b(ancho + 0.3, 1.0, 0.08, mat.telaClara, 0, 0, -1.07, g); // respaldo
  for (const sx of ancho > 1.2 ? [-0.45, 0.45] : [0]) b(0.6, 0.12, 0.35, mat.blanco, sx * ancho * 0.9, 0.52, -0.78, g);
  // Veladores
  for (const sx of [-1, 1]) {
    b(0.45, 0.5, 0.4, mat.madera, sx * (ancho / 2 + 0.4), 0, -0.82, g);
    cil(0.07, 0.35, mat.blanco, sx * (ancho / 2 + 0.4), 0.5, -0.82, 12, g);
  }
}
function closet(x0, x1, z0, z1, y) {
  rect(x0, x1, z0, z1, y, 2.4, mat.laca);
  const ancho = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const n = Math.max(2, Math.round((ancho ? Math.abs(x1 - x0) : Math.abs(z1 - z0)) / 0.6));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (ancho) rect(x0 + (x1 - x0) * t - 0.005, x0 + (x1 - x0) * t + 0.005, Math.min(z0, z1) - 0.005, Math.max(z0, z1) + 0.005, y + 0.05, 2.3, mat.marco);
    else rect(Math.min(x0, x1) - 0.005, Math.max(x0, x1) + 0.005, z0 + (z1 - z0) * t - 0.005, z0 + (z1 - z0) * t + 0.005, y + 0.05, 2.3, mat.marco);
  }
}
function inodoro(x, z, rot, y) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(0.38, 0.4, 0.5, mat.blanco, 0, 0, 0.05, g);
  b(0.4, 0.35, 0.18, mat.blanco, 0, 0.4, -0.2, g);
}
function vanitorio(x, z, w, rot, y, dobles = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(w, 0.45, 0.5, mat.madera, 0, 0.4, 0, g);
  b(w, 0.04, 0.52, mat.meson, 0, 0.85, 0, g);
  for (let i = 0; i < dobles; i++) {
    const sx = dobles === 1 ? 0 : (i - 0.5) * w * 0.5;
    b(0.45, 0.12, 0.35, mat.blanco, sx, 0.89, 0.02, g);
    b(0.03, 0.22, 0.03, mat.acero, sx, 0.89, -0.2, g);
  }
  b(w, 0.8, 0.02, mat.espejo, 0, 1.2, -0.25, g);
}
function ducha(x0, x1, z0, z1, y) {
  rect(x0, x1, z0, z1, y, 0.04, mat.ceramicaOscura);
  // mampara en el lado de menor x... (dos lados vidriados)
  rect(x0, x1, Math.max(z0, z1) - 0.01, Math.max(z0, z1) + 0.01, y, 2.0, mat.vidrio);
  cil(0.12, 0.02, mat.acero, (x0 + x1) / 2, y + 2.05, (z0 + z1) / 2, 16);
}
function tina(x, z, rot, y) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(0.8, 0.55, 1.7, mat.blanco, 0, 0, 0, g);
  b(0.62, 0.04, 1.5, mat.agua, 0, 0.5, 0, g);
}
function lampColgante(x, z, yTecho, largo = 0.8) {
  cil(0.005, largo, mat.negro, x, yTecho - largo, z, 4);
  const c = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 20, 1, true), mat.negro);
  c.position.set(x, yTecho - largo - 0.05, z);
  raiz.add(c);
  cil(0.06, 0.04, mat.luz, x, yTecho - largo - 0.16, z, 12);
}
function planta(x, z, y = N1, alto = 1.2) {
  cil(0.22, 0.45, mat.macetero, x, y, z, 14);
  const copa = new THREE.Mesh(new THREE.IcosahedronGeometry(alto * 0.32, 0), mat.planta);
  copa.position.set(x, y + 0.45 + alto * 0.35, z);
  copa.scale.set(1, 1.4, 1);
  raiz.add(copa);
}
function arbol(x, z, alto, variante = 0) {
  cil(0.12 + alto * 0.012, alto * 0.45, mat.tronco, x, -0.02, z, 8);
  const m = variante ? mat.hojaOscura : mat.hoja;
  const r = alto * 0.28;
  for (const [ox, oy, oz, s] of [[0, 0.62, 0, 1], [0.35, 0.52, 0.2, 0.75], [-0.3, 0.55, -0.25, 0.8], [0.05, 0.8, -0.1, 0.7]]) {
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 1), m);
    c.position.set(x + ox * r, alto * oy, z + oz * r);
    raiz.add(c);
  }
}
function auto(x, z, rot, pintura) {
  const g = new THREE.Group();
  g.position.set(x, N1, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(1.82, 0.62, 4.5, pintura, 0, 0.3, 0, g);
  b(1.6, 0.5, 2.3, pintura, 0, 0.92, -0.15, g);
  b(1.62, 0.42, 2.1, mat.vidrio, 0, 0.95, -0.15, g);
  b(1.84, 0.1, 0.2, mat.negro, 0, 0.35, 2.22, g);
  b(1.84, 0.1, 0.2, mat.negro, 0, 0.35, -2.22, g);
  for (const [sx, sz] of [[-1, 1.45], [1, 1.45], [-1, -1.4], [1, -1.4]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18), mat.llanta);
    r.rotation.z = Math.PI / 2;
    r.position.set(sx * 0.82, 0.33, sz);
    g.add(r);
  }
}
function reposera(x, z, rot) {
  const g = new THREE.Group();
  g.position.set(x, N1, z);
  g.rotation.y = rot;
  raiz.add(g);
  b(0.7, 0.12, 1.4, mat.telaClara, 0, 0.25, 0.2, g);
  const r = b(0.7, 0.08, 0.7, mat.telaClara, 0, 0.42, -0.65, g);
  r.rotation.x = -0.7;
  b(0.66, 0.25, 0.05, mat.madera, 0, 0, 0.8, g);
  b(0.66, 0.25, 0.05, mat.madera, 0, 0, -0.5, g);
}
function baranda(x0, z0, x1, z1, y, alto = 1.05) {
  const largo = Math.hypot(x1 - x0, z1 - z0);
  const g = new THREE.Group();
  g.position.set(x0, y, z0);
  g.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  raiz.add(g);
  b(largo, alto, 0.02, mat.vidrio, largo / 2, 0, 0, g);
  b(largo, 0.04, 0.06, mat.acero, largo / 2, alto, 0, g);
}

// ---------- La casa ----------

export function crearCasaEjemplo() {
  raiz = new THREE.Group();
  raiz.name = 'Casa Las Encinas';
  construir();
  const final = fusionar(raiz);
  final.name = 'Casa Las Encinas';
  final.userData = {
    puntoInicio: new THREE.Vector3(-0.3, N1, 3.6),
    niveles: [
      { nombre: 'Primer piso · NPT +0,00', corto: '1er piso', y: N1, corte: 1.45 },
      { nombre: 'Segundo piso · NPT +3,00', corto: '2º piso', y: N2, corte: 1.45 },
    ],
  };
  return final;
}

function construir() {
  // Volúmenes en planta (ejes de muros exteriores)
  // Casa: x -9..5, z -5..5 (14 x 10 m, dos pisos). Garaje: x 5..11.5, z -5..5 (un piso, techo terraza).
  const e = EXT / 2;

  // ---- Terreno, accesos y jardín ----
  rect(-15, 17, -19, 13, -0.32, 0.3, mat.pasto);
  rect(-15, 17, 13, 17, -0.32, 0.3, mat.hormigon); // vereda
  rect(5.8, 10.7, 5 + e, 13, -0.02, 0.02, mat.adoquin); // entrada de autos
  for (let i = 0; i < 7; i++) rect(-0.9, 0.3, 6 + i * 1.0, 6.6 + i * 1.0, -0.02, 0.025, mat.hormigon); // pasos
  rect(-1.6, 1.0, 5 + e, 6.0, -0.02, 0.03, mat.hormigon); // descanso de acceso
  // Cierre perimetral y portón
  for (const [x0, x1] of [[-15, -1.6], [1.4, 5.4], [11.2, 17]]) rect(x0, x1, 12.9, 13.1, -0.02, 1.2, mat.estuco);
  rect(-1.6, 1.4, 12.94, 13.06, -0.02, 1.1, mat.maderaOscura); // puerta peatonal
  for (let x = 5.6; x < 11.1; x += 0.18) rect(x, x + 0.08, 12.95, 13.05, -0.02, 1.4, mat.marco); // portón
  rect(1.5, 1.9, 12.6, 12.85, -0.02, 1.1, mat.marco); // buzón
  rect(-15.1, -14.9, -19, 13, -0.02, 1.8, mat.seto);
  rect(16.9, 17.1, -19, 13, -0.02, 1.8, mat.seto);
  rect(-15, 17, -19.1, -18.9, -0.02, 1.8, mat.seto);
  // Jardín delantero
  rect(-8.5, -2, 6.3, 8.2, -0.02, 0.15, mat.grava);
  for (const [x, z] of [[-7.5, 7.2], [-5.5, 7.4], [-3.5, 7.0]]) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), mat.seto);
    m.position.set(x, 0.3, z);
    raiz.add(m);
  }
  arbol(-11.5, 9, 6.5, 1);
  arbol(13.5, 9.5, 5.5, 0);
  arbol(-12.5, -14.5, 7.5, 0);
  arbol(13.5, -12, 6.8, 1);
  arbol(4.5, -16.5, 5, 1);
  // Faroles de jardín
  for (const [x, z] of [[-1.3, 8], [-1.3, 11], [5.4, 8], [5.4, 11]]) {
    rect(x - 0.06, x + 0.06, z - 0.06, z + 0.06, -0.02, 0.6, mat.marco);
    rect(x - 0.05, x + 0.05, z - 0.05, z + 0.05, 0.58, 0.06, mat.luz);
  }

  // ---- Losas ----
  // Primer piso (radier con terminaciones)
  rect(-9 - e, 5, -5 - e, 5 + e, -0.3, 0.3, mat.porcelanato);
  rect(5, 11.5 + e, -0.5, 5 + e, -0.3, 0.3, mat.hormigon); // garaje
  rect(5, 11.5 + e, -5 - e, -0.5, -0.3, 0.3, mat.ceramica); // lavandería y bodega
  rect(-2.2, -4.5, 2.8, 5, 0, 0.01, mat.ceramica); // baño de visitas
  // Losa del segundo piso (con doble altura sobre el living y el hueco de la escalera)
  const losa2 = (x0, x1, z0, z1) => {
    rect(x0, x1, z0, z1, H1, LOSA - 0.02, mat.cielo);
    rect(x0, x1, z0, z1, N2 - 0.02, 0.02, mat.roble);
  };
  losa2(-4.5, 3.8, -5 - e, 5 + e);
  losa2(-9 - e, -4.5, 0.3, 5 + e);
  losa2(3.8, 5 + e, -5 - e, 0.6);
  rect(-2, 0.5, -5, -2.2, N2, 0.01, mat.ceramica); // baño principal
  rect(-0.8, 1.6, 1.6, 5, N2, 0.01, mat.ceramica); // baño 2
  // Techo del garaje = terraza del dormitorio principal
  rect(5 + e, 11.5 + e, -5 - e, 5 + e, H1, LOSA - 0.03, mat.cielo);
  rect(5 + e, 11.5 + e, -5 - e, 5 + e, N2 - 0.03, 0.03, mat.porcelanato);
  // Losa de techo con lucarna sobre la escalera
  const techo = (x0, x1, z0, z1) => {
    rect(x0, x1, z0, z1, TECHO, 0.25, mat.cielo);
    rect(x0, x1, z0, z1, TECHO + 0.25, 0.04, mat.grava);
  };
  techo(-9 - e, 3.9, -5 - e, 5 + e);
  techo(3.9, 5 + e, -5 - e, 1.0);
  techo(3.9, 5 + e, 4.5, 5 + e);
  rect(3.9, 5 - e, 1.0, 4.5, TECHO + 0.25, 0.25, mat.marco);
  rect(4.0, 4.9 - e, 1.1, 4.4, TECHO + 0.5, 0.03, mat.vidrio);
  // Parapetos
  const yP = TECHO + 0.25;
  rect(-9 - e, 5 + e, 5 - e, 5 + e, yP, 0.45, mat.estuco);
  rect(-9 - e, 5 + e, -5 - e, -5 + e, yP, 0.45, mat.estuco);
  rect(-9 - e, -9 + e, -5 - e, 5 + e, yP, 0.45, mat.estuco);
  rect(5 - e, 5 + e, -5 - e, 5 + e, yP, 0.45, mat.estuco);
  // Paneles solares
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const p = b(1.7, 0.04, 1.0, mat.solar, -6.8 + i * 2.0, yP + 0.35, -2.2 + j * 2.4);
      p.rotation.x = -0.35;
      b(0.05, 0.3, 0.05, mat.acero, -6.8 + i * 2.0, yP + 0.04, -2.2 + j * 2.4 + 0.35);
    }
  }
  rect(-0.5, 1.5, -3.5, -2.3, yP + 0.04, 0.9, mat.acero); // equipo de clima

  // ---- Fachada y muros del primer piso ----
  // Frente (z = 5), de oeste a este
  muro(-9 - e, 5, 5 + e, 5, {
    esp: EXT, material: mat.estuco,
    aberturas: [
      V(1.4, 3.8, 0.9, 2.2),                          // sala de TV
      V(5.4, 6.4, 1.6, 2.2),                          // baño de visitas
      P(8.125, 1.2, -1, { marco: mat.marco, materialHoja: mat.maderaOscura, arriba: 2.4 }), // acceso
      V(9.35, 9.9, 0.05, 2.4, { montantes: 0 }),     // luz lateral
      V(10.6, 12.5, 0.9, 2.2),                        // hall
      V(12.95, 13.7, 0.3, 2.55, { montantes: 0 }),   // escalera
    ],
  });
  // Alero de acceso
  rect(-1.6, 1.4, 5 + e, 6.6, 2.55, 0.15, mat.revestimiento);
  // Fondo (z = -5): muro cortina de doble altura del living + ventanales del comedor y cocina
  muro(-9 - e, -5, -4.5, -5, {
    alto: TECHO, esp: EXT, material: mat.estuco,
    aberturas: [V(0.35, 4.5, 0.05, TECHO - 0.15, { montantes: 2, travesano: 2.9 })],
  });
  muro(-4.5, -5, 5 + e, -5, {
    esp: EXT, material: mat.estuco,
    aberturas: [V(0.3, 4.7, 0.05, 2.5, { montantes: 2 }), V(6.0, 8.6, 1.05, 2.2)],
  });
  // Oeste (x = -9): chimenea de piedra en el living (doble altura) + ventana sala de TV
  muro(-9, -5, -9, 0.3, { alto: TECHO, esp: EXT, material: mat.estuco });
  muro(-9, 0.3, -9, 5, { esp: EXT, material: mat.estuco, aberturas: [V(1.2, 3.6, 0.9, 2.2)] });
  rect(-9 + e, -7.9, -3.4, -1.0, 0, TECHO, mat.piedra); // chimenea
  rect(-9.3, -8.2, -3.0, -1.4, TECHO, 1.4, mat.piedra);
  rect(-7.95, -7.85, -2.7, -1.7, 0.45, 0.65, mat.negro); // fogón
  rect(-8.0, -7.4, -3.6, -0.8, 0, 0.42, mat.piedra); // banca de piedra
  // Este de la casa (x = 5), compartido con el garaje en el primer piso
  muro(5, -5, 5, 5, { esp: INT + 0.08, aberturas: [P(2.4, 0.85, -1)] }); // cocina → lavandería
  // Garaje
  muro(5, 5, 11.5 + e, 5, { esp: EXT, material: mat.estuco });
  muro(11.5, 5, 11.5, -5, { esp: EXT, material: mat.estuco, aberturas: [V(6.8, 8.6, 1.5, 2.2)] });
  muro(11.5 + e, -5, 5, -5, { esp: EXT, material: mat.estuco, aberturas: [V(1.0, 2.6, 1.0, 2.2), P(3.5, 0.9, 1, { marco: mat.marco })] });
  // Portón seccional del garaje (abierto en el muro de frente)
  const porton = new THREE.Group();
  raiz.add(porton);
  rect(5.75, 10.75, 5.05, 5.12, 0, 2.4, mat.acero, porton);
  for (let y = 0.4; y < 2.4; y += 0.4) rect(5.75, 10.75, 5.12, 5.14, y, 0.02, mat.marco, porton);
  // Tabiques primer piso
  muro(-9, 0.3, -4.5, 0.3, { aberturas: [VANO(1.0, 3.4)] });                   // living / sala de TV
  muro(-4.5, 0.3, -4.5, 5, { aberturas: [P(0.6, 0.9, 1)] });                   // sala de TV / hall
  muro(-4.5, 2.8, -2.2, 2.8);                                                   // baño de visitas
  muro(-2.2, 2.8, -2.2, 5, { aberturas: [P(0.5, 0.8, -1)] });
  muro(1.6, 0.3, 3.8, 0.3);                                                     // cocina / hall
  muro(5, -0.5, 11.5, -0.5, { aberturas: [P(1.0, 0.9, -1)] });                 // garaje / lavandería
  muro(8.2, -5, 8.2, -0.5, { aberturas: [P(2.8, 0.8, 1)] });                    // lavandería / bodega
  // Escalera de un tramo, peldaños volados con zanca central
  const peldanos = 16, hP = N2 / peldanos, huella = 0.27;
  for (let i = 0; i < peldanos; i++) {
    const z1 = 4.85 - i * huella;
    rect(3.85, 4.95, z1 - huella - 0.02, z1, (i + 1) * hP - 0.05, 0.05, mat.roble);
  }
  const zanca = b(0.18, 0.22, Math.hypot(peldanos * huella, N2) + 0.2, mat.marco, 4.4, N2 / 2 - 0.15, 4.85 - (peldanos * huella) / 2);
  zanca.rotation.x = Math.atan2(N2, peldanos * huella);
  // Baranda de vidrio de la escalera (lado del hall)
  {
    const g = new THREE.Group();
    g.position.set(3.82, N2 / 2, 4.85 - (peldanos * huella) / 2);
    g.rotation.x = Math.atan2(N2, peldanos * huella);
    raiz.add(g);
    b(0.02, 0.95, Math.hypot(peldanos * huella, N2), mat.vidrio, 0, 0.05, 0, g);
  }

  // ---- Muros del segundo piso ----
  const s2 = { y0: N2, alto: H2 };
  muro(-9 - e, 5, 5 + e, 5, {
    ...s2, esp: EXT, material: mat.revestimiento,
    aberturas: [V(1.0, 3.6, 0.9, 2.35), V(5.2, 7.6, 0.9, 2.35), V(8.6, 9.6, 1.5, 2.2), V(11.0, 12.8, 0.05, 2.45), V(13.15, 13.9, 0.3, 2.45, { montantes: 0 })],
  });
  muro(-4.5, -5, 5 + e, -5, {
    ...s2, esp: EXT, material: mat.estuco,
    aberturas: [V(0.4, 2.2, 0.6, 2.45), V(3.2, 4.4, 1.5, 2.2), V(5.6, 9.0, 0.4, 2.45)],
  });
  muro(-9, 0.3, -9, 5, { ...s2, esp: EXT, material: mat.estuco, aberturas: [V(1.5, 3.5, 0.9, 2.35)] });
  muro(-9 - e, 0.3, -4.5, 0.3, { ...s2, esp: EXT - 0.05, material: mat.estuco }); // borde de la doble altura
  muro(5, -5 - e, 5, 5 + e, {
    ...s2, esp: EXT, material: mat.revestimiento,
    aberturas: [V(0.6, 3.4, 0.05, 2.45, { montantes: 1 }), V(4.7, 5.5, 0.9, 2.2), V(6.3, 9.6, 0.9, 2.3)],
  });
  // Ventanal interior del estudio hacia la doble altura
  muro(-4.5, -5, -4.5, 0.3, { ...s2, aberturas: [V(0.3, 5.0, 0.05, 2.5, { montantes: 2 })] });
  // Tabiques segundo piso
  muro(-4.5, 0.3, -4.5, 5, { ...s2, aberturas: [P(0.15, 0.9, -1)] });         // dormitorio 2
  muro(-4.5, 1.6, 3.8, 1.6, { ...s2, aberturas: [P(2.1, 0.9, 1), P(4.6, 0.8, 1), VANO(6.6, 7.9, 2.4)] });
  muro(-0.8, 1.6, -0.8, 5, s2);
  muro(1.6, 1.6, 1.6, 5, s2);
  muro(3.8, 1.6, 3.8, 5, s2);
  muro(-4.5, 0.3, 0.5, 0.3, { ...s2, aberturas: [P(0.9, 0.8, -1)] });          // estudio
  muro(-2, -5, -2, 0.3, s2);
  muro(-2, -2.2, 0.5, -2.2, { ...s2, aberturas: [P(0.8, 0.75, -1)] });         // vestidor / baño
  muro(0.5, -5, 0.5, 0.3, { ...s2, aberturas: [P(3.6, 0.8, 1)] });             // dormitorio / vestidor
  muro(0.5, -0.5, 5, -0.5, { ...s2, aberturas: [P(0.5, 0.9, -1)] });            // dormitorio principal
  baranda(3.8, 0.6, 3.8, 1.6, N2);
  baranda(3.8, 0.6, 5 - e, 0.6, N2);
  // Terraza sobre el garaje
  baranda(5 + e, 5 + e - 0.05, 11.5 + e, 5 + e - 0.05, N2);
  baranda(11.5 + e - 0.05, 5 + e, 11.5 + e - 0.05, -5 - e, N2);
  baranda(11.5 + e, -5 - e + 0.05, 5 + e, -5 - e + 0.05, N2);
  for (const [x0, x1, z0, z1] of [[5.4, 11.2, 4.2, 4.8], [10.6, 11.2, -4.6, 4.2]]) {
    rect(x0, x1, z0, z1, N2, 0.5, mat.macetero);
    rect(x0 + 0.05, x1 - 0.05, z0 + 0.05, z1 - 0.05, N2 + 0.5, 0.15, mat.seto);
  }
  // Pérgola de la terraza
  for (const [x, z] of [[6, -4.6], [9.8, -4.6], [6, -0.8], [9.8, -0.8]]) rect(x - 0.06, x + 0.06, z - 0.06, z + 0.06, N2, 2.5, mat.marco);
  for (let z = -4.6; z <= -0.7; z += 0.35) rect(5.8, 10.0, z - 0.03, z + 0.03, N2 + 2.5, 0.12, mat.madera);
  reposera(6.8, -2.4, Math.PI / 2);
  reposera(6.8, -3.6, Math.PI / 2);
  mesa(9, -2.7, 0.9, 0.9, N2, 0.45);
  sillon(9, -1.5, Math.PI, mat.telaClara, N2);
  planta(5.6, 0.8, N2, 1.4);

  // ---- Interior primer piso ----
  // Living (doble altura)
  rect(-7.2, -4.7, -3.8, -0.8, 0, 0.015, mat.alfombra);
  sofa(-5.1, -2.2, 2.8, 0.95, -Math.PI / 2, mat.telaClara);
  sofa(-6.2, -4.25, 2.2, 0.9, 0, mat.telaClara);
  sillon(-6.4, -0.6, Math.PI, mat.cuero);
  mesa(-6.2, -2.2, 1.2, 0.7, 0, 0.38, mat.maderaOscura);
  planta(-8.5, -4.5, 0, 1.6);
  lampColgante(-6.2, -2.2, TECHO, 2.2);
  // Sala de TV
  sofa(-7.9, 3.2, 2.4, 0.9, Math.PI / 2, mat.telaAzul);
  rect(-4.95, -4.57, 2.2, 4.2, 0, 0.45, mat.maderaOscura);
  rect(-4.62, -4.58, 2.6, 3.8, 0.85, 0.7, mat.negro); // TV
  mesa(-6.5, 3.2, 0.5, 0.9, 0, 0.35, mat.madera);
  rect(-8.3, -5.5, 1.9, 4.5, 0, 0.012, mat.alfombra);
  // Comedor
  mesa(-2.0, -2.4, 2.4, 1.0, 0, 0.75, mat.madera);
  for (const sx of [-0.8, 0, 0.8]) {
    silla(-2.0 + sx, -3.25, 0);
    silla(-2.0 + sx, -1.55, Math.PI);
  }
  silla(-3.55, -2.4, Math.PI / 2);
  silla(-0.45, -2.4, -Math.PI / 2);
  lampColgante(-2.6, -2.4, H1, 0.9);
  lampColgante(-1.4, -2.4, H1, 0.9);
  rect(-4.2, -2.0, 0.0, 0.25, 0, 0.8, mat.maderaOscura); // aparador
  planta(-4.0, -4.5, 0, 1.3);
  // Cocina en L con isla
  rect(0.7, 4.85, -4.85, -4.25, 0, 0.88, mat.laca);
  rect(0.7, 4.85, -4.88, -4.22, 0.88, 0.04, mat.meson);
  rect(4.25, 4.85, -4.25, -3.0, 0, 0.88, mat.laca);
  rect(4.22, 4.88, -4.25, -3.0, 0.88, 0.04, mat.meson);
  rect(4.25, 4.85, -0.9, -0.3, 0, 2.3, mat.acero); // refrigerador
  rect(0.7, 1.4, -4.85, -4.25, 0, 2.3, mat.laca);  // columna horno
  rect(0.85, 1.25, -4.24, -4.22, 1.0, 0.6, mat.negro);
  rect(4.5, 4.88, -4.25, -3.0, 1.5, 0.75, mat.laca); // muebles altos
  rect(2.2, 2.9, -4.75, -4.35, 0.92, 0.01, mat.negro); // encimera
  rect(4.35, 4.75, -3.9, -3.3, 0.9, 0.02, mat.acero);  // lavaplatos
  rect(1.4, 3.4, -2.6, -1.6, 0, 0.88, mat.maderaOscura); // isla
  rect(1.3, 3.5, -2.65, -1.4, 0.88, 0.05, mat.meson);
  for (const x of [1.8, 2.4, 3.0]) {
    cil(0.18, 0.04, mat.cuero, x, 0.66, -1.05, 14);
    cil(0.02, 0.66, mat.negro, x, 0, -1.05, 6);
  }
  for (const x of [1.9, 2.9]) lampColgante(x, -2.1, H1, 0.8);
  // Hall de acceso y baño de visitas
  rect(-4.2, -2.6, 2.38, 2.73, 0, 0.8, mat.maderaOscura); // arrimo
  rect(-3.8, -3.0, 2.71, 2.73, 1.1, 0.8, mat.espejo);
  closet(1.7, 3.6, 0.45, 1.05, 0);
  planta(3.4, 4.6, 0, 1.0);
  inodoro(-3.9, 4.6, Math.PI, 0);
  vanitorio(-3.4, 3.1, 0.8, 0, 0);
  // Garaje
  auto(6.9, 2.3, 0, mat.auto1);
  auto(9.7, 2.1, 0, mat.auto2);
  rect(11.0, 11.4, -0.3, 3.5, 0, 2.0, mat.madera); // repisas
  for (let y = 0.4; y < 2; y += 0.5) rect(10.95, 11.4, -0.3, 3.5, y, 0.03, mat.maderaOscura);
  // Lavandería y bodega
  rect(5.2, 6.0, -4.85, -4.2, 0, 0.85, mat.blanco); // lavadora
  rect(6.1, 6.9, -4.85, -4.2, 0, 0.85, mat.blanco); // secadora
  rect(5.2, 6.9, -4.88, -4.55, 1.5, 0.7, mat.laca);
  rect(5.15, 5.6, -1.8, -0.7, 0, 0.9, mat.laca); // lavadero
  rect(5.15, 5.6, -1.8, -0.7, 0.9, 0.04, mat.meson);
  for (const z of [-4.6, -1.0]) {
    rect(8.4, 11.3, z - 0.2, z + 0.2, 0, 2.0, mat.madera);
  }

  // ---- Interior segundo piso ----
  // Dormitorio principal
  cama(2.6, -3.85, 1.8, 0, N2);
  rect(1.9, 3.3, -2.6, -2.2, N2, 0.45, mat.telaClara); // banca
  sillon(4.3, -1.2, -2.4, mat.telaClara, N2);
  rect(1.0, 4.4, -4.4, -1.5, N2, 0.012, mat.alfombra);
  // Vestidor
  closet(-1.9, -1.3, -2.1, 0.2, N2);
  closet(-1.3, 0.4, -0.3, 0.2, N2);
  // Baño principal
  vanitorio(0.2, -3.6, 1.6, -Math.PI / 2, N2, 2);
  tina(-1.35, -4.0, 0, N2);
  inodoro(-1.65, -2.6, Math.PI / 2, N2);
  // Estudio con vista a la doble altura
  rect(-4.3, -3.6, -4.6, -2.4, N2, 0.04, mat.madera); // escritorio (tablero)
  rect(-4.3, -3.6, -4.6, -2.4, N2 + 0.72, 0.04, mat.madera);
  rect(-4.3, -3.6, -4.6, -4.55, N2, 0.72, mat.negro);
  rect(-4.3, -3.6, -2.45, -2.4, N2, 0.72, mat.negro);
  silla(-3.2, -3.5, -Math.PI / 2, N2, mat.telaSalvia);
  rect(-2.4, -2.1, -4.8, -0.3, N2, 2.2, mat.madera); // biblioteca
  for (let y = 0.4; y < 2.2; y += 0.38) rect(-2.42, -2.08, -4.8, -0.3, N2 + y, 0.03, mat.maderaOscura);
  sillon(-2.9, -0.7, Math.PI, mat.cuero, N2);
  // Dormitorio 2
  cama(-7.0, 3.6, 1.4, Math.PI, N2);
  closet(-8.85, -7.6, 0.45, 1.05, N2);
  mesa(-5.5, 4.55, 1.2, 0.55, N2);
  silla(-5.5, 3.95, Math.PI, N2, mat.telaAzul);
  // Dormitorio 3
  cama(-2.6, 3.9, 1.0, Math.PI, N2, mat.telaSalvia);
  closet(-4.35, -3.75, 2.0, 3.8, N2);
  mesa(-1.4, 2.4, 0.6, 1.0, N2);
  // Baño 2
  tina(0.95, 4.05, 0, N2);
  vanitorio(-0.55, 2.6, 0.9, Math.PI / 2, N2);
  inodoro(-0.45, 4.5, Math.PI, N2);
  // Estar familiar
  sofa(3.3, 3.3, 2.0, 0.85, -Math.PI / 2, mat.telaSalvia, N2);
  rect(1.72, 2.02, 2.4, 4.0, N2, 0.45, mat.maderaOscura);
  rect(1.8, 1.84, 2.7, 3.7, N2 + 0.9, 0.6, mat.negro);
  // Pasillo
  planta(0.2, 1.3, N2, 1.0);

  // ---- Exterior posterior ----
  // Terraza cubierta con pérgola
  rect(-9 - e, 5 + e, -9.0, -5 - e, -0.02, 0.05, mat.deck);
  for (let x = -9; x <= 5; x += 0.15) rect(x, x + 0.01, -9.0, -5 - e, 0.03, 0.002, mat.maderaOscura);
  for (const [x, z] of [[-4.3, -8.7], [0.4, -8.7], [4.8, -8.7]]) rect(x - 0.07, x + 0.07, z - 0.07, z + 0.07, 0, 2.7, mat.marco);
  rect(-4.4, 4.9, -8.8, -8.6, 2.7, 0.2, mat.marco);
  for (let x = -4.3; x <= 4.8; x += 0.4) rect(x - 0.03, x + 0.03, -8.8, -5 - e, 2.75, 0.14, mat.madera);
  mesa(-0.3, -7.0, 2.2, 1.0, 0, 0.75, mat.madera, mat.acero);
  for (const sx of [-0.7, 0.7]) {
    silla(-0.3 + sx, -7.8, 0);
    silla(-0.3 + sx, -6.2, Math.PI);
  }
  sofa(-6.6, -8.3, 2.4, 0.85, 0, mat.telaSalvia);
  sillon(-8.2, -6.8, Math.PI / 2, mat.telaSalvia);
  mesa(-6.6, -6.9, 1.0, 0.6, 0, 0.35);
  // Quincho (parrilla)
  rect(6.0, 10.0, -9.0, -8.3, -0.02, 0.92, mat.piedra);
  rect(6.0, 10.0, -9.05, -8.25, 0.9, 0.05, mat.meson);
  rect(6.8, 7.8, -8.95, -8.35, 0.95, 0.25, mat.acero);
  rect(6.6, 8.0, -9.0, -8.6, 0.95, 1.6, mat.piedra);
  rect(6.95, 7.65, -8.95, -8.65, 2.55, 0.6, mat.piedra); // cañón
  rect(5.5, 10.5, -9.5, -6.0, -0.02, 0.04, mat.hormigon);
  mesa(8.5, -6.9, 1.6, 0.8, 0, 0.75, mat.madera, mat.acero);
  // Piscina
  rect(-9.0, 2.6, -14.8, -10.0, -0.02, 0.06, mat.hormigon); // borde
  rect(-8.4, 2.0, -14.2, -10.6, -1.5, 1.52, mat.azulejo);
  rect(-8.35, 1.95, -14.15, -10.65, -0.12, 0.04, mat.agua);
  rect(-9.0, 2.6, -16.5, -14.8, -0.02, 0.05, mat.deck); // solarium
  for (const x of [-6.5, -4.6, -2.7]) reposera(x, -15.7, Math.PI);
  {
    const q = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.04, 24), mat.telaClara);
    q.position.set(-0.4, 2.3, -15.6);
    raiz.add(q);
    cil(0.03, 2.3, mat.acero, -0.4, 0, -15.6, 8);
  }
  // Camino de piedras al jardín
  for (let i = 0; i < 5; i++) rect(3.5 + i * 0.1, 4.2 + i * 0.1, -9.6 - i * 0.9, -9.1 - i * 0.9, -0.02, 0.03, mat.hormigon);
  // Huerto
  for (const x of [8, 10.5, 13]) {
    rect(x, x + 1.8, -15, -12.5, -0.02, 0.4, mat.madera);
    rect(x + 0.05, x + 1.75, -14.95, -12.55, 0.38, 0.03, mat.hojaOscura);
  }

  // ---- Espacios para la leyenda (en orden: primer piso, exterior, segundo piso) ----
  espacio('Entrada', 0.6, N1, 3.2);
  espacio('Living', -7.6, N1, -0.6);
  espacio('Comedor', -3.6, N1, -1.2);
  espacio('Cocina', 2.4, N1, -3.4);
  espacio('Sala de TV', -6.6, N1, 2.2);
  espacio('Baño de visitas', -2.9, N1, 4.3);
  espacio('Escalera', 3.3, N1, 2.4);
  espacio('Garaje', 8.3, N1, 0.2);
  espacio('Lavandería', 7.4, N1, -2.6);
  espacio('Bodega', 9.8, N1, -2.6);
  espacio('Terraza', -2.6, N1, -6.0);
  espacio('Quincho', 8.0, N1, -7.6);
  espacio('Piscina', -3.5, N1, -10.3);
  espacio('Jardín', 6.5, N1, -12.0);
  espacio('Dormitorio principal', 2.6, N2, -1.2);
  espacio('Vestidor', -0.6, N2, -1.2);
  espacio('Baño principal', -0.6, N2, -3.3);
  espacio('Estudio', -3.3, N2, -1.8);
  espacio('Pasillo', -1.5, N2, 0.95);
  espacio('Dormitorio 2', -6.5, N2, 1.6);
  espacio('Dormitorio 3', -2.0, N2, 2.6);
  espacio('Baño 2', 0.4, N2, 3.0);
  espacio('Estar familiar', 2.5, N2, 2.2);
  espacio('Terraza principal', 8.0, N2, 1.5);
}

/** Une todas las piezas por material para dibujar rápido (pocas llamadas a la GPU). */
function fusionar(grupo) {
  grupo.updateMatrixWorld(true);
  const porMaterial = new Map();
  const marcadores = [];
  grupo.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
      if (!porMaterial.has(o.material)) porMaterial.set(o.material, []);
      porMaterial.get(o.material).push(g);
      o.geometry.dispose();
    } else if (o !== grupo && o.name && !o.children.length) {
      marcadores.push(o);
    }
  });
  const final = new THREE.Group();
  for (const [material, geos] of porMaterial) {
    const m = new THREE.Mesh(mergeGeometries(geos, false), material);
    const transparente = material.transparent;
    m.castShadow = !transparente && material !== mat.agua;
    m.receiveShadow = !transparente;
    final.add(m);
    geos.forEach((g) => g.dispose());
  }
  for (const mk of marcadores) {
    const o = new THREE.Object3D();
    o.name = mk.name;
    o.position.copy(mk.getWorldPosition(new THREE.Vector3()));
    final.add(o);
  }
  return final;
}
