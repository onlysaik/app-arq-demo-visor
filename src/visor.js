// Visor 3D: escena, cámaras y los tres modos (orbitar, desde arriba, interior tipo Street View).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const OJOS = 1.6; // altura de los ojos (m)
const ABAJO = new THREE.Vector3(0, -1, 0);
const ARRIBA = new THREE.Vector3(0, 1, 0);

export class Visor {
  constructor(canvas) {
    this.canvas = canvas;
    this.modo = 'orbitar';
    this.alCambiarModo = () => {};
    this.alTocarPunto = null; // si está definido, el próximo toque en el modelo se entrega aquí (para etiquetas)

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;

    const s = (this.escena = new THREE.Scene());
    s.background = new THREE.Color(0xefeeea);
    const pmrem = new THREE.PMREMGenerator(r);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.55;

    s.add(new THREE.HemisphereLight(0xffffff, 0x8d8a80, 1.15));
    const sol = (this.sol = new THREE.DirectionalLight(0xfffaf0, 2.1));
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0005;
    sol.shadow.normalBias = 0.02;
    s.add(sol, sol.target);

    this.suelo = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShadowMaterial({ opacity: 0.14 }));
    this.suelo.rotation.x = -Math.PI / 2;
    this.suelo.receiveShadow = true;
    s.add(this.suelo);
    this.grilla = new THREE.GridHelper(1, 20, 0xc9c6bd, 0xdcdad3);
    this.grilla.material.transparent = true;
    this.grilla.material.opacity = 0.7;
    s.add(this.grilla);

    // Marcador del suelo (dónde vas a ir al tocar)
    const anillo = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.27, 48),
      new THREE.MeshBasicMaterial({ color: 0x16161a, transparent: true, opacity: 0.75, depthTest: false })
    );
    anillo.rotation.x = -Math.PI / 2;
    anillo.renderOrder = 10;
    anillo.visible = false;
    this.anillo = anillo;
    s.add(anillo);

    this.contenedor = new THREE.Group();
    s.add(this.contenedor);
    this.modelo = null;
    this.mallas = [];
    this.caja = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));

    this.camara = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
    this.camaraArriba = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 5000);
    this.camaraActiva = this.camara;

    this.orbita = new OrbitControls(this.camara, canvas);
    this.orbita.enableDamping = true;
    this.orbita.maxPolarAngle = Math.PI * 0.495;
    this.orbita.screenSpacePanning = true;

    this.planta = new OrbitControls(this.camaraArriba, canvas);
    this.planta.enableDamping = true;
    this.planta.minPolarAngle = 0;
    this.planta.maxPolarAngle = 0;
    this.planta.screenSpacePanning = true;
    this.planta.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.planta.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.planta.enabled = false;

    this.planoCorte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    this.corte = 1;

    // Vista interior
    this.interior = { yaw: 0, pitch: 0, teclas: new Set(), viaje: null };
    this.rayo = new THREE.Raycaster();
    this.rayo.firstHitOnly = true;
    this._instalarEntradas();

    this.reloj = new THREE.Timer();
    this.alCuadro = [];
    this._redimensionar();
    window.addEventListener('resize', () => this._redimensionar());
    r.setAnimationLoop(() => this._cuadro());
  }

  // ---------- Modelo ----------

  ponerModelo(objeto, { zArriba = false } = {}) {
    if (this.modelo) {
      this.contenedor.remove(this.modelo);
      this._liberar(this.modelo);
    }
    this.modeloCrudo = objeto;
    const envoltorio = new THREE.Group();
    envoltorio.add(objeto);
    if (zArriba) objeto.rotation.x = -Math.PI / 2;
    this.modelo = envoltorio;
    this.contenedor.add(envoltorio);
    this._normalizar();
    this.encuadrar();
  }

  girarEje() {
    if (!this.modeloCrudo) return;
    this.modeloCrudo.rotation.x += -Math.PI / 2;
    this._normalizar();
    this.encuadrar();
    this.alGirar?.();
  }

  _normalizar() {
    const m = this.modelo;
    m.scale.setScalar(1);
    m.position.set(0, 0, 0);
    m.updateMatrixWorld(true);
    let caja = new THREE.Box3().setFromObject(m, true);
    if (caja.isEmpty()) throw new Error('El archivo no tiene geometría visible.');
    const tam = caja.getSize(new THREE.Vector3());
    const mayor = Math.max(tam.x, tam.y, tam.z);
    let escala = 1; // los modelos de arquitectura suelen venir en mm o cm
    if (mayor > 3000) escala = 0.001;
    else if (mayor > 300) escala = 0.01;
    m.scale.setScalar(escala);
    m.updateMatrixWorld(true);
    caja = new THREE.Box3().setFromObject(m, true);
    const centro = caja.getCenter(new THREE.Vector3());
    m.position.set(-centro.x, -caja.min.y, -centro.z);
    m.updateMatrixWorld(true);
    this.caja = new THREE.Box3().setFromObject(m, true);

    this.mallas = [];
    m.traverse((o) => {
      if (o.isMesh && o.visible && o.geometry && !o.userData.espacio) {
        if (!o.geometry.boundsTree) o.geometry.computeBoundsTree();
        if (!(o.material && o.material.transparent && o.material.opacity < 0.5)) this.mallas.push(o);
      }
    });

    const t = this.caja.getSize(new THREE.Vector3());
    const r = Math.max(t.x, t.z, t.y) * 0.75 + 2;
    this.radio = r;
    this.sol.position.set(r * 0.8, r * 1.4, r * 0.6);
    const sc = this.sol.shadow.camera;
    sc.left = sc.bottom = -r; sc.right = sc.top = r;
    sc.near = 0.1; sc.far = r * 5;
    sc.updateProjectionMatrix();
    this.suelo.scale.setScalar(r * 1.6);
    this.suelo.position.y = -0.001;
    const paso = Math.pow(10, Math.floor(Math.log10(Math.max(t.x, t.z) / 2 || 1)));
    this.grilla.scale.setScalar(paso * 20 > r * 3 ? paso * 20 : Math.ceil((r * 3) / paso) * paso);
    this.grilla.position.y = -0.002;
    this.anillo.scale.setScalar(this._ojos() / OJOS);
    this.camara.near = Math.max(0.02, r / 2000);
    this.camara.far = r * 40;
    this.camara.updateProjectionMatrix();
    this._aplicarCorte();
  }

  encuadrar() {
    const c = this.caja.getCenter(new THREE.Vector3());
    const t = this.caja.getSize(new THREE.Vector3());
    const d = Math.max(t.x, t.y, t.z);
    const dist = (d / (2 * Math.tan(THREE.MathUtils.degToRad(55 / 2)))) * 1.25 + d * 0.3;
    this.orbita.target.copy(c);
    this._posOrbita = c.clone().add(new THREE.Vector3(0.75, 0.55, 1).normalize().multiplyScalar(dist));
    if (this.modo === 'orbitar') {
      this.camara.position.copy(this._posOrbita);
      this.camara.fov = 55;
      this.camara.updateProjectionMatrix();
      this.orbita.update();
    }
    this._guardadoOrbita = null;
    this._encuadrarPlanta();
    if (this.modo === 'interior') this._inicioInterior();
  }

  _encuadrarPlanta() {
    const c = this.caja.getCenter(new THREE.Vector3());
    const t = this.caja.getSize(new THREE.Vector3());
    const cam = this.camaraArriba;
    this._mitadPlanta = Math.max(t.x, t.z) * 0.6 + 0.5;
    cam.position.set(c.x, this.caja.max.y + this.radio * 2, c.z + 0.0001);
    cam.up.set(0, 0, -1);
    cam.zoom = 1;
    cam.far = this.radio * 10 + t.y;
    this.planta.target.set(c.x, 0, c.z);
    this._ajustarOrto();
    this.planta.update();
  }

  // Centra la vista desde arriba en un punto (para la leyenda)
  centrarPlanta(p) {
    const dx = p.x - this.planta.target.x, dz = p.z - this.planta.target.z;
    this.planta.target.x += dx; this.planta.target.z += dz;
    this.camaraArriba.position.x += dx; this.camaraArriba.position.z += dz;
    this.planta.update();
  }

  // ---------- Modos ----------

  ponerModo(modo) {
    if (modo === this.modo) return;
    if (this.modo === 'orbitar') this._guardadoOrbita = { pos: this.camara.position.clone(), obj: this.orbita.target.clone() };
    this.modo = modo;
    this.orbita.enabled = modo === 'orbitar';
    this.planta.enabled = modo === 'arriba';
    this.camaraActiva = modo === 'arriba' ? this.camaraArriba : this.camara;
    this.anillo.visible = false;
    this.camara.fov = 55;
    this.camara.updateProjectionMatrix();

    if (modo === 'orbitar') {
      const g = this._guardadoOrbita;
      this.camara.position.copy(g ? g.pos : this._posOrbita);
      if (g) this.orbita.target.copy(g.obj);
      this.camara.up.set(0, 1, 0);
      this.orbita.update();
    }
    if (modo === 'interior') this._inicioInterior();
    this._aplicarCorte();
    this.alCambiarModo(modo);
  }

  ponerCorte(valor) {
    this.corte = valor;
    this._aplicarCorte();
  }

  _aplicarCorte() {
    const activo = this.modo === 'arriba' && this.corte < 0.999;
    this.planoCorte.constant = activo ? Math.max(0.05, this.corte * this.caja.max.y) : 1e6;
    this.renderer.clippingPlanes = activo ? [this.planoCorte] : [];
  }

  // ---------- Vista interior (tipo Street View) ----------

  /** Ir a un punto del piso. Desde otro modo cambia a la vista interior. */
  irA(piso, { mirarHacia = null, animar = true, mejorVista = false } = {}) {
    const destino = new THREE.Vector3(piso.x, piso.y + this._ojos(), piso.z);
    if (mejorVista && !mirarHacia) {
      const desde = this.modo === 'interior' ? this.camara.position : null;
      const yaw = this._mejorYaw(destino, desde);
      mirarHacia = destino.clone().add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)));
    }
    if (this.modo !== 'interior') {
      this._destinoInicial = { destino, mirarHacia };
      this.ponerModo('interior');
      return;
    }
    const I = this.interior;
    const yaw0 = I.yaw;
    let yaw1 = I.yaw;
    if (mirarHacia) yaw1 = Math.atan2(-(mirarHacia.x - destino.x), -(mirarHacia.z - destino.z));
    else {
      const dir = destino.clone().sub(this.camara.position);
      if (Math.hypot(dir.x, dir.z) > 0.5) yaw1 = Math.atan2(-dir.x, -dir.z);
    }
    let d = yaw1 - yaw0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (!animar) {
      this.camara.position.copy(destino);
      I.yaw = yaw0 + d;
      this._orientar();
      return;
    }
    // Cambio de piso: en vez de atravesar la losa, fundido rápido
    if (Math.abs(destino.y - this.camara.position.y) > 1.5) {
      I.viaje = null;
      this.canvas.style.opacity = '0';
      clearTimeout(this._fundido);
      this._fundido = setTimeout(() => {
        this.camara.position.copy(destino);
        I.yaw = yaw0 + d;
        I.pitch = 0;
        this._orientar();
        this.canvas.style.opacity = '1';
      }, 200);
      return;
    }
    const dist = this.camara.position.distanceTo(destino);
    I.viaje = {
      desde: this.camara.position.clone(), hasta: destino, yaw0, yaw1: yaw0 + d,
      t: 0, dur: THREE.MathUtils.clamp(dist / 6, 0.45, 1.6),
    };
  }

  // Hacia dónde mirar al llegar: la dirección con la vista más abierta (prefiriendo la del viaje)
  _mejorYaw(ojo, desde) {
    let preferido = null;
    if (desde) {
      const d = ojo.clone().sub(desde);
      if (Math.hypot(d.x, d.z) > 0.5) preferido = Math.atan2(-d.x, -d.z);
    }
    const N = 36, dist = [];
    const dir = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const yaw = (i / N) * Math.PI * 2;
      dir.set(-Math.sin(yaw), -0.05, -Math.cos(yaw)).normalize();
      this.rayo.set(ojo, dir);
      this.rayo.far = 20;
      const hit = this.rayo.intersectObjects(this.mallas, false)[0];
      dist.push(hit ? hit.distance : 20);
    }
    // Promedio en un abanico de ±30° para no elegir una puerta angosta
    let mejor = 0, puntaje = -Infinity;
    for (let i = 0; i < N; i++) {
      let suma = 0;
      for (let k = -3; k <= 3; k++) suma += Math.min(dist[(i + k + N) % N], 7);
      const yaw = (i / N) * Math.PI * 2;
      let p = suma / 7;
      if (preferido !== null) p += 1.5 * Math.cos(yaw - preferido);
      if (p > puntaje) { puntaje = p; mejor = yaw; }
    }
    return mejor;
  }

  _inicioInterior() {
    const I = this.interior;
    I.viaje = null;
    I.pitch = 0;
    this.camara.up.set(0, 1, 0);
    if (this._destinoInicial) {
      const { destino, mirarHacia } = this._destinoInicial;
      this._destinoInicial = null;
      this.camara.position.copy(destino);
      I.yaw = mirarHacia ? Math.atan2(-(mirarHacia.x - destino.x), -(mirarHacia.z - destino.z)) : 0;
      this._orientar();
      return;
    }
    const c = this.caja.getCenter(new THREE.Vector3());
    const t = this.caja.getSize(new THREE.Vector3());
    const interior = this.puntoInicio ? null : this._puntoInterior();
    const inicio = this.puntoInicio
      ? this.puntoInicio.clone()
      : interior || new THREE.Vector3(c.x, 0, this.caja.max.z + Math.min(3, t.z * 0.3 + 1));
    const piso = interior ? interior.y
      : this.puntoInicio ? (this._pisoBajo(new THREE.Vector3(inicio.x, inicio.y + 1, inicio.z), 3) ?? inicio.y)
      : this._pisoBajo(new THREE.Vector3(inicio.x, this.caja.max.y + 1, inicio.z), 1e5);
    inicio.y = (piso ?? 0) + this._ojos();
    this.camara.position.copy(inicio);
    I.yaw = this.puntoInicio ? 0 : interior ? (t.x > t.z ? Math.PI / 2 : 0) : Math.atan2(-(c.x - inicio.x), -(c.z - inicio.z));
    this._orientar();
  }

  // Punto de partida dentro del edificio: piso libre cerca del centro
  _puntoInterior() {
    const t = this.caja.getSize(new THREE.Vector3());
    if (t.y < 2) return null;
    const c = this.caja.getCenter(new THREE.Vector3());
    const base = this.caja.min.y;
    const ojos = this._ojos();
    const offs = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]];
    for (const [fx, fz] of offs) {
      const x = c.x + fx * t.x, z = c.z + fz * t.z;
      const piso = this._pisoBajo(new THREE.Vector3(x, base + ojos + 0.1, z), ojos + 0.6);
      if (piso === null || piso - base > 0.5) continue;
      if (this._choca(new THREE.Vector3(x, piso + 0.3, z), ARRIBA, ojos)) continue;
      return new THREE.Vector3(x, piso, z);
    }
    return null;
  }

  _ojos() {
    const alto = this.caja.getSize(new THREE.Vector3()).y;
    return alto < 2 ? Math.max(0.15, alto * 0.6) : OJOS;
  }

  _orientar() {
    const I = this.interior;
    I.pitch = THREE.MathUtils.clamp(I.pitch, -1.35, 1.35);
    this.camara.quaternion.setFromEuler(new THREE.Euler(I.pitch, I.yaw, 0, 'YXZ'));
  }

  _pisoBajo(desde, maxDist) {
    this.rayo.set(desde, ABAJO);
    this.rayo.far = maxDist;
    const hit = this.rayo.intersectObjects(this.mallas, false)[0];
    return hit ? hit.point.y : null;
  }

  _choca(origen, dir, dist) {
    this.rayo.set(origen, dir);
    this.rayo.far = dist;
    return this.rayo.intersectObjects(this.mallas, false).length > 0;
  }

  /** Busca el piso bajo un punto (para la leyenda). */
  pisoBajoPunto(p) {
    const y = this._pisoBajo(new THREE.Vector3(p.x, p.y + 0.2, p.z), 50);
    return new THREE.Vector3(p.x, y ?? this.caja.min.y, p.z);
  }

  _ndc(xp, yp) {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((xp - rect.left) / rect.width) * 2 - 1, -((yp - rect.top) / rect.height) * 2 + 1);
  }

  /** Primer impacto con el modelo bajo un punto de la pantalla (respeta el corte). */
  impacto(xp, yp) {
    this.rayo.far = Infinity;
    this.rayo.firstHitOnly = false;
    this.rayo.setFromCamera(this._ndc(xp, yp), this.camaraActiva);
    const hits = this.rayo.intersectObjects(this.mallas, false);
    this.rayo.firstHitOnly = true;
    const limite = this.renderer.clippingPlanes.length ? this.planoCorte.constant : Infinity;
    return hits.find((h) => h.point.y <= limite) || null;
  }

  // Piso donde se puede estar de pie bajo un toque
  _pisoTocado(xp, yp) {
    this.rayo.far = Infinity;
    this.rayo.firstHitOnly = false;
    this.rayo.setFromCamera(this._ndc(xp, yp), this.camaraActiva);
    let hits = this.rayo.intersectObjects(this.mallas, false);
    this.rayo.firstHitOnly = true;
    const conCorte = this.renderer.clippingPlanes.length > 0;
    const limite = conCorte ? this.planoCorte.constant : Infinity;
    if (this.modo === 'arriba' && !conCorte) hits = hits.reverse(); // sin corte: el piso más bajo, no el techo
    for (const h of hits) {
      if (h.point.y > limite || !h.face) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.y < 0.6) {
        if (this.modo === 'interior') return null; // en interior, un muro tapa lo de atrás
        continue;
      }
      if (this._choca(h.point.clone().add(new THREE.Vector3(0, 0.05, 0)), ARRIBA, this._ojos() * 0.9)) {
        if (this.modo === 'interior') return null;
        continue;
      }
      return h.point.clone();
    }
    return null;
  }

  _instalarEntradas() {
    const I = this.interior;
    window.addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
      I.teclas.add(e.code);
      if (this.modo === 'interior' && e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => I.teclas.delete(e.code));
    window.addEventListener('blur', () => I.teclas.clear());

    const punteros = new Map();
    let toque = null;      // posible toque corto (sin arrastre)
    let pellizco = null;

    this.canvas.addEventListener('pointerdown', (e) => {
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      toque = punteros.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
      if (this.modo === 'interior') {
        this.canvas.setPointerCapture(e.pointerId);
        if (punteros.size === 2) {
          const [a, b] = [...punteros.values()];
          pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.camara.fov };
        }
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const p = punteros.get(e.pointerId);
      if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 8) toque = null;
      if (this.modo === 'interior') {
        if (p && punteros.size === 1) {
          // Arrastrar mueve la vista como en Street View (agarras el paisaje)
          const k = (this.camara.fov / 55) * 0.0042;
          I.yaw += (e.clientX - p.x) * k;
          I.pitch += (e.clientY - p.y) * k;
          I.viaje = null;
          this._orientar();
        } else if (p && punteros.size === 2 && pellizco) {
          p.x = e.clientX; p.y = e.clientY;
          const [a, b] = [...punteros.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          this._ponerFov(pellizco.fov * (pellizco.d / Math.max(d, 1)));
        }
        if (!p && e.pointerType === 'mouse') this._moverAnillo(e.clientX, e.clientY);
      }
      if (p) { p.x = e.clientX; p.y = e.clientY; }
    });
    const fin = (e) => {
      punteros.delete(e.pointerId);
      if (punteros.size < 2) pellizco = null;
      if (e.type !== 'pointerup' || !toque) return;
      const t = toque; toque = null;
      if (performance.now() - t.t > 400) return;
      this._toqueCorto(e.clientX, e.clientY);
    };
    this.canvas.addEventListener('pointerup', fin);
    this.canvas.addEventListener('pointercancel', fin);
    this.canvas.addEventListener('pointerleave', () => { this.anillo.visible = false; });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.modo !== 'interior') return;
      e.preventDefault();
      this._ponerFov(this.camara.fov * Math.exp(e.deltaY * 0.001));
    }, { passive: false });
  }

  _ponerFov(f) {
    this.camara.fov = THREE.MathUtils.clamp(f, 25, 90);
    this.camara.updateProjectionMatrix();
  }

  _moverAnillo(x, y) {
    if (this.interior.viaje) return;
    const p = this._pisoTocado(x, y);
    this.anillo.visible = Boolean(p);
    if (p) this.anillo.position.set(p.x, p.y + 0.02, p.z);
    this.canvas.style.cursor = p ? 'pointer' : 'grab';
  }

  _toqueCorto(x, y) {
    if (this.alTocarPunto) {
      const h = this.impacto(x, y);
      if (h) { const f = this.alTocarPunto; this.alTocarPunto = null; f(h.point.clone()); }
      return;
    }
    if (this.modo === 'orbitar') return;
    const p = this._pisoTocado(x, y);
    if (p) this.irA(p);
  }

  _pasoInterior(dt) {
    const I = this.interior;
    const k = I.teclas;
    let giro = 0, cab = 0;
    if (k.has('ArrowLeft')) giro += 1.6;
    if (k.has('ArrowRight')) giro -= 1.6;
    if (k.has('ArrowUp')) cab += 1;
    if (k.has('ArrowDown')) cab -= 1;
    if (giro || cab) { const t = Math.min(dt, 0.05); I.yaw += giro * t; I.pitch += cab * t; this._orientar(); }
    if (I.viaje) {
      const v = I.viaje;
      v.t = Math.min(1, v.t + dt / v.dur);
      const e = v.t < 0.5 ? 4 * v.t ** 3 : 1 - (-2 * v.t + 2) ** 3 / 2;
      this.camara.position.lerpVectors(v.desde, v.hasta, e);
      I.yaw = v.yaw0 + (v.yaw1 - v.yaw0) * Math.min(1, e * 1.4);
      this._orientar();
      if (v.t >= 1) I.viaje = null;
    }
  }

  // ---------- Bucle ----------

  _ajustarOrto() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const asp = w / h;
    const m = this._mitadPlanta || 10;
    const cam = this.camaraArriba;
    if (asp >= 1) { cam.top = m; cam.bottom = -m; cam.left = -m * asp; cam.right = m * asp; }
    else { cam.left = -m; cam.right = m; cam.top = m / asp; cam.bottom = -m / asp; }
    cam.updateProjectionMatrix();
  }

  _redimensionar() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camara.aspect = w / h;
    this.camara.updateProjectionMatrix();
    this._ajustarOrto();
    this.alRedimensionar?.(w, h);
  }

  _cuadro() {
    this.reloj.update();
    const dt = Math.min(this.reloj.getDelta(), 0.25); // con pocos cuadros por segundo el viaje igual dura lo mismo
    if (this.modo === 'orbitar') this.orbita.update();
    else if (this.modo === 'arriba') this.planta.update();
    else this._pasoInterior(dt);
    this.renderer.render(this.escena, this.camaraActiva);
    for (const f of this.alCuadro) f(this.camaraActiva);
  }

  _liberar(obj) {
    obj.traverse((o) => {
      if (o.geometry) { o.geometry.disposeBoundsTree?.(); o.geometry.dispose(); }
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
        m.dispose();
      }
    });
  }
}
