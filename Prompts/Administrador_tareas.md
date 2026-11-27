Crea el siguiente prompt:

```text
Implementa en el proyecto "Samuray Project X" un sistema completo donde el administrador pueda administrar todo el contenido visible de la academia.

Objetivo:
Cuando el administrador agregue, edite o elimine contenido desde su panel, el cambio debe aparecer inmediatamente en las páginas públicas o privadas correspondientes sin modificar archivos HTML manualmente.

Áreas a administrar:

1. Inicio
- Modificar fotografías principales.
- Agregar, reemplazar o eliminar videos.
- Agregar banners, carruseles y galerías.
- Editar títulos, descripciones y textos visibles.
- Definir el orden de las imágenes y videos.
- Mantener una imagen principal predeterminada si no hay contenido nuevo.

2. Librería de música
- Agregar canciones mediante URL o archivo.
- Modificar título y artista.
- Eliminar canciones.
- Definir si una canción es pública o privada.
- Mostrar las canciones agregadas por el administrador a todos los usuarios autorizados.
- Permitir crear playlists.
- Mantener separados los archivos privados y públicos.
- Guardar los archivos fuera de las carpetas públicas del frontend.

3. Tienda
- Agregar productos.
- Modificar nombre, descripción, precio, stock y categoría.
- Agregar o cambiar fotos de productos.
- Activar o desactivar productos.
- Eliminar productos.
- Mostrar automáticamente los productos activos en la página de tienda.
- Mantener el precio oficial validado por el backend.
- Evitar valores negativos o precios inválidos.

4. Fotos de grupos
- Crear grupos o categorías.
- Agregar una foto principal a cada grupo.
- Agregar varias fotografías al contenido de cada grupo.
- Agregar títulos y descripciones.
- Editar o eliminar fotografías.
- Asociar el grupo con el administrador que lo creó.
- Mostrar automáticamente los grupos en las páginas correspondientes.

5. Galería general
- Agregar fotos y videos desde el panel administrativo.
- Clasificar los elementos por eventos, clases, competencias o grupo.
- Permitir modificar el texto descriptivo.
- Permitir eliminar contenido.
- Mostrar los elementos en el inicio o en la sección correspondiente.

Archivos principales:
- PYTHON/main.py
- PYTHON/database.py
- BASE DE DATOS/samuray.sql
- WEB/perfil_admin.html
- WEB/index.html
- WEB/musica.html
- WEB/pagos_inscripcion.html
- WEB/JS/perfil_admin.js
- WEB/JS/musica.js
- WEB/JS/auth.js
- CSS relacionados
- Carpetas IMAGENES, VIDEOS y PYTHON/private_uploads

Backend:
- Crear o completar endpoints REST protegidos con JWT.
- Solo el rol administrador puede crear, editar o eliminar contenido.
- Los usuarios autenticados pueden consultar el contenido público según su rol.
- Validar tipos de archivo permitidos: JPG, JPEG, PNG, WEBP y MP4.
- Limitar los tamaños de archivo y definir límites claros.
- Sanitizar nombres de archivos.
- Generar nombres seguros con UUID.
- Validar tipos MIME reales.
- Guardar nombres y URLs seguras en MySQL.
- No guardar rutas temporales del usuario ni rutas locales de Windows.
- No permitir SQL injection.
- Registrar el administrador creador mediante el JWT.
- Mantener relaciones entre contenido, usuarios y grupos.
- Utilizar eliminaciones en cascada únicamente donde sea seguro.
- Eliminar archivos físicos cuando se elimine su registro, pero solo después de confirmar la operación.

Base de datos:
- Revisar y utilizar las tablas existentes.
- Crear tablas adicionales solo si son necesarias.
- Las tablas deben permitir:
  - Productos.
  - Grupos.
  - Contenido multimedia.
  - Integrantes de grupos.
  - Canciones privadas y públicas.
  - Playlists.
  - Contenido general del inicio y de la galería.
- Las columnas deben tener valores predeterminados seguros.
- Agregar índices para consultas frecuentes.
- Mantener compatibilidad con la tabla usuarios.
- Mantener el enum del rol: admin, profesor y estudiante.

Frontend administrativo:
- Agregar secciones en perfil_admin.html para:
  - Modificar inicio.
  - Gestionar tienda.
  - Gestionar librería.
  - Gestionar grupos.
  - Gestionar galería.
- Crear formularios para agregar y editar contenido.
- Utilizar formularios multipart para subir archivos.
- Mostrar listas existentes con acciones editar y eliminar.
- Solicitar confirmación antes de eliminar.
- Mostrar errores y resultados mediante SweetAlert2.
- Mostrar estados de carga y deshabilitar botones durante las operaciones.
- Refrescar automáticamente el contenido después de guardar o eliminar.
- No depender de archivos modificados manualmente ni de datos quemados en JavaScript.

Frontend público:
- index.html debe consultar el contenido desde el backend y construir el carrusel o galería dinámicamente.
- musica.html debe mostrar las canciones agregadas por el administrador.
- La tienda debe mostrar únicamente productos activos.
- Los grupos deben mostrar sus datos y fotografías desde la base de datos.
- Utilizar placeholders si aún no existe contenido.
- Mantener diseño responsivo.

Validaciones obligatorias:
- Un profesor o estudiante no puede administrar contenido.
- Un usuario sin JWT no puede modificar datos.
- Las credenciales no deben enviarse en la URL.
- Los archivos no deben sobrescribir otros archivos.
- Los límites de tamaño deben aplicarse tanto en frontend como backend.
- Los códigos HTTP deben ser claros:
  - 400 para solicitudes inválidas.
  - 401 para usuarios sin autenticación.
  - 403 para usuarios sin permisos.
  - 404 para contenido inexistente.
  - 409 para duplicados.
  - 422 para datos inválidos.
  - 500 para errores internos sin exponer datos sensibles.

Pruebas mínimas:
- Administrador agrega una foto al inicio y aparece inmediatamente.
- Administrador agrega un video y se reproduce desde el sitio.
- Administrador agrega un producto y aparece en la tienda.
- Administrador modifica el precio y stock de un producto.
- Administrador agrega una canción pública y aparece en la librería.
- Administrador crea un grupo y agrega varias fotos.
- Administrador elimina una foto y desaparece de la página.
- Profesor intenta administrar contenido y recibe 403.
- Estudiante intenta administrar contenido y recibe 403.
- Usuario sin sesión recibe 401.
- Archivos inválidos o superiores al límite son rechazados.
- Las operaciones persisten después de recargar o reiniciar el servidor.

Ejecuta las pruebas disponibles:
- python -m compileall -q PYTHON
- Validar rutas FastAPI desde /openapi.json.
- Iniciar FastAPI en http://127.0.0.1:8000.
- Verificar JWT, permisos y CORS.
- Verificar MySQL y las migraciones SQL.
- Probar los endpoints desde la interfaz.
- Resumir los endpoints creados, tablas utilizadas y archivos modificados.

No desactives la autenticación, no publiques secretos y no expongas rutas privadas del servidor.
```