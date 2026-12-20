// Leyenda de espacios: detecta nombres de habitaciones en el modelo y maneja etiquetas manuales.
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// Palabras que indican un espacio (español e inglés)
const TIPOS = [
  ['Sala', /\b(sala|living|estar|lounge|family ?room|salon)\b/i],
  ['Comedor', /\b(comedor|dining)\b/i],
  ['Cocina', /\b(cocina|kitchen|kitchenette)\b/i],
  ['Dormitorio', /\b(dormitorio|habitaci[oó]n|cuarto|pieza|rec[aá]mara|bed ?room|suite)\b/i],
  ['Baño', /\b(ba[nñ]o|wc|toilet|bath(room)?|aseo|lavabo)\b/i],
  ['Entrada', /\b(entrada|acceso|hall|vest[ií]bulo|recibidor|foyer|entry|lobby)\b/i],
  ['Terraza', /\b(terraza|balc[oó]n|patio|deck|porch|veranda|quincho)\b/i],
  ['Escalera', /\b(escalera|stair(s|case)?)\b/i],
  ['Estudio', /\b(estudio|oficina|escritorio|office|study|workspace)\b/i],
  ['Garaje', /\b(garaje|garage|cochera|estacionamiento|parking)\b/i],
  ['Lavandería', /\b(lavander[ií]a|logia|laundry|utility)\b/i],
  ['Pasillo', /\b(pasillo|corredor|corridor|hallway)\b/i],
  ['Vestidor', /\b(vestidor|walk-?in|dressing)\b/i],
  ['Bodega', /\b(bodega|closet|armario|storage|despensa|pantry)\b/i],
  ['Piscina', /\b(piscina|pool|alberca)\b/i],
  ['Jardín', /\b(jard[ií]n|garden|yard)\b/i],
];

function limpiarNombre(n) {
  return n
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s*(#|:)\s*\d+$/, '')
    .replace(/\s+\d{3,}$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

/** Busca espacios con nombre en el modelo. Devuelve [{texto, pos}] en coordenadas del mundo. */
export function detectarEspacios(raiz) {
  const encontrados = [];
  const visitar = (o) => {
    const nombre = o.name || '';
    const esEspacio = o.userData?.espacio === true; // IFC: IfcSpace
    const tipo = nombre && TIPOS.find(([, re]) => re.test(nombre.replace(/[_\-.]+/g, ' ')));
    if (esEspacio || tipo) {
      const caja = new THREE.Box3().setFromObject(o, true);
      let pos;
      if (caja.isEmpty()) {
        pos = o.getWorldPosition(new THREE.Vector3()); // marcador vacío
      } else {
        const t = caja.getSize(new THREE.Vector3());
        // Descarta piezas chicas (p. ej. un material "bathroom_tile")
        if (!esEspacio && (t.x < 1.2 || t.z < 1.2)) { o.children.forEach(visitar); return; }
        const c = caja.getCenter(new THREE.Vector3());
        pos = new THREE.Vector3(c.x, caja.min.y + Math.min(1.3, t.y * 0.5), c.z);
      }
      const texto = limpiarNombre(nombre) || (tipo ? tipo[0] : 'Espacio');
      encontrados.push({ texto, pos });
      return; // no seguir dentro de un espacio ya encontrado
    }
    o.children.forEach(visitar);
  };
  visitar(raiz);
  // Quitar repetidos cercanos
  const unicos = [];
  for (const e of encontrados) {
    if (!unicos.some((u) => u.texto === e.texto && u.pos.distanceTo(e.pos) < 1)) unicos.push(e);
  }
  return unicos.slice(0, 60);
}

export class Leyenda {
  constructor(visor, contenedorEtiquetas) {
    this.visor = visor;
    this.items = [];
    this.raiz = null; // las etiquetas cuelgan del modelo, así siguen al modelo si se gira el eje
    this.render2d = new CSS2DRenderer({ element: contenedorEtiquetas });
    this.alCambiar = () => {};
    this.alElegir = () => {};
    this._ultimaOclusion = 0;
    visor.alRedimensionar = (w, h) => this.render2d.setSize(w, h);
    this.render2d.setSize(visor.canvas.clientWidth, visor.canvas.clientHeight);
    visor.alCuadro.push((cam) => this._cuadro(cam));
  }

  /** Cambia de modelo: borra todo y engancha las etiquetas nuevas a este objeto. */
  ponerRaiz(raiz) {
    this.limpiar();
    this.raiz = raiz;
  }

  limpiar() {
    for (const it of this.items) it.obj.removeFromParent();
    this.items = [];
    this.alCambiar(this.items);
  }

  /** Agrega un espacio. pos en coordenadas del mundo, o local en coordenadas del modelo. */
  agregar({ texto, pos = null, local = null, origen = 'auto', idServidor = null }) {
    if (!this.raiz) return null;
    this.raiz.updateMatrixWorld(true);
    const l = local ? local.clone() : this.raiz.worldToLocal(pos.clone());
    const el = document.createElement('button');
    el.className = `etiqueta3d ${origen}`;
    el.type = 'button';
    const num = document.createElement('span');
    num.className = 'num';
    const txt = document.createElement('span');
    txt.className = 'txt';
    txt.textContent = texto;
    el.append(num, txt);
    const obj = new CSS2DObject(el);
    obj.position.copy(l);
    this.raiz.add(obj);
    const item = { texto, local: l, origen, idServidor, obj, el, piso: null };
    el.addEventListener('click', (e) => { e.stopPropagation(); this.alElegir(item); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.items.push(item);
    this._numerar();
    this.alCambiar(this.items);
    return item;
  }

  quitar(item) {
    item.obj.removeFromParent();
    this.items = this.items.filter((i) => i !== item);
    this._numerar();
    this.alCambiar(this.items);
  }

  posMundo(item) {
    return item.obj.getWorldPosition(new THREE.Vector3());
  }

  /** Tras girar el eje del modelo hay que volver a buscar el piso de cada espacio. */
  reubicar() {
    for (const it of this.items) it.piso = null;
  }

  _numerar() {
    this.items.forEach((it, i) => { it.el.querySelector('.num').textContent = String(i + 1).padStart(2, '0'); });
  }

  /** Punto del piso de un espacio, para ir hasta ahí en la vista interior. */
  pisoDe(item) {
    if (!item.piso) item.piso = this.visor.pisoBajoPunto(this.posMundo(item));
    return item.piso;
  }

  _cuadro(cam) {
    const modo = this.visor.modo;
    const ahora = performance.now();
    if (ahora - this._ultimaOclusion > 200) {
      this._ultimaOclusion = ahora;
      const ojo = cam.getWorldPosition(new THREE.Vector3());
      const rayo = this.visor.rayo;
      for (const it of this.items) {
        const p = this.posMundo(it);
        let visible = true;
        if (modo === 'interior' || modo === 'orbitar') {
          // Ocultar etiquetas tapadas por muros (y en el interior, las muy lejanas)
          const d = ojo.distanceTo(p);
          if (modo === 'interior' && (d > 30 || d < 0.6)) visible = false;
          else {
            rayo.set(ojo, p.clone().sub(ojo).normalize());
            rayo.far = d - 0.3;
            visible = rayo.intersectObjects(this.visor.mallas, false).length === 0;
          }
        } else if (modo === 'arriba') {
          // Con corte: solo los espacios del nivel cortado (el piso de la etiqueta está 1,3 m más abajo)
          if (this.visor.renderer.clippingPlanes.length) {
            const corte = this.visor.planoCorte.constant;
            const piso = p.y - 1.3;
            visible = piso <= corte && piso >= corte - 2.6;
          }
        }
        it.el.classList.toggle('oculta', !visible);
      }
    }
    this.render2d.render(this.visor.escena, cam);
  }
}
