/*
 * Editor de bloques de la ruta exploradora.
 * Cada bloque se traduce a Python: el estudiante ve en vivo el código equivalente,
 * que es el puente hacia el nivel 1 (código escrito).
 */
(function (global) {
  'use strict';

  const DEFS = {
    avanzar: { label: 'avanzar', cls: 'mov', py: 'avanzar()' },
    girar_izquierda: { label: 'girar ↺ izquierda', cls: 'mov', py: 'girar_izquierda()' },
    girar_derecha: { label: 'girar ↻ derecha', cls: 'mov', py: 'girar_derecha()' },
    recoger: { label: 'recoger batería', cls: 'act', py: 'recoger()' },
    repetir: { label: 'repetir', cls: 'loop', container: true },
    mientras_no_meta: { label: 'mientras no llegue a la meta', cls: 'loop', container: true },
    si_bateria: { label: 'si hay batería', cls: 'cond', container: true },
    si_libre: { label: 'si camino libre', cls: 'cond', container: true, hasElse: true }
  };

  let uid = 1;
  function make(type) {
    const b = { id: uid++, type };
    if (DEFS[type].container) b.body = [];
    if (type === 'repetir') b.n = 3;
    if (DEFS[type].hasElse) b.els = [];
    return b;
  }

  function count(list) {
    let c = 0;
    for (const b of list) {
      c++;
      if (b.body) c += count(b.body);
      if (b.els) c += count(b.els);
    }
    return c;
  }

  // Genera Python y un mapa línea → id de bloque
  function toPython(list) {
    const lines = []; const map = {};
    let loopVar = 0;
    function emit(text, id, ind) { lines.push('    '.repeat(ind) + text); map[lines.length] = id; }
    function walk(arr, ind) {
      if (!arr.length) { emit('pass', null, ind); return; }
      for (const b of arr) {
        const d = DEFS[b.type];
        if (b.type === 'repetir') {
          const v = ['i', 'j', 'k', 'm'][loopVar++ % 4];
          emit(`for ${v} in range(${b.n}):`, b.id, ind); walk(b.body, ind + 1);
        } else if (b.type === 'mientras_no_meta') {
          emit('while not en_meta():', b.id, ind); walk(b.body, ind + 1);
        } else if (b.type === 'si_bateria') {
          emit('if hay_bateria():', b.id, ind); walk(b.body, ind + 1);
        } else if (b.type === 'si_libre') {
          emit('if camino_libre():', b.id, ind); walk(b.body, ind + 1);
          emit('else:', b.id, ind); walk(b.els, ind + 1);
        } else emit(d.py, b.id, ind);
      }
    }
    walk(list, 0);
    return { code: lines.join('\n') + '\n', map };
  }

  class BlockEditor {
    constructor(paletteEl, programEl, onChange) {
      this.paletteEl = paletteEl; this.programEl = programEl; this.onChange = onChange;
      this.program = []; this.active = this.program; this.allowed = [];
    }
    setAllowed(types) {
      this.allowed = types;
      this.paletteEl.innerHTML = '';
      for (const t of types) {
        const d = DEFS[t];
        const el = document.createElement('button');
        el.className = `blk pal ${d.cls}`;
        el.textContent = d.label + (d.container ? ' …' : '');
        el.draggable = true;
        el.title = 'Haz clic o arrastra al programa';
        el.addEventListener('click', () => this.add(t, this.active));
        el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/cf-block', t); });
        this.paletteEl.appendChild(el);
      }
    }
    load(program) { this.program = program || []; this.active = this.program; this.render(); }
    clear() { this.program = []; this.active = this.program; this.render(); }
    add(type, target) {
      target.push(make(type));
      this.render();
    }
    findParent(list, id) {
      for (const b of list) {
        if (b.id === id) return list;
        for (const k of ['body', 'els']) if (b[k]) { const r = this.findParent(b[k], id); if (r) return r; }
      }
      return null;
    }
    render(highlightId) {
      const root = this.programEl;
      root.innerHTML = '';
      root.appendChild(this.renderList(this.program, true, highlightId));
      if (this.onChange) this.onChange();
    }
    renderList(list, isRoot, hl) {
      const wrap = document.createElement('div');
      wrap.className = 'blist' + (this.active === list ? ' active' : '') + (isRoot ? ' root' : '');
      wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.classList.contains('drop')) { e.stopPropagation(); this.active = list; this.render(); } });
      wrap.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); wrap.classList.add('over'); });
      wrap.addEventListener('dragleave', () => wrap.classList.remove('over'));
      wrap.addEventListener('drop', (e) => {
        e.preventDefault(); e.stopPropagation();
        const t = e.dataTransfer.getData('text/cf-block');
        if (t) { this.active = list; this.add(t, list); }
      });
      for (const b of list) wrap.appendChild(this.renderBlock(b, list, hl));
      const drop = document.createElement('div');
      drop.className = 'drop';
      drop.textContent = this.active === list ? '＋ los bloques nuevos llegan aquí' : '＋ clic para agregar aquí';
      wrap.appendChild(drop);
      return wrap;
    }
    renderBlock(b, list, hl) {
      const d = DEFS[b.type];
      const el = document.createElement('div');
      el.className = `blk ${d.cls}` + (b.id === hl ? ' running' : '');
      el.dataset.id = b.id;
      const head = document.createElement('div'); head.className = 'bhead';
      const lab = document.createElement('span'); lab.textContent = d.label; head.appendChild(lab);
      if (b.type === 'repetir') {
        const inp = document.createElement('input');
        inp.type = 'number'; inp.min = 1; inp.max = 20; inp.value = b.n; inp.className = 'bnum';
        inp.addEventListener('click', e => e.stopPropagation());
        inp.addEventListener('change', () => { b.n = Math.max(1, Math.min(20, parseInt(inp.value) || 1)); this.render(); });
        head.appendChild(inp);
        const v = document.createElement('span'); v.textContent = 'veces'; head.appendChild(v);
      }
      const tools = document.createElement('span'); tools.className = 'btools';
      const mk = (txt, title, fn) => { const x = document.createElement('button'); x.textContent = txt; x.title = title; x.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); tools.appendChild(x); };
      mk('↑', 'Subir', () => { const i = list.indexOf(b); if (i > 0) { list.splice(i, 1); list.splice(i - 1, 0, b); this.render(); } });
      mk('↓', 'Bajar', () => { const i = list.indexOf(b); if (i < list.length - 1) { list.splice(i, 1); list.splice(i + 1, 0, b); this.render(); } });
      mk('✕', 'Quitar', () => {
        const i = list.indexOf(b); list.splice(i, 1);
        if (this.active === b.body || this.active === b.els) this.active = this.program;
        this.render();
      });
      head.appendChild(tools);
      el.appendChild(head);
      if (d.container) {
        el.appendChild(this.renderList(b.body, false, hl));
        if (d.hasElse) {
          const s = document.createElement('div'); s.className = 'bhead sub'; s.textContent = 'si no'; el.appendChild(s);
          el.appendChild(this.renderList(b.els, false, hl));
        }
      }
      return el;
    }
    count() { return count(this.program); }
    python() { return toPython(this.program); }
  }

  global.CFBlocks = { BlockEditor, DEFS, toPython, count };
})(window);
