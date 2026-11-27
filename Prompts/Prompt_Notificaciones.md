Actúa como un arquitecto de software y desarrollador full-stack experto. Necesito implementar un módulo de notificaciones interno en la plataforma Samuray Proyect, donde el administrador pueda enviar avisos a los usuarios y los estudiantes puedan escribirle al administrador, con las siguientes características:

1. Roles y permisos de envío:
   - Admin → puede enviar a todos los usuarios, a todos los instructores, a todos los estudiantes, o a un usuario concreto.
   - Estudiante → solo puede enviar al administrador (nunca a otros estudiantes ni a instructores).
   - Instructor → recibe lo que el admin envíe a "todos" o a "instructores", y puede escribirle al administrador.
2. Cada usuario autenticado ve solo SUS notificaciones, con estado leída/no leída, contador de no leídas (badge tipo campana) y la opción de marcar como leída, marcar todas como leídas y ocultar/eliminar de su bandeja sin afectar a los demás destinatarios.
3. Entrega casi en tiempo real sin recargar la página (polling ligero cada 30 s o SSE) y un aviso emergente discreto cuando llega una nueva.
4. Notificaciones automáticas del sistema integradas con lo que ya existe: cuando un estudiante envía un comprobante de pago → aviso al admin; cuando el admin aprueba o rechaza ese pago → aviso al estudiante (con la observación y el número de factura si aplica).

Por favor, entrégame:
1. El diseño del esquema de base de datos en MySQL (base `samuray`, tabla de usuarios `usuarios`), con una tabla de notificaciones (remitente, tipo, título, mensaje, alcance, rol destino, prioridad, fecha, caducidad opcional) y una tabla de destinatarios (notificacion_id, usuario_id, leida, fecha_lectura, oculta) que permita estado individual por usuario. Incluye índices para consultar "no leídas por usuario" rápido y un script de migración `BASE DE DATOS/migracion_notificaciones.sql` con `CREATE TABLE IF NOT EXISTS` (y también agregarlo al final de `samuray.sql`).
2. La arquitectura técnica recomendada para entregar las notificaciones en una web de páginas HTML independientes (sin SPA): un script global `JS/notificaciones.js` que se cargue en todas las páginas después de `auth.js`, pinte la campana + panel desplegable y haga polling solo si la pestaña está visible. Indica cómo evitar duplicar timers y cómo reutilizar `fetchConAuth` y `mostrarToast` de `auth.js`.
3. Los endpoints del Backend (FastAPI, `PYTHON/main.py`, bajo `/api/notificaciones`) con validación de rol en el servidor:
   - `POST /api/notificaciones` (admin: alcance `todos` | `profesores` | `estudiantes` | `usuario` + `usuario_id`; estudiante/instructor: el servidor fuerza el destino "administradores", ignorando lo que mande el cliente).
   - `GET /api/notificaciones?solo_no_leidas=&pagina=&limite=` (paginado).
   - `GET /api/notificaciones/no-leidas/conteo`.
   - `PATCH /api/notificaciones/{id}/leida`, `POST /api/notificaciones/leer-todas`, `DELETE /api/notificaciones/{id}` (oculta solo para quien la elimina).
   - Función interna reutilizable `crear_notificacion(...)` para que otros módulos (pagos, calendario) la llamen.
   Incluye validación de longitud (título ≤ 120, mensaje ≤ 1000), límite de envíos por usuario (anti-spam, p. ej. 10 por hora para estudiantes), y respuestas 403 claras cuando el rol no puede enviar al destino pedido. El envío a "todos" debe insertar los destinatarios en una sola operación masiva.
4. El código base o estructura de componentes UI: campana con badge, panel desplegable con lista (título, remitente, fecha relativa, no leída resaltada), formulario "Enviar notificación" en `perfil_admin.html` (selector de destino) y un formulario simple "Escribir al administrador" para estudiantes/instructores en sus perfiles. Todo el contenido de usuario debe pintarse con `textContent` (nunca `innerHTML`) para evitar XSS, y los controles deben ser accesibles (aria-label, aria-live, foco por teclado).
5. Las pautas de seguridad y privacidad: que un usuario no pueda leer ni marcar notificaciones ajenas (comprobar `usuario_id` en cada consulta), que el remitente de un mensaje de estudiante sea siempre el usuario del token, y que no se incluyan datos sensibles (números de cuenta, documentos) en el texto de las notificaciones.

## Contexto técnico de Samuray Proyect (respétalo)

- Frontend: páginas HTML estáticas independientes en la carpeta `WEB`, con `JS/auth.js` (helpers `obtenerToken`, `obtenerUsuario`, `fetchConAuth`, `protegerPagina`, `mostrarToast`, `AUTH_API_BASE`) y `JS/navbar.js` (menú por rol). Roles en el cliente: `admin`, `profesor` (instructor) y `estudiante`. No uses frameworks ni bundlers.
- Backend: FastAPI en `PYTHON/main.py`, MySQL, autenticación con Bearer token; los usuarios están en la tabla `usuarios`.
- Los pagos ya existen (`solicitudes_pago`, `cuentas_pago`): engancha las notificaciones automáticas en los endpoints que crean y revisan solicitudes.
- La app móvil nativa no está implementada; los endpoints deben poder reutilizarse con el mismo token cuando exista.
