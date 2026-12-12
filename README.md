# Código Frontera · v1.0

Videojuego web con tutoría inteligente para aprender programación, pensado para estudiantes de grados 6 a 11 de Cúcuta.

Proyecto Integrador AR (167410) · Ingeniería de Sistemas · Universidad de Pamplona.

> **Desplegarlo gratis en internet (GitHub + Neon + Render):** sigue [`docs/GUIA_DESPLIEGUE.md`](docs/GUIA_DESPLIEGUE.md).

## Qué incluye

| Componente | Estado |
|---|---|
| Catálogo de colegios de Cúcuta con buscador | Hecho |
| Registro de estudiantes | Hecho |
| Datos separados por colegio | Hecho |
| Ruta de retos | Hecho |
| Verificación en el servidor | Hecho |
| Cronómetro por reto | Hecho |
| Puntaje por tiempo | Hecho |
| Clasificación | Hecho |
| Registro de docentes | Hecho |
| Salones con código de registro y cupo | Hecho |
| Administración (estadísticas y control de cuentas) | Hecho |
| Base de datos | Hecho |
| Retos y tutor | Hecho |
| Modo práctica sin servidor | Hecho |
| 19 retos en 5 niveles, con lecciones | Hecho |

Detalle de cada componente:

- **Catálogo de colegios de Cúcuta:** `db/colegios_cucuta.json` trae 456 colegios que se cargan solos la primera vez que arranca el servidor.
  - 428 vienen del directorio de establecimientos de la Secretaría de Educación Municipal de Cúcuta. Se dejaron fuera los jardines infantiles y preescolares, porque no tienen grados 6 a 11.
  - 28 son colegios privados de Cúcuta que no estaban en ese directorio, tomados de los datos oficiales del MEN publicados en miacademia.ai.
  - Al registrarse, estudiantes y docentes escriben el nombre y la lista se va reduciendo: no importan las tildes, las mayúsculas ni el orden de las palabras.
  - El administrador puede agregar colegios que falten; el formulario avisa si ya hay uno con nombre parecido.
  - `CF_SIN_CATALOGO=si` evita cargar el catálogo.

- **Registro de estudiantes:** el estudiante escribe el **código de su salón** (se lo da su docente), un seudónimo y un PIN de 4 a 6 números.
  - El código lo deja en su colegio, su grado (6 a 11) y su grupo (`6-01`, `6-A`…). Al escribirlo, el juego muestra a qué colegio y curso pertenece y cuántos cupos quedan.
  - No importan las mayúsculas, los espacios ni el guion.
  - Sin un código válido no se puede crear cuenta.
- **Salones y cupo:** cada docente crea sus salones (grado, grupo y número de estudiantes) al registrarse o después, en **Panel docente → Salones y códigos de registro**.
  - Cada salón recibe un código, p. ej. `6A-K7M2QX`.
  - Cuando se completa el número de estudiantes, nadie más puede registrarse en ese salón. Así se evitan cuentas extra.
  - El docente puede cambiar el número (nunca por debajo de los ya registrados), pedir un código nuevo (el anterior deja de servir) o eliminar el salón (los estudiantes registrados se conservan).
  - Solo el docente que creó el salón, o el administrador, puede cambiarlo. Los estudiantes simulados no ocupan cupo.
  - Con PostgreSQL, el cupo se revisa dentro de una transacción: aunque muchos se registren al mismo tiempo, no se pasa del número.
- **Datos separados por colegio:** cada docente ve solo su colegio; el administrador ve todos.
- **Ruta de retos:** es un camino visual. Cada reto se abre al superar el anterior, y el bloqueo se aplica en el servidor.
- **Verificación en el servidor:** el servidor vuelve a ejecutar cada solución en todos los mapas del reto antes de darlo por superado.
- **Cronómetro por reto:**
  - corre solo con el reto abierto;
  - se pausa si se cambia de pestaña;
  - el tiempo lo lleva el servidor.
- **Puntaje por tiempo:** se calcula como `1000 − 2 × segundos` (mínimo 100), más 50 por la estrella de eficiencia y 50 por la estrella experta.
- **Clasificación:** dos Top 5.
  - El primero es por reto, de menor a mayor tiempo.
  - El segundo es general, con quienes completaron los 19 retos, ordenados por tiempo promedio.
  - El estudiante la ve por colegio, grado o curso; el docente la filtra por grado o curso.
- **Registro de docentes:** cada docente elige su colegio y escribe el **código de acceso docente** (`Codigo_Frontera26` por defecto; se cambia con la variable `CF_CODIGO_DOCENTE`). Así los estudiantes no pueden crear cuentas docentes.
- **Administración:** sección aparte que solo ve la cuenta de administrador (botón «Administración» arriba). Tiene cuatro pestañas:
  - **Estadísticas:** totales, rutas y edades, nivel alcanzado, y tablas por grado, por curso, por colegio y por reto. Se filtran por colegio, grado y curso, con o sin estudiantes simulados, y se exportan a CSV.
  - **Estudiantes:** todos los colegios; buscar por seudónimo; editar seudónimo, colegio, grado, grupo, edad y ruta; cambiar PIN; reiniciar el avance; eliminar.
  - **Docentes:** editar nombre y colegio, cambiar contraseña, eliminar.
  - **Colegios:** buscar, ver estadísticas o el panel de un colegio, agregar y eliminar.
  - Además:
  - crear colegios;
  - eliminar colegios y cuentas;
  - cambiar el PIN de un estudiante;
  - agregar y quitar datos simulados.
- **Base de datos:** PostgreSQL (`db/schema.sql`), o un archivo local cuando no hay `DATABASE_URL`.
- **Retos y tutor:** 19 retos en 5 niveles, intérprete de Python seguro, 3 pistas por reto y modo conversación con IA.
  - Nivel 0 (bloques): secuencias, giros, repetición, condicionales y ciclos con sensor.
  - Nivel 1 (Python): instrucciones, for, while/if y funciones.
  - Nivel 2: listas (recorrer y append) y diccionarios.
  - Nivel 3: funciones con return, clases y objetos, y recursión.
  - Nivel 4: algoritmos de máximo, búsqueda lineal, ordenamiento burbuja y mínimo en un diccionario.
  - Cada reto explica el concepto nuevo con un ejemplo, y cada nivel tiene una mini-lección que aparece la primera vez que se entra.
  - Desde el nivel 2, cada mapa trae datos distintos, así el programa debe usar las variables y no números fijos. Algunos retos además revisan lo que imprime el programa o piden usar el concepto del reto (por ejemplo, recursión).
- **Modo práctica sin servidor:** al abrir `index.html` con doble clic se puede jugar; el avance queda en el navegador.

## Aspecto visual

- **Tema «Ciudad 3D de noche».** El mapa se dibuja en 3D isométrico con estilo ilustrado (`js/game.js`): edificios con ventanas encendidas, árboles, jardines, río y un dron caricatura con faro, cuyos ojos miran hacia donde va.
  - Donde un edificio taparía la calle, se dibuja un jardín bajo para que la ruta siempre se vea.
  - Los colores del mapa están en `window.CF_ISO`, al inicio de `js/game.js`.
- **Interfaz.** Usa la letra Fredoka, incluida en `fonts/` (licencia SIL OFL), y bordes con relieve.
- **Brillo al pasar el cursor.** Botones, pestañas, nodos de la ruta, bloques, campos, listas y enlaces se iluminan al pasar el cursor, y el botón principal late suavemente. Con el teclado (Tab) se ve el mismo brillo. Se desactiva si el sistema pide reducir el movimiento.

## Cómo ejecutarlo en un computador

Requiere [Node.js 18 o superior](https://nodejs.org).

- **Windows:** doble clic en `iniciar.bat`. La primera vez pide crear la cuenta del administrador. Luego abre http://localhost:8080.
- **macOS o Linux:** `./iniciar.sh`.
- **Sin base de datos externa:** los datos quedan en `datos/bd.json`. No hace falta `npm install`.
- **Con PostgreSQL:** define `DATABASE_URL` y ejecuta `npm install`, una sola vez, para el paquete `pg`.

```bash
# Windows (PowerShell)
$env:DATABASE_URL="postgresql://usuario:clave@servidor/bd?sslmode=require"; node server.js
# macOS / Linux
DATABASE_URL="postgresql://..." node server.js
```

El servidor crea las tablas solo al arrancar. También se pueden crear a mano con `psql "$DATABASE_URL" -f db/schema.sql`.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Cadena de conexión PostgreSQL (Neon, Supabase, Render). Si falta, se usa `datos/bd.json` |
| `CF_SECRETO` | Texto aleatorio que firma las sesiones; así no se cierran si el servidor se reinicia |
| `CF_ADMIN_USUARIO`, `CF_ADMIN_CLAVE`, `CF_ADMIN_NOMBRE` | Opcionales: crean otra cuenta de administrador al arrancar. Si no se definen y no existe ningún administrador, se crea la cuenta inicial `admin` (en el código solo está el hash de su contraseña) |
| `ANTHROPIC_API_KEY`, `CF_MODELO` | Opcionales: tutor de IA en modo conversación |
| `CF_CODIGO_DOCENTE` | Código que se pide para registrarse como docente (por defecto `Codigo_Frontera26`) |
| `CF_RESTABLECER_ADMIN` | Con el valor `si`, al arrancar deja la cuenta `admin` con la contraseña inicial. Quítala después |
| `PORT` | Puerto (por defecto 8080) |

`.env.ejemplo` tiene una plantilla.

## Comandos

```bash
node server.js crear-colegio "Colegio Sagrado Corazón" Cúcuta   # agrega un colegio que no esté en el catálogo
node server.js listar-colegios
node server.js crear-docente admin "Nombre" admin               # administrador
node server.js crear-docente profe.tec "Nombre" docente 1       # docente del colegio con id 1
node server.js listar-docentes
node server.js eliminar-docente profe.tec
node server.js restablecer-admin                               # deja «admin» con la contraseña inicial (o restablecer_admin.bat)
npm test                                                        # pruebas automáticas
```

Existe una cuenta inicial de administrador, `admin`; en el código solo está el hash de su contraseña, que se cambia en Administración → Docentes → Contraseña. Los docentes también pueden registrarse desde el juego, en **Panel docente → Registrarme como docente**, con el código de acceso docente.

## Cómo se separan los datos y los permisos

| Quién | Qué puede hacer |
|---|---|
| Estudiante | Jugar los retos que tiene abiertos y ver la clasificación de su colegio |
| Docente | Ver estudiantes, avance y clasificación **solo de su colegio**; filtrar por grado o curso; cambiar PIN; eliminar estudiantes; agregar o quitar datos simulados |
| Administrador | Todo lo anterior en cualquier colegio; además, crear y eliminar colegios, eliminar cuentas docentes y borrar todos los estudiantes de un colegio |

Todas las reglas se comprueban en el servidor. El navegador no decide qué reto está abierto, cuánto tiempo pasó ni si un programa es correcto.

## Seguridad y protección de datos de menores

**Datos que se guardan:**
- Los estudiantes solo dan seudónimo, grado, grupo y banda de edad (menor o mayor de 13). El juego no pide nombre, documento ni correo.
- Se rechazan los seudónimos que parecen un teléfono o un documento.
- La base de datos no guarda contraseñas ni PIN: guarda solo su hash (scrypt con sal).

**Sesiones y accesos:**
- Las sesiones van en cookies firmadas (HMAC), `HttpOnly` y `SameSite=Strict`. Duran 4 horas para el docente y 8 para el estudiante.
- Toda petición que cambia datos debe traer la cabecera `X-CF`, como protección adicional contra CSRF.
- Hay límites de intentos: 10 inicios de sesión docentes cada 15 minutos por dirección, y 8 intentos de PIN cada 15 minutos por estudiante.
- Ante un error de acceso se muestra el mismo mensaje, exista o no el usuario.

**Tutor de IA:**
- Los menores de 13 usan solo el modo guiado.
- El modo conversación no recibe datos personales.
- El servidor quita correos y teléfonos de los mensajes y bloquea las respuestas que traen soluciones completas.

**Archivos protegidos:** la web no sirve `servidor/`, `db/`, `datos/`, `tests/`, `docs/`, `server.js` ni `package.json`.

**Límites conocidos:**
- El cronómetro mide el tiempo con el reto abierto. Un estudiante que ya conoce la solución (por ejemplo, copiada) obtiene un tiempo bajo.
- El docente debe tener esto en cuenta al usar la clasificación como evaluación.

## Pruebas

```bash
npm test                                                                   # retos + servidor con archivo local
DATABASE_URL=postgres://... CF_PRUEBA_LIMPIAR_PG=si node tests/test_servidor.js   # servidor con PostgreSQL (¡borra las tablas!)
```

- `test_retos.js` (16 pruebas): solución de referencia de cada reto, tercera pista y mensajes de error en español.
- `test_buscador.js` (10 pruebas): búsqueda sin tildes y en cualquier orden, catálogo sin repetidos ni jardines.
- `test_servidor.js` (114 pruebas): salones (código de registro, cupo lleno, permisos, código nuevo), sección de administración (permisos, estadísticas con filtros, edición de estudiantes y docentes), catálogo de colegios, código de acceso docente, requisitos y salida de los retos, registro de docentes y estudiantes, formato de grados, separación por colegio, desbloqueo de la ruta, verificación en el servidor, cronómetro, puntaje, Top 5, permisos, cookies y archivos protegidos.
- GitHub Actions (`.github/workflows/pruebas.yml`) ejecuta las pruebas con archivo local y con un PostgreSQL 16 real en cada envío.

## Estructura

```
index.html               pantallas: inicio y acceso, ubicación, ruta, reto, clasificación, panel
css/styles.css           estilos (tema «Ciudad 3D de noche» y brillo al pasar el cursor)
fonts/                   letra Fredoka (woff2) y su licencia
js/levels.js             banco de retos y pistas
js/interpreter.js        intérprete de Python seguro con errores en español
js/blocks.js             editor de bloques y traducción a Python
js/buscador.js           buscador de colegios (filtra mientras se escribe)
js/reglas.js             reglas compartidas: desbloqueo de la ruta, puntaje, formato de grados
js/game.js               mapa en 3D isométrico y animación del dron (colores en CF_ISO)
js/tutor.js              diagnóstico de errores y conexión con el tutor de IA
js/app.js                estudiante: acceso, ruta, cronómetro, ejecución, clasificación
js/panel.js              panel docente y administración
server.js                servidor y API REST
servidor/almacen_pg.js   acceso a PostgreSQL
servidor/almacen_json.js almacenamiento local en archivo (misma interfaz)
db/colegios_cucuta.json  catálogo de colegios de Cúcuta
db/schema.sql            esquema de la base de datos (tablas, índices y vistas)
docs/GUIA_DESPLIEGUE.md  paso a paso del despliegue gratuito
render.yaml              despliegue en Render (Blueprint)
tests/                   pruebas automáticas
iniciar.bat / .sh        inicio con doble clic
crear_docente.bat        crea la cuenta de administrador en Windows
```

## Modelo de datos (PostgreSQL)

```
colegios (id, nombre, municipio, codigo_docente, origen: catalogo | manual)
   ├── docentes (id, usuario, nombre, rol, colegio_id → colegios, clave_sal, clave_hash)
   ├── salones (id, colegio_id → colegios, docente_id → docentes, grado, grupo, codigo, cupo)
   └── estudiantes (id, colegio_id → colegios, seudonimo, grado 6–11, grupo, banda_edad, ruta, pin_hash)
           └── progreso (estudiante_id → estudiantes, reto_id → retos, intentos, pistas, tiempo_seg,
                         completado, tiempo_completado_seg, puntaje, estrellas, sin_pistas, completado_en)
retos (id, orden, nivel, titulo, concepto, modo)
vistas: v_ranking_reto, v_ranking_general
```

## Tecnologías

- HTML, CSS y JavaScript sin frameworks.
- Node.js 18 o superior, con una sola dependencia: `pg`.
- PostgreSQL 14 o superior.

## Autor

Danny Lizka Vargas Rico · Ingeniería de Sistemas, Universidad de Pamplona.
