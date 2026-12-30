-- Esquema de Odonto Turnos. Compatible con MySQL 8 y MariaDB 10.4+ (XAMPP).
-- Las fechas y horas de los turnos se guardan en hora local del consultorio.
-- Las columnas *_en (creado_en, enviado_en…) se guardan en UTC.

CREATE TABLE IF NOT EXISTS configuracion (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  nombre_consultorio VARCHAR(120) NOT NULL,
  nombre_profesional VARCHAR(120) NOT NULL,
  matricula VARCHAR(60) NOT NULL DEFAULT '',
  presentacion TEXT NOT NULL,
  direccion VARCHAR(200) NOT NULL DEFAULT '',
  localidad VARCHAR(120) NOT NULL DEFAULT '',
  mapa_url VARCHAR(500) NOT NULL DEFAULT '',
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
  bot_pausa_horas SMALLINT UNSIGNED NOT NULL DEFAULT 6
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  clave_hash VARCHAR(255) NOT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  expira_en DATETIME NOT NULL,
  KEY ix_sesiones_expira (expira_en),
  CONSTRAINT fk_sesiones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS obras_sociales (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  indicaciones VARCHAR(500) NOT NULL DEFAULT '',
  pide_credencial TINYINT(1) NOT NULL DEFAULT 1,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  orden SMALLINT NOT NULL DEFAULT 100,
  UNIQUE KEY uq_obras_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS servicios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NOT NULL DEFAULT '',
  duracion_min SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  precio INT UNSIGNED NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  orden SMALLINT NOT NULL DEFAULT 100,
  UNIQUE KEY uq_servicios_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- dia_semana: 0 = domingo … 6 = sábado. Un día puede tener varias franjas.
CREATE TABLE IF NOT EXISTS horarios (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  dia_semana TINYINT UNSIGNED NOT NULL,
  desde TIME NOT NULL,
  hasta TIME NOT NULL,
  KEY ix_horarios_dia (dia_semana)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vacaciones, feriados o ausencias. Sin horas = día completo.
CREATE TABLE IF NOT EXISTS bloqueos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  fecha_desde DATE NOT NULL,
  fecha_hasta DATE NOT NULL,
  hora_desde TIME NULL,
  hora_hasta TIME NULL,
  motivo VARCHAR(160) NOT NULL DEFAULT '',
  KEY ix_bloqueos_fechas (fecha_desde, fecha_hasta)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pacientes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(160) NOT NULL,
  dni VARCHAR(12) NULL,
  telefono VARCHAR(20) NULL,
  email VARCHAR(160) NULL,
  fecha_nacimiento DATE NULL,
  obra_social_id INT UNSIGNED NULL,
  nro_credencial VARCHAR(60) NULL,
  notas TEXT NULL,
  creado_en DATETIME NOT NULL,
  UNIQUE KEY uq_pacientes_dni (dni),
  KEY ix_pacientes_telefono (telefono),
  KEY ix_pacientes_nombre (nombre),
  CONSTRAINT fk_pacientes_obra FOREIGN KEY (obra_social_id) REFERENCES obras_sociales (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS turnos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
  KEY ix_turnos_fecha (fecha, hora_inicio),
  KEY ix_turnos_paciente (paciente_id, fecha),
  KEY ix_turnos_telefono (telefono, fecha),
  CONSTRAINT fk_turnos_paciente FOREIGN KEY (paciente_id) REFERENCES pacientes (id),
  CONSTRAINT fk_turnos_servicio FOREIGN KEY (servicio_id) REFERENCES servicios (id),
  CONSTRAINT fk_turnos_obra FOREIGN KEY (obra_social_id) REFERENCES obras_sociales (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Estado de la conexión de WhatsApp. El proceso del bot escribe acá y el backoffice lo lee.
CREATE TABLE IF NOT EXISTS wa_estado (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  estado ENUM('desconectado','conectando','qr','conectado') NOT NULL DEFAULT 'desconectado',
  qr TEXT NULL,
  telefono VARCHAR(20) NULL,
  nombre VARCHAR(120) NULL,
  aviso VARCHAR(300) NULL,
  comando ENUM('vincular','desvincular') NULL,
  latido_en DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Credenciales de la sesión de WhatsApp (reemplaza a los archivos auth_info de Baileys).
CREATE TABLE IF NOT EXISTS wa_sesion (
  tipo VARCHAR(40) NOT NULL,
  clave VARCHAR(191) NOT NULL,
  valor MEDIUMTEXT NOT NULL,
  PRIMARY KEY (tipo, clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS wa_conversaciones (
  jid VARCHAR(100) NOT NULL PRIMARY KEY,
  telefono VARCHAR(20) NULL,
  nombre VARCHAR(120) NOT NULL DEFAULT '',
  paso VARCHAR(40) NULL,
  datos TEXT NULL,
  pausado_hasta DATETIME NULL,
  silenciado TINYINT(1) NOT NULL DEFAULT 0,
  atendido TINYINT(1) NOT NULL DEFAULT 0,
  ultimo_en DATETIME NOT NULL,
  KEY ix_conv_ultimo (ultimo_en),
  KEY ix_conv_telefono (telefono)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cola de mensajes que la web o el backoffice le piden enviar al bot.
CREATE TABLE IF NOT EXISTS wa_salientes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  telefono VARCHAR(20) NOT NULL,
  texto TEXT NOT NULL,
  tipo VARCHAR(30) NOT NULL,
  turno_id INT UNSIGNED NULL,
  estado ENUM('pendiente','enviando','enviado','error','vencido') NOT NULL DEFAULT 'pendiente',
  intentos TINYINT UNSIGNED NOT NULL DEFAULT 0,
  detalle VARCHAR(300) NULL,
  creado_en DATETIME NOT NULL,
  enviado_en DATETIME NULL,
  KEY ix_salientes_estado (estado, id),
  CONSTRAINT fk_salientes_turno FOREIGN KEY (turno_id) REFERENCES turnos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
