-- Esquema multi-odontólogo. Compatible con MySQL 8 y MariaDB 10.4+ (XAMPP).
-- Regla de oro: toda tabla con datos de un odontólogo lleva odontologo_id, y toda consulta filtra por él.
-- Las fechas y horas de los turnos se guardan en hora local. Las columnas *_en se guardan en UTC.

-- ── Plataforma ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS plataforma (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  telefono VARCHAR(20) NOT NULL DEFAULT '',
  precio_base INT UNSIGNED NOT NULL DEFAULT 0,
  precio_adicional INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS administradores (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  clave_hash VARCHAR(255) NOT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_administradores_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sesiones_admin (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  administrador_id INT UNSIGNED NOT NULL,
  expira_en DATETIME NOT NULL,
  KEY ix_sesiones_admin_expira (expira_en),
  CONSTRAINT sesiones_admin_fk FOREIGN KEY (administrador_id) REFERENCES administradores (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS odontologos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(40) NOT NULL,
  estado ENUM('activo','suspendido') NOT NULL DEFAULT 'activo',
  max_consultorios SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  precio_mensual INT UNSIGNED NOT NULL DEFAULT 0,
  notas TEXT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_odontologos_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Un pago por mes y por odontólogo. periodo = 'AAAA-MM'.
CREATE TABLE IF NOT EXISTS pagos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  periodo CHAR(7) NOT NULL,
  importe INT UNSIGNED NOT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_pagos_periodo (odontologo_id, periodo),
  CONSTRAINT pagos_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Cada odontólogo ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS configuracion (
  odontologo_id INT UNSIGNED NOT NULL PRIMARY KEY,
  nombre_consultorio VARCHAR(120) NOT NULL,
  nombre_profesional VARCHAR(120) NOT NULL DEFAULT '',
  matricula VARCHAR(60) NOT NULL DEFAULT '',
  telefono VARCHAR(20) NOT NULL DEFAULT '',
  email VARCHAR(160) NOT NULL DEFAULT '',
  instagram VARCHAR(80) NOT NULL DEFAULT '',
  intervalo_min SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  anticipacion_min_horas SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  anticipacion_max_dias SMALLINT UNSIGNED NOT NULL DEFAULT 45,
  cancelacion_min_horas SMALLINT UNSIGNED NOT NULL DEFAULT 4,
  max_turnos_paciente SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  confirmacion_automatica TINYINT(1) NOT NULL DEFAULT 1,
  recordatorio_activo TINYINT(1) NOT NULL DEFAULT 1,
  recordatorio_horas SMALLINT UNSIGNED NOT NULL DEFAULT 24,
  bot_activo TINYINT(1) NOT NULL DEFAULT 1,
  bot_modo ENUM('siempre','palabras') NOT NULL DEFAULT 'palabras',
  bot_saludo VARCHAR(500) NOT NULL DEFAULT '',
  bot_pausa_horas SMALLINT UNSIGNED NOT NULL DEFAULT 6,
  web_publicada MEDIUMTEXT NULL,
  web_borrador MEDIUMTEXT NULL,
  CONSTRAINT configuracion_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS consultorios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  direccion VARCHAR(200) NOT NULL DEFAULT '',
  localidad VARCHAR(120) NOT NULL DEFAULT '',
  mapa_url VARCHAR(500) NOT NULL DEFAULT '',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_consultorios_nombre (odontologo_id, nombre),
  CONSTRAINT consultorios_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  clave_hash VARCHAR(255) NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_usuarios_email (odontologo_id, email),
  CONSTRAINT usuarios_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  expira_en DATETIME NOT NULL,
  KEY ix_sesiones_expira (expira_en),
  CONSTRAINT sesiones_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Enlaces de un solo uso para que el odontólogo elija su contraseña (alta u olvido).
CREATE TABLE IF NOT EXISTS enlaces_acceso (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  expira_en DATETIME NOT NULL,
  CONSTRAINT enlaces_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fotos y logo de la página. Van en la base para que entren en el mismo backup.
CREATE TABLE IF NOT EXISTS imagenes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  datos MEDIUMBLOB NOT NULL,
  creado_en DATETIME NOT NULL,
  CONSTRAINT imagenes_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS obras_sociales (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  indicaciones VARCHAR(500) NOT NULL DEFAULT '',
  pide_credencial TINYINT(1) NOT NULL DEFAULT 1,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  orden SMALLINT NOT NULL DEFAULT 100,
  UNIQUE KEY uq_obras_nombre (odontologo_id, nombre),
  CONSTRAINT obras_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS servicios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NOT NULL DEFAULT '',
  duracion_min SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  precio INT UNSIGNED NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  orden SMALLINT NOT NULL DEFAULT 100,
  UNIQUE KEY uq_servicios_nombre (odontologo_id, nombre),
  CONSTRAINT servicios_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- dia_semana: 0 = domingo … 6 = sábado. Un día puede tener varias franjas.
CREATE TABLE IF NOT EXISTS horarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  consultorio_id INT UNSIGNED NOT NULL,
  dia_semana TINYINT UNSIGNED NOT NULL,
  desde TIME NOT NULL,
  hasta TIME NOT NULL,
  CONSTRAINT horarios_consultorio_fk FOREIGN KEY (consultorio_id) REFERENCES consultorios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vacaciones, feriados o ausencias. Sin horas = día completo. Sin consultorio = en todos.
CREATE TABLE IF NOT EXISTS bloqueos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  consultorio_id INT UNSIGNED NULL,
  fecha_desde DATE NOT NULL,
  fecha_hasta DATE NOT NULL,
  hora_desde TIME NULL,
  hora_hasta TIME NULL,
  motivo VARCHAR(160) NOT NULL DEFAULT '',
  KEY ix_bloqueos_fechas (odontologo_id, fecha_desde, fecha_hasta),
  CONSTRAINT bloqueos_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id),
  CONSTRAINT bloqueos_consultorio_fk FOREIGN KEY (consultorio_id) REFERENCES consultorios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pacientes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  nombre VARCHAR(160) NOT NULL,
  dni VARCHAR(12) NULL,
  telefono VARCHAR(20) NULL,
  email VARCHAR(160) NULL,
  fecha_nacimiento DATE NULL,
  obra_social_id INT UNSIGNED NULL,
  nro_credencial VARCHAR(60) NULL,
  notas TEXT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_pacientes_dni (odontologo_id, dni),
  KEY ix_pacientes_telefono (odontologo_id, telefono),
  KEY ix_pacientes_nombre (odontologo_id, nombre),
  CONSTRAINT pacientes_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id),
  CONSTRAINT pacientes_obra_fk FOREIGN KEY (obra_social_id) REFERENCES obras_sociales (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS turnos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  consultorio_id INT UNSIGNED NOT NULL,
  token CHAR(32) NOT NULL,
  paciente_id INT UNSIGNED NOT NULL,
  servicio_id INT UNSIGNED NOT NULL,
  obra_social_id INT UNSIGNED NOT NULL,
  telefono VARCHAR(20) NULL,
  fecha DATE NOT NULL,
  hora_inicio TIME NOT NULL,
  hora_fin TIME NOT NULL,
  estado ENUM('pendiente','confirmado','atendido','ausente','cancelado') NOT NULL,
  origen ENUM('web','whatsapp','consultorio') NOT NULL,
  nota VARCHAR(500) NOT NULL DEFAULT '',
  nota_interna TEXT NULL,
  asistencia_confirmada TINYINT(1) NOT NULL DEFAULT 0,
  cancelado_por ENUM('paciente','consultorio') NULL,
  recordatorio_en DATETIME NULL,
  creado_en DATETIME NOT NULL,
  actualizado_en DATETIME NOT NULL,
  UNIQUE KEY uq_turnos_token (token),
  KEY ix_turnos_fecha (odontologo_id, fecha, hora_inicio),
  KEY ix_turnos_telefono (odontologo_id, telefono, fecha),
  KEY ix_turnos_paciente (paciente_id, fecha),
  CONSTRAINT turnos_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id),
  CONSTRAINT turnos_consultorio_fk FOREIGN KEY (consultorio_id) REFERENCES consultorios (id),
  CONSTRAINT turnos_paciente_fk FOREIGN KEY (paciente_id) REFERENCES pacientes (id),
  CONSTRAINT turnos_servicio_fk FOREIGN KEY (servicio_id) REFERENCES servicios (id),
  CONSTRAINT turnos_obra_fk FOREIGN KEY (obra_social_id) REFERENCES obras_sociales (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── WhatsApp: una sesión por odontólogo ─────────────────────────────

-- El proceso del bot escribe acá y el backoffice lo lee.
CREATE TABLE IF NOT EXISTS wa_estado (
  odontologo_id INT UNSIGNED NOT NULL PRIMARY KEY,
  estado ENUM('desconectado','conectando','qr','conectado') NOT NULL DEFAULT 'desconectado',
  qr TEXT NULL,
  telefono VARCHAR(20) NULL,
  nombre VARCHAR(120) NULL,
  aviso VARCHAR(300) NULL,
  comando ENUM('vincular','desvincular') NULL,
  latido_en DATETIME NULL,
  CONSTRAINT wa_estado_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Credenciales de cada WhatsApp vinculado (reemplaza a los archivos auth de Baileys).
CREATE TABLE IF NOT EXISTS wa_sesion (
  odontologo_id INT UNSIGNED NOT NULL,
  tipo VARCHAR(40) NOT NULL,
  clave VARCHAR(191) NOT NULL,
  valor MEDIUMTEXT NOT NULL,
  PRIMARY KEY (odontologo_id, tipo, clave),
  CONSTRAINT wa_sesion_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS wa_conversaciones (
  odontologo_id INT UNSIGNED NOT NULL,
  jid VARCHAR(100) NOT NULL,
  telefono VARCHAR(20) NULL,
  nombre VARCHAR(120) NOT NULL DEFAULT '',
  paso VARCHAR(40) NULL,
  datos TEXT NULL,
  pausado_hasta DATETIME NULL,
  silenciado TINYINT(1) NOT NULL DEFAULT 0,
  atendido TINYINT(1) NOT NULL DEFAULT 0,
  ultimo_en DATETIME NOT NULL,
  PRIMARY KEY (odontologo_id, jid),
  KEY ix_conv_ultimo (odontologo_id, ultimo_en),
  CONSTRAINT wa_conv_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cola de mensajes que la web o el backoffice le piden enviar al bot.
CREATE TABLE IF NOT EXISTS wa_salientes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  odontologo_id INT UNSIGNED NOT NULL,
  telefono VARCHAR(20) NOT NULL,
  texto TEXT NOT NULL,
  tipo VARCHAR(30) NOT NULL,
  turno_id INT UNSIGNED NULL,
  estado ENUM('pendiente','enviando','enviado','error','vencido') NOT NULL DEFAULT 'pendiente',
  intentos TINYINT UNSIGNED NOT NULL DEFAULT 0,
  detalle VARCHAR(300) NULL,
  creado_en DATETIME NOT NULL,
  enviado_en DATETIME NULL,
  KEY ix_salientes_estado (odontologo_id, estado, id),
  CONSTRAINT wa_salientes_odontologo_fk FOREIGN KEY (odontologo_id) REFERENCES odontologos (id),
  CONSTRAINT wa_salientes_turno_fk FOREIGN KEY (turno_id) REFERENCES turnos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO plataforma (id, nombre) VALUES (1, 'Turnos Odontológicos');
