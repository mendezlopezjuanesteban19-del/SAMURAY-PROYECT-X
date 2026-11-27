
CREATE TABLE IF NOT EXISTS cuentas_pago (
    id INT PRIMARY KEY AUTO_INCREMENT,
    admin_id INT NOT NULL,
    metodo VARCHAR(30) NOT NULL,
    banco VARCHAR(100) NULL,
    tipo_cuenta VARCHAR(50) NULL,
    numero_cuenta_cifrado TEXT NOT NULL,
    titular_cifrado TEXT NOT NULL,
    documento_cifrado TEXT NOT NULL,
    instrucciones VARCHAR(500) NULL,
    activa TINYINT(1) NOT NULL DEFAULT 1,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (admin_id) REFERENCES usuarios(id) ON DELETE RESTRICT,
    INDEX idx_cuentas_pago_activa (activa),
    INDEX idx_cuentas_pago_admin (admin_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS solicitudes_pago (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    cuenta_pago_id INT NOT NULL,
    tipo ENUM('inscripcion', 'tienda') NOT NULL,
    referencia VARCHAR(150) NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    metodo_pago VARCHAR(30) NOT NULL,
    correo_contacto VARCHAR(150) NOT NULL,
    comprobante_archivo VARCHAR(100) NOT NULL,
    estado ENUM('pendiente', 'aprobado', 'rechazado') NOT NULL DEFAULT 'pendiente',
    observacion VARCHAR(500) NULL,
    num_factura VARCHAR(30) NULL,
    revisado_por INT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_revision DATETIME NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE RESTRICT,
    FOREIGN KEY (cuenta_pago_id) REFERENCES cuentas_pago(id) ON DELETE RESTRICT,
    FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
    INDEX idx_solicitudes_pago_estado_fecha (estado, fecha_creacion),
    INDEX idx_solicitudes_pago_usuario (usuario_id, estado)
) ENGINE=InnoDB;
