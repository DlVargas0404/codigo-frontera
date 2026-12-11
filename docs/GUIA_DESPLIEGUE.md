# Guía de despliegue gratuito · Código Frontera v1.0

**Resultado:** el juego, el panel docente, la clasificación y la base de datos PostgreSQL quedan publicados en internet, con una dirección como `https://codigo-frontera.onrender.com`.

**Costo:** $0, sin tarjeta de crédito. Se usan tres servicios gratuitos:

| Servicio | Para qué | Plan gratuito |
|---|---|---|
| **GitHub** | Guardar el código | Repositorios ilimitados |
| **Neon** | Base de datos PostgreSQL | Permanente, sin tarjeta, 1 GB por proyecto |
| **Render** | Ejecutar el servidor de Node.js | 750 horas al mes. Se duerme tras 15 min sin visitas |

> **Por qué Neon y no la base de datos de Render:** la base PostgreSQL gratuita de Render se borra 30 días después de crearla. La de Neon no vence.

**Tiempo estimado:** 30 a 40 minutos la primera vez.

---

## Paso 0 · Antes de empezar

1. Descomprime `codigo-frontera-v1.0.zip`.
2. Verifica que dentro de la carpeta estén directamente estos archivos: `index.html`, `server.js`, `package.json`, `render.yaml`, y las carpetas `js`, `css`, `db`, `servidor`, `tests`, `docs` y `.github`.
   - La carpeta `.github` está oculta. En Windows: Explorador → Vista → Mostrar → Elementos ocultos.
3. Ten a mano una contraseña para el administrador, de **mínimo 10 caracteres**. Por ejemplo: `Frontera-Cucuta-2026`.

---

## Paso 1 · Subir el proyecto a GitHub

Lo más común es que el error de despliegue venga de este paso: los archivos deben quedar en la **raíz** del repositorio, no dentro de una subcarpeta.

### Opción A · Desde la página de GitHub (sin instalar nada)

1. Entra a <https://github.com> e inicia sesión.
2. Arriba a la derecha, haz clic en **+ → New repository**.
3. Configura el repositorio:
   - En **Repository name**, escribe `codigo-frontera`.
   - Elige **Public** o **Private**; los dos sirven con Render.
   - **No** marques «Add a README».
4. Clic en **Create repository**.
5. En la pantalla siguiente, clic en el enlace **uploading an existing file**.
6. Abre la carpeta descomprimida y selecciona **todo su contenido**, no la carpeta misma (Ctrl + A). Arrástralo a la página.
   - Si ya tenías el repositorio de la versión anterior, sube los archivos encima: GitHub reemplaza los que tienen el mismo nombre.
7. No subas `node_modules` ni `datos` si aparecen. No hacen falta y `datos` puede tener información local.
8. Abajo, clic en **Commit changes**.
9. Comprueba que en la página principal del repositorio se vean `index.html`, `server.js` y `package.json` en la lista. Si ves una sola carpeta (por ejemplo `codigo-frontera/`), los archivos quedaron un nivel abajo: bórralos y súbelos otra vez desde dentro de la carpeta.

> La carpeta oculta `.github` contiene las pruebas automáticas. Si la carga web no la sube, el despliegue funciona igual.

### Opción B · Con Git (consola)

```bash
cd codigo-frontera
git init
git add .
git commit -m "Código Frontera v1.0"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/codigo-frontera.git
git push -u origin main
```

---

## Paso 2 · Crear la base de datos en Neon

1. Entra a <https://neon.tech> y haz clic en **Sign up**. Usa **Continue with GitHub** para no crear otra contraseña.
2. Si Neon te pide crear un proyecto, configúralo así:
   - **Project name:** `codigo-frontera`
   - **Postgres version:** la que venga por defecto (16 o 17).
   - **Region:** **AWS US East 1 (N. Virginia)**. Es la más cercana a Colombia y coincide con la región de Render del Paso 3.
3. Clic en **Create project**.
4. En el panel del proyecto, clic en el botón **Connect**.
5. En la ventana que aparece, configura la conexión:
   - Verifica que **Connection pooling** esté **activado**. La dirección debe contener `-pooler`.
   - Copia la **cadena de conexión** completa. Se ve así:
     ```
     postgresql://neondb_owner:AbC123xyz@ep-algo-123456-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
     ```
6. Guárdala en un bloc de notas. Es una contraseña: **no la subas a GitHub ni la compartas**.

No hace falta crear tablas. El servidor las crea solo la primera vez que arranca, a partir de `db/schema.sql`.

---

## Paso 3 · Publicar el servidor en Render

1. Entra a <https://render.com> y haz clic en **Get Started**. Usa **GitHub** para registrarte.
2. Autoriza a Render para ver tus repositorios. Puedes darle acceso solo a `codigo-frontera`.
3. Elige una de las dos formas siguientes.

### 3A · Con el Blueprint (recomendado, lee `render.yaml`)

1. En el Dashboard, clic en **New → Blueprint**.
2. Elige el repositorio `codigo-frontera`.
3. Render muestra el servicio `codigo-frontera` (plan **Free**) y pide dos valores:
   - **DATABASE_URL:** pega la cadena de conexión de Neon del Paso 2.
   - **CF_ADMIN_CLAVE:** la contraseña del administrador, de mínimo 10 caracteres.
4. Clic en **Deploy Blueprint** (o **Apply**).

Las demás variables ya vienen en `render.yaml`:
- `CF_SECRETO` lo genera Render solo y firma las sesiones.
- El usuario administrador es `admin`.
- La versión de Node.js es la 22.

### 3B · Manual (si el Blueprint te pide tarjeta o falla)

1. Clic en **New → Web Service** y elige el repositorio.
2. Llena el formulario:

| Campo | Valor |
|---|---|
| Name | `codigo-frontera` |
| Region | Virginia (US East) |
| Branch | `main` |
| Runtime / Language | Node |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Instance Type | **Free** |

3. En **Environment Variables**, agrega:

| Key | Value |
|---|---|
| `DATABASE_URL` | La cadena de Neon |
| `CF_ADMIN_USUARIO` | `admin` |
| `CF_ADMIN_CLAVE` | Tu contraseña (mínimo 10 caracteres) |
| `CF_ADMIN_NOMBRE` | `Danny Lizka Vargas Rico` |
| `CF_SECRETO` | Un texto largo al azar, por ejemplo 40 letras y números mezclados |
| `NODE_VERSION` | `22` |

4. En **Advanced → Health Check Path**, escribe `/api/estado`.
5. Clic en **Deploy Web Service**.

### Esperar el despliegue

La primera vez tarda de 2 a 5 minutos. En la pestaña **Logs** deben aparecer estas líneas:

```
Cuenta de administrador «admin» creada desde las variables de entorno.
Código Frontera 1.0.0 en http://localhost:10000
Base de datos: PostgreSQL
```

Arriba aparece la dirección pública, por ejemplo `https://codigo-frontera.onrender.com`. Si el nombre estaba ocupado, Render le agrega letras al final.

---

## Paso 4 · Comprobar que todo funciona

1. Abre `https://TU-DIRECCION.onrender.com/api/estado`. Debe responder algo como:
   ```json
   {"servidor":true,"version":"1.0.0","ia":false,"modelo":null,"bd":"PostgreSQL","retos":9}
   ```
   Lo importante es que diga `"bd":"PostgreSQL"`.
2. Abre `https://TU-DIRECCION.onrender.com`. Debe verse el inicio del juego.
3. Para crear el primer colegio como administrador:
   1. Entra a **Panel docente**.
   2. Inicia sesión con el usuario `admin` y tu contraseña.
   3. Baja a **Colegios**. Los 456 colegios de Cúcuta ya están cargados. Si alguno no aparece, créalo con el formulario.
   4. Entrega a los docentes el **código de acceso docente**: `Codigo_Frontera26`. Compártelo solo con docentes.
4. Para registrar a un docente, en otra ventana o en modo incógnito:
   1. Entra a **Panel docente → Registrarme como docente**.
   2. Escribe parte del nombre del colegio, elígelo de la lista y escribe el código de acceso docente, su nombre, un usuario y una contraseña.
   3. El docente solo verá los estudiantes de su colegio.
5. Para registrar a un estudiante:
   1. En el inicio, elige **Soy nuevo**.
   2. Escribe parte del nombre del colegio y elígelo de la lista. Luego llena seudónimo, grado (6 a 11), grupo (`01`, `02`, `A`, `B`…), edad y PIN.
   3. Responde la prueba de ubicación. Aparece la ruta con los retos bloqueados.
6. Para la demostración, en el panel docente haz clic en **Agregar estudiantes simulados**. El panel y la clasificación se llenan con 12 estudiantes de ejemplo. Al terminar, haz clic en **Quitar estudiantes simulados**.

---

### La sección de Administración

Con la cuenta `admin` aparece arriba el botón **Administración** (nadie más lo ve). Ahí puedes:
- ver estadísticas generales y filtrarlas por colegio, grado y curso;
- buscar, editar, reiniciar o eliminar estudiantes de cualquier colegio, y cambiarles el PIN;
- corregir los datos de los docentes, cambiarles la contraseña o eliminarlos;
- agregar o eliminar colegios.

## Paso 5 · El día de la presentación

- **Despierta el servidor antes.** En el plan gratuito, Render apaga el servicio tras 15 minutos sin visitas, y la primera visita tarda alrededor de un minuto en cargar. Abre la página 5 minutos antes y déjala abierta.
- **Las sesiones no se pierden.** Si Render reinicia el servicio, los estudiantes siguen con su sesión, porque está firmada con `CF_SECRETO`. Los datos están en Neon y no se pierden.
- **Plan B sin internet.** En un computador con Node.js, haz doble clic en `iniciar.bat` y abre `http://localhost:8080`. Funciona igual, pero guarda los datos en `datos/bd.json`.
- **Plan C, solo jugar.** Abre `index.html` con doble clic. Es el modo práctica: tiene todos los retos, pero no hay registro, clasificación ni panel.

---

## Cambiar el código de acceso docente (opcional)

Si el repositorio de GitHub es **público**, cualquiera puede leer el código por defecto en `server.js`. Hay dos formas de protegerlo:
- hacer el repositorio **privado** (Render funciona igual);
- en Render → **Environment**, agregar `CF_CODIGO_DOCENTE` con un código nuevo. Las cuentas docentes ya creadas siguen funcionando.

## Actualizar el proyecto

Cada vez que subas cambios a la rama `main` de GitHub, Render vuelve a desplegar solo, en 2 a 3 minutos. La base de datos de Neon se conserva.

---

## Problemas frecuentes

| Lo que ves | Causa | Solución |
|---|---|---|
| Render: `Could not read package.json` o `Cannot find module` | Los archivos están dentro de una subcarpeta en GitHub | Repite el Paso 1 subiendo el **contenido** de la carpeta |
| Logs: `No se pudo abrir la base de datos` o `password authentication failed` | `DATABASE_URL` mal copiada | Vuelve a copiarla desde Neon → Connect. En Render: Environment → editar → **Save, rebuild and deploy** |
| Logs: `getaddrinfo ENOTFOUND` | Falta un pedazo de la cadena de conexión | Cópiala completa, desde `postgresql://` hasta el final |
| El admin no puede entrar | La contraseña tiene menos de 10 caracteres, o cambiaste `CF_ADMIN_CLAVE` después de crear la cuenta (la cuenta se crea una sola vez) | En Neon → **SQL Editor** ejecuta `DELETE FROM docentes WHERE usuario = 'admin';` y en Render haz **Manual Deploy → Restart service**: la cuenta se crea de nuevo con la clave actual |
| La página carga muy lento | El servicio estaba dormido | Espera un minuto; es normal en el plan gratuito |
| El panel dice «El panel no está disponible en esta publicación» | Abriste la copia de GitHub Pages | Usa la dirección `.onrender.com` |
| Un estudiante olvidó su PIN | — | Panel docente → botón **PIN** en su fila |
| «El código de acceso docente no es correcto» | Se escribió distinto (distingue mayúsculas) | Debe ser exactamente `Codigo_Frontera26`, o el valor de `CF_CODIGO_DOCENTE` si lo cambiaste en Render |

---

## Copias de seguridad

- **Desde el panel:** **Exportar CSV**, por colegio o por curso.
- **Desde Neon:** la pestaña **Backup & Restore** permite restaurar a un momento anterior dentro del periodo gratuito. También puedes usar este comando, con la misma cadena de conexión:
  ```bash
  pg_dump "CADENA_DE_NEON" > respaldo.sql
  ```

## Activar el tutor de IA (opcional)

Si tienes una clave de la API de Anthropic, agrégala en Render → **Environment** → `ANTHROPIC_API_KEY`. El modo conversación se activa solo para estudiantes de 13 años o más. Sin la clave, el tutor funciona con las pistas sin conexión.
