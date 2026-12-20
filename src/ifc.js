// Lector de IFC (BIM) con web-ifc. Las IfcSpace se guardan ocultas y marcadas como espacios para la leyenda.
import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL;
let api = null;

async function obtenerApi() {
  if (api) return api;
  const { IfcAPI } = await import('web-ifc');
  const a = new IfcAPI();
  a.SetWasmPath(`${BASE}libs/web-ifc/`, true);
  await a.Init(undefined, true);
  api = a;
  return a;
}

const IFCSPACE = 3856911033;

function textoDe(v) {
  if (!v) return '';
  const s = typeof v === 'object' ? v.value : v;
  return typeof s === 'string' ? s.trim() : '';
}

export async function cargarIfc(url, alProgresar) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar el IFC (${res.status})`);
  const datos = new Uint8Array(await res.arrayBuffer());
  alProgresar?.(0.5);
  const ifc = await obtenerApi();
  const id = ifc.OpenModel(datos, { COORDINATE_TO_ORIGIN: true });
  const raiz = new THREE.Group();
  raiz.name = 'IFC';
  const materiales = new Map();
  const material = (c) => {
    const clave = `${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)},${c.w.toFixed(2)}`;
    if (!materiales.has(clave)) {
      materiales.set(clave, new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(c.x, c.y, c.z, THREE.SRGBColorSpace), roughness: 0.85, metalness: 0,
        transparent: c.w < 0.99, opacity: c.w, side: THREE.DoubleSide,
      }));
    }
    return materiales.get(clave);
  };

  const mallaDe = (pg) => {
    const geo = ifc.GetGeometry(id, pg.geometryExpressID);
    const v = ifc.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize());
    const idx = ifc.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
    const g = new THREE.BufferGeometry();
    const buf = new THREE.InterleavedBuffer(new Float32Array(v), 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(buf, 3, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    geo.delete();
    const m = new THREE.Mesh(g, material(pg.color));
    m.matrixAutoUpdate = false;
    m.matrix.fromArray(pg.flatTransformation);
    return m;
  };

  const agregar = (mesh, esEspacio) => {
    const grupo = new THREE.Group();
    const n = mesh.geometries.size();
    for (let i = 0; i < n; i++) {
      const pg = mesh.geometries.get(i);
      if (pg.geomType && pg.geomType !== 0) continue;
      grupo.add(mallaDe(pg));
    }
    if (!grupo.children.length) return;
    if (esEspacio) {
      let nombre = '';
      try {
        const linea = ifc.GetLine(id, mesh.expressID);
        nombre = textoDe(linea.LongName) || textoDe(linea.Name);
      } catch { /* sin nombre */ }
      grupo.name = !nombre ? 'Espacio' : /^[\d\s.-]+$/.test(nombre) ? `Espacio ${nombre}` : nombre;
      grupo.userData.espacio = true;
      grupo.visible = false;
      grupo.traverse((o) => { o.userData.espacio = true; });
    }
    raiz.add(grupo);
  };

  ifc.StreamAllMeshes(id, (mesh) => agregar(mesh, false));
  try { ifc.StreamAllMeshesWithTypes(id, [IFCSPACE], (mesh) => agregar(mesh, true)); } catch { /* algunos IFC no traen espacios */ }
  ifc.CloseModel(id);
  if (!raiz.children.length) throw new Error('El IFC no tiene geometría visible.');
  return raiz;
}
