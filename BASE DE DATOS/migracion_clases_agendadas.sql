USE samuray;

CREATE TABLE IF NOT EXISTS clases_agendadas (
    id INT PRIMARY KEY AUTO_INCREMENT,
    instructor_id INT NOT NULL,
    grupo_id INT NOT NULL,
    fecha DATE NOT NULL,
    hora TIME NOT NULL,
    duracion_minutos SMALLINT UNSIGNED NOT NULL DEFAULT 60,
    estado ENUM('programada', 'cancelada') NOT NULL DEFAULT 'programada',
    creado_por INT NULL,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_clases_agendadas_instructor
        FOREIGN KEY (instructor_id) REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_clases_agendadas_grupo
        FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_clases_agendadas_creador
        FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_clases_agendadas_instructor_fecha_estado (instructor_id, fecha, estado),
    INDEX idx_clases_agendadas_grupo_fecha (grupo_id, fecha)
) ENGINE=InnoDB;
