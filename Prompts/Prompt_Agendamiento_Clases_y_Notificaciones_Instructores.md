# Prompt: agendar clases y notificar a instructores

Actúa como desarrollador full-stack experto y completa Samuray Proyect para que el administrador pueda agendar clases con profesores o instructores, y para que las notificaciones de cada agenda lleguen a los instructores destinatarios. Inspecciona primero el proyecto y reutiliza su autenticación, panel, API y módulo de notificaciones. No des por completada una operación si solo se muestra un mensaje en pantalla: las agendas y sus notificaciones deben guardarse en el servidor.

## Contexto técnico del proyecto

- Frontend: páginas HTML independientes en `WEB`, JavaScript sin frameworks ni bundlers y estilos en `CSS`.
- Backend: FastAPI en `PYTHON/main.py`, autenticación Bearer y base de datos MySQL.
- El panel administrativo es `WEB/perfil_admin.html`, con lógica en `WEB/JS/perfil_admin.js`; `auth.js` provee `fetchConAuth`, `obtenerToken` y funciones de mensajes.
- El panel ya contiene un formulario de demostración para agendar clases con instructor, grupo, fecha y hora. Revisa y reemplaza la lógica de demostración/local, incluido cualquier manejador duplicado en el HTML, por una integración real con el backend.
- El proyecto ya cuenta con notificaciones persistentes, `crear_notificacion(...)`, `/api/notificaciones` y una bandeja en `WEB/JS/notificaciones.js`. Reutiliza el sistema y sus destinatarios individuales; no crees una segunda bandeja.
- Los grupos y sus miembros se administran mediante las estructuras y rutas existentes. Inspecciona el esquema actual para determinar cómo se relacionan grupos, estudiantes e instructores antes de añadir columnas o tablas.

## Funcionalidad requerida

### Agendar y administrar clases

1. Permite que solo un administrador cree una agenda seleccionando un instructor válido, el grupo correspondiente, la fecha y la hora. Conserva los campos existentes y añade otros, como duración, lugar o descripción, solo si son necesarios y compatibles con la interfaz actual.
2. Valida en el servidor que el instructor exista, esté activo y tenga el rol apropiado; que el grupo exista; y que la fecha y la hora sean válidas. No confíes en la validación del navegador ni en los nombres mostrados en el selector.
3. Persiste la agenda en MySQL y ofrece al administrador una lista de clases agendadas con opciones claras para editar, reprogramar o cancelar. Tras cada operación, actualiza la lista y muestra errores o confirmaciones reales.
4. Evita duplicados accidentales y conflictos obvios de horario para el mismo instructor. Si dos agendas se solapan, rechaza la operación con un mensaje claro y conserva los datos del formulario.
5. Si el proyecto no tiene una estructura que permita guardar agendas, crea una migración compatible e idempotente y actualiza `BASE DE DATOS/samuray.sql`. No recrees tablas existentes ni pierdas información.

### Notificaciones de la agenda

1. Al crear una agenda, envía una notificación persistente al instructor seleccionado. Incluye grupo, fecha, hora y los demás detalles relevantes. La notificación debe aparecer en su bandeja existente.
2. Conserva el aviso a los estudiantes del grupo si la funcionalidad actual lo contempla; asegúrate además de que el instructor asignado reciba su propia notificación. No envíes avisos a otros instructores ni reveles listas de destinatarios.
3. Al reprogramar o cancelar una clase, informa al instructor afectado y, si corresponde según el comportamiento actual, a los miembros del grupo. Evita duplicar avisos por reintentos o por errores de red.
4. Guarda la agenda y crea sus notificaciones de forma transaccional, o implementa un mecanismo consistente de reintento. Si falla el guardado o el envío, no devuelvas una respuesta de éxito engañosa.
5. Usa el mecanismo de destinatarios individuales del sistema de notificaciones para preservar los estados de leído/no leído y la privacidad de la bandeja. Los usuarios no deben poder ver las notificaciones o agendas privadas de otros.
6. Interpreta y muestra fecha y hora con la zona horaria del proyecto (Colombia, `America/Bogota`) de forma consistente. No conviertas silenciosamente la hora seleccionada a otra zona.

## Autorización y experiencia de uso

- Solo administradores pueden crear, editar, reprogramar o cancelar agendas. Comprueba el rol en cada endpoint del backend; ocultar botones en el navegador no es autorización.
- El instructor debe poder reconocer en su bandeja que el aviso corresponde a una clase agendada y consultar los detalles permitidos. No le permitas modificar una agenda administrativa salvo que ya exista esa capacidad.
- Usa consultas parametrizadas y valida todos los identificadores y campos del cliente.
- Inserta contenido dinámico en la interfaz de forma segura: usa `textContent` o escape apropiado y no interpolar datos sin validar en `innerHTML`.
- Incluye estados de carga, éxito y error; deshabilita temporalmente el botón para evitar envíos dobles y mantén los valores si la solicitud falla.
- Conserva los demás destinos, notificaciones automáticas, mensajes directos y comportamiento actual de la bandeja.
- Mantén la interfaz accesible y utilizable en móvil y escritorio, con etiquetas asociadas, foco visible y mensajes accesibles.

## Pruebas y entrega

Agrega o actualiza pruebas enfocadas para verificar:

1. Un administrador puede agendar una clase y el instructor elegido recibe una notificación persistente con los detalles correctos.
2. Un usuario que no sea administrador no puede crear, editar ni cancelar agendas manipulando la petición.
3. Un instructor inexistente o con rol incorrecto, un grupo inexistente, una fecha inválida o un conflicto de horario se rechazan con un error claro.
4. Reprogramar y cancelar actualiza el estado de la agenda y notifica a los destinatarios previstos sin duplicados.
5. La notificación aparece en la bandeja del instructor y conserva los estados individuales de lectura; otros instructores no reciben el aviso.
6. Los destinos y notificaciones existentes siguen funcionando.

Ejecuta las pruebas relevantes disponibles y entrega un resumen de archivos modificados, migraciones y validaciones ejecutadas. Indica expresamente si una prueba depende de MySQL u otro servicio no disponible. Haz cambios precisos, conserva cambios ajenos del repositorio y no reviertas trabajo preexistente.
