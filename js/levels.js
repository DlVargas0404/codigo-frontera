/*
 * Banco de retos de «Código Frontera».
 * Leyenda del mapa: . calle · # edificio · ~ río · S salida · M meta · B batería
 * dir: 0 este, 1 sur, 2 oeste, 3 norte
 *
 * Campos opcionales de cada mapa:
 *   datos:  variables que el programa ya tiene al empezar (cambian de un mapa a otro, así el
 *           programa debe servir para cualquier dato y no solo para uno)
 *   salida: lo que el programa debe imprimir con print(), línea por línea
 * Campo opcional del reto:
 *   requisito: condición obligatoria sobre el código (por ejemplo, usar recursión)
 */

// Nombres de los niveles para la ruta
window.CF_NIVELES = {
  0: { titulo: 'Nivel 0 · Pensar como programador, con bloques', lugar: 'Centro de Cúcuta' },
  1: { titulo: 'Nivel 1 · Primeros pasos en Python', lugar: 'Avenidas y barrios' },
  2: { titulo: 'Nivel 2 · Listas y diccionarios', lugar: 'Mercado de Cenabastos' },
  3: { titulo: 'Nivel 3 · Funciones, objetos y recursión', lugar: 'Taller de robots' },
  4: { titulo: 'Nivel 4 · Algoritmos', lugar: 'Área metropolitana' }
};

// Mini-lecciones: se muestran la primera vez que el estudiante entra a cada nivel
window.CF_LECCIONES = {
  0: {
    titulo: '¿Qué es programar?',
    partes: [
      { t: 'Un programa es una lista de instrucciones', x: 'El dron no piensa por sí solo: hace exactamente lo que le dices, en el orden en que lo dices. Programar es escribir esas instrucciones paso a paso.' },
      { t: 'Cómo se juega', x: 'Haz clic en un bloque de la izquierda para agregarlo al programa. Luego presiona «Ejecutar» y mira si el dron llega a la plataforma. Si se equivoca, no pasa nada: cambias el programa y lo vuelves a intentar. Así trabajan los programadores.' },
      { t: 'Cada bloque es una línea de Python', x: 'Debajo del programa verás cómo se escribe en Python, el lenguaje que usarás más adelante. No tienes que memorizarlo todavía.' }
    ]
  },
  1: {
    titulo: 'Bienvenido al código: Python en 5 minutos',
    partes: [
      { t: '1. Una instrucción por línea', x: 'En vez de arrastrar bloques, ahora escribes. Cada instrucción va en su propia línea y termina con paréntesis.', c: 'avanzar()\ngirar_derecha()\navanzar()' },
      { t: '2. Los paréntesis son obligatorios', x: 'avanzar() con paréntesis significa «hazlo». Sin paréntesis el programa no hace nada. Dentro del paréntesis a veces va un dato: avanzar(3) avanza 3 casillas.', c: 'avanzar(3)' },
      { t: '3. Comentarios', x: 'Todo lo que va después de # es un comentario: una nota para personas. El dron lo ignora.', c: '# esto es una nota\navanzar()  # avanza una casilla' },
      { t: '4. Repetir con for', x: 'for repite las líneas que tienen sangría (4 espacios al inicio) debajo de él. Los dos puntos «:» al final son obligatorios. La tecla Tab pone los 4 espacios.', c: 'for i in range(3):\n    avanzar()      # se repite 3 veces\ngirar_derecha()    # se hace 1 vez' },
      { t: '5. Decidir con if y repetir con while', x: 'if hace algo solo si se cumple una condición. while repite mientras la condición sea verdadera.', c: 'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_derecha()' },
      { t: '6. Si aparece un error', x: 'Lee el mensaje: dice la línea y qué pasó, en español. Los errores son normales; cada programador los corrige todo el tiempo.' }
    ]
  },
  2: {
    titulo: 'Guardar muchos datos: listas y diccionarios',
    partes: [
      { t: 'Variables', x: 'Una variable es una caja con nombre que guarda un dato. El signo = guarda el valor.', c: 'pasos = 4\nnombre = "Chispa"\npasos += 1   # ahora vale 5' },
      { t: 'Listas', x: 'Una lista guarda varios datos en orden, entre corchetes. Con for recorres cada elemento. La primera posición es la 0.', c: 'pedido = ["papa", "yuca"]\nprint(pedido[0])        # papa\npedido.append("mango")  # agrega al final\nprint(len(pedido))      # 3' },
      { t: 'Recorrer una lista', x: 'for toma cada elemento de la lista, uno por uno.', c: 'for producto in pedido:\n    print(producto)' },
      { t: 'Diccionarios', x: 'Un diccionario relaciona una clave con un valor, como una lista de precios.', c: 'precios = {"papa": 2, "yuca": 3}\nprint(precios["yuca"])   # 3' },
      { t: 'Datos que cambian', x: 'En este nivel el reto ya trae variables con datos (los verás en la tarjeta del reto). Cada mapa tiene datos distintos, así que tu programa debe usar las variables y no números fijos.' }
    ]
  },
  3: {
    titulo: 'Organizar el código: funciones, objetos y recursión',
    partes: [
      { t: 'Funciones con return', x: 'Una función recibe datos (parámetros), hace un cálculo y devuelve el resultado con return.', c: 'def doble(n):\n    return n * 2\n\nprint(doble(4))   # 8' },
      { t: 'Clases y objetos', x: 'Una clase es un molde; un objeto es algo creado con ese molde. Los objetos guardan sus propios datos (atributos) y saben hacer cosas (métodos). «self» es el propio objeto.', c: 'class Perro:\n    def __init__(self, nombre):\n        self.nombre = nombre\n    def saludar(self):\n        print("Guau, soy", self.nombre)\n\nfirulais = Perro("Firulais")\nfirulais.saludar()' },
      { t: 'Recursión', x: 'Una función recursiva se llama a sí misma con un problema más pequeño. Siempre necesita un caso base que la detenga.', c: 'def cuenta(n):\n    if n == 0:        # caso base\n        return\n    print(n)\n    cuenta(n - 1)     # problema más pequeño\n\ncuenta(3)   # 3 2 1' }
    ]
  },
  4: {
    titulo: 'Algoritmos: recetas para resolver problemas',
    partes: [
      { t: '¿Qué es un algoritmo?', x: 'Es una serie de pasos que resuelve un problema para cualquier dato, no solo para un ejemplo. Buscar el mayor, encontrar un elemento u ordenar una lista son algoritmos clásicos.' },
      { t: 'Buscar el mayor', x: 'Guarda el primero como «el mayor hasta ahora» y compáralo con cada uno de los demás.', c: 'mayor = numeros[0]\nfor n in numeros:\n    if n > mayor:\n        mayor = n' },
      { t: 'Intercambiar dos valores', x: 'Para ordenar hay que intercambiar elementos. Se usa una variable temporal, como cuando cambias el contenido de dos vasos con un tercer vaso.', c: 'temp = a[0]\na[0] = a[1]\na[1] = temp' },
      { t: 'Sin atajos', x: 'Python tiene max(), min() y sorted(), pero aquí los construirás tú mismo para entender cómo funcionan por dentro.' }
    ]
  }
};

window.CF_LEVELS = [
  // ---------------- NIVEL 0 · Bloques ----------------
  {
    id: '0-1', nivel: 0, modo: 'bloques', titulo: 'Despegue en el Malecón', lugar: 'Malecón, Cúcuta',
    concepto: 'Secuencias',
    historia: 'El apagón dejó al dron de mantenimiento en la orilla del río Pamplonita. Llévalo hasta la plataforma de carga.',
    objetivo: 'Lleva el dron hasta la plataforma (H).',
    explicacion: 'Una secuencia es una lista de instrucciones que se hacen una después de otra, de arriba hacia abajo. Cada «avanzar» mueve el dron exactamente una casilla.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['~~~~~~~', '#S...M#', '#######'] }],
    eficiencia: { max: 2, texto: 'Resuélvelo con 2 bloques o menos' },
    experto: { texto: 'Usa un bloque «repetir»', check: (src) => /\bfor\b/.test(src) },
    pistas: [
      'Cuenta las casillas que hay entre el dron y la plataforma.',
      'Agrega un bloque «avanzar» por cada casilla que contaste.',
      'avanzar, avanzar, avanzar, avanzar (4 veces). Con «repetir 4 veces → avanzar» usas solo 2 bloques.'
    ]
  },
  {
    id: '0-2', nivel: 0, modo: 'bloques', titulo: 'La esquina del Puente', lugar: 'Puente Internacional Simón Bolívar',
    concepto: 'Secuencias y giros',
    historia: 'Un semáforo cerca del puente quedó sin control. El dron debe doblar en la esquina para llegar a él.',
    objetivo: 'Llega a la plataforma doblando en la esquina.',
    explicacion: 'Girar no mueve el dron de casilla: solo cambia hacia dónde mira. Piensa como si fueras el dron: «girar a la derecha» es hacia tu derecha, no la de la pantalla.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['~~~~~~', 'S..###', '##.###', '##M###'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo con 5 bloques o menos' },
    experto: { texto: 'Usa dos bloques «repetir»', check: (src) => (src.match(/\bfor\b/g) || []).length >= 2 },
    pistas: [
      '¿En qué casilla tiene que cambiar de dirección el dron?',
      'Primero avanza hasta la esquina. Ahí el dron mira a la derecha de la pantalla; para bajar debe girar a su derecha.',
      'avanzar ×2 → girar a la derecha → avanzar ×2.'
    ]
  },
  {
    id: '0-3', nivel: 0, modo: 'bloques', titulo: 'Escalera de la Av. Libertadores', lugar: 'Avenida Libertadores',
    concepto: 'Patrones y repetición',
    historia: 'Los andenes forman una escalera. Hay un patrón que se repite: encuéntralo y no armes lo mismo tres veces.',
    objetivo: 'Sube la escalera hasta la plataforma.',
    explicacion: 'Cuando un grupo de instrucciones se repite, se mete dentro de un «repetir». Haz clic en el espacio vacío del «repetir» y luego en los bloques que quieres meter.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'repetir'],
    maps: [{ dir: 0, grid: ['#####', '###M#', '##..#', '#..##', 'S.###'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo con 5 bloques o menos' },
    experto: { texto: 'Un solo «repetir» con 4 bloques dentro', check: (src) => (src.match(/\bfor\b/g) || []).length === 1 },
    pistas: [
      'Mira un solo escalón: ¿qué movimientos hace el dron para subirlo?',
      'Un escalón es: avanzar, girar a la izquierda, avanzar, girar a la derecha. Hay 3 escalones.',
      'repetir 3 veces → [avanzar, girar izquierda, avanzar, girar derecha].'
    ]
  },
  {
    id: '0-4', nivel: 0, modo: 'bloques', titulo: 'Baterías del Parque Santander', lugar: 'Parque Santander',
    concepto: 'Condicionales',
    historia: 'Hay baterías tiradas en el camino. El dron solo puede recogerlas si está encima de ellas.',
    objetivo: 'Recoge todas las baterías y llega a la plataforma.',
    explicacion: 'Un condicional hace algo solo si se cumple una condición. El bloque «si hay batería» revisa la casilla donde está el dron: si hay batería, hace lo de adentro; si no, lo salta.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'recoger', 'repetir', 'si_bateria'],
    maps: [{ dir: 0, grid: ['~~~~~~~', 'S.B.BM#', '#######'] }],
    eficiencia: { max: 4, texto: 'Resuélvelo con 4 bloques o menos' },
    experto: { texto: 'Usa «si hay batería» dentro de un «repetir»', check: (src) => /if hay_bateria/.test(src) && /\bfor\b/.test(src) },
    pistas: [
      'Para recoger, el dron debe estar encima de la batería. ¿En qué pasos llega a una?',
      'Puedes hacerlo a mano: avanzar ×2, recoger, avanzar ×2, recoger, avanzar. O que el dron pregunte en cada casilla.',
      'repetir 5 veces → [avanzar, si hay batería → recoger].'
    ]
  },
  {
    id: '0-5', nivel: 0, modo: 'bloques', titulo: 'Sensor en el centro', lugar: 'Centro de Cúcuta',
    concepto: 'Ciclos con condición',
    historia: 'El mismo programa se prueba en dos calles distintas. No sirve contar casillas: el dron debe usar su sensor.',
    objetivo: 'Un solo programa debe funcionar en los dos mapas.',
    explicacion: '«Mientras no llegue a la meta» repite su contenido hasta que el dron llega, sin importar cuántos pasos sean. Dentro, el dron pregunta con su sensor si el camino está libre y decide qué hacer.',
    bloques: ['avanzar', 'girar_izquierda', 'girar_derecha', 'mientras_no_meta', 'si_libre'],
    maps: [
      { dir: 0, grid: ['#######', 'S....##', '####.##', '####M##'] },
      { dir: 0, grid: ['######', 'S..###', '##.###', '##.###', '##M###'] }
    ],
    eficiencia: { max: 4, texto: 'Resuélvelo con 4 bloques o menos' },
    experto: { texto: 'Sin usar «girar a la izquierda»', check: (src) => !/girar_izquierda/.test(src) },
    pistas: [
      'Si cuentas casillas, sirve para un mapa pero no para el otro. ¿Qué puede preguntar el dron antes de cada paso?',
      'Si el camino al frente está libre, avanza. Si no, gira. En los dos mapas la calle dobla hacia la derecha del dron.',
      'mientras no llegue a la meta → [si camino libre → avanzar, si no → girar derecha].'
    ]
  },
  // ---------------- NIVEL 1 · Código ----------------
  {
    id: '1-1', nivel: 1, modo: 'codigo', titulo: 'Reprogramar la avenida', lugar: 'Avenida Gran Colombia',
    concepto: 'Instrucciones y for',
    historia: 'Desde aquí el dron se programa escribiendo código, como lo hacen los ingenieros.',
    objetivo: 'Llega a la plataforma escribiendo el programa.',
    explicacion: 'Escribe una instrucción por línea, con paréntesis: avanzar(). Para no repetir la misma línea muchas veces, usa for: las líneas con 4 espacios debajo de él se repiten.',
    ejemplo: 'for i in range(3):\n    avanzar()',
    maps: [{ dir: 0, grid: ['~~~~~~~~', '########', 'S.....M#', '########'] }],
    eficiencia: { max: 2, texto: 'Resuélvelo en 2 líneas o menos' },
    experto: { texto: 'Usa una variable para el número de pasos', check: (src) => /^\s*\w+\s*=\s*\d+/m.test(src) },
    starter: '# Escribe una instrucción por línea.\n# Ya está la primera; agrega las que faltan.\navanzar()\n',
    pistas: [
      'Cuenta las casillas: el dron debe avanzar 6 veces en línea recta.',
      'Puedes escribir avanzar() seis veces, o usar: for i in range(6): y debajo, con 4 espacios, avanzar()',
      'for i in range(6):\n    avanzar()'
    ]
  },
  {
    id: '1-2', nivel: 1, modo: 'codigo', titulo: 'Escalera larga del Barrio Blanco', lugar: 'Barrio Blanco',
    concepto: 'for con varias instrucciones',
    historia: 'Esta escalera tiene cinco escalones. Copiar y pegar no es programar.',
    objetivo: 'Sube los cinco escalones hasta la plataforma.',
    explicacion: 'Dentro de un for pueden ir varias líneas: todas las que tengan la misma sangría (4 espacios) se repiten juntas, en orden.',
    ejemplo: 'for i in range(2):\n    avanzar()\n    girar_derecha()',
    maps: [{ dir: 0, grid: ['#####M#', '####..#', '###..##', '##..###', '#..####', 'S.#####'] }],
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas o menos' },
    experto: { texto: 'Imprime el número de cada escalón con print()', check: (src) => /print\s*\(/.test(src) },
    starter: '# Un escalón es: avanzar, girar a la izquierda, avanzar, girar a la derecha.\nfor escalon in range(5):\n    avanzar()\n    # escribe aquí los otros 3 movimientos (con 4 espacios al inicio)\n',
    pistas: [
      'El primer movimiento del escalón ya está escrito. ¿Cuáles faltan?',
      'Debajo de avanzar() agrega girar_izquierda(), avanzar() y girar_derecha(), cada uno con 4 espacios al inicio.',
      'for escalon in range(5):\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()'
    ]
  },
  {
    id: '1-3', nivel: 1, modo: 'codigo', titulo: 'Mientras haya camino', lugar: 'Atalaya',
    concepto: 'while e if',
    historia: 'Dos rutas distintas, un solo programa. El dron debe decidir con su sensor.',
    objetivo: 'Un solo programa debe funcionar en los dos mapas.',
    explicacion: 'while repite mientras una condición sea verdadera; «not en_meta()» significa «todavía no llegué». if/else elige entre dos caminos: si la condición se cumple hace lo primero, si no, lo de else.',
    ejemplo: 'if camino_libre():\n    avanzar()\nelse:\n    girar_derecha()',
    maps: [
      { dir: 0, grid: ['####M#', '####.#', 'S....#'] },
      { dir: 0, grid: ['#M...#', '####.#', '####.#', 'S....#'] }
    ],
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas o menos' },
    experto: { texto: 'Cuenta los giros en una variable e imprímela', check: (src) => /\+=\s*1/.test(src) && /print\s*\(/.test(src) },
    starter: 'while not en_meta():\n    if camino_libre():\n        pass  # cambia «pass» por lo que hace el dron si el camino está libre\n    else:\n        pass  # cambia «pass» por lo que hace si hay un obstáculo\n',
    pistas: [
      'La estructura ya está. Solo debes reemplazar los dos «pass».',
      'Si el camino está libre, el dron avanza. Si no, gira. En estos mapas la calle dobla hacia la izquierda del dron.',
      'while not en_meta():\n    if camino_libre():\n        avanzar()\n    else:\n        girar_izquierda()'
    ]
  },
  {
    id: '1-4', nivel: 1, modo: 'codigo', titulo: 'Reactivar Cenabastos', lugar: 'Central de abastos',
    concepto: 'Funciones',
    historia: 'Cada puesto del mercado necesita su batería. El movimiento se repite: conviértelo en una función con nombre.',
    objetivo: 'Recoge las tres baterías y llega a la plataforma.',
    explicacion: 'Una función es una instrucción nueva que inventas tú. Se define una vez con def y después se usa (se «llama») las veces que quieras, escribiendo su nombre con paréntesis.',
    ejemplo: 'def media_vuelta():\n    girar_derecha()\n    girar_derecha()\n\nmedia_vuelta()',
    maps: [{ dir: 0, grid: ['######', '###.M#', '##.B##', '#.B###', 'SB####'] }],
    eficiencia: { max: 9, texto: 'Resuélvelo en 9 líneas o menos' },
    experto: { texto: 'Define una función propia con def', check: (src) => /^\s*def\s+\w+/m.test(src) },
    starter: '# En cada puesto: avanzar, recoger, girar a la izquierda, avanzar, girar a la derecha.\ndef puesto():\n    avanzar()\n    recoger()\n    # completa los otros 3 movimientos\n\n# Ahora usa la función 3 veces y al final avanza una vez más.\n',
    pistas: [
      'Completa la función con girar_izquierda(), avanzar() y girar_derecha(). Luego llama a puesto() tres veces.',
      'Para llamarla tres veces: for i in range(3): y debajo, con sangría, puesto(). Al final falta un avanzar().',
      'def puesto():\n    avanzar()\n    recoger()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n\nfor i in range(3):\n    puesto()\navanzar()'
    ]
  },
  // ---------------- NIVEL 2 · Listas y diccionarios ----------------
  {
    id: '2-1', nivel: 2, modo: 'codigo', titulo: 'La lista de tramos', lugar: 'Cenabastos, entrada norte',
    concepto: 'Recorrer una lista',
    historia: 'La central de abastos envía la ruta como una lista: cuántas casillas avanzar antes de cada giro a la derecha. Cada mapa trae una lista distinta.',
    objetivo: 'Recorre la lista «pasos»: en cada tramo avanza esa cantidad y gira a la derecha.',
    explicacion: 'for elemento in lista: toma cada valor de la lista, uno por uno. avanzar(n) avanza n casillas de una vez.',
    ejemplo: 'numeros = [2, 5]\nfor n in numeros:\n    print(n)',
    maps: [
      { dir: 0, grid: ['######', '#S...#', '####.#', '####M#', '######'], datos: { pasos: [3, 2] } },
      { dir: 0, grid: ['#####', '#S..#', '###.#', '###.#', '##M.#', '#####'], datos: { pasos: [2, 3, 1] } }
    ],
    requisito: { texto: 'Recorre la lista con «for ... in pasos» (sin while)', check: (src) => /for\s+\w+\s+in\s+pasos\b/.test(src) && !/\bwhile\b/.test(src) },
    eficiencia: { max: 3, texto: 'Resuélvelo en 3 líneas' },
    experto: { texto: 'Imprime cada tramo con print()', check: (src) => /print\s*\(/.test(src) },
    starter: '# «pasos» ya existe (míralo en la tarjeta del reto).\nfor tramo in pasos:\n    # avanza «tramo» casillas y luego gira a la derecha\n    pass\n',
    pistas: [
      'Dentro del for, la variable «tramo» vale primero el primer número de la lista, luego el segundo, etc.',
      'Usa avanzar(tramo) y después girar_derecha(), los dos con 4 espacios de sangría.',
      'for tramo in pasos:\n    avanzar(tramo)\n    girar_derecha()'
    ]
  },
  {
    id: '2-2', nivel: 2, modo: 'codigo', titulo: 'Inventario de baterías', lugar: 'Pasillo de verduras',
    concepto: 'Crear listas con append',
    historia: 'El administrador quiere saber en qué paso del pasillo aparece cada batería. Hay que anotar los números en una lista.',
    objetivo: 'Recoge las baterías, guarda en una lista el número de paso de cada una e imprime la lista al final.',
    explicacion: 'Una lista vacía se crea con []. lista.append(valor) agrega un valor al final. Una variable contador (paso += 1) lleva la cuenta de los pasos.',
    ejemplo: 'notas = []\nnotas.append(4)\nnotas.append(5)\nprint(notas)   # [4, 5]',
    maps: [
      { dir: 0, grid: ['#########', '#S.B.B.M#', '#########'], salida: ['[2, 4]'] },
      { dir: 0, grid: ['###########', '#SB..B.B.M#', '###########'], salida: ['[1, 4, 6]'] }
    ],
    eficiencia: { max: 9, texto: 'Resuélvelo en 9 líneas o menos' },
    experto: { texto: 'Imprime también cuántas fueron con len()', check: (src) => /len\s*\(/.test(src) },
    starter: 'encontradas = []   # lista vacía\npaso = 0\nwhile not en_meta():\n    avanzar()\n    paso += 1\n    # si hay batería: recógela y agrega «paso» a la lista\n\nprint(encontradas)\n',
    pistas: [
      'Dentro del while, después de paso += 1, pregunta con if hay_bateria():',
      'Dentro del if van dos líneas (8 espacios): recoger() y encontradas.append(paso).',
      '    if hay_bateria():\n        recoger()\n        encontradas.append(paso)'
    ]
  },
  {
    id: '2-3', nivel: 2, modo: 'codigo', titulo: 'Precios del mercado', lugar: 'Puestos de Cenabastos',
    concepto: 'Diccionarios',
    historia: 'Cada producto tiene un precio en fichas. El dron debe avanzar tantas casillas como fichas cueste el pedido completo.',
    objetivo: 'Suma el precio de cada producto del pedido (usa el diccionario «precios») y avanza el total.',
    explicacion: 'precios["papa"] busca en el diccionario el valor de la clave "papa". Para sumar se empieza con total = 0 y se va agregando con +=.',
    ejemplo: 'edades = {"Ana": 12, "Luis": 14}\nprint(edades["Luis"])   # 14',
    maps: [
      { dir: 0, grid: ['########', '#S....M#', '########'], datos: { precios: { papa: 2, yuca: 3, cebolla: 1 }, pedido: ['papa', 'cebolla', 'papa'] } },
      { dir: 0, grid: ['##########', '#S......M#', '##########'], datos: { precios: { papa: 2, yuca: 3, cebolla: 1 }, pedido: ['yuca', 'yuca', 'cebolla'] } }
    ],
    requisito: { texto: 'Usa el diccionario: precios[...] (sin while)', check: (src) => /precios\s*\[/.test(src) && !/\bwhile\b/.test(src) },
    eficiencia: { max: 4, texto: 'Resuélvelo en 4 líneas' },
    experto: { texto: 'Imprime el total con un mensaje: "Total: " + str(total)', check: (src) => /str\s*\(\s*total\s*\)/.test(src) && /print/.test(src) },
    starter: 'total = 0\nfor producto in pedido:\n    # suma a total el precio de este producto\n    pass\navanzar(total)\n',
    pistas: [
      'El precio del producto actual es precios[producto].',
      'Dentro del for: total += precios[producto]',
      'total = 0\nfor producto in pedido:\n    total += precios[producto]\navanzar(total)'
    ]
  },
  // ---------------- NIVEL 3 · Funciones, objetos y recursión ----------------
  {
    id: '3-1', nivel: 3, modo: 'codigo', titulo: 'Metros a casillas', lugar: 'Taller de robots',
    concepto: 'Funciones con return',
    historia: 'Los planos del taller vienen en metros y cada casilla mide 10 metros. Haz una función que convierta.',
    objetivo: 'Crea la función casillas(metros) que devuelva metros // 10 y úsala para recorrer la lista «metros» (avanza y gira a la derecha en cada tramo).',
    explicacion: 'return devuelve un resultado a quien llamó la función. «//» es la división entera: 30 // 10 da 3.',
    ejemplo: 'def triple(n):\n    return n * 3\n\nx = triple(2)   # x vale 6',
    maps: [
      { dir: 0, grid: ['######', '#S...#', '####.#', '####M#', '######'], datos: { metros: [30, 20] } },
      { dir: 0, grid: ['#####', '#S..#', '###.#', '###.#', '##M.#', '#####'], datos: { metros: [20, 30, 10] } }
    ],
    requisito: { texto: 'Define una función con def que use return (sin while)', check: (src) => /^\s*def\s+\w+\s*\(\s*\w+/m.test(src) && /\breturn\b/.test(src) && !/\bwhile\b/.test(src) },
    eficiencia: { max: 6, texto: 'Resuélvelo en 6 líneas o menos' },
    experto: { texto: 'Imprime cuántas casillas tiene cada tramo', check: (src) => /print\s*\(/.test(src) },
    starter: 'def casillas(m):\n    # devuelve cuántas casillas son «m» metros\n    return 0\n\nfor m in metros:\n    avanzar(casillas(m))\n    girar_derecha()\n',
    pistas: [
      'Solo falta corregir el return: ahora devuelve 0.',
      'Cada casilla son 10 metros, así que las casillas son m // 10.',
      'def casillas(m):\n    return m // 10'
    ]
  },
  {
    id: '3-2', nivel: 3, modo: 'codigo', titulo: 'El robot Chispa', lugar: 'Taller de robots',
    concepto: 'Clases y objetos',
    historia: 'El taller fabrica robots de mantenimiento. Cada robot lleva la cuenta de las baterías que ha recogido.',
    objetivo: 'Completa el método recargar() de la clase Robot. Crea el robot «Chispa», recoge las 3 baterías, llega a la meta e imprime su nombre y cuántas baterías tiene (Chispa 3).',
    explicacion: 'self.baterias es un dato que guarda cada robot. Dentro de un método, self es el robot que lo está usando. chispa.recargar() ejecuta el método para ese robot.',
    ejemplo: 'class Contador:\n    def __init__(self):\n        self.valor = 0\n    def sumar(self):\n        self.valor += 1',
    maps: [{ dir: 0, grid: ['#######', '#SBBBM#', '#######'], salida: ['Chispa 3'] }],
    requisito: { texto: 'Usa la clase Robot y sus atributos con self', check: (src) => /class\s+Robot\b/.test(src) && /self\.baterias/.test(src) && /\.recargar\s*\(/.test(src) },
    eficiencia: { max: 14, texto: 'Resuélvelo en 14 líneas o menos' },
    experto: { texto: 'Agrega el método informe() que imprima los datos del robot', check: (src) => /def\s+informe\s*\(\s*self/.test(src) },
    starter: 'class Robot:\n    def __init__(self, nombre):\n        self.nombre = nombre\n        self.baterias = 0\n\n    def recargar(self):\n        # 1) recoge la batería   2) suma 1 a self.baterias\n        pass\n\nchispa = Robot("Chispa")\nfor i in range(3):\n    avanzar()\n    chispa.recargar()\navanzar()\nprint(chispa.nombre, chispa.baterias)\n',
    pistas: [
      'Solo falta el contenido de recargar(): reemplaza el pass.',
      'Dentro de recargar() van dos líneas: recoger() y self.baterias += 1',
      '    def recargar(self):\n        recoger()\n        self.baterias += 1'
    ]
  },
  {
    id: '3-3', nivel: 3, modo: 'codigo', titulo: 'Escalera recursiva', lugar: 'Torre del taller',
    concepto: 'Recursión',
    historia: 'La torre tiene escaleras de distinta altura. Subir n escalones es subir uno y luego subir n − 1.',
    objetivo: 'Escribe subir(n) de forma recursiva (que se llame a sí misma) y úsala con la variable «escalones».',
    explicacion: 'Una función recursiva resuelve un pedacito y se llama a sí misma para el resto. El caso base (n == 0) la detiene; sin él, se llamaría para siempre.',
    ejemplo: 'def cuenta(n):\n    if n == 0:\n        return\n    print(n)\n    cuenta(n - 1)',
    maps: [
      { dir: 0, grid: ['#####', '###M#', '##..#', '#..##', 'S.###'], datos: { escalones: 3 } },
      { dir: 0, grid: ['#####M#', '####..#', '###..##', '##..###', '#..####', 'S.#####'], datos: { escalones: 5 } }
    ],
    requisito: {
      texto: 'Usa recursión: la función se llama a sí misma (sin for ni while)',
      check: (src) => { const m = src.match(/def\s+(\w+)\s*\(/); if (!m) return false; const n = (src.match(new RegExp('\\b' + m[1] + '\\s*\\(', 'g')) || []).length; return n >= 3 && !/\b(for|while)\b/.test(src); }
    },
    eficiencia: { max: 9, texto: 'Resuélvelo en 9 líneas o menos' },
    experto: { texto: 'Imprime el número de cada escalón al subirlo', check: (src) => /print\s*\(/.test(src) },
    starter: 'def subir(n):\n    if n == 0:      # caso base: ya no quedan escalones\n        return\n    # sube UN escalón: avanzar, girar izquierda, avanzar, girar derecha\n\n    # y ahora sube los que faltan (llama a subir con uno menos)\n\nsubir(escalones)\n',
    pistas: [
      'Debajo del if, escribe los 4 movimientos de un escalón con 4 espacios de sangría.',
      'Al final de la función, la llamada recursiva: subir(n - 1)',
      'def subir(n):\n    if n == 0:\n        return\n    avanzar()\n    girar_izquierda()\n    avanzar()\n    girar_derecha()\n    subir(n - 1)\n\nsubir(escalones)'
    ]
  },
  // ---------------- NIVEL 4 · Algoritmos ----------------
  {
    id: '4-1', nivel: 4, modo: 'codigo', titulo: 'La carga más pesada', lugar: 'Terminal de transporte',
    concepto: 'Buscar el máximo',
    historia: 'Los camiones llegan con cargas distintas. El dron debe avanzar tantas casillas como la carga más grande.',
    objetivo: 'Encuentra el valor mayor de la lista «cargas» sin usar max() y avanza esa cantidad.',
    explicacion: 'Algoritmo del máximo: empieza suponiendo que el primero es el mayor; recorre la lista y, cada vez que encuentres uno más grande, cámbialo.',
    ejemplo: 'menor = notas[0]\nfor n in notas:\n    if n < menor:\n        menor = n',
    maps: [
      { dir: 0, grid: ['########', '#S....M#', '########'], datos: { cargas: [3, 5, 2] } },
      { dir: 0, grid: ['##########', '#S......M#', '##########'], datos: { cargas: [4, 2, 7, 1] } }
    ],
    requisito: { texto: 'Recorre «cargas» sin usar max() ni while', check: (src) => /\bcargas\b/.test(src) && !/\bmax\s*\(/.test(src) && !/\bwhile\b/.test(src) && !/sorted|\.sort/.test(src) },
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas' },
    experto: { texto: 'Imprime también en qué posición estaba', check: (src) => /print\s*\(/.test(src) && /range\s*\(\s*len/.test(src) },
    starter: 'mayor = cargas[0]\nfor c in cargas:\n    # si c es más grande que mayor, guarda c en mayor\n    pass\navanzar(mayor)\n',
    pistas: [
      'Reemplaza el pass por un if que compare c con mayor.',
      'if c > mayor: y dentro (8 espacios) mayor = c',
      'mayor = cargas[0]\nfor c in cargas:\n    if c > mayor:\n        mayor = c\navanzar(mayor)'
    ]
  },
  {
    id: '4-2', nivel: 4, modo: 'codigo', titulo: 'Buscar el barrio', lugar: 'Calles de Cúcuta',
    concepto: 'Búsqueda lineal',
    historia: 'El dron recorre una avenida con barrios en orden. Debe detenerse en el barrio de destino.',
    objetivo: 'Encuentra en qué posición de la lista «barrios» está el «destino» y avanza esa posición + 1 casillas.',
    explicacion: 'Búsqueda lineal: revisa los elementos uno por uno hasta encontrar el que buscas. range(len(lista)) recorre las posiciones 0, 1, 2…',
    ejemplo: 'for i in range(len(barrios)):\n    print(i, barrios[i])',
    maps: [
      { dir: 0, grid: ['######', '#S..M#', '######'], datos: { barrios: ['Atalaya', 'Motilones', 'La Libertad', 'Belén'], destino: 'La Libertad' } },
      { dir: 0, grid: ['#######', '#S...M#', '#######'], datos: { barrios: ['Belén', 'Caobos', 'La Ceiba', 'Motilones', 'Atalaya'], destino: 'Motilones' } }
    ],
    requisito: { texto: 'Compara cada barrio con «destino» usando == (sin while)', check: (src) => /\bdestino\b/.test(src) && /==/.test(src) && !/\bwhile\b/.test(src) },
    eficiencia: { max: 5, texto: 'Resuélvelo en 5 líneas' },
    experto: { texto: 'Imprime el nombre del barrio encontrado', check: (src) => /print\s*\(/.test(src) },
    starter: 'posicion = 0\nfor i in range(len(barrios)):\n    # si el barrio en la posición i es el destino, guarda i en posicion\n    pass\navanzar(posicion + 1)\n',
    pistas: [
      'El barrio en la posición i es barrios[i].',
      'if barrios[i] == destino: y dentro posicion = i',
      'posicion = 0\nfor i in range(len(barrios)):\n    if barrios[i] == destino:\n        posicion = i\navanzar(posicion + 1)'
    ]
  },
  {
    id: '4-3', nivel: 4, modo: 'codigo', titulo: 'Ordenar los paquetes', lugar: 'Centro de distribución',
    concepto: 'Ordenamiento burbuja',
    historia: 'Los paquetes deben salir del más liviano al más pesado. Ordénalos tú mismo, comparando de a dos.',
    objetivo: 'Ordena la lista «paquetes» de menor a mayor sin usar sorted() ni sort(), imprímela y avanza a la meta.',
    explicacion: 'Ordenamiento burbuja: compara cada elemento con el siguiente y, si están al revés, intercámbialos. Repitiendo esa pasada varias veces, los grandes «suben» al final como burbujas.',
    ejemplo: 'if a[0] > a[1]:\n    temp = a[0]\n    a[0] = a[1]\n    a[1] = temp',
    maps: [
      { dir: 0, grid: ['####', '#SM#', '####'], datos: { paquetes: [3, 1, 2] }, salida: ['[1, 2, 3]'] },
      { dir: 0, grid: ['####', '#SM#', '####'], datos: { paquetes: [5, 4, 9, 1, 7] }, salida: ['[1, 4, 5, 7, 9]'] }
    ],
    requisito: { texto: 'Ordena tú mismo (sin sorted() ni .sort())', check: (src) => !/sorted\s*\(|\.sort\s*\(/.test(src) && /paquetes\s*\[/.test(src) },
    eficiencia: { max: 10, texto: 'Resuélvelo en 10 líneas o menos' },
    experto: { texto: 'Cuenta cuántos intercambios hiciste e imprímelo', check: (src) => /\+=\s*1/.test(src) },
    starter: 'n = len(paquetes)\nfor vuelta in range(n):\n    for j in range(n - 1):\n        # si paquetes[j] es mayor que paquetes[j + 1], intercámbialos\n        pass\nprint(paquetes)\navanzar()\n',
    pistas: [
      'Reemplaza el pass por un if que compare paquetes[j] con paquetes[j + 1].',
      'Para intercambiar usa una variable temporal: temp = paquetes[j], luego paquetes[j] = paquetes[j + 1], y paquetes[j + 1] = temp.',
      '        if paquetes[j] > paquetes[j + 1]:\n            temp = paquetes[j]\n            paquetes[j] = paquetes[j + 1]\n            paquetes[j + 1] = temp'
    ]
  },
  {
    id: '4-4', nivel: 4, modo: 'codigo', titulo: 'La ruta más corta', lugar: 'Cúcuta · Villa del Rosario · Los Patios',
    concepto: 'Buscar el mínimo en un diccionario',
    historia: 'Hay varias rutas para llevar el último repuesto. El diccionario «rutas» dice cuántas casillas mide cada una.',
    objetivo: 'Encuentra la ruta más corta sin usar min(): imprime su nombre y avanza su distancia.',
    explicacion: 'Recorrer un diccionario con for da sus claves (los nombres de las rutas). Con rutas[nombre] obtienes la distancia. Guarda la menor distancia y el nombre que la tiene.',
    ejemplo: 'for nombre in rutas:\n    print(nombre, rutas[nombre])',
    maps: [
      { dir: 0, grid: ['#######', '#S...M#', '#######'], datos: { rutas: { 'Puente Simón Bolívar': 6, 'Autopista Internacional': 4, 'Avenida Libertadores': 5 } }, salida: ['Autopista Internacional'] },
      { dir: 0, grid: ['######', '#S..M#', '######'], datos: { rutas: { 'Anillo Vial': 7, 'Centro': 3, 'Los Patios': 5 } }, salida: ['Centro'] }
    ],
    requisito: { texto: 'Recorre «rutas» sin usar min() ni while', check: (src) => /\brutas\b/.test(src) && !/\bmin\s*\(/.test(src) && !/\bwhile\b/.test(src) && !/sorted|\.sort/.test(src) },
    eficiencia: { max: 8, texto: 'Resuélvelo en 8 líneas o menos' },
    experto: { texto: 'Imprime también la distancia', check: (src) => (src.match(/print\s*\(/g) || []).length >= 2 },
    starter: 'mejor = ""\nmenor = 1000   # un número más grande que cualquier ruta\nfor nombre in rutas:\n    # si la distancia de esta ruta es menor que «menor», guarda la distancia y el nombre\n    pass\nprint(mejor)\navanzar(menor)\n',
    pistas: [
      'La distancia de la ruta actual es rutas[nombre].',
      'if rutas[nombre] < menor: y dentro dos líneas: menor = rutas[nombre] y mejor = nombre',
      'for nombre in rutas:\n    if rutas[nombre] < menor:\n        menor = rutas[nombre]\n        mejor = nombre'
    ]
  }
];

// Ya no quedan niveles bloqueados por desarrollo
window.CF_LOCKED = [];
