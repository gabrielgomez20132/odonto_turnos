-- Flujos del bot armados por cada odontólogo, y respuestas automáticas por palabras clave.

-- grafo = lo que se está editando; publicado = lo que usa el bot. A lo sumo uno activo por odontólogo.
-- Sin ninguno activo, el bot usa la conversación original.
CREATE TABLE IF NOT EXISTS flujos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  grafo MEDIUMTEXT NOT NULL,
  publicado MEDIUMTEXT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 0,
  creado_en DATETIME NOT NULL,
  actualizado_en DATETIME NOT NULL,
  KEY ix_flujos_activo (odontologo_id, activo),
  CONSTRAINT flujos_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS respuestas (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  palabras VARCHAR(500) NOT NULL,
  respuesta TEXT NOT NULL,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  usos INT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_respuestas (odontologo_id, activa),
  CONSTRAINT respuestas_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- pide_atencion: motivo por el que alguien pidió hablar con una persona. Se limpia cuando el odontólogo contesta.
-- datos: un flujo guarda más cosas por charla que la conversación original.
-- Va todo en una sola sentencia y al final: si algo se corta antes, la migración se puede repetir.
ALTER TABLE wa_conversaciones ADD COLUMN pide_atencion VARCHAR(300) NULL, MODIFY COLUMN datos MEDIUMTEXT NULL;
