// Casa de ejemplo generada por código (no necesita archivos).
// Unidades: metros. Eje Y hacia arriba.
import * as THREE from 'three';

const ALTO = 2.7;
const ESPESOR = 0.2;

const mat = {
  muro: new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.9 }),
  muroExt: new THREE.MeshStandardMaterial({ color: 0xd9cbb5, roughness: 0.95 }),
  piso: new THREE.MeshStandardMaterial({ color: 0xb98a5e, roughness: 0.7 }),
  losa: new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 1 }),
  techo: new THREE.MeshStandardMaterial({ color: 0x8b3a2b, roughness: 0.8, side: THREE.DoubleSide }),
  vidrio: new THREE.MeshPhysicalMaterial({ color: 0x9fc6d8, transparent: true, opacity: 0.35, roughness: 0.05 }),
  marco: new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.6 }),
  madera: new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.6 }),
  tela: new THREE.MeshStandardMaterial({ color: 0x4f6d8a, roughness: 1 }),
  tela2: new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 1 }),
  verde: new THREE.MeshStandardMaterial({ color: 0x5f8f4e, roughness: 1 }),
  pasto: new THREE.MeshStandardMaterial({ color: 0x7fa36a, roughness: 1 }),
  camino: new THREE.MeshStandardMaterial({ color: 0xbfb6a6, roughness: 1 }),
  agua: new THREE.MeshStandardMaterial({ color: 0x4aa3c7, roughness: 0.1, metalness: 0.1 }),
};

function caja(w, h, d, material, x, y, z, padre) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  padre.add(m);
  return m;
}

// Muro recto de (x0,z0) a (x1,z1) con aberturas [{desde, hasta, abajo, arriba, vidrio}]
function muro(padre, x0, z0, x1, z1, aberturas = [], material = mat.muro) {
  const dx = x1 - x0, dz = z1 - z0;
  const largo = Math.hypot(dx, dz);
  const g = new THREE.Group();
  g.position.set(x0, 0, z0);
  g.rotation.y = -Math.atan2(dz, dx);
  padre.add(g);

  const ab = [...aberturas].sort((a, b) => a.desde - b.desde);
  let cursor = 0;
  const tramo = (a, b, y0, y1) => {
    if (b - a < 0.001 || y1 - y0 < 0.001) return;
    caja(b - a, y1 - y0, ESPESOR, material, (a + b) / 2, (y0 + y1) / 2, 0, g);
  };
  for (const o of ab) {
    tramo(cursor, o.desde, 0, ALTO);
    tramo(o.desde, o.hasta, 0, o.abajo);
    tramo(o.desde, o.hasta, o.arriba, ALTO);
    if (o.vidrio) {
      const v = caja(o.hasta - o.desde, o.arriba - o.abajo, 0.03, mat.vidrio, (o.desde + o.hasta) / 2, (o.abajo + o.arriba) / 2, 0, g);
      v.castShadow = false;
      caja(o.hasta - o.desde, 0.05, ESPESOR + 0.04, mat.marco, (o.desde + o.hasta) / 2, o.abajo, 0, g);
    }
    cursor = o.hasta;
  }
  tramo(cursor, largo, 0, ALTO);
  return g;
}

const ventana = (desde, ancho) => ({ desde, hasta: desde + ancho, abajo: 0.9, arriba: 2.1, vidrio: true });
const ventanal = (desde, ancho) => ({ desde, hasta: desde + ancho, abajo: 0.05, arriba: 2.3, vidrio: true });
const puerta = (desde, ancho = 0.9) => ({ desde, hasta: desde + ancho, abajo: 0, arriba: 2.1 });

export function crearCasaEjemplo() {
  const casa = new THREE.Group();
  casa.name = 'Casa de ejemplo';

  // Terreno
  const terreno = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mat.pasto);
  terreno.rotation.x = -Math.PI / 2;
  terreno.position.y = -0.02;
  terreno.receiveShadow = true;
  casa.add(terreno);
  caja(1.2, 0.02, 9, mat.camino, -0.5, 0, 10.5, casa);

  // Losa y piso. Casa de 12 x 9 m, de x=-6..6, z=-4.5..4.5
  caja(12.4, 0.1, 9.4, mat.losa, 0, -0.05, 0, casa);
  caja(11.8, 0.02, 8.8, mat.piso, 0, 0.01, 0, casa);

  // Muros exteriores
  muro(casa, -6, 4.5, 6, 4.5, [ventanal(1.0, 3.2), puerta(5.0, 1.0), ventana(9.8, 1.2)], mat.muroExt); // frente (sur)
  muro(casa, 6, 4.5, 6, -4.5, [ventana(1.5, 1.4), ventana(5.5, 1.4)], mat.muroExt); // este
  muro(casa, 6, -4.5, -6, -4.5, [ventana(1.2, 1.2), ventana(5.0, 1.0), ventanal(8.0, 2.5)], mat.muroExt); // fondo
  muro(casa, -6, -4.5, -6, 4.5, [ventana(1.5, 1.4), ventana(5.8, 1.4)], mat.muroExt); // oeste

  // Muros interiores: zona social (oeste) / dormitorios (este)
  muro(casa, 1, 4.5, 1, -4.5, [puerta(2.2), puerta(6.0)]);
  muro(casa, 1, 0, 6, 0, [puerta(0.4)]);            // separa dormitorio 1 y 2
  muro(casa, 3.8, -4.5, 3.8, -2.2, []);             // baño
  muro(casa, 1, -2.2, 3.8, -2.2, [puerta(0.9, 0.8)]);

  // Muebles: living
  caja(2.2, 0.45, 0.9, mat.tela, -3.6, 0.23, 3.3, casa);        // sofá
  caja(2.2, 0.4, 0.2, mat.tela, -3.6, 0.65, 3.7, casa);
  caja(1.1, 0.4, 0.6, mat.madera, -3.6, 0.2, 2.0, casa);        // mesa de centro
  caja(1.8, 0.6, 0.4, mat.madera, -3.6, 0.3, -0.2, casa);       // mueble TV
  caja(1.4, 0.8, 0.05, mat.marco, -3.6, 1.2, -0.25, casa);      // TV
  // Comedor
  caja(1.8, 0.05, 0.9, mat.madera, -1.2, 0.75, 0.6, casa);
  for (const [x, z] of [[-1.7, 0], [-0.7, 0], [-1.7, 1.2], [-0.7, 1.2]]) {
    caja(0.45, 0.45, 0.45, mat.tela2, x, 0.23, z, casa);
  }
  caja(0.1, 0.72, 0.1, mat.madera, -1.2, 0.36, 0.6, casa);
  // Cocina (fondo oeste)
  caja(3.6, 0.9, 0.6, mat.tela2, -3.9, 0.45, -4.1, casa);
  caja(3.6, 0.04, 0.62, mat.marco, -3.9, 0.92, -4.1, casa);
  caja(1.6, 0.9, 0.9, mat.tela2, -2.2, 0.45, -2.6, casa);      // isla
  // Dormitorio 1 (sureste)
  caja(1.6, 0.5, 2.0, mat.tela2, 4.4, 0.25, 2.8, casa);
  caja(1.6, 0.9, 0.08, mat.madera, 4.4, 0.45, 3.85, casa);
  caja(1.2, 2.0, 0.6, mat.madera, 2.0, 1.0, 0.45, casa);       // closet
  // Dormitorio 2 (noreste)
  caja(1.0, 0.5, 2.0, mat.tela, 5.2, 0.25, -1.5, casa);
  caja(1.2, 0.75, 0.6, mat.madera, 4.6, 0.38, -4.0, casa);
  // Baño
  caja(0.7, 0.4, 1.6, mat.tela2, 1.5, 0.2, -3.6, casa);
  caja(0.5, 0.85, 0.4, mat.tela2, 3.3, 0.43, -2.6, casa);

  // Techo a dos aguas
  const techo = new THREE.Group();
  techo.name = 'Techo';
  const ancho = 13, fondo = 10, alturaCumbre = 1.6;
  const mitad = fondo / 2;
  const largoFaldon = Math.hypot(mitad, alturaCumbre);
  const ang = Math.atan2(alturaCumbre, mitad);
  for (const s of [1, -1]) {
    const f = caja(ancho, 0.12, largoFaldon, mat.techo, 0, ALTO + alturaCumbre / 2, (s * mitad) / 2, techo);
    f.rotation.x = s * ang;
  }
  const tri = new THREE.Shape();
  tri.moveTo(-4.5, 0); tri.lineTo(4.5, 0); tri.lineTo(0, alturaCumbre - 0.05); tri.lineTo(-4.5, 0);
  for (const x of [-6, 6]) {
    const t = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat.muroExt);
    t.material = mat.muroExt.clone();
    t.material.side = THREE.DoubleSide;
    t.rotation.y = Math.PI / 2;
    t.position.set(x, ALTO, 0);
    t.castShadow = true;
    techo.add(t);
  }
  caja(12, 0.05, 9, mat.muro, 0, ALTO - 0.02, 0, techo).castShadow = false; // cielo raso
  casa.add(techo);

  // Exterior: terraza, piscina y árboles
  caja(4.5, 0.08, 3, mat.madera, -3.5, 0.04, 6.1, casa);
  caja(3, 0.3, 6, mat.losa, -9.5, -0.1, 0, casa);
  caja(2.6, 0.05, 5.6, mat.agua, -9.5, 0.06, 0, casa);
  for (const [x, z, h] of [[8.5, 6, 3.5], [9.5, -5, 4.5], [-8, -8, 4], [6, 10, 3]]) {
    caja(0.25, h * 0.5, 0.25, mat.madera, x, h * 0.25, z, casa);
    const copa = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.35, 1), mat.verde);
    copa.position.set(x, h * 0.7, z);
    copa.castShadow = true;
    casa.add(copa);
  }
  return casa;
}
