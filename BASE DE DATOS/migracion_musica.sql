USE samuray;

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

-- Tabla de Roles (Admin, Instructor, Estudiante)
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL -- 'admin', 'instructor', 'student'
);

-- Tabla de Canciones / Auditoría de Archivos
CREATE TABLE songs (
    id SERIAL PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    artist VARCHAR(100),
    file_url VARCHAR(500) NOT NULL,        -- Ruta S3, Cloudinary o almacenamiento seguro
    file_size INT NOT NULL,                -- Tamaño en bytes para validación
    duration INT,                          -- Duración en segundos
    uploaded_by INT REFERENCES users(id) ON DELETE SET NULL,
    is_global_default BOOLEAN DEFAULT FALSE, -- Si está disponible por defecto para todos
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla de Listas de Reproducción (Playlists)
CREATE TABLE playlists (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    user_id INT REFERENCES users(id) ON DELETE CASCADE, -- Propietario o sistema
    is_public BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Relación Playlists <-> Canciones (Muchos a Muchos)
CREATE TABLE playlist_songs (
    playlist_id INT REFERENCES playlists(id) ON DELETE CASCADE,
    song_id INT REFERENCES songs(id) ON DELETE CASCADE,
    position INT DEFAULT 0,
    PRIMARY KEY (playlist_id, song_id)
);

-- Canciones Favoritas por Usuario
CREATE TABLE user_favorites (
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    song_id INT REFERENCES songs(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, song_id)
);
