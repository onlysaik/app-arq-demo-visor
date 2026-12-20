import './antibots.js';
import * as THREE from 'three';
import './style.css';
import { Visor } from './visor.js';
import { Leyenda, detectarEspacios } from './leyenda.js';
import { crearCasaEjemplo } from './casa.js';
import { cargarModelo, elegirPrincipal, managerParaArchivos, extension, FORMATOS } from './cargadores.js';
import {
  nube, iniciarNube, api, subirModelo, linkCorto, linkDeEjemplo, dibujarQR, leerSubidas, olvidarSubida,
  tokenEdicion, usuarioActual, ingresar, salir, cuentasDisponibles,
} from './nube.js';

const $ = (s) => document.querySelector(s);
const tactil = window.matchMedia('(pointer: coarse)').matches;
const movil = () => window.matchMedia('(max-width: 760px)').matches;

const visor = new Visor($('#lienzo'));
const leyenda = new Leyenda(visor, $('#etiquetas'));
window.__visor = visor; // para pruebas

const estado = {
  nombre: '',
  id: null,            // id en la nube
  link: null,          // link para compartir
  subiendo: null,      // promesa de la subida en curso
  editable: true,      // puede agregar etiquetas
  guardaEnNube: false, // las etiquetas se guardan en el servidor
  pendientes: [],      // etiquetas hechas mientras se sube
  datos: null,         // datos del servidor (visitas, likes, vencimiento)
  niveles: [],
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
function cargando(texto, p = null) {
  const el = $('#cargando');
  el.hidden = !texto;
  if (!texto) return;
  $('#cargando-texto').textContent = texto;
  el.classList.toggle('indeterminado', p === null);
  $('#progreso-barra').style.width = p === null ? '30%' : `${Math.round(p * 100)}%`;
}
function ponerNombre(n) {
  estado.nombre = n;
  $('#nombre-modelo').textContent = n;
  document.title = `${n} · App-Arquitectura`;
}

// ---------- Modos ----------

const AYUDAS = {
  orbitar: tactil ? 'Un dedo: girar · Dos dedos: acercar y mover' : 'Arrastra: girar · Rueda: acercar · Clic derecho: mover',
  arriba: tactil ? 'Toca el plano para entrar ahí · Un dedo: mover · Dos dedos: acercar' : 'Clic en el plano para entrar ahí · Arrastra: mover · Rueda: acercar',
  interior: tactil ? 'Arrastra para mirar · Toca el piso o un espacio para ir ahí · Pellizca: zoom' : 'Arrastra para mirar · Clic en el piso o en un espacio para ir ahí · Rueda: zoom',
};

function alCambiarModo(modo) {
  document.body.classList.remove('modo-orbitar', 'modo-arriba', 'modo-interior');
  document.body.classList.add(`modo-${modo}`);
  document.querySelectorAll('.modos button').forEach((b) => {
    b.classList.toggle('activo', b.dataset.modo === modo);
    b.setAttribute('aria-selected', b.dataset.modo === modo);
  });
  mostrarAyuda(AYUDAS[modo]);
  $('#control-corte').hidden = modo !== 'arriba';
  document.body.classList.toggle('con-corte', modo === 'arriba');
  $('#escala').hidden = modo !== 'arriba';
  $('#btn-girar').hidden = modo === 'interior';
}
function mostrarAyuda(texto, ms = 7000) {
  const ayuda = $('#ayuda');
  ayuda.textContent = texto;
  ayuda.classList.remove('oculta');
  clearTimeout(mostrarAyuda.t);
  if (ms) mostrarAyuda.t = setTimeout(() => ayuda.classList.add('oculta'), ms);
}
visor.alCambiarModo = alCambiarModo;
document.querySelectorAll('.modos button').forEach((b) => b.addEventListener('click', () => visor.ponerModo(b.dataset.modo)));
alCambiarModo('orbitar');

function ponerCorte(v) {
  $('#corte').value = v;
  visor.ponerCorte(v);
  actualizarCorte();
}
function actualizarCorte() {
  const v = parseFloat($('#corte').value);
  const cero = estado.niveles[0]?.y ?? 0;
  const h = v * visor.caja.max.y - cero;
  $('#corte-valor').textContent = v >= 0.999 ? 'sin corte' : `${h >= 0 ? '+' : ''}${h.toFixed(2).replace('.', ',')} m`;
}
$('#corte').addEventListener('input', (e) => { visor.ponerCorte(parseFloat(e.target.value)); actualizarCorte(); marcarNivel(null); });
$('#btn-girar').addEventListener('click', () => { visor.girarEje(); leyenda.reubicar(); pintarLista(); actualizarCorte(); });
$('#btn-encuadrar').addEventListener('click', () => visor.encuadrar());

// Escala gráfica y norte en la vista desde arriba
const PASOS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
visor.alCuadro.push((cam) => {
  if (visor.modo !== 'arriba') return;
  const h = visor.canvas.clientHeight || 1;
  const mPorPx = (cam.top - cam.bottom) / cam.zoom / h;
  const largo = PASOS.find((p) => p / mPorPx >= 70) || PASOS[PASOS.length - 1];
  $('#escala-barra').style.width = `${Math.round(largo / mPorPx)}px`;
  $('#escala-texto').textContent = largo < 1 ? `${largo * 100} cm` : `${largo} m`;
  $('.norte svg').style.transform = `rotate(${-visor.planta.getAzimuthalAngle()}rad)`;
});

// ---------- Leyenda de espacios ----------

function nivelDe(y) {
  let n = null;
  for (const nv of estado.niveles) if (y >= nv.y - 0.3) n = nv;
  return n;
}

// Ordena los espacios por nivel (los manuales quedan junto a los de su piso)
function ordenarPorNivel() {
  if (estado.niveles.length < 2) return;
  const idx = (it) => estado.niveles.indexOf(nivelDe(leyenda.posMundo(it).y));
  const orden = leyenda.items.map((it, i) => [idx(it), i, it]);
  orden.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  leyenda.items = orden.map((o) => o[2]);
  leyenda._numerar();
}

function pintarLista() {
  ordenarPorNivel();
  const ol = $('#lista-espacios');
  ol.replaceChildren();
  const items = leyenda.items;
  $('#panel-cuenta').textContent = String(items.length).padStart(2, '0');
  $('#espacios-vacio').hidden = items.length > 0;
  let grupoActual;
  items.forEach((it, i) => {
    if (estado.niveles.length > 1) {
      const nv = nivelDe(leyenda.posMundo(it).y);
      if (nv && nv !== grupoActual) {
        grupoActual = nv;
        const g = document.createElement('li');
        g.className = 'grupo';
        g.textContent = nv.nombre;
        ol.append(g);
      }
    }
    const li = document.createElement('li');
    li.className = 'item';
    const ir = document.createElement('button');
    ir.type = 'button';
    ir.className = 'ir';
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(i + 1).padStart(2, '0');
    const nombre = document.createElement('span');
    nombre.className = 'nombre';
    nombre.textContent = it.texto;
    ir.append(num, nombre);
    if (it.origen === 'manual') {
      const m = document.createElement('span');
      m.className = 'marca-manual';
      m.textContent = 'manual';
      ir.append(m);
    }
    ir.addEventListener('click', () => elegirEspacio(it));
    ir.addEventListener('mouseenter', () => it.el.classList.add('resaltada'));
    ir.addEventListener('mouseleave', () => it.el.classList.remove('resaltada'));
    li.append(ir);
    if (it.origen === 'manual' && estado.editable) {
      const q = document.createElement('button');
      q.type = 'button';
      q.className = 'quitar';
      q.title = 'Quitar etiqueta';
      q.setAttribute('aria-label', `Quitar ${it.texto}`);
      q.textContent = '×';
      q.addEventListener('click', () => quitarEtiqueta(it));
      li.append(q);
    }
    ol.append(li);
  });
}
leyenda.alCambiar = pintarLista;
leyenda.alElegir = (it) => elegirEspacio(it);

function elegirEspacio(it) {
  if (visor.alTocarPunto) return;
  const piso = leyenda.pisoDe(it);
  visor.irA(piso, { mejorVista: true });
  if (movil()) $('#panel').classList.remove('abierto');
  mostrarAyuda(it.texto, 2500);
}

// Niveles (pisos) del modelo
function pintarNiveles() {
  const cont = $('#niveles');
  cont.replaceChildren();
  cont.hidden = estado.niveles.length < 2;
  if (cont.hidden) return;
  const mk = (texto, nv) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.dataset.nivel = nv ? nv.nombre : 'todo';
    b.title = nv ? `Ver ${nv.nombre} desde arriba` : 'Ver todo';
    b.addEventListener('click', () => verNivel(nv));
    cont.append(b);
  };
  mk('Todo', null);
  estado.niveles.forEach((nv) => mk(nv.corto, nv));
}
function verNivel(nv) {
  if (visor.modo !== 'arriba') visor.ponerModo('arriba');
  const alto = visor.caja.max.y || 1;
  ponerCorte(nv ? Math.min(1, (nv.y + nv.corte) / alto) : 1);
  marcarNivel(nv);
}
function marcarNivel(nv) {
  document.querySelectorAll('#niveles button').forEach((b) => b.classList.toggle('activo', nv ? b.dataset.nivel === nv.nombre : false));
}

// Etiquetas manuales
let puntoEtiqueta = null;
function empezarEtiqueta() {
  $('#form-etiqueta').hidden = false;
  $('#btn-etiqueta').hidden = true;
  $('#etiqueta-paso').hidden = false;
  $('#etiqueta-texto').hidden = true;
  $('#etiqueta-guardar').hidden = true;
  $('#etiqueta-texto').value = '';
  puntoEtiqueta = null;
  if (movil()) $('#panel').classList.remove('abierto');
  mostrarAyuda(tactil ? 'Toca el lugar del modelo donde va la etiqueta' : 'Haz clic en el lugar del modelo donde va la etiqueta', 0);
  visor.alTocarPunto = (p) => {
    puntoEtiqueta = p.add(new THREE.Vector3(0, 0.15, 0));
    visor.anillo.visible = true;
    visor.anillo.position.copy(p);
    $('#etiqueta-paso').hidden = true;
    $('#etiqueta-texto').hidden = false;
    $('#etiqueta-guardar').hidden = false;
    if (movil()) $('#panel').classList.add('abierto');
    $('#etiqueta-texto').focus();
    mostrarAyuda('Escribe el nombre del espacio', 3000);
  };
}
function terminarEtiqueta() {
  visor.alTocarPunto = null;
  visor.anillo.visible = false;
  puntoEtiqueta = null;
  $('#form-etiqueta').hidden = true;
  $('#btn-etiqueta').hidden = !estado.editable;
  $('#ayuda').classList.add('oculta');
}
$('#btn-etiqueta').addEventListener('click', empezarEtiqueta);
$('#etiqueta-cancelar').addEventListener('click', terminarEtiqueta);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#form-etiqueta').hidden) terminarEtiqueta(); });
$('#form-etiqueta').addEventListener('submit', async (e) => {
  e.preventDefault();
  const texto = $('#etiqueta-texto').value.trim();
  if (!texto || !puntoEtiqueta) return;
  const it = leyenda.agregar({ texto, pos: puntoEtiqueta, origen: 'manual' });
  terminarEtiqueta();
  if (estado.guardaEnNube && estado.id) guardarEtiqueta(it);
  else if (estado.subiendo) estado.pendientes.push(it);
  else if (!estado.id) aviso('Etiqueta agregada. En la casa de ejemplo no se guarda; en tus modelos sí.', 'ok', 4000);
});

async function guardarEtiqueta(it) {
  try {
    const l = it.local;
    const r = await api('etiquetas', { method: 'POST', modeloId: estado.id, body: { modeloId: estado.id, texto: it.texto, x: l.x, y: l.y, z: l.z } });
    it.idServidor = r.etiqueta.id;
  } catch (e) {
    aviso(`No se pudo guardar la etiqueta: ${e.message}`);
  }
}
async function quitarEtiqueta(it) {
  leyenda.quitar(it);
  if (it.idServidor && estado.id) {
    try { await api(`etiquetas?id=${it.idServidor}&modeloId=${estado.id}`, { method: 'DELETE', modeloId: estado.id }); }
    catch (e) { aviso(`No se pudo quitar la etiqueta: ${e.message}`); }
  }
}

$('#panel-asa').addEventListener('click', () => {
  const p = $('#panel');
  if (movil()) {
    p.classList.toggle('abierto');
    $('#panel-asa').setAttribute('aria-expanded', p.classList.contains('abierto'));
  } else {
    p.classList.toggle('plegado');
    $('#panel-asa').setAttribute('aria-expanded', !p.classList.contains('plegado'));
  }
});

// ---------- Mostrar un modelo ----------

function mostrarModelo(objeto, { zArriba = false, nombre, corte = 1, etiquetas = [] } = {}) {
  terminarEtiqueta();
  visor.puntoInicio = null;
  visor.ponerModelo(objeto, { zArriba });
  const raiz = visor.modeloCrudo;
  raiz.updateMatrixWorld(true);
  const aMundo = (v) => raiz.localToWorld(v.clone());
  if (raiz.userData.puntoInicio) visor.puntoInicio = aMundo(raiz.userData.puntoInicio);
  estado.niveles = (raiz.userData.niveles || []).map((n) => ({ ...n, y: aMundo(new THREE.Vector3(0, n.y, 0)).y }));
  leyenda.ponerRaiz(raiz);
  for (const e of detectarEspacios(visor.modelo)) leyenda.agregar({ texto: e.texto, pos: e.pos, origen: 'auto' });
  for (const e of etiquetas) {
    leyenda.agregar({ texto: e.texto, local: new THREE.Vector3(e.x, e.y, e.z), origen: 'manual', idServidor: e.id });
  }
  pintarNiveles();
  pintarLista();
  ponerCorte(corte);
  ponerNombre(nombre);
}

function mostrarCasaEjemplo() {
  const casa = crearCasaEjemplo();
  Object.assign(estado, { id: null, link: linkDeEjemplo(), editable: true, guardaEnNube: false, datos: null, pendientes: [] });
  mostrarModelo(casa, { nombre: casa.name, corte: 1 });
  // En la vista desde arriba, partir mostrando la planta del primer piso
  const n1 = estado.niveles[0];
  if (n1) { ponerCorte(Math.min(1, (n1.y + n1.corte) / (visor.caja.max.y || 1))); marcarNivel(n1); }
  pintarFicha();
}

async function abrirArchivos(lista) {
  const archivos = [...lista];
  const principal = elegirPrincipal(archivos);
  if (!principal) {
    aviso(`No reconozco ese formato. Usa: ${Object.keys(FORMATOS).map((e) => '.' + e).join(', ')}. Desde SketchUp, Revit o AutoCAD exporta a .ifc, .dae, .obj, .fbx o .glb.`, 'error', 10000);
    return;
  }
  const { manager, urls, liberar } = managerParaArchivos(archivos);
  const mtl = archivos.find((f) => extension(f.name) === 'mtl') || null;
  cargando(`Abriendo ${principal.name}`);
  let zArriba;
  try {
    const r = await cargarModelo(urls.get(principal.name.toLowerCase()), principal.name, {
      manager,
      urlMtl: mtl ? urls.get(mtl.name.toLowerCase()) : null,
      alProgresar: (p) => cargando(`Abriendo ${principal.name}`, p),
    });
    zArriba = r.zArriba;
    Object.assign(estado, { id: null, link: null, editable: true, guardaEnNube: false, datos: null, pendientes: [] });
    mostrarModelo(r.objeto, { zArriba, nombre: principal.name });
    history.replaceState(null, '', linkDeEjemplo());
  } catch (e) {
    console.error(e);
    aviso(`No se pudo abrir ${principal.name}: ${e.message || e}`, 'error', 10000);
    return;
  } finally {
    cargando(null);
    setTimeout(liberar, 30000);
  }
  pintarFicha();

  if (!nube.activa) {
    aviso('El modelo se ve aquí, pero la nube no está disponible en esta versión, así que no se puede compartir.', 'error', 8000);
    return;
  }
  // Subir a la nube en segundo plano para poder compartir
  const nombre = principal.name;
  const btn = $('#btn-compartir');
  estado.subiendo = subirModelo(archivos, principal, {
    mtl, zArriba,
    alProgresar: (p) => { btn.textContent = `Subiendo ${Math.round(p * 100)}%`; },
  })
    .then(async (r) => {
      if (estado.nombre !== nombre) return null;
      Object.assign(estado, {
        id: r.id, link: linkCorto(r.id), guardaEnNube: true,
        datos: { venceDias: r.venceDias, visitas: 0, likes: 0, likeado: false, puedeEditar: true },
      });
      history.replaceState(null, '', estado.link);
      pintarFicha();
      const pend = estado.pendientes.splice(0);
      for (const it of pend) await guardarEtiqueta(it);
      aviso(r.venceDias == null ? 'Modelo guardado en tu cuenta. Ya puedes compartirlo.' : `Modelo guardado por ${r.venceDias} días. Ya puedes compartirlo.`, 'ok', 5000);
      return estado.link;
    })
    .catch((e) => {
      console.error(e);
      aviso(`El modelo se ve aquí, pero no se pudo subir para compartirlo: ${e.message || e}`, 'error', 10000);
      return null;
    })
    .finally(() => {
      btn.textContent = 'Compartir';
      estado.subiendo = null;
    });
}

async function abrirGuardado(id) {
  cargando('Buscando el modelo');
  let datos;
  try {
    datos = await api(`modelos?id=${encodeURIComponent(id)}`, { modeloId: id });
  } catch (e) {
    cargando(null);
    aviso(`${e.message || 'No se pudo abrir el modelo.'} Te mostramos la casa de ejemplo.`, 'error', 9000);
    mostrarCasaEjemplo();
    return;
  }
  const m = datos.modelo;
  try {
    const { objeto, zArriba } = await cargarModelo(m.url, m.nombre, {
      urlMtl: m.mtl || null,
      alProgresar: (p) => cargando(`Descargando ${m.nombre}`, p),
    });
    Object.assign(estado, { id: m.id, link: linkCorto(m.id), editable: m.puedeEditar, guardaEnNube: m.puedeEditar, datos: m, pendientes: [] });
    mostrarModelo(objeto, { zArriba: m.zArriba ?? zArriba, nombre: m.nombre, etiquetas: datos.etiquetas || [] });
  } catch (e) {
    console.error(e);
    aviso(`No se pudo abrir el modelo (${e.message || e}). Te mostramos la casa de ejemplo.`, 'error', 10000);
    mostrarCasaEjemplo();
  } finally {
    cargando(null);
    pintarFicha();
  }
}

async function abrirDesdeUrl(url, mtl) {
  const nombre = decodeURIComponent(new URL(url).pathname.split('/').pop());
  cargando(`Descargando ${nombre}`);
  try {
    const { objeto, zArriba } = await cargarModelo(url, nombre, {
      urlMtl: mtl ? new URL(mtl, url).toString() : null,
      alProgresar: (p) => cargando(`Descargando ${nombre}`, p),
    });
    Object.assign(estado, { id: null, link: window.location.href, editable: true, guardaEnNube: false, datos: null, pendientes: [] });
    mostrarModelo(objeto, { zArriba, nombre });
  } catch (e) {
    console.error(e);
    aviso(`No se pudo abrir el modelo compartido (${e.message || e}). Te mostramos la casa de ejemplo.`, 'error', 10000);
    mostrarCasaEjemplo();
  } finally {
    cargando(null);
    pintarFicha();
  }
}

// ---------- Ficha del modelo: vencimiento, visitas, me gusta, reportar ----------

function pintarFicha() {
  const d = estado.datos;
  $('#btn-etiqueta').hidden = !estado.editable || !$('#form-etiqueta').hidden;
  $('#ficha').hidden = !estado.id || !d;
  if (!estado.id || !d) return;
  $('#ficha-vence').textContent = d.venceDias == null ? 'Guardado · no vence' : d.venceDias <= 1 ? 'Vence mañana' : `Vence en ${d.venceDias} días`;
  $('#ficha-visitas').textContent = `${d.visitas || 0} ${d.visitas === 1 ? 'visita' : 'visitas'}`;
  $('#like-num').textContent = d.likes || 0;
  $('#btn-like').setAttribute('aria-pressed', Boolean(d.likeado));
  $('#btn-borrar').hidden = !d.puedeEditar;
  $('#btn-reportar').hidden = Boolean(d.puedeEditar);
}

$('#btn-like').addEventListener('click', async () => {
  if (!estado.id) return;
  try {
    const r = await api('like', { method: 'POST', body: { modeloId: estado.id } });
    Object.assign(estado.datos, r);
    pintarFicha();
  } catch (e) { aviso(e.message); }
});
$('#btn-reportar').addEventListener('click', () => $('#dlg-reportar').showModal());
$('#btn-enviar-reporte').addEventListener('click', async () => {
  try {
    await api('reportar', { method: 'POST', body: { modeloId: estado.id, motivo: $('#reporte-motivo').value } });
    $('#dlg-reportar').close();
    aviso('Gracias. Revisaremos el modelo.', 'ok', 4000);
  } catch (e) { aviso(e.message); }
});

let confirmarBorrado = 0;
$('#btn-borrar').addEventListener('click', async () => {
  const b = $('#btn-borrar');
  if (Date.now() - confirmarBorrado > 4000) {
    confirmarBorrado = Date.now();
    b.textContent = '¿Borrar? Toca otra vez';
    setTimeout(() => (b.textContent = 'Borrar'), 4000);
    return;
  }
  try {
    await borrarModelo(estado.id);
    history.replaceState(null, '', linkDeEjemplo());
    mostrarCasaEjemplo();
    aviso('Modelo borrado.', 'ok', 3000);
  } catch (e) { aviso(e.message); }
  b.textContent = 'Borrar';
});
async function borrarModelo(id) {
  await api(`modelos?id=${id}`, { method: 'DELETE', modeloId: id });
  olvidarSubida(id);
}

// ---------- Subir ----------

$('#btn-subir').addEventListener('click', () => $('#input-archivo').click());
$('#input-archivo').addEventListener('change', (e) => {
  if (e.target.files.length) abrirArchivos(e.target.files);
  e.target.value = '';
});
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
  const d = estado.datos;
  $('#compartir-vence').textContent = !estado.id ? 'Esta es la casa de ejemplo.'
    : d?.venceDias == null ? 'Guardado en tu cuenta: el link no vence.'
    : `El link dura ${d.venceDias} días y cada visita nueva le suma uno (máximo ${nube.reglas.diasMaximo}).`;
  dlg.showModal();
});
$('#btn-copiar').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#link').value); }
  catch { $('#link').select(); document.execCommand('copy'); }
  $('#btn-copiar').textContent = 'Copiado';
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

// ---------- Cuenta y mis proyectos ----------

function pintarCuenta(u = usuarioActual()) {
  const b = $('#btn-cuenta');
  const m = $('#menu-cuenta');
  const hay = cuentasDisponibles();
  b.hidden = !hay;
  m.hidden = !hay;
  if (!hay) return;
  if (u) {
    b.textContent = u.iniciales;
    b.className = 'btn avatar solo-pc';
    b.title = `${u.nombre} · Mis proyectos`;
    m.textContent = 'Salir de la cuenta';
  } else {
    b.textContent = 'Ingresar';
    b.className = 'btn texto solo-pc';
    b.title = 'Ingresa para que tus modelos no venzan';
    m.textContent = 'Ingresar';
  }
}
nube.alCambiarUsuario = pintarCuenta;
$('#btn-cuenta').addEventListener('click', () => (usuarioActual() ? abrirProyectos() : ingresar()));

function filaProyecto({ nombre, detalle, link, alBorrar }) {
  const li = document.createElement('li');
  const info = document.createElement('div');
  info.className = 'info';
  const b = document.createElement('b');
  b.textContent = nombre;
  const s = document.createElement('small');
  s.textContent = detalle;
  info.append(b, s);
  const a = document.createElement('a');
  a.className = 'btn linea chico';
  a.href = link;
  a.textContent = 'Abrir';
  li.append(info, a);
  if (alBorrar) {
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'btn texto chico peligro';
    x.textContent = 'Borrar';
    let t = 0;
    x.addEventListener('click', async () => {
      if (Date.now() - t > 4000) { t = Date.now(); x.textContent = '¿Seguro?'; return; }
      try { await alBorrar(); li.remove(); } catch (e) { aviso(e.message); }
    });
    li.append(x);
  }
  return li;
}
const vacio = (texto) => { const li = document.createElement('li'); li.className = 'vacio-lista'; li.textContent = texto; return li; };
const fecha = (f) => new Date(f).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

async function abrirProyectos() {
  const ul = $('#lista-navegador');
  ul.replaceChildren();
  const subidas = leerSubidas();
  if (!subidas.length) ul.append(vacio('Todavía no has subido modelos desde este navegador.'));
  for (const s of subidas) {
    ul.append(filaProyecto({
      nombre: s.nombre,
      detalle: fecha(s.fecha),
      link: s.id ? linkCorto(s.id) : s.link,
      alBorrar: s.id && s.token ? () => borrarModelo(s.id) : null,
    }));
  }
  const u = usuarioActual();
  const inv = $('#proyectos-invitacion');
  inv.replaceChildren();
  if (cuentasDisponibles() && !u) {
    inv.append('Sin cuenta, los modelos vencen. ');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn linea chico';
    b.textContent = 'Ingresar';
    b.addEventListener('click', () => { $('#dlg-proyectos').close(); ingresar(); });
    inv.append(b);
  } else if (u) {
    inv.append(`Sesión: ${u.nombre}. `);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn texto chico';
    b.textContent = 'Salir';
    b.addEventListener('click', () => { $('#dlg-proyectos').close(); salir(); });
    inv.append(b);
  }
  $('#sec-cuenta').hidden = !u;
  $('#dlg-proyectos').showModal();
  if (u) {
    const lc = $('#lista-cuenta');
    lc.replaceChildren(vacio('Cargando…'));
    try {
      const { modelos } = await api('modelos?mios=1');
      lc.replaceChildren();
      if (!modelos.length) lc.append(vacio('Aún no tienes modelos en tu cuenta.'));
      for (const m of modelos) {
        lc.append(filaProyecto({
          nombre: m.nombre,
          detalle: `${fecha(m.creado)} · ${m.visitas} visitas · ${m.likes} me gusta`,
          link: linkCorto(m.id),
          alBorrar: () => borrarModelo(m.id),
        }));
      }
    } catch (e) {
      lc.replaceChildren(vacio(e.message));
    }
  }
}
$('#btn-proyectos').addEventListener('click', abrirProyectos);

function abrirInfo() {
  $('#r-mb').textContent = nube.reglas.maxMBArchivo;
  $('#r-dias').textContent = nube.reglas.diasBase;
  $('#r-max').textContent = nube.reglas.diasMaximo;
  $('#dlg-info').showModal();
}
$('#btn-info').addEventListener('click', abrirInfo);

// Menú del móvil
$('#btn-menu').addEventListener('click', (e) => { e.stopPropagation(); $('#menu-movil').hidden = !$('#menu-movil').hidden; });
document.addEventListener('click', () => ($('#menu-movil').hidden = true));
$('#menu-movil').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.accion;
  if (a === 'subir') $('#input-archivo').click();
  if (a === 'proyectos') abrirProyectos();
  if (a === 'info') abrirInfo();
  if (a === 'cuenta') (usuarioActual() ? salir() : ingresar());
});

// Cerrar diálogos tocando fuera
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// ---------- Inicio ----------

function urlBlobValida(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com');
  } catch { return false; }
}

(async () => {
  const params = new URLSearchParams(window.location.search);
  const m = params.get('m');
  const b = params.get('b');
  const nubeLista = iniciarNube();
  if (m && !b && /^[a-z0-9]{6,32}$/i.test(m)) {
    await nubeLista;
    if (nube.activa) abrirGuardado(m);
    else { aviso('No se puede abrir modelos guardados en esta versión.'); mostrarCasaEjemplo(); }
    return;
  }
  // Links antiguos: ?b=tienda&m=carpeta/archivo  o  ?u=url
  if (b && m && /^[a-z0-9]+$/i.test(b)) {
    params.set('u', `https://${b}.public.blob.vercel-storage.com/modelos/${m.split('/').map(encodeURIComponent).join('/')}`);
  }
  if (urlBlobValida(params.get('u'))) abrirDesdeUrl(params.get('u'), params.get('mtl'));
  else mostrarCasaEjemplo();
  if (!movil()) setTimeout(() => mostrarAyuda(AYUDAS.orbitar), 400);
})();

export { tokenEdicion };
