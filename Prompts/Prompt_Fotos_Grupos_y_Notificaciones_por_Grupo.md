# Prompt: mejorar fotos de grupos y enviar notificaciones por grupo

Actúa como desarrollador full-stack experto y completa Samuray Proyect para que las fotos de los grupos se vean claras y nítidas, y para que el administrador pueda enviar una notificación a todos los usuarios que pertenecen a un grupo. Inspecciona primero el código y reutiliza las funciones existentes. No reescribas el módulo de grupos ni el de notificaciones, y conserva sus comportamientos actuales.

## Contexto técnico existente

- Frontend: páginas HTML independientes en `WEB`, JavaScript sin frameworks ni bundlers.
- Backend: FastAPI en `PYTHON/main.py`, autenticación Bearer y MySQL.
- El panel de grupos está en `WEB/perfil_admin.html` y `WEB/JS/perfil_admin.js`.
- Los grupos usan las tablas `grupos` y `grupo_miembros`. El administrador puede crear/editar/eliminar grupos, subir o cambiar su foto, asignar y quitar miembros. El endpoint `GET /api/grupos` entrega los miembros y sus roles.
- Las fotos pasan por `_guardar_foto_local`; el servidor ya permite JPG, JPEG, PNG y WEBP, verifica el tipo real y limita el archivo a 10 MB. Conserva estas protecciones y revisa cómo se muestra la foto en el panel y en los perfiles.
- El módulo global de notificaciones está en `WEB/JS/notificaciones.js`. Ya incluye una bandeja por usuario y un formulario para que el administrador envíe a todos, instructores, estudiantes o a un usuario concreto.
- El backend ya cuenta con `crear_notificacion(...)`, los endpoints bajo `/api/notificaciones` y las tablas `notificaciones` y `notificaciones_destinatarios`. El esquema actual incluye alcances `todos`, `profesores`, `estudiantes`, `usuario` y `administradores`.
- El despliegue no usa una SPA. Reutiliza `fetchConAuth`, `AUTH_API_BASE` y las funciones de autenticación/mensajes existentes.

## A. Fotos de grupos claras y nítidas

1. Conserva la imagen original al guardarla: no la reduzcas ni recomprimas con pérdida. No intentes “mejorar” una imagen de baja resolución mediante un reescalado que solo la haga más grande.
2. Revisa y corrige el CSS/renderizado de las fotos del panel y de los perfiles para que mantengan su proporción, no se deformen y no se recorten partes importantes. Usa un contenedor adaptable y `object-fit: contain` cuando sea necesario mostrar la imagen completa; si alguna vista usa recorte decorativo, evita que sustituya la vista completa de la foto.
3. Muestra una vista previa antes de crear el grupo cuando se haya seleccionado una foto. Informa de forma clara si el archivo excede el límite o no tiene un formato permitido, tanto en el cliente como en el servidor.
4. Añade texto alternativo descriptivo basado en el nombre del grupo. Evita cargar fotos a tamaño completo en dimensiones visuales inadecuadas; conserva una presentación responsiva y nítida en móvil y escritorio.
5. Si es útil, valida dimensiones mínimas razonables y advierte al administrador cuando la imagen fuente sea pequeña; no rechaces archivos válidos ni cambies el límite actual sin una razón técnica y pruebas.

## B. Enviar notificaciones a un grupo

1. Añade “Un grupo” como destino disponible en el formulario de envío que ya construye `WEB/JS/notificaciones.js`, visible únicamente para administradores.
2. Al seleccionar ese destino, muestra un selector accesible de grupos cargado desde el endpoint existente de grupos. Incluye nombre del grupo y, si está disponible, cantidad de miembros. Muestra estados de carga, error y grupo sin miembros.
3. Al enviar, incluye el identificador del grupo junto con título y mensaje. Mantén los límites actuales de 120 caracteres para el título y 1000 para el mensaje.
4. En `PYTHON/main.py`, extiende la validación del servidor y `crear_notificacion(...)` para admitir alcance `grupo`:
   - Solo un administrador puede seleccionar este destino. No confíes en el control del navegador.
   - Valida que el grupo exista y obtiene como destinatarios exclusivamente los usuarios que pertenezcan al grupo al momento del envío, consultando `grupo_miembros`.
   - Si el grupo no existe o no tiene miembros, devuelve un error claro y no crea una notificación vacía.
   - Inserta los destinatarios en bloque y en una transacción, evitando duplicados. Conserva el estado individual de lectura/ocultación existente.
   - La pertenencia es una instantánea del momento del envío: agregar o quitar miembros después no debe alterar retroactivamente la bandeja de los destinatarios existentes.
   - Guarda el grupo de origen asociado a la notificación para auditoría/visualización, si encaja con el esquema actual.
5. Modifica `BASE DE DATOS/migracion_notificaciones.sql` de forma idempotente para admitir el nuevo alcance y cualquier columna/índice necesario. Actualiza también `BASE DE DATOS/samuray.sql`. La migración debe funcionar tanto en una base existente como en instalaciones nuevas y no debe borrar datos.
6. Conserva sin cambios incompatibles los envíos actuales a todos, instructores, estudiantes, usuario concreto y administradores, los mensajes al administrador y las notificaciones automáticas del sistema.
7. El usuario destinatario debe ver la notificación en su bandeja existente, con los botones de leer/ocultar y el contador actuales. Incluye el nombre del grupo como contexto cuando sea posible, sin exponer destinatarios ajenos ni miembros del grupo.

## Seguridad, experiencia y calidad

- Comprueba el rol y la pertenencia al grupo en el backend. Un usuario normal no debe poder enviar a un grupo manipulando la petición HTTP.
- Usa consultas parametrizadas. No expongas listas de miembros en la respuesta de creación ni en las bandejas de otros usuarios.
- Inserta contenido del formulario en el DOM de forma segura (`textContent` y nodos DOM); no uses `innerHTML` con el título, mensaje, nombre del grupo u otros datos dinámicos.
- Conserva polling, accesibilidad y estados individuales de la bandeja. Evita crear temporizadores duplicados o comportamientos paralelos al módulo actual.
- Maneja errores explícitamente y revierte la transacción si falla la creación de la notificación o sus destinatarios.
- Pide confirmación solo donde corresponda; evita modificar la administración de miembros o la creación de grupos fuera de lo necesario.

## Pruebas y entrega

Agrega o actualiza pruebas enfocadas para verificar:

1. La foto conserva el archivo original y se presenta sin deformación; los archivos inválidos o que superan el límite se rechazan.
2. Un administrador puede enviar a un grupo y todos, y solo los miembros actuales, reciben la notificación.
3. Un grupo inexistente o vacío no produce una notificación.
4. Un estudiante o instructor no puede elegir ni enviar una notificación a un grupo, aunque manipule la petición.
5. Los destinatarios mantienen estados individuales de leído/no leído y las notificaciones existentes conservan su comportamiento.
6. Los destinos anteriores, los mensajes directos al administrador y las notificaciones automáticas siguen funcionando.

Ejecuta las pruebas relevantes disponibles y entrega un resumen de archivos modificados, cómo aplicar la migración y qué validaciones se ejecutaron. Indica expresamente si alguna prueba depende de MySQL u otro servicio no disponible. Conserva cambios preexistentes y no reviertas trabajo ajeno a esta funcionalidad.
