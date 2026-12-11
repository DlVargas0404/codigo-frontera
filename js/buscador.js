/*
 * Buscador de colegios: un campo de texto que va reduciendo la lista mientras se escribe.
 * - No distingue mayúsculas ni tildes ("sagrado corazon" encuentra "Sagrado Corazón").
 * - Las palabras pueden ir en cualquier orden ("garzon jaime").
 * - Se maneja con el mouse o con el teclado (flechas, Enter, Escape).
 * El id elegido queda en un <input type="hidden">, así el formulario lo lee con .value.
 */
(function () {
  'use strict';
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAX = 60;

  // Resalta en negrita las partes del nombre que coinciden con lo escrito
  function resaltar(nombre, palabras) {
    if (!palabras.length) return esc(nombre);
    const n = norm(nombre), marca = new Array(nombre.length).fill(false);
    palabras.forEach(p => { let i = n.indexOf(p); while (i >= 0) { for (let k = i; k < i + p.length; k++) marca[k] = true; i = n.indexOf(p, i + p.length); } });
    let out = '', abierto = false;
    for (let i = 0; i < nombre.length; i++) {
      if (marca[i] && !abierto) { out += '<b>'; abierto = true; }
      if (!marca[i] && abierto) { out += '</b>'; abierto = false; }
      out += esc(nombre[i]);
    }
    return out + (abierto ? '</b>' : '');
  }

  function filtrar(items, texto) {
    const palabras = norm(texto).split(/[^a-z0-9ñ]+/).filter(Boolean);
    if (!palabras.length) return { lista: items, palabras };
    const res = [];
    items.forEach(it => {
      const n = it._n;
      if (!palabras.every(p => n.includes(p))) return;
      // primero los que tienen las palabras al inicio de una palabra del nombre
      let puntos = 0;
      palabras.forEach(p => { if (n.startsWith(p)) puntos += 3; else if (n.includes(' ' + p)) puntos += 2; else puntos += 1; });
      res.push({ it, puntos });
    });
    res.sort((a, b) => b.puntos - a.puntos || a.it.nombre.length - b.it.nombre.length || a.it.nombre.localeCompare(b.it.nombre, 'es'));
    return { lista: res.map(r => r.it), palabras };
  }

  /**
   * Convierte <div class="combo" data-for="idOculto" data-placeholder="..."></div> en un buscador.
   * opts.onChange(id) se llama al elegir un colegio.
   */
  function Buscador(caja, opts) {
    opts = opts || {};
    const oculto = document.getElementById(caja.dataset.for);
    caja.innerHTML = `<input type="text" class="combo-in" autocomplete="off" spellcheck="false" placeholder="${esc(caja.dataset.placeholder || 'Escribe para buscar…')}"
        role="combobox" aria-expanded="false" aria-autocomplete="list"><button type="button" class="combo-x" title="Borrar" aria-label="Borrar">×</button><ul class="combo-list" role="listbox" hidden></ul>`;
    const input = caja.querySelector('input'), ul = caja.querySelector('ul'), btnX = caja.querySelector('.combo-x');
    let items = [], vista = [], activo = -1;

    function abrir() { ul.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    function cerrar() { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); activo = -1; }
    function pintar() {
      const { lista, palabras } = filtrar(items, input.value);
      vista = lista.slice(0, MAX);
      if (!items.length) ul.innerHTML = '<li class="combo-info">No hay colegios cargados.</li>';
      else if (!vista.length) ul.innerHTML = '<li class="combo-info">Ningún colegio coincide. Revisa la ortografía o escribe menos palabras.</li>';
      else ul.innerHTML = vista.map((it, i) => `<li role="option" data-i="${i}" class="${i === activo ? 'on' : ''}">${resaltar(it.nombre, palabras)}${it.detalle ? `<small>${esc(it.detalle)}</small>` : ''}</li>`).join('')
        + (lista.length > MAX ? `<li class="combo-info">… y ${lista.length - MAX} más. Sigue escribiendo para reducir la lista.</li>` : `<li class="combo-info">${lista.length} colegio(s)</li>`);
    }
    function elegir(it) {
      oculto.value = it ? String(it.id) : '';
      input.value = it ? it.nombre : '';
      caja.classList.toggle('elegido', !!it);
      cerrar();
      if (opts.onChange) opts.onChange(oculto.value);
    }
    input.addEventListener('focus', () => { activo = -1; pintar(); abrir(); });
    input.addEventListener('input', () => { oculto.value = ''; caja.classList.remove('elegido'); activo = vista.length ? 0 : -1; pintar(); abrir(); activo = 0; marcar(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (ul.hidden) { pintar(); abrir(); } activo = Math.min(vista.length - 1, activo + 1); marcar(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activo = Math.max(0, activo - 1); marcar(); }
      else if (e.key === 'Enter') { if (!ul.hidden && vista[activo]) { e.preventDefault(); elegir(vista[activo]); } }
      else if (e.key === 'Escape') { cerrar(); }
    });
    function marcar() {
      [...ul.querySelectorAll('li[data-i]')].forEach(li => li.classList.toggle('on', Number(li.dataset.i) === activo));
      const li = ul.querySelector('li.on'); if (li) li.scrollIntoView({ block: 'nearest' });
    }
    ul.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); elegir(vista[Number(li.dataset.i)]); } });
    input.addEventListener('blur', () => setTimeout(() => {
      cerrar();
      // si escribió el nombre exacto sin hacer clic, se toma igual
      if (!oculto.value && input.value.trim()) {
        const exacto = items.find(it => norm(it.nombre) === norm(input.value.trim()));
        if (exacto) elegir(exacto);
      }
    }, 120));
    btnX.addEventListener('click', () => { elegir(null); input.focus(); });

    return {
      setItems(lista) {
        items = lista.map(it => Object.assign({ _n: norm(it.nombre + ' ' + (it.detalle || '')) }, it));
        const actual = items.find(it => String(it.id) === String(oculto.value));
        if (actual) { input.value = actual.nombre; caja.classList.add('elegido'); } else if (oculto.value) { oculto.value = ''; input.value = ''; caja.classList.remove('elegido'); }
      },
      set(id) { elegir(items.find(it => String(it.id) === String(id)) || null); },
      get value() { return oculto.value; },
      focus() { input.focus(); }
    };
  }

  window.CFBuscador = { Buscador, filtrar, norm };
})();
