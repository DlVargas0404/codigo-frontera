/* Dibujo del mundo y animación del dron en un canvas. */
(function (global) {
  'use strict';

  const C = {
    bg: '#0E151C', street: '#1D2A35', streetLine: '#26384A', building: '#33414F', buildingTop: '#44566A',
    river: '#14506B', river2: '#1C6A8A', goal: '#2BB3A3', battery: '#F2B705', drone: '#E8EEF2', accent: '#F2B705', crash: '#E5604D', trail: 'rgba(242,183,5,0.35)'
  };

  class Renderer {
    constructor(canvas) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.map = null; this.state = null; this.trail = []; this.crash = null; this.t = 0;
      const loop = () => { this.t += 1; this.draw(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    setMap(map) {
      this.map = map;
      this.world = CFInterpreter.makeWorld(map);
      this.state = { x: this.world.x, y: this.world.y, dir: this.world.dir, batteries: [...this.world.batteries] };
      this.trail = [{ x: this.state.x, y: this.state.y }]; this.crash = null; this.win = false;
      this.resize();
    }
    resize() {
      if (!this.world) return;
      const box = this.cv.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const maxW = box.width - 2, maxH = Math.max(220, box.height - 2);
      this.tile = Math.max(12, Math.floor(Math.min(maxW / this.world.w, maxH / this.world.h, 72)));
      const w = this.tile * this.world.w, h = this.tile * this.world.h;
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.cv.width = w * dpr; this.cv.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    draw() {
      if (!this.world) return;
      const g = this.ctx, T = this.tile, W = this.world;
      g.fillStyle = C.bg; g.fillRect(0, 0, W.w * T, W.h * T);
      for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) {
        const c = W.rows[y][x], px = x * T, py = y * T;
        if (c === '#') {
          g.fillStyle = C.building; g.fillRect(px + 1, py + 1, T - 2, T - 2);
          g.fillStyle = C.buildingTop; g.fillRect(px + 1, py + 1, T - 2, T * 0.22);
          g.fillStyle = 'rgba(242,183,5,0.18)';
          for (let k = 0; k < 2; k++) g.fillRect(px + T * (0.22 + k * 0.36), py + T * 0.42, T * 0.18, T * 0.16);
        } else if (c === '~') {
          g.fillStyle = C.river; g.fillRect(px, py, T, T);
          g.strokeStyle = C.river2; g.lineWidth = 2; g.beginPath();
          const off = (this.t / 20 + x) % (Math.PI * 2);
          for (let k = 0; k <= T; k += 4) g.lineTo(px + k, py + T / 2 + Math.sin(off + k / 8) * 3);
          g.stroke();
        } else {
          g.fillStyle = C.street; g.fillRect(px + 1, py + 1, T - 2, T - 2);
          g.fillStyle = C.streetLine; g.fillRect(px + T / 2 - 1, py + T * 0.42, 2, T * 0.16);
        }
      }
      // trail
      g.strokeStyle = C.trail; g.lineWidth = Math.max(3, T * 0.12); g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); this.trail.forEach((p, i) => { const fx = p.x * T + T / 2, fy = p.y * T + T / 2; i ? g.lineTo(fx, fy) : g.moveTo(fx, fy); }); g.stroke();
      // goal pad
      const gx = W.goal.x * T + T / 2, gy = W.goal.y * T + T / 2;
      g.strokeStyle = C.goal; g.lineWidth = 3; g.beginPath(); g.arc(gx, gy, T * 0.36, 0, Math.PI * 2); g.stroke();
      g.fillStyle = C.goal; g.font = `700 ${Math.floor(T * 0.38)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', gx, gy + 1);
      // batteries
      for (const k of this.state.batteries) {
        const [bx, by] = k.split(',').map(Number); const cx = bx * T + T / 2, cy = by * T + T / 2;
        const pulse = 1 + Math.sin(this.t / 10) * 0.06;
        g.fillStyle = C.battery; g.beginPath(); g.roundRect(cx - T * 0.16 * pulse, cy - T * 0.24 * pulse, T * 0.32 * pulse, T * 0.48 * pulse, 4); g.fill();
        g.fillRect(cx - T * 0.06, cy - T * 0.3, T * 0.12, T * 0.06);
        g.fillStyle = C.bg; g.beginPath(); g.moveTo(cx + 2, cy - T * 0.15); g.lineTo(cx - T * 0.08, cy + 2); g.lineTo(cx, cy + 2); g.lineTo(cx - 2, cy + T * 0.15); g.lineTo(cx + T * 0.08, cy - 2); g.lineTo(cx, cy - 2); g.closePath(); g.fill();
      }
      // drone
      const s = this.anim ? this.interp() : this.state;
      this.drawDrone(s.x * T + T / 2, s.y * T + T / 2, s.ang !== undefined ? s.ang : s.dir * Math.PI / 2);
      if (this.crash) {
        const cx = this.crash.x * T + T / 2, cy = this.crash.y * T + T / 2;
        g.strokeStyle = C.crash; g.lineWidth = 3;
        const r = T * 0.42 + Math.sin(this.t / 6) * 2; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      }
    }
    drawDrone(cx, cy, ang) {
      const g = this.ctx, T = this.tile;
      g.save(); g.translate(cx, cy); g.rotate(ang);
      const r = T * 0.13, arm = T * 0.26;
      g.strokeStyle = '#8FA3B3'; g.lineWidth = 2;
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        g.beginPath(); g.moveTo(0, 0); g.lineTo(dx * arm, dy * arm); g.stroke();
        g.fillStyle = 'rgba(232,238,242,0.25)'; g.beginPath(); g.arc(dx * arm, dy * arm, r * 1.1, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#8FA3B3';
      }
      g.fillStyle = C.drone; g.beginPath(); g.roundRect(-T * 0.15, -T * 0.12, T * 0.3, T * 0.24, 5); g.fill();
      g.fillStyle = C.accent; g.beginPath(); g.moveTo(T * 0.24, 0); g.lineTo(T * 0.12, -T * 0.08); g.lineTo(T * 0.12, T * 0.08); g.closePath(); g.fill();
      g.restore();
    }
    interp() {
      const a = this.anim, k = Math.min(1, (performance.now() - a.t0) / a.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      let da = a.to.dir - a.from.dir; if (da > 2) da -= 4; if (da < -2) da += 4;
      return { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e, ang: (a.from.dir + da * e) * Math.PI / 2 };
    }
    // Reproduce los cuadros de una ejecución
    play(frames, speed, onStep) {
      return new Promise((resolve) => {
        let i = 1; this.stopped = false;
        const step = () => {
          if (this.stopped || i >= frames.length) { this.anim = null; resolve(); return; }
          const f = frames[i], prev = frames[i - 1];
          if (f.act === 'choque') { this.crash = { x: f.x + CFInterpreter.DIRS[f.dir][0], y: f.y + CFInterpreter.DIRS[f.dir][1] }; i++; onStep && onStep(f); step(); return; }
          const dur = speed;
          this.anim = { from: prev, to: f, t0: performance.now(), dur };
          onStep && onStep(f);
          setTimeout(() => {
            this.state = { x: f.x, y: f.y, dir: f.dir, batteries: f.batteries };
            if (f.act === 'avanzar') this.trail.push({ x: f.x, y: f.y });
            this.anim = null; i++; step();
          }, dur);
        };
        step();
      });
    }
    stop() { this.stopped = true; }
  }

  global.CFRenderer = Renderer;
})(window);
