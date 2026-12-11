/*
 * Banco de retos de la prueba de concepto.
 * Leyenda del mapa: . calle · # edificio · ~ río · S salida · M meta · B batería
 * dir: 0 este, 1 sur, 2 oeste, 3 norte
 */
window.CF_LEVELS = [
  // ---------------- NIVEL 0 · Bloques ----------------
  {
    id: '0-1', nivel: 0, modo: 'bloques', titulo: 'Despegue en el Malecón', lugar: 'Malecón, Cúcuta',
    concepto: 'Secuencias',
    historia: 'El apagón dejó al dron de mantenimiento en la orilla del río Pamplonita. Llévalo hasta la plataforma de carga.',
    objetivo: 'Lleva el dron hasta la plataforma (H).',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['~~~~~~~~', '#S....M#', '########'] }],
    eficiencia: { max: 2, texto: 'Resuélvelo con 2 bloques o menos' },
    experto: { texto: 'Usa un bloque «repetir»', check: (src) => /\bfor\b/.test(src) },
    pistas: [
      '¿Cuántas casillas hay entre el dron y la plataforma? Cuéntalas antes de armar el programa.',
      'Cada bloque «avanzar» mueve el dron una sola casilla. Necesitas tantos como casillas contaste.',
      'Si repites el mismo bloque varias veces, el bloque «repetir» lo hace por ti: repetir 5 veces → avanzar.'
    ]
  },
  {
    id: '0-2', nivel: 0, modo: 'bloques', titulo: 'La esquina del Puente', lugar: 'Puente Internacional Simón Bolívar',
    concepto: 'Secuencias y giros',
    historia: 'Un semáforo cerca del puente quedó sin control. El dron debe doblar en la esquina para llegar a él.',
    objetivo: 'Llega a la plataforma doblando en la esquina.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['~~~~~~~', 'S...###', '###.###', '###M###'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo con 5 bloques o menos' },
    experto: { texto: 'Usa dos bloques «repetir»', check: (src) => (src.match(/\bfor\b/g) || []).length >= 2 },
    pistas: [
      'Mira hacia dónde apunta el dron. ¿En qué casilla tiene que cambiar de dirección?',
      'Primero avanza hasta la esquina; ahí gira. Piensa: para ir hacia abajo, ¿giras a la izquierda o a la derecha del dron?',
      'avanzar ×3 → girar a la derecha → avanzar ×2.'
    ]
  },
  {
    id: '0-3', nivel: 0, modo: 'bloques', titulo: 'Escalera de la Av. Libertadores', lugar: 'Avenida Libertadores',
    concepto: 'Patrones y repetición',
    historia: 'Los andenes forman una escalera. Hay un patrón que se repite: encuéntralo y no escribas lo mismo tres veces.',
    objetivo: 'Sube la escalera hasta la plataforma.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['#####', '###M#', '##..#', '#..##', 'S.###'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo con 5 bloques o menos' },
    experto: { texto: 'Un solo «repetir» con 4 bloques dentro', check: (src) => (src.match(/\bfor\b/g) || []).length === 1 },
    pistas: [
      'Mira un solo escalón: ¿qué movimientos hace el dron para subirlo?',
      'Un escalón es: avanzar, girar a la izquierda, avanzar, girar a la derecha. ¿Cuántos escalones hay?',
      'repetir 3 veces → [avanzar, girar izquierda, avanzar, girar derecha].'
    ]
  },
  {
    id: '0-4', nivel: 0, modo: 'bloques', titulo: 'Baterías del Parque Santander', lugar: 'Parque Santander',
    concepto: 'Condicionales',
    historia: 'Hay baterías tiradas en el camino. El dron solo puede recogerlas si está encima de ellas.',
    objetivo: 'Recoge todas las baterías y llega a la plataforma.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'recoger', 'repetir', 'si_bateria'],
    maps: [{ dir: 0, grid: ['~~~~~~~~~', 'S.B..B.M#', '#########'] }],
    eficiencia: { max: 4, texto: 'Resuélvelo con 4 bloques o menos' },
    experto: { texto: 'Usa «si hay batería» dentro de un «repetir»', check: (src) => /if hay_bateria/.test(src) && /\bfor\b/.test(src) },
    pistas: [
      'Si el dron pasa por encima de una batería sin «recoger», el reto no se completa. ¿Dónde están las baterías?',
      'En vez de contar dónde está cada batería, el dron puede preguntar en cada casilla: «¿hay una batería aquí?».',
      'repetir 7 veces → [avanzar, si hay batería → recoger].'
    ]
  },
  {
    id: '0-5', nivel: 0, modo: 'bloques', titulo: 'Sensor en el centro', lugar: 'Centro de Cúcuta',
    concepto: 'Ciclos con condición',
    historia: 'El mismo programa se prueba en dos calles distintas. No sirve contar casillas: el dron debe usar su sensor.',
    objetivo: 'Un solo programa debe funcionar en los dos mapas.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'mientras_no_meta', 'si_libre'],
    maps: [
      { dir: 0, grid: ['#######', 'S....##', '####.##', '####.##', '####M##'] },
      { dir: 0, grid: ['######', 'S...##', '###.##', '#M..##'] }
    ],
    eficiencia: { max: 4, texto: 'Resuélvelo con 4 bloques o menos' },
    experto: { texto: 'Sin usar «girar a la izquierda»', check: (src) => !/girar_izquierda/.test(src) },
    pistas: [
      'Si cuentas casillas, el programa sirve para un mapa pero no para el otro. ¿Qué puede preguntar el dron en cada paso?',
      'Cuando el camino al frente está libre, avanza; cuando no, ¿hacia qué lado doblan las dos calles?',
      'mientras no llegue a la meta → [si camino libre → avanzar, si no → girar derecha].'
    ]
  },
  // ---------------- NIVEL 1 · Código ----------------
  {
    id: '1-1', nivel: 1, modo: 'codigo', titulo: 'Reprogramar la avenida', lugar: 'Avenida Gran Colombia',
    concepto: 'Ciclo for',
    historia: 'Desde aquí el dron se programa escribiendo código, como lo hacen los ingenieros.',
    objetivo: 'Llega a la plataforma escribiendo el programa.',
    maps: [{ dir: 0, grid: ['~~~~~~~~', '########', 'S.....M#', '########'] }],
    eficiencia: { max: 2, texto: 'Resuélvelo en 2 líneas o menos' },
    experto: { texto: 'Usa una variable para el número de pasos', check: (src) => /^\s*\w+\s*=\s*\d+/m.test(src) },
    starter: '# Escribe una instrucción por línea.\n# Instrucciones: avanzar(), girar_izquierda(), girar_derecha()\navanzar()\n',
    pistas: [
      'El dron debe avanzar varias veces en línea recta. ¿Cuántas?',
      'En Python, un ciclo repite las líneas que tienen sangría debajo de él: for i in range(veces):',
      'for i in range(6):\n    avanzar()'
    ]
  },
  {
    id: '1-2', nivel: 1, modo: 'codigo', titulo: 'Escalera larga del Barrio Blanco', lugar: 'Barrio Blanco',
    concepto: 'Ciclo for con varias instrucciones',
    historia: 'Esta escalera tiene cinco escalones. Copiar y pegar no es programar.',
    objetivo: 'Sube los cinco escalones hasta la plataforma.',
    maps: [{ dir: 0, grid: ['#####M#', '####..#', '###..##', '##..###', '#..####', 'S.#####'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas o menos' },
    experto: { texto: 'Imprime el número de cada escalón con print()', check: (src) => /print\s*\(/.test(src) },
    starter: '# Un escalón: avanzar, girar a la izquierda, avanzar, girar a la derecha\n',
    pistas: [
      '¿Qué movimientos forman un escalón? ¿Cuántos escalones hay?',
      'Todas las instrucciones del escalón van dentro del for, con 4 espacios de sangría.',
      'for escalon in range(5):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()'
    ]
  },
  {
    id: '1-3', nivel: 1, modo: 'codigo', titulo: 'Mientras haya camino', lugar: 'Atalaya',
    concepto: 'while y condicionales',
    historia: 'Dos rutas distintas, un solo programa. El dron debe decidir con su sensor.',
    objetivo: 'Un solo programa debe funcionar en los dos mapas.',
    maps: [
      { dir: 0, grid: ['####M#', '####.#', 'S....#'] },
      { dir: 0, grid: ['#M...#', '####.#', '####.#', 'S....#'] }
    ],
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas o menos' },
    experto: { texto: 'Cuenta los giros en una variable e imprímela', check: (src) => /\+=\s*1/.test(src) && /print\s*\(/.test(src) },
    starter: '# Sensores: camino_libre(), en_meta()\n',
    pistas: [
      'El programa debe seguir funcionando hasta llegar a la meta, sin importar cuántas casillas haya. ¿Qué ciclo usa una condición en vez de un número?',
      'while not en_meta(): repite mientras no haya llegado. Dentro, decide con if camino_libre(): ... else: ...',
      'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_izquierda()'
    ]
  },
  {
    id: '1-4', nivel: 1, modo: 'codigo', titulo: 'Reactivar Cenabastos', lugar: 'Central de abastos',
    concepto: 'Funciones',
    historia: 'Cada puesto del mercado necesita su batería. El movimiento se repite: conviértelo en una función con nombre.',
    objetivo: 'Recoge las tres baterías y llega a la plataforma.',
    maps: [{ dir: 0, grid: ['######', '###.M#', '##.B##', '#.B###', 'SB####'] }],
    eficiencia: { max: 9, texto: 'Resuélvelo en 9 líneas o menos' },
    experto: { texto: 'Define una función propia con def', check: (src) => /^\s*def\s+\w+/m.test(src) },
    starter: '# Instrucciones: avanzar(), girar_izquierda(), girar_derecha(), recoger()\n# Una función se define así:\n# def nombre():\n#     instrucciones\n',
    pistas: [
      '¿Qué hace el dron en cada puesto? Esa secuencia se repite tres veces.',
      'Define la secuencia una vez con def puesto(): y luego llámala dentro de un for. Al final falta un último avance.',
      'def puesto():\n    avanzar()\n    recoger()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n\nfor i in range(3):\n    puesto()\navanzar()'
    ]
  }
];

window.CF_LOCKED = [
  { nivel: 2, titulo: 'Funciones, listas y diccionarios', lugar: 'Mercado mayorista', texto: 'Reactivar los puestos con listas de pedidos y diccionarios de precios.' },
  { nivel: 3, titulo: 'Objetos y recursión', lugar: 'Taller de robots', texto: 'Diseñar clases de robots de mantenimiento y resolver laberintos con recursión.' },
  { nivel: 4, titulo: 'Algoritmos', lugar: 'Cúcuta · Villa del Rosario · Los Patios', texto: 'Búsqueda, ordenamiento y rutas más cortas entre municipios del área metropolitana.' }
];
