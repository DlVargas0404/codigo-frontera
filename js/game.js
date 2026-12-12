/*
 * Dibujo del mapa en 3D isométrico, estilo ilustrado (tema «Ciudad 3D de noche»).
 * Ciudad con edificios con volumen, árboles, jardines, río y un dron caricatura con faro.
 * Misma interfaz que antes: new CFRenderer(canvas) → setMap(mapa), resize(), play(frames, velocidad, onStep), stop().
 * Para cambiar los colores, edita CF_ISO.
 */
window.CF_ISO = { trazo: 2, contorno: '#0B0F24', cielo: ['#0E1430', '#1E2A5A'], estrellas: true, cesped: ['#2E5B4A', '#2A5444'], acera: '#3B4573', calle: '#232B4F', linea: '#FFC93C',
    agua: ['#1F4FA0', 'rgba(140,200,255,.8)'], fachadas: [['#5A6BB8', '#36427E', '#46549C'], ['#7A5AA8', '#4E3876', '#62488F'], ['#3F7F96', '#275566', '#33697E'], ['#9A6A8F', '#644560', '#7E5677']],
    tejas: [['#C24F6B', '#8C3249', '#A63F5A'], ['#3A5BB0', '#253E80', '#2F4C98']], azotea: ['#7C86B8', '#4E5888', '#636DA0'], tronco: '#4A3326', copa: ['#2F7A5A', '#4FA87E'],
    ventana: '#2A3366', ventanaOn: '#FFD86B', luces: .6, rastro: 'rgba(77,214,200,.85)', meta: '#4DD6C8', metaBase: '#18224A', bateria: '#FFC93C', choque: '#FF6B81',
    dron: ['#EEF2FF', '#B9C2E8'], visor: '#0B0F24', ojos: '#4DD6C8', luzAntena: '#FF6B81', faros: true, arboles: .25 };
(function (global) {
  'use strict';
  const P = global.CF_ISO; // paleta y opciones del diseño
  const hsh = (x, y, s) => { const v = Math.sin(x * 12.9898 + y * 78.233 + (s || 0) * 37.719) * 43758.5453; return v - Math.floor(v); };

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
      this.trail = [{ x: this.state.x, y: this.state.y }]; this.crash = null;
      // tipo de cada edificio, fijo por casilla
      this.tipos = {};
      for (let y = 0; y < this.world.h; y++) for (let x = 0; x < this.world.w; x++) {
        const r = hsh(x, y, 3);
        // un edificio alto no puede tapar una calle que esté detrás de él
        const libre = (dx, dy) => { const c = (this.world.rows[y + dy] || '')[x + dx]; return c && c !== '#' && c !== '~'; };
        const tapa = libre(-1, 0) || libre(0, -1) || libre(-1, -1) || libre(-2, 0) || libre(0, -2) || libre(-2, -1) || libre(-1, -2);
        const tapaCerca = libre(-1, 0) || libre(0, -1) || libre(-1, -1);
        this.tipos[x + ',' + y] = tapaCerca ? 'jardin' : r < (P.arboles || .3) ? 'arbol' : (tapaCerca ? 'jardin' : (tapa || r < .62 ? 'casa' : 'torre'));
      }
      this.resize();
    }
    resize() {
      if (!this.world) return;
      const W = this.world, box = this.cv.parentElement.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const maxW = box.width - 2, maxH = Math.max(260, box.height - 2);
      const n = W.w + W.h;
      this.tw = Math.max(18, Math.min(110, Math.floor(Math.min(maxW / (n / 2 + .3), maxH / (n / 4 + 1.3 + (P.isla ? .75 : .35))))));
      this.th = this.tw / 2;
      this.alto = this.tw * 1.25; // espacio arriba para edificios y el dron
      const w = Math.ceil(this.tw * (n / 2 + .3)), h = Math.ceil(this.th * n / 2 + this.alto + this.th * (P.isla ? 1.4 : .6));
      this.ox = this.tw * (W.h / 2 + .15); this.oy = this.alto;
      this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
      this.cv.width = w * dpr; this.cv.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.W = w; this.H = h;
      this.cv.parentElement.style.background = `linear-gradient(${P.cielo[0]}, ${P.cielo[1]})`;
    }
    // centro de la casilla (x, y) en pantalla
    pt(x, y) { return [this.ox + (x - y) * this.tw / 2, this.oy + (x + y) * this.th / 2 + this.th / 2]; }
    rombo(x, y, z, esc) {
      const g = this.ctx, [cx, cy] = this.pt(x, y), a = this.tw / 2 * (esc || 1), b = this.th / 2 * (esc || 1);
      g.beginPath(); g.moveTo(cx, cy - b - z); g.lineTo(cx + a, cy - z); g.lineTo(cx, cy + b - z); g.lineTo(cx - a, cy - z); g.closePath();
    }
    // caja con volumen: tapa clara, caras laterales con sombra
    caja(x, y, alto, col, esc, ventanas, z) {
      const g = this.ctx, [cx, cy0] = this.pt(x, y), a = this.tw / 2 * esc, b = this.th / 2 * esc, cy = cy0 - (z || 0);
      g.lineJoin = 'round'; g.lineWidth = P.trazo; g.strokeStyle = P.contorno;
      // cara izquierda
      g.fillStyle = col[1]; g.beginPath(); g.moveTo(cx - a, cy); g.lineTo(cx, cy + b); g.lineTo(cx, cy + b - alto); g.lineTo(cx - a, cy - alto); g.closePath(); g.fill(); g.stroke();
      // cara derecha
      g.fillStyle = col[2]; g.beginPath(); g.moveTo(cx + a, cy); g.lineTo(cx, cy + b); g.lineTo(cx, cy + b - alto); g.lineTo(cx + a, cy - alto); g.closePath(); g.fill(); g.stroke();
      if (ventanas) {
        const pisos = Math.max(1, Math.floor(alto / (this.th * .55)));
        for (let p = 0; p < pisos; p++) for (let k = 0; k < 2; k++) {
          const on = hsh(x * 7 + k, y * 3 + p, 9) < (P.luces || .35);
          g.fillStyle = on ? P.ventanaOn : P.ventana;
          const fy = cy - alto + (p + .35) * (alto / pisos), f = (k + .3) / 2.2;
          // izquierda
          g.beginPath(); g.moveTo(cx - a + a * f, fy + b * f); g.lineTo(cx - a + a * (f + .28), fy + b * (f + .28)); g.lineTo(cx - a + a * (f + .28), fy + b * (f + .28) + alto / pisos * .38); g.lineTo(cx - a + a * f, fy + b * f + alto / pisos * .38); g.fill();
          // derecha
          g.beginPath(); g.moveTo(cx + a - a * f, fy + b * f); g.lineTo(cx + a - a * (f + .28), fy + b * (f + .28)); g.lineTo(cx + a - a * (f + .28), fy + b * (f + .28) + alto / pisos * .38); g.lineTo(cx + a - a * f, fy + b * f + alto / pisos * .38); g.fill();
        }
      }
      // tapa
      g.fillStyle = col[0]; g.beginPath(); g.moveTo(cx, cy - b - alto); g.lineTo(cx + a, cy - alto); g.lineTo(cx, cy + b - alto); g.lineTo(cx - a, cy - alto); g.closePath(); g.fill(); g.stroke();
    }
    techo(x, y, base, col, esc) { // techo a dos aguas
      const g = this.ctx, [cx, cy] = this.pt(x, y), a = this.tw / 2 * esc, b = this.th / 2 * esc, hR = this.th * .75;
      g.lineWidth = P.trazo; g.strokeStyle = P.contorno; g.lineJoin = 'round';
      g.fillStyle = col[1]; g.beginPath(); g.moveTo(cx - a, cy - base); g.lineTo(cx, cy + b - base); g.lineTo(cx + a / 2, cy + b / 2 - base - hR); g.lineTo(cx - a / 2, cy - b / 2 - base - hR); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = col[0]; g.beginPath(); g.moveTo(cx + a, cy - base); g.lineTo(cx, cy - b - base); g.lineTo(cx - a / 2, cy - b / 2 - base - hR); g.lineTo(cx + a / 2, cy + b / 2 - base - hR); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = col[2]; g.beginPath(); g.moveTo(cx, cy + b - base); g.lineTo(cx + a, cy - base); g.lineTo(cx + a / 2, cy + b / 2 - base - hR); g.closePath(); g.fill(); g.stroke();
    }
    arbol(x, y, t) {
      const g = this.ctx, [cx, cy] = this.pt(x, y), s = this.tw;
      const sway = Math.sin(t / 40 + x + y) * s * .01;
      for (const [dx, dy, r] of [[-.17, .02, .2], [.16, .04, .18], [0, -.06, .24]]) {
        const X = cx + dx * s, Y = cy + dy * s * .5;
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(X + s * .04, Y + s * .03, s * r * .9, s * r * .45, 0, 0, 7); g.fill();
        g.fillStyle = P.tronco; g.fillRect(X - s * .025, Y - s * .16, s * .05, s * .17);
        g.lineWidth = P.trazo; g.strokeStyle = P.contorno;
        g.fillStyle = P.copa[0]; g.beginPath(); g.arc(X + sway, Y - s * .26, s * r, 0, 7); g.fill(); g.stroke();
        g.fillStyle = P.copa[1]; g.beginPath(); g.arc(X - s * r * .3 + sway, Y - s * .26 - s * r * .3, s * r * .45, 0, 7); g.fill();
      }
    }
    draw() {
      if (!this.world) return;
      const g = this.ctx, W = this.world, t = this.t, tw = this.tw, th = this.th;
      // cielo / fondo
      const bg = g.createLinearGradient(0, 0, 0, this.H); bg.addColorStop(0, P.cielo[0]); bg.addColorStop(1, P.cielo[1]);
      g.fillStyle = bg; g.fillRect(0, 0, this.W, this.H);
      if (P.estrellas) for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,255,255,${.3 + .5 * Math.abs(Math.sin(t / 40 + k))})`; g.fillRect(hsh(k, 1) * this.W, hsh(k, 2) * this.H * .5, 1.5, 1.5); }
      if (P.nubes) for (let k = 0; k < 4; k++) { const x0 = ((hsh(k, 5) * this.W + t * (.15 + k * .05)) % (this.W + 120)) - 60, y0 = this.H * (.06 + hsh(k, 6) * .18); g.fillStyle = P.nubes; for (const [dx, r] of [[0, 18], [20, 24], [44, 16]]) { g.beginPath(); g.arc(x0 + dx, y0, r * tw / 70, 0, 7); g.fill(); } }
      // isla flotante: base de tierra
      if (P.isla) {
        const [ax, ay] = this.pt(0, 0), [bx, by] = this.pt(W.w - 1, 0), [cx2, cy2] = this.pt(W.w - 1, W.h - 1), [dx2, dy2] = this.pt(0, W.h - 1);
        const prof = th * 1.1;
        g.fillStyle = P.isla[1]; g.beginPath(); g.moveTo(dx2 - tw / 2, dy2); g.lineTo(cx2, cy2 + th / 2); g.lineTo(cx2, cy2 + th / 2 + prof); g.lineTo(dx2 - tw / 2, dy2 + prof * .6); g.closePath(); g.fill();
        g.fillStyle = P.isla[2]; g.beginPath(); g.moveTo(cx2, cy2 + th / 2); g.lineTo(bx + tw / 2, by); g.lineTo(bx + tw / 2, by + prof * .6); g.lineTo(cx2, cy2 + th / 2 + prof); g.closePath(); g.fill();
        g.strokeStyle = P.contorno; g.lineWidth = P.trazo; g.beginPath(); g.moveTo(dx2 - tw / 2, dy2 + prof * .6); g.lineTo(cx2, cy2 + th / 2 + prof); g.lineTo(bx + tw / 2, by + prof * .6); g.stroke();
      }
      // suelo
      for (let s = 0; s < W.w + W.h; s++) for (let x = 0; x < W.w; x++) {
        const y = s - x; if (y < 0 || y >= W.h) continue;
        const c = W.rows[y][x];
        if (c === '~') {
          this.rombo(x, y, -th * .12); g.fillStyle = P.agua[0]; g.fill();
          const [cx, cy] = this.pt(x, y); const o = Math.sin(t / 18 + x * 1.3 + y) * tw * .12;
          g.strokeStyle = P.agua[1]; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - tw * .18 + o, cy + th * .02); g.lineTo(cx - tw * .02 + o, cy + th * .02); g.stroke();
          g.beginPath(); g.moveTo(cx + tw * .06 - o, cy + th * .2); g.lineTo(cx + tw * .2 - o, cy + th * .2); g.stroke();
        } else if (c === '#') {
          this.rombo(x, y, 0); g.fillStyle = P.cesped[(x + y) % 2]; g.fill();
        } else {
          this.rombo(x, y, 0); g.fillStyle = P.acera; g.fill();
          this.rombo(x, y, 0, .8); g.fillStyle = P.calle; g.fill();
          const [cx, cy] = this.pt(x, y);
          g.fillStyle = P.linea; g.beginPath(); g.ellipse(cx, cy, tw * .05, th * .05, 0, 0, 7); g.fill();
        }
      }
      // rastro sobre el suelo
      g.strokeStyle = P.rastro; g.lineWidth = Math.max(3, tw * .07); g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); this.trail.forEach((q, i) => { const [X, Y] = this.pt(q.x, q.y); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke();
      // objetos ordenados por profundidad
      const objs = [];
      for (let y = 0; y < W.h; y++) for (let x = 0; x < W.w; x++) if (W.rows[y][x] === '#') objs.push({ d: x + y, f: () => this.edificio(x, y, t) });
      objs.push({ d: W.goal.x + W.goal.y - .1, f: () => this.meta(W.goal.x, W.goal.y, t) });
      for (const k of this.state.batteries) { const [bx, by] = k.split(',').map(Number); objs.push({ d: bx + by + .1, f: () => this.bateria(bx, by, t) }); }
      const s = this.anim ? this.interp() : this.state;
      objs.push({ d: s.x + s.y + .3, f: () => this.dron(s, t) });
      objs.sort((a, b) => a.d - b.d).forEach(o => o.f());
      if (this.crash) { const [cx, cy] = this.pt(this.crash.x, this.crash.y); g.strokeStyle = P.choque; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, tw * .4 + Math.sin(t / 6) * 2, th * .4 + Math.sin(t / 6), 0, 0, 7); g.stroke(); }
    }
    edificio(x, y, t) {
      const tipo = this.tipos[x + ',' + y], th = this.th, r = hsh(x, y, 4);
      if (tipo === 'arbol') return this.arbol(x, y, t);
      if (tipo === 'jardin') { // jardín bajo: arbustos y flores, no tapa la calle
        const g = this.ctx, [cx, cy] = this.pt(x, y), s = this.tw;
        for (const [dx, dy] of [[-.14, -.02], [.12, .03], [0, .1]]) { g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(cx + dx * s + 2, cy + dy * s * .5 + 2, s * .09, s * .045, 0, 0, 7); g.fill(); g.fillStyle = P.copa[0]; g.lineWidth = P.trazo; g.strokeStyle = P.contorno; g.beginPath(); g.arc(cx + dx * s, cy + dy * s * .5 - s * .04, s * .08, 0, 7); g.fill(); g.stroke(); }
        for (let k = 0; k < 4; k++) { g.fillStyle = P.flores ? P.flores[k % P.flores.length] : ['#FF6B8A', '#FFD34E', '#FFFFFF'][k % 3]; g.beginPath(); g.arc(cx + (hsh(x, y, k) - .5) * s * .5, cy + (hsh(y, x, k) - .5) * s * .22, s * .022, 0, 7); g.fill(); }
        return;
      }
      const col = P.fachadas[Math.floor(r * P.fachadas.length)];
      if (tipo === 'casa') { const h = th * .8; this.caja(x, y, h, col, .78, true); this.techo(x, y, h, P.tejas[Math.floor(hsh(y, x, 2) * P.tejas.length)], .78); }
      else { const h = th * (1.3 + r * 1.1); this.caja(x, y, h, col, .72, true); if (r > .75) this.caja(x, y, th * .3, P.azotea, .3, false, h); }
    }
    meta(x, y, t) {
      const g = this.ctx, [cx, cy] = this.pt(x, y), tw = this.tw, th = this.th;
      g.lineWidth = P.trazo; g.strokeStyle = P.contorno;
      g.fillStyle = P.metaBase; g.beginPath(); g.ellipse(cx, cy, tw * .36, th * .36, 0, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = P.meta; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, tw * .28, th * .28, 0, 0, 7); g.stroke();
      g.save(); g.translate(cx, cy); g.scale(1, .5); g.fillStyle = P.meta; g.font = `800 ${tw * .3}px Fredoka, "Baloo 2", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 0, 2); g.restore();
      const a = (t % 90) / 90; g.strokeStyle = P.meta; g.globalAlpha = 1 - a; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, tw * (.3 + a * .25), th * (.3 + a * .25), 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    bateria(x, y, t) {
      const g = this.ctx, [cx, cy0] = this.pt(x, y), tw = this.tw, fl = Math.sin(t / 12 + x) * tw * .03, cy = cy0 - tw * .2 + fl;
      g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(cx, cy0, tw * .1, tw * .05, 0, 0, 7); g.fill();
      g.lineWidth = P.trazo; g.strokeStyle = P.contorno;
      g.fillStyle = P.bateria; g.beginPath(); g.roundRect(cx - tw * .08, cy - tw * .12, tw * .16, tw * .22, tw * .04); g.fill(); g.stroke();
      g.fillStyle = P.contorno; g.fillRect(cx - tw * .03, cy - tw * .15, tw * .06, tw * .03);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx + tw * .015, cy - tw * .08); g.lineTo(cx - tw * .04, cy + tw * .005); g.lineTo(cx, cy + tw * .005); g.lineTo(cx - tw * .015, cy + tw * .07); g.lineTo(cx + tw * .04, cy - tw * .015); g.lineTo(cx, cy - tw * .015); g.closePath(); g.fill();
    }
    // Dron caricatura: cuerpo redondo, ojos que miran hacia donde va, hélices girando y sombra en el piso
    dron(s, t) {
      const g = this.ctx, tw = this.tw, [cx, cy0] = this.pt(s.x, s.y);
      const ang = s.ang !== undefined ? s.ang : s.dir * Math.PI / 2;
      const bob = Math.sin(t / 9) * tw * .025, cy = cy0 - tw * .42 + bob;
      // dirección en pantalla
      const dxg = Math.cos(ang), dyg = Math.sin(ang);
      const vx = (dxg - dyg) * .5, vy = (dxg + dyg) * .25;
      g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(cx, cy0, tw * .2, tw * .09, 0, 0, 7); g.fill();
      g.lineWidth = P.trazo; g.strokeStyle = P.contorno; g.lineJoin = 'round';
      // brazos y hélices
      for (const [ax, ay] of [[-.24, -.08], [.24, -.08], [-.2, .05], [.2, .05]]) {
        g.strokeStyle = P.contorno; g.lineWidth = Math.max(2, tw * .03); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + ax * tw, cy + ay * tw - tw * .04); g.stroke();
        const sp = (t * .9 + ax * 10) % (Math.PI * 2);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(cx + ax * tw, cy + ay * tw - tw * .06, tw * .11, tw * .035, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(40,40,60,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + ax * tw - Math.cos(sp) * tw * .1, cy + ay * tw - tw * .06 - Math.sin(sp) * tw * .03); g.lineTo(cx + ax * tw + Math.cos(sp) * tw * .1, cy + ay * tw - tw * .06 + Math.sin(sp) * tw * .03); g.stroke();
      }
      // cuerpo
      g.lineWidth = P.trazo; g.strokeStyle = P.contorno;
      g.fillStyle = P.dron[0]; g.beginPath(); g.ellipse(cx, cy, tw * .17, tw * .14, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = P.dron[1]; g.beginPath(); g.ellipse(cx, cy + tw * .05, tw * .14, tw * .06, 0, 0, Math.PI); g.fill();
      // antena
      g.strokeStyle = P.contorno; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - tw * .14); g.lineTo(cx, cy - tw * .22); g.stroke();
      g.fillStyle = (Math.floor(t / 20) % 2) ? P.luzAntena : '#ffffff'; g.beginPath(); g.arc(cx, cy - tw * .23, tw * .03, 0, 7); g.fill(); g.stroke();
      // visor y ojos
      g.fillStyle = P.visor; g.beginPath(); g.ellipse(cx + vx * tw * .05, cy - tw * .015, tw * .12, tw * .07, 0, 0, 7); g.fill();
      const parp = (t % 160) < 6 ? .15 : 1;
      for (const k of [-1, 1]) {
        const ex = cx + k * tw * .045 + vx * tw * .07, ey = cy - tw * .015 + vy * tw * .07;
        g.fillStyle = P.ojos; g.beginPath(); g.ellipse(ex, ey, tw * .025, tw * .032 * parp, 0, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + tw * .008, ey - tw * .01, tw * .008, 0, 7); g.fill();
      }
      if (P.faros) { g.fillStyle = 'rgba(255,240,170,.18)'; g.beginPath(); g.moveTo(cx, cy0); g.ellipse(cx + vx * tw * .5, cy0 + vy * tw * .5, tw * .25, tw * .12, 0, 0, 7); g.fill(); }
    }
    interp() {
      const a = this.anim, k = Math.min(1, (performance.now() - a.t0) / a.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      let da = a.to.dir - a.from.dir; if (da > 2) da -= 4; if (da < -2) da += 4;
      return { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e, ang: (a.from.dir + da * e) * Math.PI / 2 };
    }
    play(frames, speed, onStep) {
      return new Promise((resolve) => {
        let i = 1; this.stopped = false;
        const step = () => {
          if (this.stopped || i >= frames.length) { this.anim = null; resolve(); return; }
          const f = frames[i], prev = frames[i - 1];
          if (f.act === 'choque') { this.crash = { x: f.x + CFInterpreter.DIRS[f.dir][0], y: f.y + CFInterpreter.DIRS[f.dir][1] }; i++; onStep && onStep(f); step(); return; }
          this.anim = { from: prev, to: f, t0: performance.now(), dur: speed };
          onStep && onStep(f);
          setTimeout(() => {
            this.state = { x: f.x, y: f.y, dir: f.dir, batteries: f.batteries };
            if (f.act === 'avanzar') this.trail.push({ x: f.x, y: f.y });
            this.anim = null; i++; step();
          }, speed);
        };
        step();
      });
    }
    stop() { this.stopped = true; }
  }
  global.CFRenderer = Renderer;
})(window);
