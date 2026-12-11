/*
 * Intérprete de un subconjunto de Python para «Código Frontera».
 * Ejecuta el programa del estudiante en un mundo simulado, con límite de pasos
 * (ejecución segura: sin red, sin disco, sin ciclos infinitos) y mensajes de error en español claro.
 */
(function (global) {
  'use strict';

  class CFError extends Error {
    constructor(msg, line, kind) {
      super(msg);
      this.line = line || null;
      this.kind = kind || 'sintaxis';
    }
  }

  const BUILTINS = ['avanzar', 'girar_izquierda', 'girar_derecha', 'recoger', 'camino_libre', 'hay_bateria', 'en_meta', 'print', 'range', 'len',
    'sum', 'max', 'min', 'sorted', 'str', 'int', 'abs', 'round'];
  const KEYWORDS = ['for', 'in', 'while', 'if', 'elif', 'else', 'def', 'class', 'pass', 'break', 'continue', 'and', 'or', 'not', 'True', 'False', 'None', 'return'];

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0)));
    for (let j = 1; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++)
      for (let j = 1; j <= n; j++)
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[m][n];
  }

  function suggest(name, candidates) {
    let best = null, bd = 99;
    for (const c of candidates) {
      const d = levenshtein(name.toLowerCase(), c.toLowerCase());
      if (d < bd) { bd = d; best = c; }
    }
    return bd <= Math.max(2, Math.floor(name.length / 3)) ? best : null;
  }

  // ---------------- Tokenizador de expresiones ----------------
  function tokenize(src, line) {
    const toks = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      if (/[0-9]/.test(c)) {
        let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++;
        toks.push({ t: 'num', v: parseFloat(src.slice(i, j)) }); i = j; continue;
      }
      if (/[A-Za-z_áéíóúñÁÉÍÓÚÑ]/.test(c)) {
        let j = i; while (j < src.length && /[A-Za-z0-9_áéíóúñÁÉÍÓÚÑ]/.test(src[j])) j++;
        const w = src.slice(i, j);
        toks.push({ t: KEYWORDS.includes(w) ? 'kw' : 'name', v: w }); i = j; continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1; while (j < src.length && src[j] !== c) j++;
        if (j >= src.length) throw new CFError('Falta cerrar las comillas del texto.', line);
        toks.push({ t: 'str', v: src.slice(i + 1, j) }); i = j + 1; continue;
      }
      const two = src.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '//', '+=', '-=', '*='].includes(two)) { toks.push({ t: 'op', v: two }); i += 2; continue; }
      if ('+-*/%<>()=,:[]{}.'.includes(c)) { toks.push({ t: 'op', v: c }); i++; continue; }
      throw new CFError(`El símbolo «${c}» no se reconoce.`, line);
    }
    return toks;
  }

  // ---------------- Parser de expresiones (descenso recursivo) ----------------
  function parseExpr(toks, line) {
    let p = 0;
    const peek = () => toks[p];
    const eat = (v) => { const t = toks[p]; if (!t || t.v !== v) throw new CFError(`Se esperaba «${v}».`, line); p++; return t; };
    function orE() { let l = andE(); while (peek() && peek().v === 'or') { p++; l = { k: 'bin', op: 'or', l, r: andE() }; } return l; }
    function andE() { let l = notE(); while (peek() && peek().v === 'and') { p++; l = { k: 'bin', op: 'and', l, r: notE() }; } return l; }
    function notE() { if (peek() && peek().v === 'not') { p++; return { k: 'not', e: notE() }; } return cmp(); }
    function cmp() {
      let l = add();
      for (;;) {
        const t = peek(); if (!t) break;
        if (['==', '!=', '<', '>', '<=', '>='].includes(t.v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: add() }; continue; }
        if (t.v === 'in') { p++; l = { k: 'bin', op: 'in', l, r: add() }; continue; }
        if (t.v === 'not' && toks[p + 1] && toks[p + 1].v === 'in') { p += 2; l = { k: 'bin', op: 'not in', l, r: add() }; continue; }
        break;
      }
      return l;
    }
    function add() { let l = mul(); while (peek() && ['+', '-'].includes(peek().v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: mul() }; } return l; }
    function mul() { let l = un(); while (peek() && ['*', '/', '//', '%'].includes(peek().v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: un() }; } return l; }
    function un() { if (peek() && peek().v === '-') { p++; return { k: 'neg', e: un() }; } return prim(); }
    function args() {
      p++; const out = [];
      if (peek() && peek().v !== ')') { out.push(orE()); while (peek() && peek().v === ',') { p++; out.push(orE()); } }
      if (!peek() || peek().v !== ')') throw new CFError('Falta cerrar un paréntesis «)».', line);
      p++; return out;
    }
    // después de un valor pueden venir [índice], .atributo o .método(...)
    function postfix(node) {
      for (;;) {
        const t = peek(); if (!t) return node;
        if (t.v === '[') { p++; const idx = orE(); eat(']'); node = { k: 'idx', obj: node, idx }; continue; }
        if (t.v === '.') {
          p++; const n = peek();
          if (!n || n.t !== 'name') throw new CFError('Después de «.» va el nombre de un atributo o método, por ejemplo lista.append(3).', line);
          p++;
          if (peek() && peek().v === '(') node = { k: 'mcall', obj: node, name: n.v, args: args() };
          else node = { k: 'attr', obj: node, name: n.v };
          continue;
        }
        return node;
      }
    }
    function prim() {
      const t = peek();
      if (!t) throw new CFError('La expresión está incompleta.', line);
      if (t.t === 'num') { p++; return postfix({ k: 'num', v: t.v }); }
      if (t.t === 'str') { p++; return postfix({ k: 'str', v: t.v }); }
      if (t.v === 'True' || t.v === 'False') { p++; return { k: 'num', v: t.v === 'True' }; }
      if (t.v === 'None') { p++; return { k: 'num', v: null }; }
      if (t.v === '(') { p++; const e = orE(); eat(')'); return postfix(e); }
      if (t.v === '[') {
        p++; const items = [];
        if (peek() && peek().v !== ']') { items.push(orE()); while (peek() && peek().v === ',') { p++; if (peek() && peek().v === ']') break; items.push(orE()); } }
        eat(']'); return postfix({ k: 'list', items });
      }
      if (t.v === '{') {
        p++; const pairs = [];
        while (peek() && peek().v !== '}') {
          const key = orE(); eat(':'); pairs.push([key, orE()]);
          if (peek() && peek().v === ',') p++; else break;
        }
        eat('}'); return postfix({ k: 'dict', pairs });
      }
      if (t.t === 'name') {
        p++;
        if (peek() && peek().v === '(') return postfix({ k: 'call', name: t.v, args: args() });
        return postfix({ k: 'var', name: t.v });
      }
      throw new CFError(`No se esperaba «${t.v}» en esta posición.`, line);
    }
    const e = orE();
    if (p < toks.length) {
      const t = toks[p];
      if (t.v === '=') throw new CFError('Para comparar se usa «==», no «=».', line);
      throw new CFError(`Sobra «${t.v}» al final de la línea.`, line);
    }
    return e;
  }

  // ---------------- Parser de sentencias por indentación ----------------
  function parseProgram(src) {
    const raw = src.replace(/\t/g, '    ').split('\n');
    const lines = [];
    raw.forEach((text, idx) => {
      const stripped = text.replace(/#.*$/, '');
      if (stripped.trim() === '') return;
      const ind = stripped.match(/^ */)[0].length;
      lines.push({ ind, text: stripped.trim(), n: idx + 1 });
    });
    let i = 0;
    function block(ind) {
      const out = [];
      while (i < lines.length && lines[i].ind === ind) out.push(stmt(ind));
      if (i < lines.length && lines[i].ind > ind) throw new CFError('Esta línea tiene más sangría de la esperada. Revisa los espacios al inicio.', lines[i].n, 'indentacion');
      return out;
    }
    function body(header) {
      i++;
      if (i >= lines.length || lines[i].ind <= header.ind)
        throw new CFError(`Después de «${header.text}» debe venir al menos una línea con sangría (4 espacios).`, header.n, 'indentacion');
      return block(lines[i].ind);
    }
    function needColon(L, kw) {
      if (!L.text.endsWith(':')) throw new CFError(`Falta «:» al final de la línea que empieza con «${kw}».`, L.n);
      return L.text.slice(0, -1).trim();
    }
    function stmt(ind) {
      const L = lines[i];
      const t = L.text;
      const kw = (t.match(/^[A-Za-z_]+/) || [''])[0];
      if (kw === 'for') {
        const h = needColon(L, 'for');
        const m = h.match(/^for\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+in\s+(.+)$/);
        if (!m) throw new CFError('Un ciclo se escribe así: for i in range(4):', L.n);
        const iter = parseExpr(tokenize(m[2], L.n), L.n);
        const vars = m[1].split(',').map(x => x.trim());
        return { k: 'for', v: vars[0], vars, iter, body: body(L), n: L.n };
      }
      if (kw === 'while') {
        const h = needColon(L, 'while');
        return { k: 'while', cond: parseExpr(tokenize(h.slice(5), L.n), L.n), body: body(L), n: L.n };
      }
      if (kw === 'if') {
        const h = needColon(L, 'if');
        const node = { k: 'if', branches: [{ cond: parseExpr(tokenize(h.slice(2), L.n), L.n), body: body(L) }], els: null, n: L.n };
        while (i < lines.length && lines[i].ind === ind && /^elif\b/.test(lines[i].text)) {
          const E = lines[i]; const eh = needColon(E, 'elif');
          node.branches.push({ cond: parseExpr(tokenize(eh.slice(4), E.n), E.n), body: body(E) });
        }
        if (i < lines.length && lines[i].ind === ind && /^else\b/.test(lines[i].text)) {
          const E = lines[i]; needColon(E, 'else'); node.els = body(E);
        }
        return node;
      }
      if (kw === 'elif' || kw === 'else') throw new CFError(`«${kw}» debe ir justo después de un bloque «if» con la misma sangría.`, L.n);
      if (kw === 'def') {
        const h = needColon(L, 'def');
        const m = h.match(/^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)$/);
        if (!m) throw new CFError('Una función se define así: def nombre():', L.n);
        const params = m[2].split(',').map(s => s.trim()).filter(Boolean);
        return { k: 'def', name: m[1], params, body: body(L), n: L.n };
      }
      if (kw === 'class') {
        const h = needColon(L, 'class');
        const m = h.match(/^class\s+([A-Za-z_]\w*)\s*(\(\s*\))?$/);
        if (!m) throw new CFError('Una clase se define así: class Robot:', L.n);
        const cuerpo = body(L);
        const methods = {};
        cuerpo.forEach(st => {
          if (st.k === 'def') { if (!st.params.length) throw new CFError(`El método «${st.name}» debe recibir «self» como primer parámetro: def ${st.name}(self):`, st.n); methods[st.name] = st; }
          else if (st.k !== 'pass') throw new CFError('Dentro de una clase solo van métodos definidos con def.', st.n);
        });
        return { k: 'class', name: m[1], methods, n: L.n };
      }
      if (t === 'pass') { i++; return { k: 'pass', n: L.n }; }
      if (t === 'break') { i++; return { k: 'break', n: L.n }; }
      if (t === 'continue') { i++; return { k: 'continue', n: L.n }; }
      if (kw === 'return') { i++; const rest = t.slice(6).trim(); return { k: 'return', e: rest ? parseExpr(tokenize(rest, L.n), L.n) : null, n: L.n }; }
      const toks = tokenize(t, L.n);
      // asignación: busca «=», «+=», «-=» o «*=» fuera de paréntesis y corchetes
      let depth = 0, ai = -1;
      for (let k = 0; k < toks.length; k++) {
        const v = toks[k].t === 'op' ? toks[k].v : null;
        if (v === '(' || v === '[' || v === '{') depth++;
        else if (v === ')' || v === ']' || v === '}') depth--;
        else if (depth === 0 && ['=', '+=', '-=', '*='].includes(v)) { ai = k; break; }
      }
      if (ai > 0) {
        i++;
        const target = parseExpr(toks.slice(0, ai), L.n);
        if (!['var', 'idx', 'attr'].includes(target.k)) throw new CFError('A la izquierda del «=» va el nombre de una variable, por ejemplo: total = 0', L.n);
        if (ai === toks.length - 1) throw new CFError('Después del «=» falta el valor.', L.n);
        return { k: 'assign', target, name: target.k === 'var' ? target.name : null, op: toks[ai].v, e: parseExpr(toks.slice(ai + 1), L.n), n: L.n };
      }
      if (ai === 0) throw new CFError('A la izquierda del «=» falta el nombre de la variable.', L.n);
      if (/^(for|while|if)\w/.test(t) || /^(for|while|if)\(/.test(t)) throw new CFError('Falta un espacio después de la palabra clave.', L.n);
      i++;
      const e = parseExpr(toks, L.n);
      if (e.k === 'var') {
        if (BUILTINS.includes(e.name)) throw new CFError(`Para usar «${e.name}» hay que llamarla con paréntesis: ${e.name}()`, L.n);
      }
      return { k: 'expr', e, n: L.n };
    }
    const prog = block(0);
    if (i < lines.length) throw new CFError('Esta línea tiene una sangría que no coincide con ningún bloque.', lines[i].n, 'indentacion');
    return prog;
  }

  // ---------------- Mundo simulado ----------------
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // E, S, O, N
  const DIR_NAMES = ['este', 'sur', 'oeste', 'norte'];

  function makeWorld(map) {
    const rows = map.grid.map(r => r.split(''));
    let start = null; const batteries = new Set(); let goal = null;
    rows.forEach((r, y) => r.forEach((c, x) => {
      if (c === 'S') { start = { x, y }; rows[y][x] = '.'; }
      if (c === 'B') { batteries.add(x + ',' + y); rows[y][x] = '.'; }
      if (c === 'M') { goal = { x, y }; rows[y][x] = '.'; }
    }));
    return { rows, w: rows[0].length, h: rows.length, x: start.x, y: start.y, dir: map.dir || 0, batteries, collected: 0, goal, totalBatteries: batteries.size };
  }

  function blocked(W, x, y) { return x < 0 || y < 0 || x >= W.w || y >= W.h || W.rows[y][x] !== '.'; }

  // ---------------- valores al estilo de Python ----------------
  class PyObj { constructor(cls) { this.cls = cls; this.a = {}; } }
  const esDict = (v) => v instanceof Map;
  function tipo(v) {
    if (v === null || v === undefined) return 'None';
    if (typeof v === 'boolean') return 'bool';
    if (typeof v === 'number') return Number.isInteger(v) ? 'número entero' : 'número decimal';
    if (typeof v === 'string') return 'texto';
    if (Array.isArray(v)) return 'lista';
    if (esDict(v)) return 'diccionario';
    if (v instanceof PyObj) return 'objeto ' + v.cls.name;
    return 'valor';
  }
  function repr(v) {
    if (typeof v === 'string') return "'" + v + "'";
    return pyStr(v);
  }
  function pyStr(v) {
    if (v === null || v === undefined) return 'None';
    if (v === true) return 'True';
    if (v === false) return 'False';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e10) / 1e10);
    if (Array.isArray(v)) return '[' + v.map(repr).join(', ') + ']';
    if (esDict(v)) return '{' + [...v].map(([k, x]) => repr(k) + ': ' + repr(x)).join(', ') + '}';
    if (v instanceof PyObj) return `<objeto ${v.cls.name}>`;
    return String(v);
  }
  function igual(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
    return a === b;
  }
  // datos de un mapa (objetos JSON) → valores de Python (diccionarios como Map)
  function aPython(v) {
    if (Array.isArray(v)) return v.map(aPython);
    if (v && typeof v === 'object') return new Map(Object.entries(v).map(([k, x]) => [k, aPython(x)]));
    return v;
  }

  function run(src, map, opts) {
    opts = opts || {};
    const MAX_OPS = opts.maxOps || 20000;
    const MAX_MOVES = opts.maxMoves || 200;
    const prog = parseProgram(src);
    const W = makeWorld(map);
    const frames = [{ x: W.x, y: W.y, dir: W.dir, batteries: [...W.batteries], act: 'inicio', line: null }];
    const out = [];
    const funcs = {}, classes = {};
    let depth = 0;
    let ops = 0, moves = 0;
    const BRK = { brk: true }, CNT = { cnt: true };
    class Ret { constructor(v) { this.v = v; } }

    function tick(line) {
      if (++ops > MAX_OPS) throw new CFError('El programa dio demasiadas vueltas y se detuvo (posible ciclo infinito). Revisa que la condición del «while» cambie en algún momento.', line, 'ejecucion');
    }
    function frame(act, line) { frames.push({ x: W.x, y: W.y, dir: W.dir, batteries: [...W.batteries], act, line }); }

    const actions = {
      avanzar(args, line) {
        const n = args.length ? args[0] : 1;
        for (let k = 0; k < n; k++) {
          const [dx, dy] = DIRS[W.dir];
          const nx = W.x + dx, ny = W.y + dy;
          if (++moves > MAX_MOVES) throw new CFError('El dron se quedó sin energía: demasiados movimientos.', line, 'ejecucion');
          if (blocked(W, nx, ny)) {
            frame('choque', line);
            const what = nx < 0 || ny < 0 || nx >= W.w || ny >= W.h ? 'el borde del mapa' : (W.rows[ny][nx] === '~' ? 'el río' : 'un edificio');
            const e = new CFError(`El dron iba a chocar con ${what} al avanzar hacia el ${DIR_NAMES[W.dir]}.`, line, 'choque');
            e.at = { x: W.x, y: W.y, dir: W.dir };
            throw e;
          }
          W.x = nx; W.y = ny; frame('avanzar', line);
        }
      },
      girar_izquierda(a, line) { W.dir = (W.dir + 3) % 4; frame('girar', line); },
      girar_derecha(a, line) { W.dir = (W.dir + 1) % 4; frame('girar', line); },
      recoger(a, line) {
        const k = W.x + ',' + W.y;
        if (!W.batteries.has(k)) throw new CFError('Aquí no hay batería para recoger.', line, 'ejecucion');
        W.batteries.delete(k); W.collected++; frame('recoger', line);
      },
      camino_libre() { const [dx, dy] = DIRS[W.dir]; return !blocked(W, W.x + dx, W.y + dy); },
      hay_bateria() { return W.batteries.has(W.x + ',' + W.y); },
      en_meta() { return W.x === W.goal.x && W.y === W.goal.y; },
      print(args) { out.push(args.map(pyStr).join(' ')); },
      range(args, line) {
        if (args.length === 1) return Array.from({ length: Math.max(0, Math.floor(args[0])) }, (_, i) => i);
        if (args.length === 2) return Array.from({ length: Math.max(0, Math.floor(args[1] - args[0])) }, (_, i) => i + args[0]);
        throw new CFError('range() recibe uno o dos números, por ejemplo range(4).', line);
      },
      len(args, line) {
        const v = args[0];
        if (typeof v === 'string' || Array.isArray(v)) return v.length;
        if (esDict(v)) return v.size;
        throw new CFError(`len() necesita una lista, un texto o un diccionario, no un ${tipo(v)}.`, line);
      },
      sum(args, line) { const l = lista(args[0], 'sum', line); return l.reduce((a, b) => a + num(b, 'sum', line), 0); },
      max(args, line) { const l = args.length === 1 ? lista(args[0], 'max', line) : args; if (!l.length) throw new CFError('max() no funciona con una lista vacía.', line, 'ejecucion'); return l.reduce((a, b) => (b > a ? b : a)); },
      min(args, line) { const l = args.length === 1 ? lista(args[0], 'min', line) : args; if (!l.length) throw new CFError('min() no funciona con una lista vacía.', line, 'ejecucion'); return l.reduce((a, b) => (b < a ? b : a)); },
      sorted(args, line) { return lista(args[0], 'sorted', line).slice().sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); },
      str(args) { return pyStr(args[0]); },
      int(args, line) { const n = Number(args[0]); if (Number.isNaN(n)) throw new CFError(`int() no puede convertir «${pyStr(args[0])}» en número.`, line, 'ejecucion'); return Math.trunc(n); },
      abs(args, line) { return Math.abs(num(args[0], 'abs', line)); },
      round(args, line) { const d = args[1] || 0; const f = Math.pow(10, d); return Math.round(num(args[0], 'round', line) * f) / f; }
    };
    function lista(v, f, line) {
      if (Array.isArray(v)) return v;
      if (esDict(v)) return [...v.keys()];
      if (typeof v === 'string') return v.split('');
      throw new CFError(`${f}() necesita una lista, no un ${tipo(v)}.`, line);
    }
    function num(v, f, line) { if (typeof v !== 'number') throw new CFError(`${f}() necesita números, pero recibió un ${tipo(v)}.`, line); return v; }
    function indice(arr, i, nombre, line) {
      if (typeof i !== 'number' || !Number.isInteger(i)) throw new CFError(`La posición en «${nombre}[...]» debe ser un número entero, no un ${tipo(i)}.`, line);
      const j = i < 0 ? arr.length + i : i;
      if (j < 0 || j >= arr.length) throw new CFError(`La posición ${i} no existe en «${nombre}», que tiene ${arr.length} elementos (de 0 a ${arr.length - 1}).`, line, 'ejecucion');
      return j;
    }
    const nombreDe = (e) => e.k === 'var' ? e.name : e.k === 'attr' ? nombreDe(e.obj) + '.' + e.name : e.k === 'idx' ? nombreDe(e.obj) + '[...]' : 'el valor';
    function llamar(f, args, line, self) {
      const params = self ? f.params.slice(1) : f.params;
      if (args.length !== params.length) throw new CFError(`«${f.name}» espera ${params.length} valor(es) y recibió ${args.length}.`, line);
      if (++depth > 150) throw new CFError(`Demasiadas llamadas seguidas a «${f.name}». Si es una función recursiva, revisa que tenga un caso base que la detenga (por ejemplo: if n == 0: return).`, line, 'ejecucion');
      const local = {};
      if (self) local[f.params[0]] = self;
      params.forEach((p, i) => local[p] = args[i]);
      try { execBlock(f.body, local); } catch (r) { if (r instanceof Ret) return r.v; throw r; } finally { depth--; }
      return null;
    }
    function metodo(obj, name, args, line, e) {
      if (obj instanceof PyObj) {
        const m = obj.cls.methods[name];
        if (!m) { const sg = suggest(name, Object.keys(obj.cls.methods)); throw new CFError(`La clase «${obj.cls.name}» no tiene el método «${name}()».` + (sg ? ` ¿Quisiste decir «${sg}()»?` : ''), line, 'nombre'); }
        return llamar(m, args, line, obj);
      }
      if (Array.isArray(obj)) {
        switch (name) {
          case 'append': obj.push(args[0]); return null;
          case 'pop': { if (!obj.length) throw new CFError('No se puede sacar (pop) de una lista vacía.', line, 'ejecucion'); if (!args.length) return obj.pop(); return obj.splice(indice(obj, args[0], nombreDe(e.obj), line), 1)[0]; }
          case 'insert': obj.splice(args[0], 0, args[1]); return null;
          case 'remove': { const k = obj.findIndex(x => igual(x, args[0])); if (k < 0) throw new CFError(`${repr(args[0])} no está en la lista.`, line, 'ejecucion'); obj.splice(k, 1); return null; }
          case 'count': return obj.filter(x => igual(x, args[0])).length;
          case 'sort': obj.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return null;
          case 'reverse': obj.reverse(); return null;
        }
      }
      if (esDict(obj)) {
        switch (name) {
          case 'keys': return [...obj.keys()];
          case 'values': return [...obj.values()];
          case 'items': return [...obj.entries()].map(([k, v]) => [k, v]);
          case 'get': return obj.has(args[0]) ? obj.get(args[0]) : (args.length > 1 ? args[1] : null);
        }
      }
      if (typeof obj === 'string') {
        switch (name) { case 'upper': return obj.toUpperCase(); case 'lower': return obj.toLowerCase(); }
      }
      throw new CFError(`Un ${tipo(obj)} no tiene el método «${name}()».`, line, 'nombre');
    }

    function evalE(e, env, line) {
      switch (e.k) {
        case 'num': case 'str': return e.v;
        case 'list': return e.items.map(x => evalE(x, env, line));
        case 'dict': return new Map(e.pairs.map(([k, v]) => [evalE(k, env, line), evalE(v, env, line)]));
        case 'attr': {
          const o = evalE(e.obj, env, line);
          if (!(o instanceof PyObj)) throw new CFError(`«${nombreDe(e.obj)}» es un ${tipo(o)} y no tiene el atributo «${e.name}».`, line, 'nombre');
          if (!(e.name in o.a)) { const sg = suggest(e.name, Object.keys(o.a)); throw new CFError(`El objeto no tiene el atributo «${e.name}».` + (sg ? ` ¿Quisiste decir «${sg}»?` : ' Dale un valor en __init__ con self.' + e.name + ' = ...'), line, 'nombre'); }
          return o.a[e.name];
        }
        case 'mcall': { tick(line); const o = evalE(e.obj, env, line); return metodo(o, e.name, e.args.map(a => evalE(a, env, line)), line, e); }
        case 'idx': {
          const o = evalE(e.obj, env, line), i = evalE(e.idx, env, line);
          if (Array.isArray(o) || typeof o === 'string') return o[indice(o, i, nombreDe(e.obj), line)];
          if (esDict(o)) { if (!o.has(i)) throw new CFError(`La clave ${repr(i)} no existe en el diccionario «${nombreDe(e.obj)}».`, line, 'ejecucion'); return o.get(i); }
          throw new CFError(`«${nombreDe(e.obj)}» es un ${tipo(o)}; los corchetes [ ] solo sirven con listas, textos o diccionarios.`, line);
        }
        case 'var': {
          if (e.name in env) return env[e.name];
          if (e.name in globals) return globals[e.name];
          const s = suggest(e.name, Object.keys(env).concat(Object.keys(globals), BUILTINS));
          throw new CFError(`La variable «${e.name}» no existe todavía.` + (s ? ` ¿Quisiste decir «${s}»?` : ' Debes darle un valor antes de usarla.'), line, 'nombre');
        }
        case 'neg': return -evalE(e.e, env, line);
        case 'not': return !evalE(e.e, env, line);
        case 'bin': {
          if (e.op === 'and') return evalE(e.l, env, line) && evalE(e.r, env, line);
          if (e.op === 'or') return evalE(e.l, env, line) || evalE(e.r, env, line);
          const a = evalE(e.l, env, line), b = evalE(e.r, env, line);
          if (e.op === 'in' || e.op === 'not in') {
            let r;
            if (Array.isArray(b)) r = b.some(x => igual(x, a));
            else if (esDict(b)) r = b.has(a);
            else if (typeof b === 'string') r = b.includes(String(a));
            else throw new CFError(`«in» necesita una lista, un texto o un diccionario a la derecha, no un ${tipo(b)}.`, line);
            return e.op === 'in' ? r : !r;
          }
          if (e.op === '==') return igual(a, b);
          if (e.op === '!=') return !igual(a, b);
          if (['+', '-', '*', '/', '//', '%'].includes(e.op)) {
            if (e.op === '+' && Array.isArray(a) && Array.isArray(b)) return a.concat(b);
            if (e.op === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
            if (e.op === '*' && typeof a === 'string' && typeof b === 'number') return a.repeat(Math.max(0, b));
            if (typeof a !== 'number' && typeof a !== 'boolean' || typeof b !== 'number' && typeof b !== 'boolean') {
              if (e.op === '+' && (typeof a === 'string' || typeof b === 'string')) throw new CFError('No se puede sumar texto con un número. Convierte el número con str(), por ejemplo: "Total: " + str(total)', line, 'ejecucion');
              throw new CFError(`No se puede usar «${e.op}» entre un ${tipo(a)} y un ${tipo(b)}.`, line, 'ejecucion');
            }
          }
          switch (e.op) {
            case '+': return a + b; case '-': return a - b; case '*': return a * b;
            case '/': if (b === 0) throw new CFError('No se puede dividir entre cero.', line, 'ejecucion'); return a / b;
            case '//': if (b === 0) throw new CFError('No se puede dividir entre cero.', line, 'ejecucion'); return Math.floor(a / b);
            case '%': return a % b;
            case '==': return a === b; case '!=': return a !== b;
            case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
          }
          break;
        }
        case 'call': {
          tick(line);
          const args = e.args.map(a => evalE(a, env, line));
          if (funcs[e.name]) return llamar(funcs[e.name], args, line, null);
          if (classes[e.name]) {
            const cls = classes[e.name], o = new PyObj(cls);
            if (cls.methods.__init__) llamar(cls.methods.__init__, args, line, o);
            else if (args.length) throw new CFError(`La clase «${cls.name}» no tiene __init__, así que no recibe valores al crearla.`, line);
            return o;
          }
          if (actions[e.name]) return actions[e.name](args, line);
          const s = suggest(e.name, Object.keys(funcs).concat(Object.keys(classes), BUILTINS));
          throw new CFError(`La instrucción «${e.name}()» no existe.` + (s ? ` ¿Quisiste decir «${s}()»?` : ''), line, 'nombre');
        }
      }
      throw new CFError('Expresión no válida.', line);
    }

    const globals = {};
    function execBlock(stmts, env) { for (const s of stmts) exec(s, env); }
    function exec(s, env) {
      tick(s.n);
      switch (s.k) {
        case 'pass': return;
        case 'break': throw BRK;
        case 'continue': throw CNT;
        case 'return': throw new Ret(s.e ? evalE(s.e, env, s.n) : null);
        case 'def': funcs[s.name] = s; return;
        case 'class': classes[s.name] = s; return;
        case 'expr': evalE(s.e, env, s.n); return;
        case 'assign': {
          const v = evalE(s.e, env, s.n);
          const t = s.target;
          const combinar = (cur) => {
            if (s.op === '=') return v;
            if (cur === undefined) throw new CFError(`No se puede usar «${s.op}» porque «${nombreDe(t)}» aún no tiene valor.`, s.n, 'nombre');
            return evalE({ k: 'bin', op: s.op[0], l: { k: 'num', v: cur }, r: { k: 'num', v } }, env, s.n);
          };
          if (t.k === 'var') {
            const cur = t.name in env ? env[t.name] : (t.name in globals ? globals[t.name] : undefined);
            env[t.name] = combinar(cur); // como en Python: asignar dentro de una función crea una variable local
          } else if (t.k === 'idx') {
            const o = evalE(t.obj, env, s.n), i = evalE(t.idx, env, s.n);
            if (Array.isArray(o)) { const j = indice(o, i, nombreDe(t.obj), s.n); o[j] = combinar(o[j]); }
            else if (esDict(o)) o.set(i, combinar(o.has(i) ? o.get(i) : undefined));
            else throw new CFError(`No se puede cambiar una posición de un ${tipo(o)}.`, s.n);
          } else {
            const o = evalE(t.obj, env, s.n);
            if (!(o instanceof PyObj)) throw new CFError(`Solo los objetos tienen atributos; «${nombreDe(t.obj)}» es un ${tipo(o)}.`, s.n);
            o.a[t.name] = combinar(o.a[t.name]);
          }
          return;
        }
        case 'for': {
          const it = evalE(s.iter, env, s.n);
          if (!Array.isArray(it) && !esDict(it) && typeof it !== 'string') throw new CFError('Después de «in» va algo que se pueda recorrer, como range(4) o una lista.', s.n);
          for (const v of (esDict(it) ? [...it.keys()] : it)) {
            if (s.vars.length > 1) {
              if (!Array.isArray(v) || v.length !== s.vars.length) throw new CFError(`No se pueden repartir los valores en ${s.vars.length} variables.`, s.n, 'ejecucion');
              s.vars.forEach((nm, i) => { env[nm] = v[i]; });
            } else env[s.v] = v;
            try { execBlock(s.body, env); } catch (x) { if (x === BRK) break; if (x === CNT) continue; throw x; }
          }
          return;
        }
        case 'while': {
          while (evalE(s.cond, env, s.n)) {
            tick(s.n);
            try { execBlock(s.body, env); } catch (x) { if (x === BRK) break; if (x === CNT) continue; throw x; }
          }
          return;
        }
        case 'if': {
          for (const b of s.branches) if (evalE(b.cond, env, s.n)) { execBlock(b.body, env); return; }
          if (s.els) execBlock(s.els, env);
          return;
        }
      }
    }

    if (map.datos) Object.entries(map.datos).forEach(([k, v]) => { globals[k] = aPython(JSON.parse(JSON.stringify(v))); });
    let error = null;
    try { execBlock(prog, globals); } catch (e) {
      if (e instanceof CFError) error = e;
      else if (e === BRK || e === CNT) error = new CFError('«break» y «continue» solo se usan dentro de un ciclo.', null);
      else if (e instanceof Ret) error = new CFError('«return» solo se usa dentro de una función.', null);
      else throw e;
    }
    const salidaOk = !map.salida || (out.length === map.salida.length && out.every((l, k) => l.trim() === String(map.salida[k]).trim()));
    const success = !error && W.x === W.goal.x && W.y === W.goal.y && W.batteries.size === 0 && salidaOk;
    return {
      success, error, frames, output: out, ops, salidaOk, salidaEsperada: map.salida || null,
      final: { x: W.x, y: W.y, dir: W.dir, missing: W.batteries.size, collected: W.collected, goal: W.goal, total: W.totalBatteries }
    };
  }

  function countLines(src) {
    return src.split('\n').filter(l => l.replace(/#.*$/, '').trim() !== '').length;
  }

  global.CFInterpreter = { run, parseProgram, CFError, countLines, makeWorld, DIRS, pyStr };
})(window);
