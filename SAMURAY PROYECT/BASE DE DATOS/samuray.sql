-- ============================================
-- Script de actualización de base de datos (CORREGIDO)
-- Sistema: Usuarios, Productos, Ventas, Grupos, Inscripciones y Suscripciones
-- Motor: MySQL / MariaDB
-- ============================================

CREATE DATABASE IF NOT EXISTS samuray
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE samuray;


CREATE TABLE IF NOT EXISTS usuarios (
    id INT PRIMARY KEY AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    telefono VARCHAR(20),
    contrasena VARCHAR(255) NOT NULL,
    rol ENUM('admin', 'estudiante', 'profesor') NOT NULL DEFAULT 'estudiante',
    INDEX idx_usuarios_nombre (nombre),
    INDEX idx_usuarios_rol (rol)
) ENGINE=InnoDB;
-- CORRECCIÓN: se quitó la coma sobrante después de la columna "rol".
-- Esa coma antes del ")" causaba el error de sintaxis que impedía crear
-- esta tabla, y por eso fallaban en cascada todas las que la referencian
-- con FOREIGN KEY.

-- ============================================
-- 2. Tabla: productos
-- ============================================
CREATE TABLE IF NOT EXISTS productos (
    id INT PRIMARY KEY AUTO_INCREMENT,
    nombre VARCHAR(150) NOT NULL,
    descripcion TEXT,
    precio DECIMAL(10,2) NOT NULL,
    stock INT NOT NULL DEFAULT 0,
    categoria VARCHAR(50),
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_productos_categoria (categoria)
) ENGINE=InnoDB;

-- ============================================
-- 3. Tabla: ventas
-- ============================================
CREATE TABLE IF NOT EXISTS ventas (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    fecha_venta TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total DECIMAL(10,2) NOT NULL DEFAULT 0,
    estado VARCHAR(20) DEFAULT 'completada',
    num_factura VARCHAR(30) NULL,
    metodo_pago VARCHAR(30) NULL,
    correo_contacto VARCHAR(150) NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    INDEX idx_ventas_usuario (usuario_id),
    INDEX idx_ventas_fecha (fecha_venta)
) ENGINE=InnoDB;
-- CORRECCIÓN: la columna se llamaba "id_usuario" pero la FK y el índice
-- usaban "usuario_id". Se unificó a "usuario_id".

-- ============================================
-- 4. Tabla: detalle_ventas
-- ============================================
CREATE TABLE IF NOT EXISTS detalle_ventas (
    id INT PRIMARY KEY AUTO_INCREMENT,
    venta_id INT NOT NULL,
    producto_id INT NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(10,2) NOT NULL,
    subtotal DECIMAL(10,2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
    FOREIGN KEY (venta_id) REFERENCES ventas(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,
    FOREIGN KEY (producto_id) REFERENCES productos(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    INDEX idx_detalle_venta (venta_id),
    INDEX idx_detalle_producto (producto_id)
) ENGINE=InnoDB;

-- ============================================
-- 5. Tabla: suscripciones (Planes de la academia)
-- ============================================
CREATE TABLE IF NOT EXISTS suscripciones (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    tipo_plan VARCHAR(50) NOT NULL, -- Ej: Mensual, Trimestral, Anual, Kids
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    estado ENUM('activa', 'vencida', 'cancelada') DEFAULT 'activa',
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================
-- 6. Nuevas Tablas: Grupos y Contenido Multimedia
-- ============================================

-- A. Tabla de Grupos
CREATE TABLE IF NOT EXISTS grupos (
    id INT PRIMARY KEY AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT,
    foto_url VARCHAR(255),
    creado_por INT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
-- CORRECCIÓN: "nombre_grupo" -> "nombre" y se agregó "foto_url",
-- porque main.py hace INSERT/SELECT de "nombre" y "foto_url" en /api/grupos.

-- B. Tabla de Contenido Multimedia por Grupo (fotos, videos, archivos)
CREATE TABLE IF NOT EXISTS grupo_contenido (
    id INT PRIMARY KEY AUTO_INCREMENT,
    grupo_id INT NOT NULL,
    tipo_contenido ENUM('imagen', 'video', 'texto', 'archivo') NOT NULL,
    url_recurso VARCHAR(255) NOT NULL,
    descripcion TEXT,
    fecha_publicacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE,
    INDEX idx_grupo_contenido_grupo (grupo_id)
) ENGINE=InnoDB;

-- C. Integrantes del Grupo (Relación Usuarios - Grupos)
CREATE TABLE IF NOT EXISTS grupo_miembros (
    id INT PRIMARY KEY AUTO_INCREMENT,
    grupo_id INT NOT NULL,
    usuario_id INT NOT NULL,
    fecha_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(grupo_id, usuario_id),
    FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
-- CORRECCIÓN: la tabla se llamaba "grupo_integrantes", pero main.py
-- consulta siempre "grupo_miembros" (asignar_miembros, quitar_miembro,
-- listar_grupos). Se renombró para que coincidan.

-- ============================================
-- 7. Tabla: inscripciones (Clases agendadas + Pagos/Suscripciones)
-- ============================================
CREATE TABLE IF NOT EXISTS inscripciones (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    profesor_id INT NULL,
    nombre_clase VARCHAR(100) NULL,
    fecha_clase DATE NULL,
    hora_inicio TIME NULL,
    hora_fin TIME NULL,
    estado_inscripcion ENUM('programada', 'notificada', 'cancelada', 'finalizada') DEFAULT 'programada',
    mensaje_notificacion TEXT NULL,
    notificacion_enviada_profesor TINYINT(1) DEFAULT 0,
    notificacion_enviada_estudiante TINYINT(1) DEFAULT 0,
    -- Columnas de pago/pasarela que usa main.py (crear_suscripcion,
    -- procesar_pago, procesar_pago_nequi, verificar_pago):
    num_factura VARCHAR(30) NULL,
    plan_nombre VARCHAR(100) NULL,
    monto DECIMAL(10,2) NULL,
    metodo_pago VARCHAR(30) NULL,
    fecha_pago DATETIME NULL,
    id_transaccion_pasarela VARCHAR(50) NULL,
    estado_pago VARCHAR(20) NULL,
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (profesor_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    INDEX idx_inscripciones_fechas (fecha_clase, hora_inicio),
    INDEX idx_inscripciones_profesor (profesor_id),
    INDEX idx_inscripciones_usuario (usuario_id)
) ENGINE=InnoDB;
-- CORRECCIÓN: "estudiante_id" -> "usuario_id" (así lo llama main.py en
-- TODOS sus endpoints). Se agregaron num_factura, plan_nombre, monto,
-- metodo_pago, fecha_pago, id_transaccion_pasarela y estado_pago, que
-- el backend inserta y que no existían en la tabla original. También
-- se volvieron opcionales (NULL) profesor_id/nombre_clase/fecha_clase/
-- hora_inicio/hora_fin porque /api/procesar-pago y /api/procesar-pago-nequi
-- no los envían, y eran NOT NULL: eso también tiraba error de MySQL
-- ("Field '...' doesn't have a default value").

-- ============================================
-- 8. Tabla: contenido_academia (galería general de fotos/videos)
-- ============================================
CREATE TABLE IF NOT EXISTS contenido_academia (
    id INT PRIMARY KEY AUTO_INCREMENT,
    tipo_contenido ENUM('imagen', 'video') NOT NULL,
    titulo VARCHAR(150) NULL,
    url_recurso VARCHAR(255) NOT NULL,
    descripcion TEXT NULL,
    creado_por INT NOT NULL,
    fecha_publicacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_contenido_tipo (tipo_contenido)
) ENGINE=InnoDB;

-- Los índices ahora se declaran dentro de cada CREATE TABLE, así el script se puede
-- ejecutar varias veces sin el error "Duplicate key name" de CREATE INDEX.


-- ============================================
-- Recuperación de contraseña (código de 6 dígitos por correo)
-- (el backend también la crea automáticamente si no existe)
-- ============================================
CREATE TABLE IF NOT EXISTS recuperacion_contrasena (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    codigo_hash CHAR(64) NOT NULL,
    expira DATETIME NOT NULL,
    intentos INT NOT NULL DEFAULT 0,
    usado TINYINT(1) NOT NULL DEFAULT 0,
    creado TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_recup_usuario (usuario_id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

  UPDATE usuarios SET rol = 'admin' WHERE email = 'tucorreo@gmail.com';