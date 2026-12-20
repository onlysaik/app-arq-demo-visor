// Conexión con el servidor: configuración, cuentas (Clerk), subidas a Vercel Blob, links, QR y "mis proyectos".
import { upload } from '@vercel/blob/client';
import QRCode from 'qrcode';
const CLAVE_SUBIDAS = 'app-arq:mis-subidas';

export const nube = {
  activa: false,     // hay base de datos y API (en producción)
  reglas: { maxMBArchivo: 50, subidasDia: 5, diasBase: 7, diasMaximo: 90 },
  clerk: null,       // instancia de Clerk si hay cuentas
  alCambiarUsuario: () => {},
};

export async function iniciarNube() {
  try {
    const r = await fetch('/api/config', { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error('sin API');
    const c = await r.json();
    nube.activa = Boolean(c.nube);
    if (c.reglas) nube.reglas = { ...nube.reglas, ...c.reglas };
    if (c.clerkKey) iniciarCuentas(c.clerkKey);
  } catch {
    nube.activa = false;
  }
  return nube;
}

async function iniciarCuentas(clave) {
  try {
    // Clerk con sus pantallas de ingreso: se carga desde el dominio de Clerk (sale de la clave pública)
    const fapi = atob(clave.split('_')[2]).replace(/\$$/, '');
    const script = (src, datos = {}) => new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.crossOrigin = 'anonymous';
      Object.assign(s.dataset, datos);
      s.onload = ok;
      s.onerror = () => mal(new Error(`No cargó ${src}`));
      document.head.append(s);
    });
    await Promise.all([
      script(`https://${fapi}/npm/@clerk/ui@1/dist/ui.browser.js`),
      script(`https://${fapi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, { clerkPublishableKey: clave }),
    ]);
    const clerk = window.Clerk;
    const { esES } = await import('@clerk/localizations');
    await clerk.load({
      ui: { ClerkUI: window.__internal_ClerkUICtor },
      localization: esES,
      appearance: {
        variables: {
          borderRadius: '0', colorPrimary: '#16161a', colorBackground: '#fffefb', colorText: '#16161a',
          fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
        },
      },
    });
    nube.clerk = clerk;
    clerk.addListener(() => nube.alCambiarUsuario(usuarioActual()));
    nube.alCambiarUsuario(usuarioActual());
  } catch (e) {
    console.warn('No se pudieron cargar las cuentas', e);
  }
}

export function usuarioActual() {
  const u = nube.clerk?.user;
  if (!u) return null;
  const nombre = u.fullName || u.firstName || u.username || u.primaryEmailAddress?.emailAddress || 'Mi cuenta';
  return { id: u.id, nombre, iniciales: nombre.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') };
}
export const ingresar = () => nube.clerk?.openSignIn({});
export const salir = () => nube.clerk?.signOut();
export const cuentasDisponibles = () => Boolean(nube.clerk);

async function cabeceras(modeloId) {
  const h = { 'content-type': 'application/json' };
  const token = await nube.clerk?.session?.getToken().catch(() => null);
  if (token) h.authorization = `Bearer ${token}`;
  const t = modeloId && tokenEdicion(modeloId);
  if (t) h['x-edicion'] = t;
  return h;
}

export async function api(ruta, { method = 'GET', body, modeloId } = {}) {
  const r = await fetch(`/api/${ruta}`, {
    method,
    headers: await cabeceras(modeloId),
    body: body ? JSON.stringify(body) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(datos.error || `Error ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return datos;
}

// ---------- Subida ----------

export const nuevoId = () => {
  const a = crypto.getRandomValues(new Uint8Array(10));
  return [...a].map((b) => (b % 36).toString(36)).join('');
};

const nombreSeguro = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_');

/** Sube los archivos a una carpeta propia y registra el modelo. Devuelve { id, token, venceDias, url }. */
export async function subirModelo(archivos, principal, { mtl, zArriba, alProgresar }) {
  const id = nuevoId();
  const total = archivos.reduce((s, f) => s + f.size, 0) || 1;
  const grande = archivos.find((f) => f.size > nube.reglas.maxMBArchivo * 1024 * 1024);
  if (grande) throw new Error(`${grande.name} pesa más de ${nube.reglas.maxMBArchivo} MB, el máximo de la demo.`);
  const headers = await cabeceras();
  delete headers['content-type'];
  const cargado = new Map();
  const urls = [];
  let urlPrincipal = null, urlMtl = null;
  const orden = [...archivos.filter((f) => f !== principal), principal];
  for (const f of orden) {
    const res = await upload(`modelos/${id}/${nombreSeguro(f.name)}`, f, {
      access: 'public',
      handleUploadUrl: '/api/subir',
      clientPayload: JSON.stringify({ id, total }),
      headers,
      multipart: f.size > 20 * 1024 * 1024,
      onUploadProgress: ({ loaded }) => {
        cargado.set(f.name, loaded);
        alProgresar?.([...cargado.values()].reduce((s, v) => s + v, 0) / total);
      },
    });
    urls.push(res.url);
    if (f === principal) urlPrincipal = res.url;
    if (mtl && f === mtl) urlMtl = res.url;
  }
  const reg = await api('modelos', {
    method: 'POST',
    body: { id, nombre: principal.name, url: urlPrincipal, mtl: urlMtl, archivos: urls, zArriba },
  });
  guardarSubida({ id, nombre: principal.name, token: reg.token, fecha: new Date().toISOString() });
  return { ...reg, url: urlPrincipal };
}

// ---------- Links y QR ----------

export function linkCorto(id) {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('m', id);
  return u.toString();
}

export function linkDeEjemplo() {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  return u.toString();
}

export async function dibujarQR(canvas, texto) {
  await QRCode.toCanvas(canvas, texto, { width: 232, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16161a', light: '#ffffff' } });
}

// ---------- Mis subidas en este navegador ----------

export function leerSubidas() {
  try {
    return (JSON.parse(localStorage.getItem(CLAVE_SUBIDAS)) || []).filter((s) => s.id || s.link);
  } catch { return []; }
}

export function guardarSubida(item) {
  const lista = leerSubidas().filter((s) => (item.id ? s.id !== item.id : s.link !== item.link));
  lista.unshift(item);
  localStorage.setItem(CLAVE_SUBIDAS, JSON.stringify(lista.slice(0, 50)));
}

export function olvidarSubida(id) {
  localStorage.setItem(CLAVE_SUBIDAS, JSON.stringify(leerSubidas().filter((s) => s.id !== id)));
}

export const tokenEdicion = (id) => leerSubidas().find((s) => s.id === id)?.token || null;
