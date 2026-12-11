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

  const BUILTINS = ['avanzar', 'girar_izquierda', 'girar_derecha', 'recoger', 'camino_libre', 'hay_bateria', 'en_meta', 'print', 'range', 'len'];
  const KEYWORDS = ['for', 'in', 'while', 'if', 'elif', 'else', 'def', 'pass', 'break', 'continue', 'and', 'or', 'not', 'True', 'False', 'return'];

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
      if ('+-*/%<>()=,:[]'.includes(c)) { toks.push({ t: 'op', v: c }); i++; continue; }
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
      while (peek() && ['==', '!=', '<', '>', '<=', '>='].includes(peek().v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: add() }; }
      return l;
    }
    function add() { let l = mul(); while (peek() && ['+', '-'].includes(peek().v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: mul() }; } return l; }
    function mul() { let l = un(); while (peek() && ['*', '/', '//', '%'].includes(peek().v)) { const op = toks[p++].v; l = { k: 'bin', op, l, r: un() }; } return l; }
    function un() { if (peek() && peek().v === '-') { p++; return { k: 'neg', e: un() }; } return prim(); }
    function prim() {
      const t = peek();
      if (!t) throw new CFError('La expresión está incompleta.', line);
      if (t.t === 'num') { p++; return { k: 'num', v: t.v }; }
      if (t.t === 'str') { p++; return { k: 'str', v: t.v }; }
      if (t.v === 'True' || t.v === 'False') { p++; return { k: 'num', v: t.v === 'True' }; }
      if (t.v === '(') { p++; const e = orE(); eat(')'); return e; }
      if (t.v === '[') {
        p++; const items = [];
        if (peek() && peek().v !== ']') { items.push(orE()); while (peek() && peek().v === ',') { p++; items.push(orE()); } }
        eat(']'); return { k: 'list', items };
      }
      if (t.t === 'name') {
        p++;
        if (peek() && peek().v === '(') {
          p++; const args = [];
          if (peek() && peek().v !== ')') { args.push(orE()); while (peek() && peek().v === ',') { p++; args.push(orE()); } }
          if (!peek() || peek().v !== ')') throw new CFError(`Falta cerrar el paréntesis de «${t.v}(».`, line);
          p++;
          return { k: 'call', name: t.v, args };
        }
        if (peek() && peek().v === '[') { p++; const idx = orE(); eat(']'); return { k: 'index', name: t.v, idx }; }
        return { k: 'var', name: t.v };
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
        const m = h.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+)$/);
        if (!m) throw new CFError('Un ciclo se escribe así: for i in range(4):', L.n);
        const iter = parseExpr(tokenize(m[2], L.n), L.n);
        return { k: 'for', v: m[1], iter, body: body(L), n: L.n };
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
      if (t === 'pass') { i++; return { k: 'pass', n: L.n }; }
      if (t === 'break') { i++; return { k: 'break', n: L.n }; }
      if (t === 'continue') { i++; return { k: 'continue', n: L.n }; }
      if (kw === 'return') { i++; const rest = t.slice(6).trim(); return { k: 'return', e: rest ? parseExpr(tokenize(rest, L.n), L.n) : null, n: L.n }; }
      const toks = tokenize(t, L.n);
      if (toks.length >= 2 && toks[0].t === 'name' && ['=', '+=', '-=', '*='].includes(toks[1].v)) {
        i++;
        return { k: 'assign', name: toks[0].v, op: toks[1].v, e: parseExpr(toks.slice(2), L.n), n: L.n };
      }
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

  function run(src, map, opts) {
    opts = opts || {};
    const MAX_OPS = opts.maxOps || 3000;
    const MAX_MOVES = opts.maxMoves || 200;
    const prog = parseProgram(src);
    const W = makeWorld(map);
    const frames = [{ x: W.x, y: W.y, dir: W.dir, batteries: [...W.batteries], act: 'inicio', line: null }];
    const out = [];
    const funcs = {};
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
      print(args) { out.push(args.map(String).join(' ')); },
      range(args, line) {
        if (args.length === 1) return Array.from({ length: Math.max(0, Math.floor(args[0])) }, (_, i) => i);
        if (args.length === 2) return Array.from({ length: Math.max(0, Math.floor(args[1] - args[0])) }, (_, i) => i + args[0]);
        throw new CFError('range() recibe uno o dos números, por ejemplo range(4).', line);
      },
      len(args) { return args[0].length; }
    };

    function evalE(e, env, line) {
      switch (e.k) {
        case 'num': case 'str': return e.v;
        case 'list': return e.items.map(x => evalE(x, env, line));
        case 'var': {
          if (e.name in env) return env[e.name];
          if (e.name in globals) return globals[e.name];
          const s = suggest(e.name, Object.keys(env).concat(Object.keys(globals), BUILTINS));
          throw new CFError(`La variable «${e.name}» no existe todavía.` + (s ? ` ¿Quisiste decir «${s}»?` : ' Debes darle un valor antes de usarla.'), line, 'nombre');
        }
        case 'index': {
          const arr = evalE({ k: 'var', name: e.name }, env, line); const i = evalE(e.idx, env, line);
          if (!Array.isArray(arr)) throw new CFError(`«${e.name}» no es una lista.`, line);
          if (i < 0 || i >= arr.length) throw new CFError(`La posición ${i} no existe en «${e.name}», que tiene ${arr.length} elementos (de 0 a ${arr.length - 1}).`, line, 'ejecucion');
          return arr[i];
        }
        case 'neg': return -evalE(e.e, env, line);
        case 'not': return !evalE(e.e, env, line);
        case 'bin': {
          if (e.op === 'and') return evalE(e.l, env, line) && evalE(e.r, env, line);
          if (e.op === 'or') return evalE(e.l, env, line) || evalE(e.r, env, line);
          const a = evalE(e.l, env, line), b = evalE(e.r, env, line);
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
          if (funcs[e.name]) {
            const f = funcs[e.name];
            if (args.length !== f.params.length) throw new CFError(`La función «${e.name}» espera ${f.params.length} valor(es) y recibió ${args.length}.`, line);
            const local = {}; f.params.forEach((p, i) => local[p] = args[i]);
            try { execBlock(f.body, local); } catch (r) { if (r instanceof Ret) return r.v; throw r; }
            return null;
          }
          if (actions[e.name]) return actions[e.name](args, line);
          const s = suggest(e.name, Object.keys(funcs).concat(BUILTINS));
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
        case 'expr': evalE(s.e, env, s.n); return;
        case 'assign': {
          const v = evalE(s.e, env, s.n);
          const target = env; // como en Python: asignar dentro de una función crea una variable local
          if (s.op === '=') target[s.name] = v;
          else {
            const cur = s.name in env ? env[s.name] : (s.name in globals ? globals[s.name] : undefined);
            if (cur === undefined) throw new CFError(`No se puede usar «${s.op}» porque «${s.name}» aún no tiene valor.`, s.n, 'nombre');
            target[s.name] = s.op === '+=' ? cur + v : s.op === '-=' ? cur - v : cur * v;
          }
          return;
        }
        case 'for': {
          const it = evalE(s.iter, env, s.n);
          if (!Array.isArray(it)) throw new CFError('Después de «in» va algo que se pueda recorrer, como range(4) o una lista.', s.n);
          for (const v of it) {
            env[s.v] = v;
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

    let error = null;
    try { execBlock(prog, globals); } catch (e) {
      if (e instanceof CFError) error = e;
      else if (e === BRK || e === CNT) error = new CFError('«break» y «continue» solo se usan dentro de un ciclo.', null);
      else if (e instanceof Ret) error = new CFError('«return» solo se usa dentro de una función.', null);
      else throw e;
    }
    const success = !error && W.x === W.goal.x && W.y === W.goal.y && W.batteries.size === 0;
    return {
      success, error, frames, output: out, ops,
      final: { x: W.x, y: W.y, dir: W.dir, missing: W.batteries.size, collected: W.collected, goal: W.goal, total: W.totalBatteries }
    };
  }

  function countLines(src) {
    return src.split('\n').filter(l => l.replace(/#.*$/, '').trim() !== '').length;
  }

  global.CFInterpreter = { run, parseProgram, CFError, countLines, makeWorld, DIRS };
})(window);
