Actúa como un arquitecto de software y desarrollador frontend/backend experto. Necesito un módulo de música de fondo persistente en Samuray Proyect, una web de páginas HTML independientes (sin SPA) con backend FastAPI + MySQL. Debe funcionar de verdad con estas condiciones:

1. Reproducción continua entre páginas: el audio vive en una ventana emergente con nombre fijo (`SamurayMusicPlayer`) que NO se recarga al volver a pulsar "♫ Música" (si ya existe, solo se enfoca; usa `window.open('', nombre)` y carga `musica.html` únicamente si la ventana está en blanco). Ningún enlace del sitio debe abrir `musica.html` en la misma pestaña, porque eso corta la música. El navegador exige un clic del usuario para iniciar la reproducción.
2. Volumen inicial 15 %, slider accesible, botón de silenciar, volumen guardado por usuario en localStorage.
3. Cada usuario autenticado (admin, profesor/instructor, estudiante) gestiona su biblioteca, favoritos y playlists. Fuentes permitidas: enlace directo HTTP/HTTPS a `.mp3`/`.mp4`, video de YouTube con el reproductor oficial incrustado (sin descargar ni extraer audio), canción individual de Spotify mediante el reproductor oficial incrustado y archivos MP3/MP4 de hasta 50 MB. No descargar ni extraer audio de YouTube o Spotify.
4. La página del reproductor debe aceptar a cualquier usuario autenticado, sin filtrar por nombre de rol (los roles pueden llamarse `profesor`, `instructor` o `docente`).

Por favor, entrégame:
1. El esquema MySQL (solo MySQL, sin sintaxis PostgreSQL como `SERIAL` o `REFERENCES users`): `musica_canciones`, `musica_favoritas`, `musica_playlists`, `musica_playlist_canciones`, con claves foráneas hacia `usuarios(id)`. El script de migración debe contener únicamente esas cuatro tablas.
2. La arquitectura del reproductor persistente y sus limitaciones (ventana emergente nombrada, bloqueadores de popups, autoplay, qué pasa si el usuario cierra la ventana).
3. El contrato exacto de la API bajo `/api/musica`, porque el frontend ya lo consume:
   - `GET /canciones` → lista con `id, titulo, artista, origen ('url'|'archivo'), url_audio, tipo_mime, favorita (bool)`.
   - `POST /canciones/url` (JSON `titulo, artista, url`; el servidor decide `tipo_mime`: `audio/mpeg`, `video/mp4`, `video/youtube` o `audio/spotify`).
   - `POST /canciones/archivo` (multipart `titulo, artista, archivo`; valida extensión, tipo real y 50 MB; guarda en `PYTHON/private_uploads/music` con nombre aleatorio).
   - `GET /canciones/{id}/archivo` (solo el dueño; Bearer token; soporta `Range` para poder avanzar la pista), `DELETE /canciones/{id}`.
   - `POST|DELETE /canciones/{id}/favorita`.
   - `GET|POST /playlists` (incluye `cantidad`), `DELETE /playlists/{id}`, `GET|POST /playlists/{id}/canciones` (JSON `cancion_id`), `DELETE /playlists/{id}/canciones/{cancion_id}`.
   Todos validan que el recurso pertenezca al usuario del token.
4. La configuración necesaria para que funcione en local: CORS en FastAPI que permita el origen exacto desde el que se sirven las páginas (con `allow_headers` incluyendo `Authorization`), servir el sitio por `http://localhost` o `http://127.0.0.1` (no abriendo los HTML con `file://`, porque YouTube rechaza el origen `null`), y rutas de CSS/JS coherentes con la carpeta desde la que se sirve el sitio.
5. El código base de la UI: reproductor con anterior/play/siguiente, slider de volumen para MP3/MP4 y YouTube, lista de biblioteca, playlists y mensajes de error legibles (`aria-live`). YouTube y Spotify deben usar sus reproductores oficiales; respetar bloqueos de autoplay, permisos de inserción, disponibilidad regional y requisitos de cuenta. Ofrecer un enlace para abrir Spotify si el embed no puede reproducir.

## Contexto técnico de Samuray Proyect (respétalo)

- Frontend en `WEB`: `JS/auth.js` (`fetchConAuth`, `obtenerToken`, `protegerPagina`, `AUTH_API_BASE`), `musica.html` y `JS/musica.js`. Backend en `PYTHON/main.py`.
- La app móvil nativa no está implementada; podrá usar las mismas rutas autenticadas.

### Puesta en marcha

1. Ejecuta `BASE DE DATOS/migracion_musica.sql` en la base `samuray` y verifica con `SHOW TABLES LIKE 'musica%';`.
2. Instala `PYTHON/requirements.txt` y reinicia FastAPI.
3. Prueba en este orden: iniciar sesión → abrir "♫ Música" → agregar una URL `.mp3` directa y verificar reproducción; agregar un video de YouTube y pulsar Reproducir después de que cargue el reproductor oficial; agregar una URL individual de Spotify y probar tanto el botón de Samuray como el control del embed → navegar a otra página → volver a pulsar "♫ Música" (la ventana solo se enfoca y el audio no se corta). Si Spotify no reproduce dentro del embed, verifica la disponibilidad de la pista y prueba "Abrir en Spotify".