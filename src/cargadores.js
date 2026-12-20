// Carga de modelos 3D en distintos formatos, desde archivos locales o desde una URL.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Rhino3dmLoader } from 'three/addons/loaders/3DMLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { TDSLoader } from 'three/addons/loaders/TDSLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL;

// Formatos principales (el resto de archivos se toman como complementos: .bin, .mtl, texturas)
export const FORMATOS = {
  ifc: 'IFC (BIM)', glb: 'glTF binario', gltf: 'glTF', obj: 'OBJ', stl: 'STL', fbx: 'FBX',
  '3dm': 'Rhino', dae: 'Collada (SketchUp)', '3ds': '3ds Max', ply: 'PLY',
};
// Formatos que suelen venir con Z hacia arriba (programas CAD)
const Z_ARRIBA = new Set(['3dm', 'stl', 'ply', '3ds']);

export const extension = (nombre) => nombre.split('.').pop().toLowerCase();

export function elegirPrincipal(archivos) {
  const orden = Object.keys(FORMATOS);
  const candidatos = archivos.filter((f) => orden.includes(extension(f.name)));
  candidatos.sort((a, b) => orden.indexOf(extension(a.name)) - orden.indexOf(extension(b.name)));
  return candidatos[0] || null;
}

let rhinoLoader = null;
function obtenerRhino(manager) {
  if (!rhinoLoader) {
    rhinoLoader = new Rhino3dmLoader(manager);
    rhinoLoader.setLibraryPath(`${BASE}libs/rhino3dm/`);
  }
  return rhinoLoader;
}

const materialBase = () => new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });

/**
 * Carga un modelo.
 * @param {string} urlPrincipal  URL del archivo principal (blob: o https:)
 * @param {string} nombre        nombre del archivo principal (para saber el formato)
 * @param {object} opciones      { manager, urlMtl, alProgresar }
 * @returns {Promise<{objeto: THREE.Object3D, zArriba: boolean}>}
 */
export async function cargarModelo(urlPrincipal, nombre, { manager = THREE.DefaultLoadingManager, urlMtl = null, alProgresar } = {}) {
  const ext = extension(nombre);
  const progreso = (e) => alProgresar && e.total && alProgresar(e.loaded / e.total);
  let objeto;

  switch (ext) {
    case 'glb':
    case 'gltf': {
      const draco = new DRACOLoader(manager);
      const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.loadAsync(urlPrincipal, progreso);
      objeto = gltf.scene;
      break;
    }
    case 'obj': {
      const loader = new OBJLoader(manager);
      if (urlMtl) {
        try {
          const mtl = await new MTLLoader(manager).loadAsync(urlMtl);
          mtl.preload();
          loader.setMaterials(mtl);
        } catch (e) { console.warn('No se pudo leer el .mtl', e); }
      }
      objeto = await loader.loadAsync(urlPrincipal, progreso);
      if (!urlMtl) objeto.traverse((o) => { if (o.isMesh) o.material = materialBase(); });
      break;
    }
    case 'stl': {
      const geo = await new STLLoader(manager).loadAsync(urlPrincipal, progreso);
      geo.computeVertexNormals();
      const material = geo.hasColors
        ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
        : materialBase();
      objeto = new THREE.Mesh(geo, material);
      break;
    }
    case 'ply': {
      const geo = await new PLYLoader(manager).loadAsync(urlPrincipal, progreso);
      geo.computeVertexNormals();
      const material = geo.hasAttribute('color')
        ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
        : materialBase();
      objeto = new THREE.Mesh(geo, material);
      break;
    }
    case 'fbx':
      objeto = await new FBXLoader(manager).loadAsync(urlPrincipal, progreso);
      break;
    case 'dae': {
      const dae = await new ColladaLoader(manager).loadAsync(urlPrincipal, progreso);
      objeto = dae.scene;
      break;
    }
    case 'ifc': {
      const { cargarIfc } = await import('./ifc.js');
      objeto = await cargarIfc(urlPrincipal, alProgresar);
      break;
    }
    case '3ds':
      objeto = await new TDSLoader(manager).loadAsync(urlPrincipal, progreso);
      break;
    case '3dm':
      objeto = await obtenerRhino(manager).loadAsync(urlPrincipal, progreso);
      // Rhino trae curvas y puntos; para el visor nos quedamos con superficies
      objeto.traverse((o) => {
        if (o.isLine || o.isPoints || o.isSprite) o.visible = false;
        if (o.isMesh && o.material) o.material.side = THREE.DoubleSide;
      });
      break;
    default:
      throw new Error(`Formato .${ext} no soportado todavía.`);
  }

  objeto.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { objeto, zArriba: Z_ARRIBA.has(ext) };
}

/**
 * Prepara un LoadingManager que resuelve los archivos complementarios
 * (texturas, .bin, .mtl) a partir de los archivos elegidos por el usuario.
 */
export function managerParaArchivos(archivos) {
  const urls = new Map();
  for (const f of archivos) urls.set(f.name.toLowerCase(), URL.createObjectURL(f));
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith('blob:') && [...urls.values()].includes(url)) return url;
    const limpio = decodeURIComponent(url.split(/[?#]/)[0]);
    const nombre = limpio.split(/[\\/]/).pop().toLowerCase();
    return urls.get(nombre) || url;
  });
  const liberar = () => urls.forEach((u) => URL.revokeObjectURL(u));
  return { manager, urls, liberar };
}
