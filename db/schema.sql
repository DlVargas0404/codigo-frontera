-- =====================================================================
-- Código Frontera · esquema de la base de datos (PostgreSQL 14 o superior)
-- El servidor lo aplica solo al arrancar; también se puede ejecutar a mano:
--   psql "$DATABASE_URL" -f db/schema.sql
-- =====================================================================

-- Colegios participantes. (codigo_docente es interno: ya no se usa para registrarse;
-- el registro docente pide un solo código de acceso, CF_CODIGO_DOCENTE.)
CREATE TABLE IF NOT EXISTS colegios (
  id              SERIAL PRIMARY KEY,
  nombre          VARCHAR(120) NOT NULL,
  municipio       VARCHAR(80)  NOT NULL DEFAULT 'Cúcuta',
  codigo_docente  VARCHAR(12)  NOT NULL UNIQUE,
  creado          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (nombre, municipio)
);
-- 'catalogo' = cargado desde db/colegios_cucuta.json; 'manual' = creado por el administrador
ALTER TABLE colegios ADD COLUMN IF NOT EXISTS origen VARCHAR(10) NOT NULL DEFAULT 'manual';

-- Docentes y administradores. El administrador no pertenece a un colegio
-- y puede ver todos; el docente solo ve su colegio.
CREATE TABLE IF NOT EXISTS docentes (
  id          SERIAL PRIMARY KEY,
  usuario     VARCHAR(32)  NOT NULL UNIQUE,
  nombre      VARCHAR(120) NOT NULL,
  rol         VARCHAR(10)  NOT NULL CHECK (rol IN ('docente', 'admin')),
  colegio_id  INTEGER REFERENCES colegios(id) ON DELETE CASCADE,
  clave_sal   VARCHAR(32)  NOT NULL,
  clave_hash  VARCHAR(128) NOT NULL,
  creado      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CHECK (rol = 'admin' OR colegio_id IS NOT NULL)
);

-- Estudiantes: solo seudónimo, grado y banda de edad (sin datos personales).
-- El PIN se guarda con hash y sal.
CREATE TABLE IF NOT EXISTS estudiantes (
  id                 SERIAL PRIMARY KEY,
  colegio_id         INTEGER     NOT NULL REFERENCES colegios(id) ON DELETE CASCADE,
  seudonimo          VARCHAR(20) NOT NULL,
  grado              SMALLINT    NOT NULL CHECK (grado BETWEEN 6 AND 11),
  grupo              VARCHAR(2)  NOT NULL,
  banda_edad         VARCHAR(5)  NOT NULL CHECK (banda_edad IN ('menor', 'mayor')),
  ruta               VARCHAR(12) CHECK (ruta IN ('exploradora', 'directa')),
  puntaje_ubicacion  SMALLINT,
  pin_sal            VARCHAR(32) NOT NULL,
  pin_hash           VARCHAR(128) NOT NULL,
  simulado           BOOLEAN     NOT NULL DEFAULT false,
  creado             TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- El seudónimo es único dentro de cada colegio, sin distinguir mayúsculas
CREATE UNIQUE INDEX IF NOT EXISTS ux_estudiantes_seudonimo ON estudiantes (colegio_id, lower(seudonimo));
CREATE INDEX IF NOT EXISTS idx_estudiantes_grado ON estudiantes (colegio_id, grado, grupo);

-- Salones: el docente crea uno por cada grado-grupo que tiene a cargo.
--  · codigo: lo entrega a sus estudiantes; sin él no se pueden registrar.
--  · cupo:   número de estudiantes del salón; cuando se llena, nadie más puede crear cuenta en él.
CREATE TABLE IF NOT EXISTS salones (
  id          SERIAL PRIMARY KEY,
  colegio_id  INTEGER     NOT NULL REFERENCES colegios(id) ON DELETE CASCADE,
  docente_id  INTEGER     REFERENCES docentes(id) ON DELETE SET NULL,
  grado       SMALLINT    NOT NULL CHECK (grado BETWEEN 6 AND 11),
  grupo       VARCHAR(2)  NOT NULL,
  codigo      VARCHAR(12) NOT NULL UNIQUE,
  cupo        SMALLINT    NOT NULL CHECK (cupo BETWEEN 1 AND 60),
  creado      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (colegio_id, grado, grupo)
);

-- Catálogo de retos (el servidor lo sincroniza con js/levels.js al arrancar)
CREATE TABLE IF NOT EXISTS retos (
  id        VARCHAR(5)   PRIMARY KEY,
  orden     SMALLINT     NOT NULL UNIQUE,
  nivel     SMALLINT     NOT NULL,
  titulo    VARCHAR(80)  NOT NULL,
  concepto  VARCHAR(80)  NOT NULL,
  modo      VARCHAR(8)   NOT NULL CHECK (modo IN ('bloques', 'codigo'))
);

-- Avance de cada estudiante en cada reto
CREATE TABLE IF NOT EXISTS progreso (
  estudiante_id          INTEGER    NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
  reto_id                VARCHAR(5) NOT NULL REFERENCES retos(id),
  intentos               INTEGER    NOT NULL DEFAULT 0,
  pistas                 INTEGER    NOT NULL DEFAULT 0,
  tiempo_seg             INTEGER    NOT NULL DEFAULT 0,   -- tiempo acumulado en el reto
  completado             BOOLEAN    NOT NULL DEFAULT false,
  tiempo_completado_seg  INTEGER,                         -- tiempo con el que lo superó
  puntaje                INTEGER,
  estrella_eficiencia    BOOLEAN    NOT NULL DEFAULT false,
  estrella_experto       BOOLEAN    NOT NULL DEFAULT false,
  sin_pistas             BOOLEAN,
  completado_en          TIMESTAMPTZ,
  actualizado            TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (estudiante_id, reto_id)
);

-- ---------------------------------------------------------------------
-- Vistas para consultas del docente o reportes (las usa el informe del piloto)
-- ---------------------------------------------------------------------

-- Tiempo y puntaje de cada estudiante en cada reto superado
CREATE OR REPLACE VIEW v_ranking_reto AS
SELECT e.colegio_id, e.id AS estudiante_id, e.seudonimo, e.grado, e.grupo,
       (e.grado || '-' || e.grupo) AS grado_grupo, p.reto_id,
       p.tiempo_completado_seg, p.puntaje,
       RANK() OVER (PARTITION BY e.colegio_id, p.reto_id ORDER BY p.tiempo_completado_seg, p.puntaje DESC) AS posicion
FROM progreso p JOIN estudiantes e ON e.id = p.estudiante_id
WHERE p.completado;

-- Estudiantes que terminaron todos los retos, con su tiempo promedio
CREATE OR REPLACE VIEW v_ranking_general AS
SELECT e.colegio_id, e.id AS estudiante_id, e.seudonimo, e.grado, e.grupo,
       (e.grado || '-' || e.grupo) AS grado_grupo,
       SUM(p.tiempo_completado_seg)               AS tiempo_total_seg,
       ROUND(AVG(p.tiempo_completado_seg), 1)     AS tiempo_promedio_seg,
       SUM(p.puntaje)                             AS puntaje_total
FROM estudiantes e JOIN progreso p ON p.estudiante_id = e.id AND p.completado
GROUP BY e.colegio_id, e.id, e.seudonimo, e.grado, e.grupo
HAVING COUNT(*) = (SELECT COUNT(*) FROM retos);
