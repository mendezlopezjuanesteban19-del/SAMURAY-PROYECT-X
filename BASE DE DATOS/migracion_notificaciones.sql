CREATE DATABASE IF NOT EXISTS samuray
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE samuray;

CREATE TABLE IF NOT EXISTS notificaciones (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    remitente_id INT NULL,
    tipo ENUM('usuario', 'sistema') NOT NULL DEFAULT 'usuario',
    titulo VARCHAR(120) NOT NULL,
    mensaje VARCHAR(1000) NOT NULL,
    alcance ENUM('todos', 'profesores', 'estudiantes', 'usuario', 'administradores', 'grupo') NOT NULL,
    grupo_id INT NULL,
    rol_destino ENUM('admin', 'estudiante', 'profesor') NULL,
    prioridad ENUM('baja', 'normal', 'alta') NOT NULL DEFAULT 'normal',
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    caduca_en DATETIME NULL,
    CONSTRAINT fk_notificaciones_remitente
        FOREIGN KEY (remitente_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    INDEX idx_notificaciones_remitente_fecha (remitente_id, fecha_creacion),
    INDEX idx_notificaciones_grupo (grupo_id),
    INDEX idx_notificaciones_fecha (fecha_creacion),
    INDEX idx_notificaciones_caducidad (caduca_en)
) ENGINE=InnoDB;

ALTER TABLE notificaciones
    MODIFY COLUMN alcance ENUM('todos', 'profesores', 'estudiantes', 'usuario', 'administradores', 'grupo') NOT NULL,
    ADD COLUMN IF NOT EXISTS grupo_id INT NULL,
    ADD INDEX IF NOT EXISTS idx_notificaciones_grupo (grupo_id);

CREATE TABLE IF NOT EXISTS notificaciones_destinatarios (
    notificacion_id BIGINT UNSIGNED NOT NULL,
    usuario_id INT NOT NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0,
    fecha_lectura DATETIME NULL,
    oculta TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (notificacion_id, usuario_id),
    INDEX idx_notif_dest_usuario_leida_oculta (usuario_id, leida, oculta, notificacion_id),
    INDEX idx_notif_dest_usuario_notificacion (usuario_id, notificacion_id),
    CONSTRAINT fk_notif_dest_notificacion
        FOREIGN KEY (notificacion_id) REFERENCES notificaciones(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_dest_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
