Implementa una versión instalable y descargable de “Samuray Project X” para celulares Android e iPhone utilizando PWA (Progressive Web App).

Objetivo:
- Generar un código QR que abra la aplicación desde el celular.
- Permitir instalarla desde el navegador como una aplicación independiente.
- Mostrar el logo de Samuray en el icono de inicio.
- Permitir que la aplicación funcione sin la barra del navegador.
- Mantener las sesiones de administrador, profesor y estudiante.
- Conservar las funciones actuales: registro, inicio de sesión, perfiles, tienda, música, grupos, calendario, pagos y contenido dinámico.

Archivos principales:
- WEB/
- WEB/index.html
- WEB/registro_inicio.html
- CSS/
- IMAGENES/
- PYTHON/main.py
- PYTHON/.env
- Archivos nuevos en la raíz del frontend

Requisitos PWA:

1. Agregar manifest.json en la raíz del frontend con:
   - Nombre completo de la aplicación.
   - Nombre corto.
   - Descripción.
   - Idioma español.
   - Color principal de la aplicación.
   - Fondo claro u oscuro.
   - Display: standalone.
   - Inicio: index.html.
   - Orientación preferida: portrait.
   - Iconos cuadrados de 192x192 y 512x512.
   - Iconos maskable si es posible.

2. Crear los iconos PWA usando la imagen IMAGENES/Samuray.jpg.
   - 192x192.
   - 512x512.
   - Iconos para iPhone.
   - Fondo que no recorte el logo.
   - No modificar ni eliminar la imagen original.

3. Agregar service-worker.js:
   - Almacenar los archivos esenciales.
   - Permitir abrir la aplicación sin conexión básica.
   - Mostrar una página o mensaje si no hay conexión.
   - Cachear HTML, CSS, JavaScript e imágenes esenciales.
   - Actualizar automáticamente después de nuevas versiones.
   - No cachear respuestas privadas de la API.
   - No cachear tokens, contraseñas ni datos personales.
   - No guardar respuestas de perfil, pagos o cuentas en el caché.

4. Registrar el service worker desde auth.js o desde un script global.
   - Registrar únicamente si se ejecuta sobre HTTPS o localhost.
   - Mostrar errores claros si el navegador no admite PWA.
   - No eliminar las sesiones existentes al actualizar.

5. Agregar meta tags PWA en todas las páginas principales:
   - theme-color.
   - manifest.
   - viewport.
   - apple-mobile-web-app-capable.
   - apple-mobile-web-app-status-bar-style.
   - apple-mobile-web-app-title.
   - apple-touch-icon.
   - favicon.

Requisitos de funcionamiento móvil:

- Diseñar responsive para celulares.
- Evitar elementos con dimensiones fijas demasiado grandes.
- Conservar los botones visibles.
- Permitir desplazamiento vertical.
- Evitar formularios que sobresalgan de la pantalla.
- Mantener pestañas, modales y listas utilizables con dedos.
- Verificar Android Chrome y Safari iPhone.
- Mantener el acceso por Live Server o un servidor HTTPS público.

Configuración del backend móvil:

- Definir una URL única de la API mediante una variable configurable.
- No escribir una dirección IP privada fija dentro del frontend.
- En desarrollo permitir localhost y la IP local de la red.
- En producción permitir HTTPS.
- Mantener CORS permitido para el origen PWA.
- Agregar HTTPS al despliegue público.
- Mantener JWT y autenticación activos.
- No incluir JWT_SECRET, códigos de acceso ni datos de MySQL dentro del manifest o los iconos.

Compilación o instalación:

- Si se usa PWA, no es necesario publicar directamente un APK.
- Permitir instalar desde:
  - Android Chrome: Menú > Instalar aplicación.
  - iPhone Safari: Compartir > Agregar a Inicio.
- La aplicación debe abrir su propio logo y pantalla de inicio.
- Una vez instalada, las páginas públicas deben cargar desde la aplicación.
- Las operaciones que requieren Internet deben mostrar un mensaje claro sin conexión.

Código QR:

- Generar un código QR que apunte a la URL pública o a la URL accesible desde la red local.
- Usar el protocolo HTTPS en producción.
- Para pruebas locales, usar la dirección IP LAN del equipo y no localhost.
- Agregar el código QR en una página llamada instalacion.html.
- Mostrar debajo del QR:
  - Dirección de instalación.
  - Instrucciones para Android.
  - Instrucciones para iPhone.
- Permitir descargar o copiar la dirección.
- Usar una biblioteca QR existente o generar el código QR mediante un script configurado.
- No generar un QR con una dirección temporal incorrecta.
- No codificar credenciales dentro del QR.

QR y servidor:

- Obtener el servidor FastAPI en una dirección accesible desde celulares.
- Ejecutar FastAPI escuchando en una interfaz de red, por ejemplo 0.0.0.0.
- Ejecutar el frontend mediante Live Server o desde el mismo servidor web.
- Configurar CORS con el origen usado por el celular.
- Verificar que MySQL siga disponible desde FastAPI.
- Si el usuario se conecta a otra red WiFi, actualizar la URL del QR.

Despliegue recomendado:

- Frontend PWA: Netlify, Vercel, GitHub Pages o HTTPS propio.
- Backend: Render, Railway, Fly.io o servidor propio.
- Base de datos: MySQL alojado o servidor propio.
- Configurar la URL pública de API con variables de entorno.
- No subir PYTHON/.env al repositorio.
- Generar un nuevo JWT_SECRET seguro en producción.
- Mantener CODIGO_ADMIN y CODIGO_PROFESOR fuera del frontend.

Pruebas obligatorias:

- Instalar la PWA desde Android.
- Instalar desde Safari iPhone.
- Confirmar que el QR abre la aplicación.
- Confirmar la pantalla de inicio con el logo.
- Confirmar inicio de sesión como administrador.
- Confirmar inicio de sesión como profesor.
- Confirmar inicio de sesión como estudiante.
- Confirmar tienda, música, grupos y perfiles.
- Confirmar que al cerrar la PWA no se pierde la sesión.
- Confirmar actualización después de modificar el contenido.
- Confirmar que una contraseña o token no quede almacenado en caché público.
- Confirmar respuesta clara sin conexión.
- Ejecutar python -m compileall -q PYTHON.
- Validar el manifest y el service worker.
- Revisar errores CORS y rutas API.

Archivos nuevos sugeridos:
- WEB/manifest.json
- WEB/service-worker.js
- WEB/instalacion.html
- IMAGENES/icon-192.png
- IMAGENES/icon-512.png
- IMAGENES/apple-touch-icon.png

No desactives JWT, códigos de acceso, CORS, bcrypt ni protección por rol. Implementa cambios precisos y resume los archivos modificados.