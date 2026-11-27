# Plan de Pruebas - Samuray Project X

## 1. Introducción

Samuray Project X es una plataforma web para una academia de baile que integra:

- información pública, programas, imágenes y videos;
- registro e inicio de sesión;
- inscripción y cancelación de planes;
- pagos manuales y aprobación administrativa;
- perfiles de estudiante, profesor y administrador;
- grupos, calendario, tienda, música y notificaciones.

Este plan convierte los requisitos funcionales y no funcionales observados en instrucciones ejecutables para el equipo de pruebas. Se basa en la estructura ISO/IEC/IEEE 29119-3 y en el documento de historias de usuario y requisitos del proyecto.

## 2. Alcance

### Dentro del alcance

- interfaz web de escritorio y móvil;
- API FastAPI y operaciones del servidor Express;
- autenticación, registro, recuperación de contraseña y autorización por roles;
- inscripción, suscripción, cancelación, comprobantes y pagos por transferencia;
- administración de usuarios, grupos y miembros;
- publicación de contenido, productos, música, notificaciones y calendarios;
- validaciones de datos, persistencia en MySQL/MariaDB, seguridad, rendimiento básico, compatibilidad y usabilidad.

### Fuera del alcance de esta ejecución

- aprobar transacciones reales con Nequi o tarjetas sin credenciales y proveedor configurados;
- demostrar rendimiento con carga masiva;
- prueba formal de cumplimiento PCI;
- asistencia, calificaciones, folletos académicos detallados y gestión formal de acudientes;
- reembolsos, conciliación financiera y reservas concurrentes de cupos.

Las funciones marcadas como parciales se probarán solo hasta el límite disponible en el entorno. El plan no debe presentarlas como operativas si falta configuración externa o una integración real.

## 3. Objetivos

1. Verificar que los flujos principales estén disponibles y sean coherentes.
2. Confirmar que la autorización impida acceso indebido a datos o funciones.
3. Validar entradas incorrectas y recuperación ante errores.
4. Comprobar persistencia real en la base de datos y consistencia entre interfaz, API y datos.
5. Registrar evidencias reproducibles y separar defectos funcionales de pendientes de integración.

### Criterios de salida

La prueba se considera aprobada cuando:

- el 95 % de los casos prioritarios Alta están aprobados;
- el 90 % del total de casos ejecutados está aprobado;
- no quedan defectos críticos o altos abiertos;
- no hay casos bloqueados sin justificación y alternativa documentada;
- se verificó la persistencia o el comportamiento esperado en cada flujo cerrado;
- las métricas objetivo de tiempo y compatibilidad se cumplieron o se documentó la desviación.

## 4. Entorno y datos

### Herramientas

- navegadores Chrome, Edge, Firefox y Safari disponibles;
- FastAPI con documentación interactiva;
- servidor Express;
- MySQL/MariaDB;
- Excel para casos y seguimiento;
- Postman o una herramienta equivalente para API;
- herramientas de captura de pantalla y registro de red;
- cuentas separadas de visitante, estudiante, profesor y administrador.

### Datos de prueba

- al menos tres usuarios nuevos por rol;
- correos válidos propios del entorno;
- cada plan: Iniciación 75.000 COP, Intermedio/Avanzado 118.000 COP y Kids 15.000 COP;
- archivos de imagen, video, música y documentos dentro y fuera de los límites definidos;
- productos con los precios vigentes configurados por el servidor;
- grupos con cupo y sin cupo;
- datos que permitan repetir una prueba sin contaminar ejecuciones anteriores.

Antes de iniciar, se debe realizar una copia de seguridad de la base de datos y documentar las credenciales usadas sin incluir secretos en evidencias.

## 5. Tipos y secuencia de pruebas

1. **Pruebas unitarias y estáticas**
   - validar métodos de autenticación, validadores, cálculos de monto y serialización;
   - verificar sintaxis y dependencias antes de integrar componentes.

2. **Pruebas de API e integración**
   - ejecutar casos contra FastAPI y Express;
   - comprobar códigos HTTP, JSON, parámetros SQL, tokens y persistencia;
   - validar integración entre API y MySQL/MariaDB.

3. **Pruebas de sistema**
   - recorrer los flujos completos desde la interfaz;
   - probar roles, navegación, calendario, grupos, pagos, tienda, música y notificaciones;
   - incluir compatibilidad de navegadores y tamaños de pantalla.

4. **Pruebas de seguridad y autorizaciones**
   - solicitar rutas protegidas sin token y con token vencido o de otro usuario;
   - verificar que estudiantes, profesores y administradores reciban solo los permisos definidos.

5. **Pruebas de recuperación y fallos**
   - cortar la base de datos, interrumpir correo y simular servicios externos no disponibles;
   - confirmar mensajes comprensibles y ausencia de confirmaciones engañosas de éxito.

6. **Pruebas de aceptación de usuario**
   - ejecutar los recorridos críticos con representantes de la academia;
   - obtener aprobación final sobre textos, precio, navegación y datos visibles.

## 6. Estrategia por módulos

### Registro, autenticación y perfil

- probar correo nuevo, correo duplicado, contraseña débil, campos vacíos y caracteres especiales;
- verificar inicio y cierre de sesión;
- verificar que el rol determine la interfaz y las operaciones;
- validar Google y recuperación solo si el entorno tiene credenciales externas.

### Inscripciones y pagos

- probar cada plan y comparar el monto con el precio vigente del servidor;
- modificar el precio enviado desde el navegador y confirmar que el servidor rechace o recalculé el importe según la regla vigente;
- impedir una segunda inscripción activa incompatible;
- probar cancelación y comprobante;
- no marcar como aprobado un pago real hasta contar con confirmación del proveedor.

### Usuarios y grupos

- crear, consultar, modificar y eliminar grupos;
- asignar y retirar miembros;
- comprobar que otros usuarios no puedan administrar datos ajenos.

### Contenido, tienda y música

- publicar y retirar multimedia;
- validar formatos y límites de archivos;
- registrar una compra y comprobar producto, método y persistencia;
- subir URL o archivo musical, reproducir, marcar favorita y administrar playlists.

### Calendario y notificaciones

- verificar datos publicados por clase, nivel, profesor, fecha, horario, salón y cupos;
- distinguir datos persistidos de ejemplos visuales;
- crear notificación, confirmar alcance y validar lectura/eliminación.

## 7. Diseño de casos

Cada caso debe incluir:

- identificador único;
- requisito asociado;
- módulo y prioridad;
- precondiciones;
- datos de entrada;
- pasos numerados;
- resultado esperado;
- resultado real;
- estado: No ejecutado, Aprobado, Fallido o Bloqueado;
- evidencia y defectos asociados.

Los casos principales están enumerados en la hoja **Casos de prueba** del Excel asociado.

## 8. Criterios de aceptación no funcional

- el 95 % de las páginas principales debe cargar en menos de 3 segundos en condiciones normales;
- las consultas comunes deben responder en menos de 2 segundos;
- la interfaz debe ser navegable por teclado;
- los formularios deben mostrar mensajes junto al campo correspondiente;
- la salida JSON debe usar UTF-8 y códigos HTTP coherentes;
- las contraseñas deben almacenarse con bcrypt y no aparecer en respuestas o registros;
- no deben almacenarse CVV ni números completos de tarjeta;
- las solicitudes privadas deben validar token, vencimiento y rol.

Estas cifras son objetivos de aceptación propuestos y no afirmaciones de una medición ya realizada.

## 9. Métricas

- porcentaje de casos ejecutados;
- porcentaje de aprobación por prioridad;
- número de defectos por severidad;
- tasa de reincidencia;
- tiempo de carga de páginas y respuesta de API;
- cobertura de requisitos;
- número de casos bloqueados por dependencias externas.

## 10. Riesgos y mitigación

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Google, correo o pagos no están configurados | Bloquea autenticación y comprobaciones externas | Mantener pruebas en modo configuración disponible y documentar bloqueos |
| La interfaz usa datos de ejemplo | Puede generar falsas aprobaciones | Comparar siempre contra la API y la base de datos |
| Diferencias entre navegadores o móvil | Fallos de presentación o interacción | Ejecutar matriz mínima Chrome, Edge, Firefox y móvil |
| Base de datos compartida | Contaminación de datos y registros duplicados | Usar cuenta y entorno de prueba; restaurar después |
| Monto enviado por el navegador | Pago con importe incorrecto | Validar monto contra precios oficiales en el servidor |
| Datos personales de menores | Riesgo de privacidad | Usar datos ficticios y limitar evidencias |
| Archivo demasiado grande o formato incorrecto | Fallos de carga o espacio insuficiente | Validar límites y formatos antes de subir |
| Sesiones sin permisos | Acceso indebido | Ejecutar matrices de rol y token inválido |

## 11. Cronograma indicativo

| Fase | Duración | Hito |
|---|---|---|
| Preparación y datos | 1 día | Entorno listo y cuentas creadas |
| Diseño de casos | 2 días | Casos trazados contra requisitos |
| Pruebas unitarias e integración | 2 días | API, persistencia y reglas validadas |
| Pruebas de sistema | 3 días | Flujos principales aprobados |
| Seguridad y recuperación | 1 día | Autorizaciones y fallos comprobados |
| UAT y correcciones | 2 días | Cierre de negocio o desviaciones |
| Regresión y reporte | 1 día | Evidencia final y criterios de salida |

La duración real se ajustará según disponibilidad de credenciales externas y capacidad del equipo.

## 12. Roles y responsabilidades

| Rol | Responsabilidad |
|---|---|
| Líder de pruebas | aprobar alcance, asignar prioridades y consolidar reporte |
| Tester funcional | ejecutar UI/API, registrar resultados y evidencias |
| Tester de seguridad | validar token, rol, secretos y entradas peligrosas |
| Desarrollador | corregir defectos, entregar build y explicar cambios |
| Administrador de datos | preparar/restaurar base y custodiar datos |
| Administrador o usuario de negocio | ejecutar UAT y aceptar comportamiento |

## 13. Gestión de defectos

Cada defecto debe incluir:

- título claro y reproducible;
- ambiente, versión y cuenta utilizada;
- pasos exactos y datos;
- resultado esperado y real;
- severidad y prioridad;
- evidencia sin contraseñas, tokens ni datos personales;
- requisito o caso asociado.

Severidades:

- **Crítica:** acceso sin autorización, pérdida o exposición de datos, pago no reconocido o bloqueo total.
- **Alta:** flujo principal incompleto o registro inconsistente.
- **Media:** función secundaria o degradación recuperable.
- **Baja:** presentación no crítica o texto sin impacto funcional.
