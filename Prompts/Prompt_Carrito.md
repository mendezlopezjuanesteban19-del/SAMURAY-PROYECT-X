# Prompt para implementar carrito de compras

Actúa como arquitecto de software y desarrollador full-stack experto. Implementa un carrito de compras completo y seguro para la tienda de Samuray Proyect. Antes de editar, inspecciona el código actual y conserva los flujos existentes de autenticación, pagos manuales e inscripción.

## Contexto actual del proyecto

- Frontend: páginas HTML independientes en `WEB`, sin SPA, frameworks ni bundlers.
- La tienda está en `WEB/index.html`; su lógica actual está en `WEB/JS/tienda.js` y los estilos en `CSS/index.css`.
- Los productos actuales son Chaleco ($60.000 COP), Buso ($80.000 COP), Gorra Samuray Edition ($45.000 COP) y Sudadera negra y estampada ($75.000 COP).
- Hoy cada botón `Comprar` abre un formulario para un solo producto y envía el comprobante por el flujo existente.
- `WEB/JS/auth.js` proporciona `obtenerToken`, `obtenerUsuario`, `fetchConAuth`, `mostrarToast` y `AUTH_API_BASE`.
- Backend: FastAPI en `PYTHON/main.py`, MySQL, autenticación Bearer.
- `POST /api/pagos-transferencia` recibe comprobante de transferencia y distingue `tipo="tienda"` de `tipo="inscripcion"`.
- `PRECIOS_PRODUCTOS` en el backend contiene precios de referencia. La base incluye `productos` (con inventario), `solicitudes_pago`, `ventas` y `detalle_ventas`.
- Los pagos de tienda se completan después de la revisión del administrador. Conserva este esquema de transferencia manual; no agregues pagos con tarjeta ni cobros simulados.

## Funcionalidad requerida

1. Reemplaza la compra individual por un carrito que permita agregar varios productos, cambiar cantidades, quitar artículos y vaciarlo.
2. Muestra un indicador accesible con la cantidad de unidades, subtotal por producto y total en COP. Incluye estados de carrito vacío y mensajes claros cuando un artículo no esté disponible.
3. Persiste solamente identificadores de productos y cantidades en `localStorage` (o la alternativa más adecuada al proyecto). No guardes comprobantes, tokens, cuentas bancarias ni datos personales en el carrito.
4. Integra el acceso al carrito con la tienda y, si encaja con la estructura actual, con el menú flotante que ya acompaña a Música y Notificaciones. Debe ser usable en escritorio y móvil sin tapar controles ni contenido.
5. El checkout debe pedir autenticación, permitir revisar el pedido y mantener el flujo de transferencia y carga del comprobante existente. Evita envíos duplicados mientras se procesa una solicitud y conserva el carrito si ocurre un error recuperable.
6. Después de crear correctamente la solicitud de pago, vacía el carrito y muestra el estado pendiente. No marques una venta como completada antes de que el administrador apruebe el pago.

## Backend y datos

1. El navegador nunca es fuente de verdad para precios, subtotales, cantidades disponibles ni total. El servidor debe validar cada producto, recalcular todos los importes y rechazar cantidades inválidas, productos inexistentes/inactivos y totales inconsistentes.
2. Proporciona un mecanismo autenticado para obtener o cotizar el contenido del carrito con precios oficiales antes de que el usuario realice la transferencia. La creación final de la solicitud debe volver a validar todo dentro de una transacción.
3. Conserva `POST /api/pagos-transferencia` para inscripciones sin cambios incompatibles. Extiende únicamente el caso de tienda para aceptar varios productos y cantidades, guardar el total del pedido y asociar las líneas de producto a la solicitud.
4. Diseña una migración MySQL idempotente para almacenar el detalle de cada solicitud de tienda, incluyendo al menos solicitud, producto (si aplica), nombre/precio unitario como snapshot, cantidad y subtotal. Actualiza también `BASE DE DATOS/samuray.sql`. Respeta las convenciones y claves foráneas existentes; no elimines datos.
5. Actualiza la revisión administrativa del pago para que, al aprobar una solicitud de tienda, cree una fila de venta y una fila de `detalle_ventas` por cada artículo y cantidad, usando los importes guardados y validados de la solicitud. Una solicitud de inscripción debe seguir su lógica actual.
6. Inspecciona y define cómo interactúa el inventario con solicitudes pendientes, aprobadas y rechazadas. Evita sobreventa y condiciones de carrera con transacciones y bloqueos apropiados. Si se reserva inventario antes de la aprobación, libera la reserva cuando se rechace el pago; documenta el comportamiento implementado.
7. Reutiliza la notificación existente para avisar al administrador cuando llegue una solicitud y al estudiante cuando se apruebe o rechace. Evita generar avisos duplicados.

## Interfaz, validación y seguridad

- Sigue el estilo y patrones que ya existen. No introduzcas dependencias innecesarias.
- Renderiza nombres y contenido dinámico con `textContent` y nodos DOM; no uses `innerHTML` con datos de productos o usuarios.
- Usa controles con etiquetas, `aria-label`/`aria-live` cuando corresponda, manejo de teclado y foco visible.
- Valida cantidades como enteros positivos, define un máximo razonable y comunica los errores sin perder el contenido del carrito.
- Mantén compatible el comportamiento actual de “Mis pagos” y no alteres los pagos de inscripción.
- No confíes en valores `data-precio` del HTML; solo sirven para presentación provisional. El precio oficial debe proceder del backend.
- No registres datos sensibles ni comprobantes en logs, almacenamiento local o mensajes de error.

## Entrega y verificación

Implementa los cambios completos y entrega:

1. El flujo de carrito y checkout en la interfaz.
2. Los endpoints y validaciones del backend.
3. La migración de base de datos y su incorporación al esquema principal.
4. Pruebas enfocadas para cantidades inválidas, cambio/manipulación de precios, carrito vacío, varios artículos, inventario concurrente y aprobación/rechazo con detalle de venta.
5. Un resumen de archivos modificados, cómo aplicar la migración y qué pruebas ejecutaste. Si el proyecto no permite ejecutar una prueba (por ejemplo, falta una conexión MySQL), indícalo expresamente.

Haz cambios precisos, conserva las modificaciones preexistentes del repositorio y no limpies ni reviertas trabajo ajeno a esta funcionalidad.
