// Joystick táctil simple: entrega un vector x,y entre -1 y 1 (y positivo = hacia arriba).
export class Joystick {
  constructor(elemento, alCambiar) {
    this.el = elemento;
    this.perilla = elemento.querySelector('.perilla');
    this.alCambiar = alCambiar;
    this.id = null;
    const inicio = (e) => {
      if (this.id !== null) return;
      this.id = e.pointerId;
      this.el.setPointerCapture(e.pointerId);
      this._mover(e);
      e.preventDefault();
    };
    const mover = (e) => { if (e.pointerId === this.id) { this._mover(e); e.preventDefault(); } };
    const fin = (e) => {
      if (e.pointerId !== this.id) return;
      this.id = null;
      this.perilla.style.transform = '';
      this.alCambiar(0, 0);
    };
    elemento.addEventListener('pointerdown', inicio);
    elemento.addEventListener('pointermove', mover);
    elemento.addEventListener('pointerup', fin);
    elemento.addEventListener('pointercancel', fin);
  }

  _mover(e) {
    const r = this.el.getBoundingClientRect();
    const radio = r.width / 2;
    let dx = e.clientX - (r.left + radio);
    let dy = e.clientY - (r.top + radio);
    const d = Math.hypot(dx, dy);
    const max = radio * 0.75;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    this.perilla.style.transform = `translate(${dx}px, ${dy}px)`;
    const zonaMuerta = 0.12;
    const ajustar = (v) => (Math.abs(v) < zonaMuerta ? 0 : (v - Math.sign(v) * zonaMuerta) / (1 - zonaMuerta));
    this.alCambiar(ajustar(dx / max), ajustar(-dy / max));
  }
}
