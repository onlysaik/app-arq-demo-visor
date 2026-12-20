import * as THREE from 'three';
import './style.css';
import { Visor } from './visor.js';
import { crearCasaEjemplo } from './casa.js';
import { cargarModelo, elegirPrincipal, managerParaArchivos, extension, FORMATOS } from './cargadores.js';
import { subirArchivos, linkDeModelo, linkDeEjemplo, dibujarQR, leerSubidas, guardarSubida } from './compartir.js';
import { Joystick } from './joystick.js';

const $ = (s) => document.querySelector(s);
const tactil = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const visor = new Visor($('#lienzo'));

// Estado del modelo actual
const estado = {
  nombre: 'Casa de ejemplo',
  link: linkDeEjemplo(),   // link para compartir (null mientras se sube)
  subiendo: null,          // promesa de subida en curso
};

// ---------- Avisos y carga ----------

let temporizadorAviso;
function aviso(texto, tipo = 'error', ms = 6000) {
  const el = $('#aviso');
  el.textContent = texto;
  el.className = `aviso ${tipo === 'ok' ? 'ok' : ''}`;
  el.hidden = false;
  clearTimeout(temporizadorAviso);
  if (ms) temporizadorAviso = setTimeout(() => (el.hidden = true), ms);
}
function cargando(texto) {
  $('#cargando').hidden = !texto;
  if (texto) $('#cargando-texto').textContent = texto;
}
function ponerNombre(n) {
  estado.nombre = n;
  $('#nombre-modelo').textContent = n;
  document.title = `${n} · App-Arquitectura`;
}

// ---------- Modos ----------

const AYUDAS = {
  orbitar: tactil ? 'Un dedo: girar · Dos dedos: acercar y mover' : 'Arrastra: girar · Rueda: acercar · Clic derecho: mover',
  arriba: tactil ? 'Toca el plano para recorrer desde ahí · Un dedo: mover · Dos dedos: acercar' : 'Haz clic en el plano para recorrer desde ahí · Arrastra: mover · Rueda: acercar',
  recorrer: tactil ? 'Izquierdo: moverse · Derecho: girar · Para entrar a otro lugar, tócalo en «Desde arriba»' : 'W A S D o flechas: moverse · Arrastra: mirar · Shift: correr · Para entrar a otro lugar, haz clic en «Desde arriba»',
};

function alCambiarModo(modo) {
  document.querySelectorAll('.modos button').forEach((b) => b.classList.toggle('activo', b.dataset.modo === modo));
  const ayuda = $('#ayuda');
  ayuda.textContent = AYUDAS[modo];
  ayuda.classList.remove('oculta');
  clearTimeout(alCambiarModo.t);
  alCambiarModo.t = setTimeout(() => ayuda.classList.add('oculta'), 7000);
  $('#control-corte').hidden = modo !== 'arriba';
  const joy = modo === 'recorrer' && tactil;
  $('#joy-mover').hidden = !joy;
  $('#joy-mirar').hidden = !joy;
  document.body.classList.toggle('con-joy', joy);
  $('#btn-girar').hidden = joy;
  $('#btn-encuadrar').hidden = joy;
  $('#lienzo').focus();
}
visor.alCambiarModo = alCambiarModo;
document.querySelectorAll('.modos button').forEach((b) => b.addEventListener('click', () => visor.ponerModo(b.dataset.modo)));
alCambiarModo('orbitar');

$('#corte').addEventListener('input', (e) => visor.ponerCorte(parseFloat(e.target.value)));
$('#btn-girar').addEventListener('click', () => visor.girarEje());
$('#btn-encuadrar').addEventListener('click', () => visor.encuadrar());

new Joystick($('#joy-mover'), (x, y) => visor.recorrido.mover.set(x, y));
new Joystick($('#joy-mirar'), (x, y) => visor.recorrido.mirar.set(x, y));

// ---------- Cargar modelos ----------

function ponerCorteInicial(v) {
  $('#corte').value = v;
  visor.ponerCorte(v);
}

function mostrarCasaEjemplo() {
  visor.puntoInicio = new THREE.Vector3(-0.5, 0, 9);
  visor.ponerModelo(crearCasaEjemplo(), { nombre: 'Casa de ejemplo' });
  ponerNombre('Casa de ejemplo');
  estado.link = linkDeEjemplo();
  ponerCorteInicial(0.42);
}

async function abrirArchivos(lista) {
  const archivos = [...lista];
  const principal = elegirPrincipal(archivos);
  if (!principal) {
    aviso(`No reconozco ese formato. Usa: ${Object.keys(FORMATOS).map((e) => '.' + e).join(', ')}. Desde SketchUp o AutoCAD exporta a .dae, .obj, .fbx o .glb.`, 'error', 10000);
    return;
  }
  const { manager, urls, liberar } = managerParaArchivos(archivos);
  const mtl = archivos.find((f) => extension(f.name) === 'mtl');
  cargando(`Abriendo ${principal.name}…`);
  try {
    const { objeto, zArriba } = await cargarModelo(urls.get(principal.name.toLowerCase()), principal.name, {
      manager,
      urlMtl: mtl ? urls.get(mtl.name.toLowerCase()) : null,
      alProgresar: (p) => cargando(`Abriendo ${principal.name}… ${Math.round(p * 100)}%`),
    });
    visor.puntoInicio = null;
    visor.ponerModelo(objeto, { zArriba, nombre: principal.name });
    ponerCorteInicial(1);
    ponerNombre(principal.name);
  } catch (e) {
    console.error(e);
    aviso(`No se pudo abrir ${principal.name}: ${e.message || e}`, 'error', 10000);
    return;
  } finally {
    cargando(null);
    setTimeout(liberar, 30000);
  }

  // Subir a la nube en segundo plano para poder compartir
  estado.link = null;
  const nombre = principal.name;
  estado.subiendo = subirArchivos(archivos, principal, (p) => {
    $('#btn-compartir').textContent = `Subiendo ${Math.round(p * 100)}%`;
  })
    .then((url) => {
      const extra = mtl ? { mtl: mtl.name } : {};
      const link = linkDeModelo(url, extra);
      if (estado.nombre === nombre) estado.link = link;
      guardarSubida({ nombre, link, fecha: new Date().toISOString() });
      aviso('Modelo guardado en la nube. Ya puedes compartirlo.', 'ok', 4000);
      return link;
    })
    .catch((e) => {
      console.error(e);
      aviso('El modelo se ve aquí, pero no se pudo subir a la nube para compartirlo. ' + (e.message || ''), 'error', 10000);
      return null;
    })
    .finally(() => {
      $('#btn-compartir').textContent = 'Compartir';
      estado.subiendo = null;
    });
}

async function abrirDesdeLink(params) {
  const url = params.get('u');
  const nombre = decodeURIComponent(new URL(url).pathname.split('/').pop());
  const mtl = params.get('mtl');
  cargando(`Descargando ${nombre}…`);
  try {
    const { objeto, zArriba } = await cargarModelo(url, nombre, {
      urlMtl: mtl ? new URL(mtl, url).toString() : null,
      alProgresar: (p) => cargando(`Descargando ${nombre}… ${Math.round(p * 100)}%`),
    });
    visor.puntoInicio = null;
    visor.ponerModelo(objeto, { zArriba, nombre });
    ponerCorteInicial(1);
    ponerNombre(nombre);
    estado.link = window.location.href;
  } catch (e) {
    console.error(e);
    aviso(`No se pudo abrir el modelo compartido (${e.message || e}). Te mostramos la casa de ejemplo.`, 'error', 10000);
    mostrarCasaEjemplo();
  } finally {
    cargando(null);
  }
}

$('#btn-subir').addEventListener('click', () => $('#input-archivo').click());
$('#input-archivo').addEventListener('change', (e) => {
  if (e.target.files.length) abrirArchivos(e.target.files);
  e.target.value = '';
});

// Arrastrar y soltar archivos (PC)
let contadorArrastre = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); contadorArrastre++; $('#soltar').hidden = false; });
window.addEventListener('dragleave', () => { if (--contadorArrastre <= 0) { contadorArrastre = 0; $('#soltar').hidden = true; } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  contadorArrastre = 0;
  $('#soltar').hidden = true;
  if (e.dataTransfer.files.length) abrirArchivos(e.dataTransfer.files);
});

// ---------- Compartir ----------

const dlg = $('#dlg-compartir');
$('#btn-compartir').addEventListener('click', async () => {
  if (!estado.link && estado.subiendo) {
    aviso('Estamos subiendo el modelo; el link estará listo en un momento.', 'ok', 3000);
    await estado.subiendo;
  }
  if (!estado.link) {
    aviso('Este modelo no está en la nube. Vuelve a subirlo para compartirlo.');
    return;
  }
  $('#link').value = estado.link;
  await dibujarQR($('#qr'), estado.link);
  $('#btn-share-nativo').hidden = !navigator.share;
  dlg.showModal();
});
$('#btn-copiar').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#link').value);
    $('#btn-copiar').textContent = 'Copiado';
  } catch {
    $('#link').select();
    document.execCommand('copy');
    $('#btn-copiar').textContent = 'Copiado';
  }
  setTimeout(() => ($('#btn-copiar').textContent = 'Copiar'), 1500);
});
$('#btn-share-nativo').addEventListener('click', () => {
  navigator.share({ title: estado.nombre, text: `Mira este modelo 3D: ${estado.nombre}`, url: $('#link').value }).catch(() => {});
});
$('#btn-descargar-qr').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = `QR - ${estado.nombre}.png`;
  a.href = $('#qr').toDataURL('image/png');
  a.click();
});

// ---------- Mis subidas ----------

$('#btn-subidas').addEventListener('click', () => {
  const ul = $('#lista-subidas');
  ul.replaceChildren();
  const subidas = leerSubidas();
  if (!subidas.length) {
    const li = document.createElement('li');
    li.textContent = 'Todavía no has subido modelos desde este navegador.';
    ul.append(li);
  }
  for (const s of subidas) {
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.textContent = s.nombre;
    const fecha = document.createElement('small');
    fecha.textContent = new Date(s.fecha).toLocaleString('es');
    info.append(fecha);
    const a = document.createElement('a');
    a.href = s.link;
    a.textContent = 'Abrir';
    li.append(info, a);
    ul.append(li);
  }
  $('#dlg-subidas').showModal();
});

// ---------- Inicio ----------

// Solo abrimos modelos guardados en nuestro almacenamiento de Vercel Blob
function linkValido(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com');
  } catch { return false; }
}

const params = new URLSearchParams(window.location.search);
if (params.get('b') && params.get('m') && /^[a-z0-9]+$/i.test(params.get('b'))) {
  const ruta = params.get('m').split('/').map(encodeURIComponent).join('/');
  params.set('u', `https://${params.get('b')}.public.blob.vercel-storage.com/modelos/${ruta}`);
}
if (linkValido(params.get('u'))) abrirDesdeLink(params);
else mostrarCasaEjemplo();
