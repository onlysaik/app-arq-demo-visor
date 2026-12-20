// Subida a la nube (Vercel Blob), links, QR y lista local de "mis subidas".
import { upload } from '@vercel/blob/client';
import QRCode from 'qrcode';

const CLAVE_SUBIDAS = 'app-arq:mis-subidas';

const nuevoId = () => {
  const a = crypto.getRandomValues(new Uint8Array(8));
  return [...a].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
};

// Nombres seguros para la URL, conservando la extensión
const nombreSeguro = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_');

/**
 * Sube el archivo principal y sus complementos a una carpeta propia.
 * Devuelve la URL pública del archivo principal.
 */
export async function subirArchivos(archivos, principal, alProgresar) {
  const id = nuevoId();
  const total = archivos.reduce((s, f) => s + f.size, 0) || 1;
  const cargado = new Map();
  let urlPrincipal = null;
  // Primero los complementos, al final el principal
  const orden = [...archivos.filter((f) => f !== principal), principal];
  for (const f of orden) {
    const res = await upload(`modelos/${id}/${nombreSeguro(f.name)}`, f, {
      access: 'public',
      handleUploadUrl: '/api/subir',
      multipart: f.size > 20 * 1024 * 1024,
      onUploadProgress: ({ loaded }) => {
        cargado.set(f.name, loaded);
        alProgresar?.([...cargado.values()].reduce((s, v) => s + v, 0) / total);
      },
    });
    if (f === principal) urlPrincipal = res.url;
  }
  return urlPrincipal;
}

export function linkDeModelo(urlArchivo, extra = {}) {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  // Link corto: b = tienda de Vercel Blob, m = carpeta/archivo
  const url = new URL(urlArchivo);
  const tienda = url.hostname.split('.')[0];
  const ruta = url.pathname.replace(/^\/modelos\//, '');
  u.searchParams.set('b', tienda);
  u.searchParams.set('m', decodeURIComponent(ruta));
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, nombreSeguro(v));
  return u.toString();
}

export function linkDeEjemplo() {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  return u.toString();
}

export async function dibujarQR(canvas, texto) {
  await QRCode.toCanvas(canvas, texto, { width: 260, margin: 2, errorCorrectionLevel: 'M' });
}

export function leerSubidas() {
  try { return JSON.parse(localStorage.getItem(CLAVE_SUBIDAS)) || []; } catch { return []; }
}

export function guardarSubida(item) {
  const lista = leerSubidas().filter((s) => s.url !== item.url);
  lista.unshift(item);
  localStorage.setItem(CLAVE_SUBIDAS, JSON.stringify(lista.slice(0, 50)));
}
