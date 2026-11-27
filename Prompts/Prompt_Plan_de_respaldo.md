# Prompt para crear un Plan de Respaldo — Samuray Project X

Actúa como administrador senior de bases de datos y continuidad operativa. Debes elaborar un Plan de Respaldo práctico para Samuray Project X, una plataforma web de una academia de baile basada en FastAPI, Express, MySQL/MariaDB y archivos locales.

## Objetivo

Crear un plan que permita proteger datos, reconstruir el servicio después de una pérdida y demostrar que las copias pueden restaurarse. El plan debe ser verificable y utilizable por una persona con conocimientos básicos de administración.

## Información confirmada del proyecto

- Base de datos predeterminada: `samuray`.
- Motor: MySQL/MariaDB con tablas InnoDB.
- Puerto predeterminado del proyecto: `3310`.
- API principal: FastAPI.
- Servidor auxiliar: Express.
- Archivos locales sensibles:
  - `PYTHON/private_uploads/`
  - contenido multimedia publicado;
  - imágenes, videos y música;
  - configuración de entorno;
- Datos que deben respaldarse:
  - usuarios;
  - productos;
  - ventas y detalles;
  - inscripciones y suscripciones;
  - pagos y comprobantes;
  - grupos y miembros;
  - música y playlists;
  - notificaciones;
  - contenido de la academia.
- Configuración externa:
  - `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`;
  - `JWT_SECRET`;
  - Google;
  - SMTP;
  - parámetros de entorno de CORS.

## Requisitos del plan

Genera un documento en español con esta estructura:

1. Propósito, alcance y activos protegidos.
2. Objetivos RPO y RTO propuestos.
3. Política de retención y estrategia 3-2-1.
4. Tipos de respaldo: completo, incremental o diferencial.
5. Inventario de base de datos, archivos, código y secretos.
6. Programación diaria, semanal y mensual.
7. Procedimientos paso a paso para respaldo.
8. Procedimiento paso a paso para restauración.
9. Prueba periódica de restauración.
10. Protección, cifrado y control de acceso.
11. Monitoreo, alertas y bitácora.
12. Roles y responsabilidades.
13. Escenarios de recuperación:
    - eliminación accidental de un registro;
    - corrupción de una tabla;
    - pérdida del servidor;
    - pérdida o rotura de archivos multimedia;
    - ransomware o cuenta comprometida;
    - restauración previa a una publicación o migración.
14. Riesgos y mitigaciones.
15. Criterios de éxito.
16. Checklist ejecutivo anterior y posterior a la restauración.

## Valores iniciales recomendados

- RPO: máximo 24 horas; 6 horas para datos financieros o operaciones críticas si el entorno lo permite.
- RTO: máximo 4 horas.
- Retención local:
  - 7 respaldos diarios;
  - 4 respaldos semanales;
  - 12 respaldos mensuales.
- Copia separada:
  - almacén externo cifrado;
  - acceso limitado;
  - comprobación de integridad.
- Prueba de restauración:
  - mensual en un entorno aislado;
  - trimestral para restauración completa;
  - máxima desviación de datos aceptada: cero en la prueba crítica.

Estos son objetivos propuestos, no mediciones ya realizadas.

## Reglas obligatorias

- No incluir contraseñas, tokens, claves JWT o datos personales completos en el documento.
- Usar variables o referencias a un gestor de secretos.
- Nunca sobrescribir producción sin autorización escrita y sin verificar el destino.
- Respaldar base de datos y archivos con la misma fecha/hora cuando sea posible.
- Registrar checksum, tamaño, fecha, versión y resultado de validación.
- No presentar una copia como válida hasta confirmar integridad y restauración.
- Realizar el primer procedimiento en entorno de pruebas.
- Indicar pausas necesarias antes de una restauración.
- Cuidar datos personales de estudiantes y menores de edad.

## Formato esperado

Redacta instrucciones profesionales, directas y reproducibles. Cada procedimiento debe indicar:

- objetivo;
- responsables;
- precondiciones;
- comandos o acciones generales;
- validaciones;
- evidencias;
- puntos de parada;
- rollback o alternativa si falla.

No generes comandos con credenciales escritas en texto plano. Usa variables de entorno o un gestor de secretos aprobado.
