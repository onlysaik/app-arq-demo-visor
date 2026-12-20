// Visor 3D: escena, cámaras y los tres modos (orbitar, desde arriba, recorrer).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const OJOS = 1.6;          // altura de los ojos (m)
const RADIO = 0.3;         // radio del "cuerpo" para chocar con muros
const ESCALON = 0.45;      // altura máxima que se puede subir
const VELOCIDAD = 1.8;     // m/s caminando
const GIRO = 2.2;          // rad/s con joystick o flechas

export class Visor {
  constructor(canvas) {
    this.canvas = canvas;
    this.modo = 'orbitar';
    this.alCambiarModo = () => {};

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;

    const s = (this.escena = new THREE.Scene());
    s.background = new THREE.Color(0xcfdce6);
    const pmrem = new THREE.PMREMGenerator(r);
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.6;

    s.add(new THREE.HemisphereLight(0xffffff, 0x8d8a80, 1.2));
    const sol = (this.sol = new THREE.DirectionalLight(0xfff4e0, 2.2));
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0005;
    sol.shadow.normalBias = 0.02;
    s.add(sol, sol.target);

    this.suelo = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.ShadowMaterial({ opacity: 0.18 })
    );
    this.suelo.rotation.x = -Math.PI / 2;
    this.suelo.receiveShadow = true;
    s.add(this.suelo);

    this.contenedor = new THREE.Group();
    s.add(this.contenedor);
    this.modelo = null;
    this.caja = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));

    // Cámaras
    this.camara = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
    this.camaraArriba = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 5000);
    this.camaraActiva = this.camara;

    // Controles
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

    // Corte horizontal (para ver la planta por dentro)
    this.planoCorte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    this.corte = 1; // 0..1 de la altura del modelo

    // Recorrido
    this.recorrido = {
      yaw: 0, pitch: 0,
      teclas: new Set(),
      mover: new THREE.Vector2(),   // joystick izquierdo (x: lado, y: adelante)
      mirar: new THREE.Vector2(),   // joystick derecho (x: giro, y: arriba/abajo)
      velY: 0,
    };
    this.rayo = new THREE.Raycaster();
    this.rayo.firstHitOnly = true;
    this._instalarEntradas();

    this.reloj = new THREE.Timer();
    this._redimensionar();
    window.addEventListener('resize', () => this._redimensionar());
    r.setAnimationLoop(() => this._cuadro());
  }

  // ---------- Modelo ----------

  ponerModelo(objeto, { zArriba = false, nombre = '' } = {}) {
    if (this.modelo) {
      this.contenedor.remove(this.modelo);
      this._liberar(this.modelo);
    }
    this.modeloCrudo = objeto;
    const envoltorio = new THREE.Group();
    envoltorio.add(objeto);
    if (zArriba) objeto.rotation.x = -Math.PI / 2;
    this.modelo = envoltorio;
    this.nombre = nombre;
    this.contenedor.add(envoltorio);
    this._normalizar();
    this.encuadrar();
  }

  girarEje() {
    if (!this.modeloCrudo) return;
    this.modeloCrudo.rotation.x += -Math.PI / 2;
    this._normalizar();
    this.encuadrar();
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
    // Adivinar unidades: los modelos de arquitectura suelen venir en mm o cm
    let escala = 1;
    if (mayor > 3000) escala = 0.001;
    else if (mayor > 300) escala = 0.01;
    this.escalaUnidades = escala;
    m.scale.setScalar(escala);
    m.updateMatrixWorld(true);
    caja = new THREE.Box3().setFromObject(m, true);
    const centro = caja.getCenter(new THREE.Vector3());
    m.position.set(-centro.x, -caja.min.y, -centro.z);
    m.updateMatrixWorld(true);
    this.caja = new THREE.Box3().setFromObject(m, true);

    // Árbol de colisiones para caminar
    this.mallas = [];
    m.traverse((o) => {
      if (o.isMesh && o.visible && o.geometry) {
        if (!o.geometry.boundsTree) o.geometry.computeBoundsTree();
        if (!(o.material && o.material.transparent && o.material.opacity < 0.5)) this.mallas.push(o);
      }
    });

    // Sol y sombras a la medida del modelo
    const t = this.caja.getSize(new THREE.Vector3());
    const r = Math.max(t.x, t.z, t.y) * 0.75 + 2;
    this.radio = r;
    this.sol.position.set(r * 0.8, r * 1.4, r * 0.6);
    this.sol.target.position.set(0, 0, 0);
    const sc = this.sol.shadow.camera;
    sc.left = sc.bottom = -r; sc.right = sc.top = r;
    sc.near = 0.1; sc.far = r * 5;
    sc.updateProjectionMatrix();
    this.suelo.scale.setScalar(r * 1.6);
    this.suelo.position.y = -0.001;
    this.camara.near = Math.max(0.02, r / 2000);
    this.camara.far = r * 40;
    this.camara.updateProjectionMatrix();
    this._aplicarCorte();
  }

  encuadrar() {
    const c = this.caja.getCenter(new THREE.Vector3());
    const t = this.caja.getSize(new THREE.Vector3());
    const d = Math.max(t.x, t.y, t.z);
    if (this.modo === 'orbitar' || this.modo === 'recorrer') {
      const dist = d / (2 * Math.tan(THREE.MathUtils.degToRad(this.camara.fov / 2))) * 1.3 + d * 0.3;
      this.orbita.target.copy(c);
      this.camara.position.copy(c).add(new THREE.Vector3(0.75, 0.55, 1).normalize().multiplyScalar(dist));
      this.orbita.update();
    }
    this._encuadrarPlanta();
    if (this.modo === 'recorrer') this._inicioRecorrido();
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

  // ---------- Modos ----------

  ponerModo(modo) {
    if (modo === this.modo) return;
    const antes = this.modo;
    if (antes === 'orbitar') this._guardadoOrbita = { pos: this.camara.position.clone(), obj: this.orbita.target.clone() };
    this.modo = modo;
    this.orbita.enabled = modo === 'orbitar';
    this.planta.enabled = modo === 'arriba';
    this.camaraActiva = modo === 'arriba' ? this.camaraArriba : this.camara;

    if (modo === 'orbitar') {
      if (this._guardadoOrbita) {
        this.camara.position.copy(this._guardadoOrbita.pos);
        this.orbita.target.copy(this._guardadoOrbita.obj);
      }
      this.camara.up.set(0, 1, 0);
      this.orbita.update();
    }
    if (modo === 'recorrer') this._inicioRecorrido();
    this._aplicarCorte();
    this.alCambiarModo(modo);
  }

  ponerCorte(valor) {
    this.corte = valor;
    this._aplicarCorte();
  }

  _aplicarCorte() {
    const activo = this.modo === 'arriba' && this.corte < 0.999;
    const alto = this.caja.max.y;
    this.planoCorte.constant = activo ? Math.max(0.05, this.corte * alto) : 1e6;
    this.renderer.clippingPlanes = activo ? [this.planoCorte] : [];
  }

  // ---------- Recorrido en primera persona ----------

  _inicioRecorrido() {
    const c = this.caja.getCenter(new THREE.Vector3());
    const t = this.caja.getSize(new THREE.Vector3());
    const R = this.recorrido;
    // Si es la casa de ejemplo, partimos frente a la puerta; si no, frente al modelo
    if (this.puntoElegido) {
      const p = this.puntoElegido;
      this.puntoElegido = null;
      this.camara.position.set(p.x, p.y + this._ojos(), p.z);
      this.camara.up.set(0, 1, 0);
      R.yaw = 0; // mirando hacia arriba del plano
      R.pitch = 0;
      R.velY = 0;
      this._orientar();
      return;
    }
    const interior = this.puntoInicio ? null : this._puntoInterior();
    const inicio = this.puntoInicio
      ? this.puntoInicio.clone()
      : interior || new THREE.Vector3(c.x, 0, this.caja.max.z + Math.min(3, t.z * 0.3 + 1));
    const piso = interior ? interior.y : this._pisoBajo(new THREE.Vector3(inicio.x, this.caja.max.y + 1, inicio.z), 1e5);
    inicio.y = (piso ?? 0) + this._ojos();
    this.camara.position.copy(inicio);
    this.camara.up.set(0, 1, 0);
    R.yaw = interior ? (t.x > t.z ? Math.PI / 2 : 0) : Math.atan2(-(c.x - inicio.x), -(c.z - inicio.z));
    if (this.puntoInicio) R.yaw = 0;
    R.pitch = 0;
    R.velY = 0;
    this._orientar();
  }

  // Busca un punto de partida dentro del edificio: piso libre cerca del centro
  _puntoInterior() {
    const t = this.caja.getSize(new THREE.Vector3());
    if (t.y < 2) return null; // objetos chicos: mejor mirarlos desde afuera
    const c = this.caja.getCenter(new THREE.Vector3());
    const base = this.caja.min.y;
    const ojos = this._ojos();
    const offs = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]];
    for (const [fx, fz] of offs) {
      const x = c.x + fx * t.x, z = c.z + fz * t.z;
      const desde = new THREE.Vector3(x, base + ojos + 0.1, z);
      const piso = this._pisoBajo(desde, ojos + 0.6);
      if (piso === null || piso - base > 0.5) continue; // sin piso o encima de un mueble
      // que haya espacio libre a la altura de la cabeza
      if (this._choca(new THREE.Vector3(x, piso + 0.3, z), new THREE.Vector3(0, 1, 0), ojos)) continue;
      return new THREE.Vector3(x, piso, z);
    }
    return null;
  }

  _ojos() {
    const alto = this.caja.getSize(new THREE.Vector3()).y;
    return alto < 2 ? Math.max(0.15, alto * 0.6) : OJOS;
  }

  _orientar() {
    const R = this.recorrido;
    R.pitch = THREE.MathUtils.clamp(R.pitch, -1.35, 1.35);
    this.camara.quaternion.setFromEuler(new THREE.Euler(R.pitch, R.yaw, 0, 'YXZ'));
  }

  _pisoBajo(desde, maxDist) {
    this.rayo.set(desde, new THREE.Vector3(0, -1, 0));
    this.rayo.far = maxDist;
    const hit = this.rayo.intersectObjects(this.mallas, false)[0];
    return hit ? hit.point.y : null;
  }

  _choca(origen, dir, dist) {
    this.rayo.set(origen, dir);
    this.rayo.far = dist;
    return this.rayo.intersectObjects(this.mallas, false).length > 0;
  }

  _pasoRecorrido(dt) {
    const R = this.recorrido;
    const k = R.teclas;
    const escalaVel = this._ojos() / OJOS;
    // Mirar
    let giro = R.mirar.x * GIRO;
    let cabeceo = R.mirar.y * GIRO * 0.6;
    if (k.has('ArrowLeft') || k.has('KeyQ')) giro -= GIRO;
    if (k.has('ArrowRight') || k.has('KeyE')) giro += GIRO;
    R.yaw -= giro * dt;
    R.pitch += cabeceo * dt;
    this._orientar();

    // Moverse
    let adelante = R.mover.y, lado = R.mover.x;
    if (k.has('KeyW') || k.has('ArrowUp')) adelante += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) adelante -= 1;
    if (k.has('KeyA')) lado -= 1;
    if (k.has('KeyD')) lado += 1;
    const correr = k.has('ShiftLeft') || k.has('ShiftRight') ? 2.5 : 1;
    const fwd = new THREE.Vector3(-Math.sin(R.yaw), 0, -Math.cos(R.yaw));
    const der = new THREE.Vector3(Math.cos(R.yaw), 0, -Math.sin(R.yaw));
    const mov = fwd.multiplyScalar(adelante).add(der.multiplyScalar(lado));
    if (mov.lengthSq() > 1) mov.normalize();
    mov.multiplyScalar(VELOCIDAD * escalaVel * correr * dt);

    const pos = this.camara.position;
    const ojos = this._ojos();
    const radio = RADIO * escalaVel;
    // Probar cada eje por separado para deslizar contra los muros
    for (const eje of ['x', 'z']) {
      const d = mov[eje];
      if (Math.abs(d) < 1e-6) continue;
      const dir = new THREE.Vector3(eje === 'x' ? Math.sign(d) : 0, 0, eje === 'z' ? Math.sign(d) : 0);
      const pies = pos.y - ojos;
      const alturas = [pies + ESCALON * escalaVel + 0.05, pies + ojos * 0.6, pos.y];
      const bloqueado = alturas.some((h) => this._choca(new THREE.Vector3(pos.x, h, pos.z), dir, Math.abs(d) + radio));
      if (!bloqueado) pos[eje] += d;
    }

    // Gravedad y escalones
    const piso = this._pisoBajo(new THREE.Vector3(pos.x, pos.y - ojos + ESCALON * escalaVel, pos.z), 1e5);
    const objetivo = (piso ?? 0) + ojos;
    if (pos.y > objetivo + 0.01) {
      R.velY -= 9.8 * escalaVel * dt;
      pos.y = Math.max(objetivo, pos.y + R.velY * dt);
    } else {
      R.velY = 0;
      pos.y += (objetivo - pos.y) * Math.min(1, dt * 12);
    }
  }

  // Punto del piso bajo un toque en la vista desde arriba (respeta el corte de altura)
  _pisoEnPlanta(xp, yp) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((xp - rect.left) / rect.width) * 2 - 1, -((yp - rect.top) / rect.height) * 2 + 1);
    this.rayo.far = Infinity;
    this.rayo.firstHitOnly = false;
    this.rayo.setFromCamera(ndc, this.camaraArriba);
    const hits = this.rayo.intersectObjects(this.mallas, false);
    this.rayo.firstHitOnly = true;
    const conCorte = this.renderer.clippingPlanes.length > 0;
    const limite = conCorte ? this.planoCorte.constant : Infinity;
    // Con corte: el primer piso visible. Sin corte: el piso más bajo (así no quedamos sobre el techo)
    if (!conCorte) hits.reverse();
    for (const h of hits) {
      if (h.point.y > limite || !h.face) continue;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      if (n.y < 0.6) continue;
      // Que haya espacio para estar de pie (no bajo una mesa)
      if (this._choca(h.point.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(0, 1, 0), this._ojos() * 0.9)) continue;
      return h.point.clone();
    }
    return null;
  }

  // Doble clic / doble toque en el suelo: ir a ese punto
  irA(xPantalla, yPantalla) {
    if (this.modo !== 'recorrer') return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((xPantalla - rect.left) / rect.width) * 2 - 1, -((yPantalla - rect.top) / rect.height) * 2 + 1);
    this.rayo.far = Infinity;
    this.rayo.setFromCamera(ndc, this.camara);
    const hit = this.rayo.intersectObjects(this.mallas, false)[0];
    if (!hit || !hit.face) return;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (n.y < 0.6) return;
    this.camara.position.set(hit.point.x, hit.point.y + this._ojos(), hit.point.z);
    this.recorrido.velY = 0;
  }

  _instalarEntradas() {
    const R = this.recorrido;
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      R.teclas.add(e.code);
      if (this.modo === 'recorrer' && e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => R.teclas.delete(e.code));
    window.addEventListener('blur', () => R.teclas.clear());

    // Arrastrar para mirar (mouse o un dedo sobre la escena)
    let arrastre = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.modo !== 'recorrer') return;
      arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!arrastre || arrastre.id !== e.pointerId) return;
      const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
      arrastre.x = e.clientX; arrastre.y = e.clientY;
      const s = 0.0045;
      R.yaw += dx * s;
      R.pitch += dy * s;
      this._orientar();
    });
    const soltar = (e) => { if (arrastre && arrastre.id === e.pointerId) arrastre = null; };
    this.canvas.addEventListener('pointerup', soltar);
    this.canvas.addEventListener('pointercancel', soltar);
    this.canvas.addEventListener('dblclick', (e) => this.irA(e.clientX, e.clientY));

    // Vista desde arriba: un toque/clic corto (sin arrastrar) elige dónde empezar a recorrer
    let toquePlanta = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.modo !== 'arriba' || !e.isPrimary) return;
      toquePlanta = { x: e.clientX, y: e.clientY, t: performance.now(), multi: false };
    });
    this.canvas.addEventListener('pointerdown', (e) => { if (!e.isPrimary && toquePlanta) toquePlanta.multi = true; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (this.modo !== 'arriba' || !toquePlanta || !e.isPrimary) return;
      const t = toquePlanta; toquePlanta = null;
      if (t.multi || performance.now() - t.t > 350 || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) return;
      const p = this._pisoEnPlanta(e.clientX, e.clientY);
      if (p) {
        this.puntoElegido = p;
        this.ponerModo('recorrer');
      }
    });
    let ultimoToque = 0;
    this.canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch') return;
      const ahora = performance.now();
      if (ahora - ultimoToque < 300) this.irA(e.clientX, e.clientY);
      ultimoToque = ahora;
    });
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
  }

  _cuadro() {
    this.reloj.update();
    const dt = Math.min(this.reloj.getDelta(), 0.05);
    if (this.modo === 'orbitar') this.orbita.update();
    else if (this.modo === 'arriba') this.planta.update();
    else this._pasoRecorrido(dt);
    this.renderer.render(this.escena, this.camaraActiva);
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
