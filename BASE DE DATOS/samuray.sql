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
    foto_archivo VARCHAR(255) NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_productos_categoria (categoria)
) ENGINE=InnoDB;

ALTER TABLE productos
    ADD COLUMN IF NOT EXISTS activo TINYINT(1) NOT NULL DEFAULT 1;

ALTER TABLE productos
    ADD INDEX IF NOT EXISTS idx_productos_activo (activo),
    ADD INDEX IF NOT EXISTS idx_productos_fecha (fecha_creacion);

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
    foto_archivo VARCHAR(255),
    creado_por INT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;
-- Las fotos de grupo se cargan desde archivos locales del administrador.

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
    clase_destino VARCHAR(40) NULL,
    creado_por INT NOT NULL,
    fecha_publicacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_contenido_tipo (tipo_contenido)
) ENGINE=InnoDB;

-- Los índices ahora se declaran dentro de cada CREATE TABLE, así el script se puede
-- ejecutar varias veces sin el error "Duplicate key name" de CREATE INDEX.
CREATE TABLE canciones (
    id INT PRIMARY KEY AUTO_INCREMENT,
    titulo VARCHAR(150) NOT NULL,
    artista VARCHAR(150),
    url_audio VARCHAR(2048) NOT NULL,
    creado_por INT NOT NULL,
    visibilidad ENUM('publica', 'privada') NOT NULL DEFAULT 'publica',
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE canciones_favoritas (
    usuario_id INT NOT NULL,
    cancion_id INT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, cancion_id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE CASCADE
);

CREATE TABLE playlists (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    nombre VARCHAR(120) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE playlist_canciones (
    playlist_id INT NOT NULL,
    cancion_id INT NOT NULL,
    posicion INT NOT NULL DEFAULT 0,
    PRIMARY KEY (playlist_id, cancion_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES canciones(id) ON DELETE CASCADE
);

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

-- ============================================
-- 9. Cuentas de pago del administrador y pagos manuales
-- numero_cuenta_cifrado/titular_cifrado/documento_cifrado contienen valores Fernet;
-- PAYMENT_DATA_ENCRYPTION_KEY debe configurarse fuera de la base de datos.
-- ============================================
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
    producto_id INT NULL,
    stock_reservado TINYINT(1) NOT NULL DEFAULT 0,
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
    FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
    INDEX idx_solicitudes_pago_estado_fecha (estado, fecha_creacion),
    INDEX idx_solicitudes_pago_usuario (usuario_id, estado),
    INDEX idx_solicitudes_producto_estado (producto_id, estado)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_canciones (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    artista VARCHAR(150) NULL,
    origen ENUM('url', 'archivo') NOT NULL,
    url_audio VARCHAR(2048) NULL,
    nombre_archivo VARCHAR(100) NULL,
    tipo_mime VARCHAR(50) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_musica_usuario_fecha (usuario_id, fecha_creacion)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_favoritas (
    usuario_id INT NOT NULL,
    cancion_id INT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, cancion_id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES musica_canciones(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_playlists (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_musica_playlist_usuario (usuario_id, nombre)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_playlist_canciones (
    playlist_id INT NOT NULL,
    cancion_id INT NOT NULL,
    posicion INT NOT NULL DEFAULT 0,
    PRIMARY KEY (playlist_id, cancion_id),
    FOREIGN KEY (playlist_id) REFERENCES musica_playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES musica_canciones(id) ON DELETE CASCADE,
    INDEX idx_musica_playlist_posicion (playlist_id, posicion)
) ENGINE=InnoDB;

-- ============================================
-- 11. Notificaciones con estado individual por destinatario
-- ============================================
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
-- ============================================
-- 10. Biblioteca privada de música por usuario
-- Los archivos se guardan en PYTHON/private_uploads/music, fuera del frontend público.
-- ============================================
CREATE TABLE IF NOT EXISTS musica_canciones (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    artista VARCHAR(150) NULL,
    origen ENUM('url', 'archivo') NOT NULL,
    url_audio VARCHAR(2048) NULL,
    nombre_archivo VARCHAR(100) NULL,
    tipo_mime VARCHAR(50) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_musica_usuario_fecha (usuario_id, fecha_creacion)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_favoritas (
    usuario_id INT NOT NULL,
    cancion_id INT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (usuario_id, cancion_id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES musica_canciones(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_playlists (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usuario_id INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    INDEX idx_musica_playlist_usuario (usuario_id, nombre)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS musica_playlist_canciones (
    playlist_id INT NOT NULL,
    cancion_id INT NOT NULL,
    posicion INT NOT NULL DEFAULT 0,
    PRIMARY KEY (playlist_id, cancion_id),
    FOREIGN KEY (playlist_id) REFERENCES musica_playlists(id) ON DELETE CASCADE,
    FOREIGN KEY (cancion_id) REFERENCES musica_canciones(id) ON DELETE CASCADE,
    INDEX idx_musica_playlist_posicion (playlist_id, posicion)
) ENGINE=InnoDB;