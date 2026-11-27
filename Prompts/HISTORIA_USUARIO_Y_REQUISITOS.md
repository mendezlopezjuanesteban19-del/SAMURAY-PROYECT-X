# Historia de usuario y requisitos — Samuray Project X

## 1. Propósito y alcance

Samuray Project X es una plataforma web para una academia de baile. Reúne información pública de la academia, inscripción a planes, perfiles diferenciados por rol, calendarios, gestión de grupos y contenido multimedia, además de una tienda de productos.

Este documento consolida las necesidades que se desprenden de las páginas web, la API y el modelo de datos del proyecto. Los requisitos describen el comportamiento esperado del producto; la sección **Estado observado** identifica funciones que actualmente están implementadas, parciales o que requieren integración/validación adicional.

## 2. Historia de usuario principal

**HU-01 — Gestionar mi relación con la academia**

Como integrante o persona interesada en Samuray Project X (estudiante, acudiente de un estudiante menor de edad, instructor o administrador), quiero consultar la oferta de clases, registrarme y acceder a las funciones correspondientes a mi rol, para poder conocer la academia, inscribirme, hacer seguimiento a mi plan y participar en la actividad académica.

### Criterios de aceptación

1. Una persona visitante puede consultar la información pública, las clases y el contenido visible de la academia, así como los planes y productos ofrecidos.
2. Una persona puede crear una cuenta con correo y contraseña; también puede iniciar sesión con correo y contraseña o con Google si la integración está habilitada.
3. Al iniciar sesión, el sistema identifica el rol de la cuenta y presenta su perfil o las funciones autorizadas para ese rol.
4. Un estudiante puede consultar su plan/inscripción y grupo asignado, inscribirse en un plan disponible y consultar la información de pago registrada.
5. Un administrador puede consultar usuarios, gestionar grupos y miembros, publicar o retirar contenido y acceder a las herramientas administrativas disponibles.
6. Un instructor puede consultar las funciones académicas que le correspondan, incluida la agenda de clases cuando esta se encuentre conectada a datos persistentes.
7. Las operaciones protegidas rechazan solicitudes sin sesión válida o realizadas por un rol sin permisos.
8. Ante errores de validación, conexión o procesamiento, el sistema informa que la operación no se completó y no muestra una confirmación engañosa de éxito.

## 3. Actores y permisos

| Actor | Necesidades principales |
|---|---|
| Visitante | Consultar la academia, clases, contenido, planes y tienda. |
| Estudiante | Registrarse/iniciar sesión, inscribirse, consultar su plan y grupo, y cancelar su inscripción. |
| Acudiente | Apoyar la inscripción y consulta de un estudiante menor de edad; la gestión de una cuenta separada de acudiente debe definirse si se requiere. |
| Instructor/profesor | Consultar calendario y datos académicos autorizados. |
| Administrador | Consultar usuarios, crear usuarios de equipo y administrar grupos, miembros, contenido y agenda. |

Los roles definidos por el sistema son `estudiante`, `profesor` y `admin`.

## 4. Requisitos funcionales

| ID | Prioridad | Requisito |
|---|---|---|
| RF-01 | Alta | El sistema debe mostrar información pública de la academia, sus programas, imágenes y videos. |
| RF-02 | Alta | El sistema debe permitir crear una cuenta con nombre, correo, teléfono opcional, contraseña y rol, y rechazar correos duplicados. |
| RF-03 | Alta | El sistema debe permitir iniciar/cerrar sesión y mantener una sesión autenticada para acceder a páginas y operaciones protegidas. |
| RF-04 | Media | El sistema debe permitir autenticación con Google cuando estén configuradas y validadas las credenciales de la integración. |
| RF-05 | Alta | El sistema debe permitir solicitar recuperación de contraseña mediante un código de seis dígitos enviado al correo y restablecerla tras validar el código. |
| RF-06 | Alta | El sistema debe ofrecer los planes de Iniciación, Intermedio/Avanzado y Kids, mostrando precio y horario informativos. |
| RF-07 | Alta | El sistema debe permitir a un estudiante registrar su inscripción a un plan y consultar el estado/datos de la inscripción. No debe permitir una segunda inscripción activa incompatible con las reglas de negocio. |
| RF-08 | Alta | El sistema debe registrar el medio de pago seleccionado, monto, fecha y número de factura; el monto debe validarse en el servidor contra el precio vigente del plan. |
| RF-09 | Media | El sistema debe generar y entregar al estudiante un comprobante de inscripción/pago con número de factura, plan, monto, fecha y método de pago. |
| RF-10 | Media | El sistema debe permitir consultar las clases programadas, incluyendo clase, nivel, instructor, fecha, horario, salón y cupos disponibles, cuando exista información publicada. |
| RF-11 | Media | El sistema debe presentar calendarios por programa/grupo y una vista de agenda para instructores, indicando fechas, horarios y grupo/clase. |
| RF-12 | Alta | El sistema debe permitir al estudiante consultar su perfil, su inscripción/plan activo y el grupo al que pertenece. |
| RF-13 | Alta | El sistema debe permitir al estudiante solicitar la cancelación de su inscripción y actualizar la información mostrada después de la operación. |
| RF-14 | Alta | El sistema debe permitir al administrador consultar la lista de usuarios con nombre, correo, teléfono y rol, sin exponer contraseñas. |
| RF-15 | Alta | El sistema debe permitir al administrador crear, consultar, modificar y eliminar grupos, y asignar o quitar usuarios como miembros. |
| RF-16 | Media | El sistema debe permitir que estudiantes e instructores autorizados consulten la información de su grupo asignado. |
| RF-17 | Media | El sistema debe permitir al administrador publicar y retirar fotos y videos de la academia usando la información/referencia del recurso. |
| RF-18 | Media | El sistema debe permitir explorar los productos de la tienda y registrar una compra con producto, monto, método de pago y correo de contacto. |
| RF-19 | Alta | El sistema debe autorizar cada operación según el rol y, para los datos personales, limitar la consulta/modificación al propietario o a un administrador autorizado. |
| RF-20 | Media | El sistema debe informar al usuario del resultado de cada operación y presentar errores recuperables de forma comprensible. |

## 5. Requisitos no funcionales

Los valores cuantitativos siguientes son **objetivos de aceptación propuestos**, no mediciones del estado actual.

| ID | Categoría | Requisito verificable |
|---|---|---|
| RNF-01 | Seguridad | Las contraseñas nuevas deben almacenarse con hash adaptativo seguro y nunca en texto plano; el proyecto usa bcrypt para el registro. Las credenciales antiguas en texto plano deben migrarse/eliminarse mediante un proceso controlado. |
| RNF-02 | Seguridad | Las solicitudes privadas deben validar un token firmado, vencimiento y permisos en el servidor; ocultar un enlace o una página en el navegador no cuenta como control de acceso. |
| RNF-03 | Seguridad | Las consultas SQL deben usar parámetros; no se deben guardar números completos de tarjeta ni CVV. Las transacciones con tarjeta/Nequi requieren un proveedor real y validación de su respuesta antes de marcar el pago como aprobado. |
| RNF-04 | Privacidad | El sistema debe recolectar solo datos necesarios, proteger la información de estudiantes (especialmente menores de edad) y no publicar información personal en galerías o contenido sin autorización. |
| RNF-05 | Rendimiento | En condiciones normales de red y carga, el 95 % de las páginas principales debe cargar en menos de 3 segundos y las consultas comunes de la API responder en menos de 2 segundos. |
| RNF-06 | Disponibilidad y recuperación | La disponibilidad mensual objetivo debe ser al menos 99 %; los datos confirmados deben tener copias de seguridad diarias y un procedimiento probado de restauración. |
| RNF-07 | Compatibilidad | La interfaz debe funcionar en versiones actuales de Chrome, Edge, Firefox y Safari, tanto en escritorio como en teléfonos. |
| RNF-08 | Usabilidad y accesibilidad | La interfaz debe estar en español, adaptarse a móvil y escritorio, etiquetar formularios y controles, mostrar errores junto a la acción correspondiente y permitir navegación mediante teclado en las funciones principales. |
| RNF-09 | Integridad | Los cambios de inscripción, pago, compra, usuarios y grupos deben persistir en la base de datos y evitar registros inconsistentes o duplicados. |
| RNF-10 | Mantenibilidad | La aplicación debe separar interfaz, API y persistencia; secretos, URL de servicios y parámetros por entorno deben configurarse fuera del código fuente. |
| RNF-11 | Interoperabilidad | La API debe intercambiar datos JSON en UTF-8, documentar sus rutas y devolver códigos HTTP coherentes para éxito, validación, autenticación y errores del servidor. |
| RNF-12 | Observabilidad | Los fallos de conexión, autenticación, pago e integración deben generar registros técnicos sin incluir contraseñas, tokens ni datos completos de tarjetas. |

## 6. Estado observado y puntos por completar

La inspección del proyecto muestra páginas HTML/CSS/JavaScript, una API FastAPI, un servidor Express para listar clases y una base de datos MySQL/MariaDB. Los siguientes puntos evitan confundir interfaces visibles con integraciones finalizadas:

- **Implementado en código:** autenticación con roles, tokens de sesión, registro, hash bcrypt para nuevas contraseñas, restricciones de acceso por rol, administración de usuarios, grupos y miembros, consulta de suscripción/grupo, contenido de academia y registro de inscripciones/pagos.
- **Parcial o requiere verificación:** inicio de sesión Google y recuperación de contraseña dependen de configuración externa de Google/correo; deben probarse en un entorno desplegado.
- **Pago:** la interfaz ofrece Nequi y tarjeta y el backend registra datos de inscripción/factura. La lógica disponible marca el pago como aprobado al guardar el registro; esto no demuestra que haya una transacción real procesada por Nequi o un adquirente de tarjetas. La integración con proveedor y su confirmación deben completarse antes de operar pagos reales.
- **Calendarios:** existen páginas de calendario y una ruta Express para listar clases programadas, pero el calendario de instructores contiene registros de ejemplo. La programación, disponibilidad/cupos y notificación deben validarse contra datos persistidos antes de considerarlas una función completa.
- **Tienda:** hay catálogo e interfaz de compra y una ruta para registrar compras; verificar el flujo completo de extremo a extremo, el inventario, la persistencia y la conciliación antes de presentarlo como comercio electrónico operativo.
- **Acudientes:** el rol disponible es estudiante, profesor y administrador. No se observa un rol específico de acudiente; si se requiere que un adulto gestione varias cuentas infantiles, deben definirse permisos y relación acudiente-estudiante.

## 7. Dependencias y reglas de negocio identificadas

1. Los planes y precios deben mantenerse sincronizados entre la interfaz y la validación del servidor. Valores observados en el proyecto: Iniciación `$75.000 COP`, Intermedio/Avanzado `$118.000 COP` y Kids `$15.000 COP`.
2. El servidor debe ser la fuente autoritativa del monto; nunca confiar en el valor enviado por el navegador.
3. La cuenta debe tener un rol permitido. La creación pública de administradores debe restringirse al mecanismo inicial previsto y, posteriormente, a administradores autorizados.
4. La aplicación depende de MySQL/MariaDB, la API FastAPI y servicios externos opcionales para Google, correo y pagos.
5. Para habilitar pagos reales, se requiere definir proveedor, credenciales seguras, estados de transacción, confirmación de webhook y tratamiento de reembolsos/cancelaciones.

## 8. Fuera de alcance por confirmar

- Gestión formal de acudientes y autorización parental.
- Asistencia, calificaciones o seguimiento pedagógico detallado.
- Reembolsos y conciliación financiera.
- Envío automático de notificaciones de clases por correo/SMS/WhatsApp.
- Reservas de cupos con control concurrente, si los cupos publicados deben reservarse en línea.
