# Prompt: administración de la librería de fotos y videos y de la tienda oficial

Actúa como desarrollador full-stack experto. Implementa o completa en Samuray Proyect las herramientas para que un administrador gestione el contenido de las librerías de fotos y videos y los productos de la tienda oficial. Antes de cambiar código, inspecciona el proyecto y reutiliza sus rutas, validaciones, componentes y convenciones existentes. No dupliques funcionalidades que ya estén resueltas.

## Contexto técnico del proyecto

- Frontend: páginas HTML independientes en `WEB`, JavaScript sin frameworks ni bundlers y estilos en `CSS`.
- Backend: FastAPI en `PYTHON/main.py`, autenticación Bearer y base de datos MySQL.
- El panel administrativo es `WEB/perfil_admin.html`, con lógica en `WEB/JS/perfil_admin.js`; `auth.js` provee `fetchConAuth`, `obtenerToken`, `protegerPagina` y mensajes de interfaz.
- La galería usa la tabla `contenido_academia`, con `tipo_contenido` (`imagen` o `video`), título, descripción, archivo y `clase_destino`. Las páginas de clases muestran contenido según su destino mediante `WEB/JS/libreria_contenido.js`.
- Ya existen rutas `/api/contenido`, `/api/contenido/subir`, `/api/contenido/{id}/reemplazar` y `/api/contenido/{id}` para consultar, publicar/subir, reemplazar el archivo y eliminar contenido. Inspecciona su autorización y completa lo que falte para poder editar también sus datos.
- La tabla `productos` ya tiene nombre, descripción, precio, stock, categoría, `foto_archivo` y `activo`. Ya existen rutas administrativas `/api/admin/productos`, `/api/admin/productos/{id}`, `/api/admin/productos/{id}/foto` y `/api/admin/productos/{id}` para consultar, crear, editar, cambiar foto y eliminar o desactivar productos.
- La tienda pública está en `WEB/index.html` y `WEB/JS/tienda.js`. Conserva su flujo de compra y pago por transferencia. No cambies los pagos ni crees un segundo catálogo independiente.

## Funcionalidad requerida

### 1. Gestión de la librería

En el panel de administración, permite:

- Publicar fotos y videos en la sección/clase correcta, incluyendo título y descripción opcionales.
- Ver el contenido publicado, separado o filtrable por tipo y destino.
- Modificar título, descripción y destino sin necesidad de volver a subir el archivo.
- Reemplazar el archivo de una publicación existente.
- Eliminar una publicación con confirmación clara.
- Refrescar la lista después de cada operación y comunicar errores y éxitos.

La publicación y las modificaciones deben reflejarse en las páginas correspondientes de la librería, respetando sus destinos y el orden actual. No elimines contenido de otras secciones al actualizar la página.

### 2. Gestión de la tienda oficial

En el panel de administración, permite:

- Crear productos con nombre, descripción, precio, cantidad de stock, categoría y foto.
- Editar todos esos datos, incluido el stock; permitir cambiar la foto sin tener que recrear el producto.
- Ver claramente el stock disponible y el estado activo/inactivo en cada producto del panel.
- Publicar, desactivar/reactivar y eliminar productos según las reglas de integridad existentes.
- Mostrar en la tienda pública productos activos con precio, información, foto y stock disponible. Si no hay unidades, comunicar “Agotado” y deshabilitar la compra.
- Actualizar la tienda después de los cambios sin modificar el flujo de compra existente.

Antes de borrar definitivamente un producto, revisa las claves foráneas y las ventas históricas. Si la eliminación puede perder historial o fallar por relaciones, utiliza la desactivación lógica ya disponible o la alternativa compatible más segura; explica el comportamiento. No reduzcas stock automáticamente por editar información: respeta las reglas actuales de inventario y pagos.

### 3. Calidad y seguridad de imágenes y videos

- Mantén las fotos nítidas: no las reduzcas ni recomprimas de forma destructiva al guardarlas. Preserva una resolución adecuada y usa una presentación adaptable que no estire la imagen ni recorte información importante.
- Acepta únicamente formatos permitidos y valídalos en el servidor por extensión, tipo real del archivo y tamaño. Inspecciona y conserva los límites y validaciones actuales antes de modificarlos.
- Para fotos de la librería y de productos, muestra una vista previa cuando sea posible y proporciona textos alternativos descriptivos. Usa carga diferida en listados largos si encaja con el proyecto.
- Para videos, respeta los formatos que el backend soporte actualmente y asegúrate de que se puedan reproducir en las tarjetas públicas.
- Solo administradores pueden crear, editar, reemplazar o borrar. Verifica los permisos en el backend; ocultar botones en el navegador no es autorización.
- Evita rutas manipulables y nombres originales de archivo como nombres de almacenamiento. Al reemplazar o eliminar, conserva la consistencia entre base de datos y archivos; no borres archivos compartidos o que no pertenezcan al registro.
- Renderiza valores dinámicos de usuarios y productos de forma segura; no interpolarlos sin escapar en `innerHTML`. Prefiere crear nodos DOM y asignar `textContent` y propiedades seguras.

## Interfaz y experiencia de uso

- Integra las herramientas en las secciones apropiadas del panel de `perfil_admin.html`, siguiendo el diseño y los estilos existentes.
- Los formularios deben tener etiquetas, validación visible y mensajes accesibles (`role="alert"` o `aria-live` cuando aplique).
- Evita envíos duplicados mientras se guarda. Mantén los datos del formulario si la operación falla.
- Pide confirmación antes de acciones destructivas e informa claramente si una eliminación se convierte en desactivación.
- Asegura que las vistas y formularios sean utilizables en móvil y escritorio, con controles de teclado y foco visible.

## Base de datos y compatibilidad

- Revisa `BASE DE DATOS/samuray.sql` y las migraciones existentes antes de crear tablas o columnas. Reutiliza `contenido_academia` y `productos` cuando sea suficiente.
- Crea una migración nueva, idempotente y compatible con los datos actuales solo si la implementación realmente requiere cambios de esquema. Inclúyela en el esquema principal y documenta cómo aplicarla.
- Conserva las rutas y contratos públicos que ya consumen la web. Si necesitas cambiar alguno, actualiza todos sus consumidores y evita romper las compras, los pagos manuales o el contenido publicado existente.
- Maneja errores de base de datos y de archivos con rollback y respuestas explícitas; no reportes éxito si solo se completó una parte de la operación.

## Pruebas y entrega

Agrega o actualiza pruebas enfocadas para verificar:

1. Solo el administrador puede gestionar contenido y productos.
2. Se puede publicar, modificar metadatos, reemplazar archivo y eliminar contenido; los cambios se ven en el destino correcto.
3. La carga rechaza archivos vacíos, tipos no permitidos, archivos falsificados y archivos que exceden el límite configurado.
4. Se puede crear y editar un producto, cambiar su stock y foto, y reflejar su disponibilidad en la tienda pública.
5. El borrado o desactivación conserva la integridad de las ventas existentes.
6. La compra actual sigue funcionando para productos disponibles y no permite comprar productos agotados o inactivos.

Ejecuta las pruebas relevantes disponibles y entrega un resumen de archivos modificados, migraciones y validaciones ejecutadas. Si una prueba depende de MySQL u otro servicio no disponible, indícalo expresamente. Haz cambios precisos, conserva cambios ajenos del repositorio y no reviertas trabajo preexistente.
