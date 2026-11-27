Actúa como un analista de software y desarrollador full-stack experto en pagos en Colombia. Necesito que los usuarios de la plataforma Samuray Proyect puedan pagar inscripciones y compras de la tienda por Nequi, transferencia bancaria o tarjeta de crédito/débito, y que el administrador registre y gestione sus datos de cobro de forma segura.

Reglas de negocio que debes respetar:

1. **Nequi y transferencia bancaria (pago manual con comprobante)**: el admin registra su cuenta; el estudiante transfiere por fuera de la plataforma y sube el comprobante (PDF/PNG/JPG, máx. 5 MB); el admin lo aprueba o rechaza. Solo al aprobar se registra la venta/inscripción.
   - Validaciones: Nequi = celular colombiano de 10 dígitos que empieza por 3; transferencia = banco obligatorio, tipo de cuenta (ahorros/corriente) y número solo dígitos (6–20); titular y documento obligatorios; normaliza espacios y guiones antes de guardar.
   - Campo opcional de QR/llave para mostrar al estudiante. Cifrado Fernet de número, titular, documento y comprobantes. El documento del titular nunca se devuelve al estudiante.
2. **Tarjeta de crédito/débito (NO es una cuenta que se registra)**: una tarjeta no se "registra para recibir pagos". Debe cobrarse mediante una pasarela certificada (Wompi, ePayco, PayU o Mercado Pago) con checkout alojado por la pasarela (redirección o widget). La plataforma NUNCA recibe, guarda ni registra en logs el número de tarjeta, fecha ni CVV (cumplimiento PCI-DSS).
   - El backend crea una transacción con referencia única, redirige al checkout, y confirma el resultado por webhook con verificación de firma (no confiar en el redirect del navegador). Solo con estado `APPROVED` se registra el pago. Maneja estados `PENDING`, `DECLINED`, `ERROR` y reintentos idempotentes.
   - Las llaves de la pasarela van en variables de entorno del servidor (junto a `PAYMENT_DATA_ENCRYPTION_KEY`), nunca en la base de datos ni en el repositorio. Usa el ambiente de pruebas (sandbox) antes de producción.
3. PSE se trata igual que la tarjeta: solo mediante la pasarela, nunca como transferencia manual.

Por favor, entrégame:
1. Los cambios de base de datos en MySQL sobre las tablas existentes `cuentas_pago` y `solicitudes_pago` (por ejemplo ampliar `metodo` a Nequi / Transferencia / Tarjeta / PSE, campos `referencia_pasarela`, `estado_pasarela`, `evento_webhook_id` único para idempotencia) en un script `BASE DE DATOS/migracion_pagos_pasarela.sql` con `ALTER TABLE` seguros para ejecutar sobre la base ya creada.
2. Los endpoints FastAPI: CRUD de cuentas manuales para admin (con las validaciones anteriores), listado público para estudiantes sin datos sensibles, creación de transacción con pasarela, webhook firmado, y consulta de estado del pago. Incluye cómo devolver errores de validación en español legibles para el formulario.
3. La interfaz: en `perfil_admin.html` el selector de método con campos que cambian según el método (Nequi muestra solo celular/titular/documento; transferencia muestra banco y tipo de cuenta) con validación en cliente; en el modal de pago del estudiante, tarjetas de método (Nequi / Transferencia / Tarjeta) donde Nequi y transferencia muestran los datos y el campo de comprobante, y Tarjeta redirige a la pasarela. Muestra el estado del pago (pendiente, aprobado, rechazado) y la factura.
4. Pautas de seguridad: cifrado en reposo, rotación de la clave Fernet, auditoría de cambios en cuentas (quién y cuándo), límite de intentos de subida, validación de tipo real del archivo (no solo extensión), nunca registrar datos de tarjeta, y notificar al admin cuando llegue un comprobante nuevo.

## Contexto técnico de Samuray Proyect (respétalo)

- Backend FastAPI en `PYTHON/main.py`, MySQL (`samuray`), Fernet con la variable `PAYMENT_DATA_ENCRYPTION_KEY`. Los comprobantes se guardan fuera de rutas públicas.
- Frontend: HTML estático con `JS/auth.js`, `JS/pagos_manuales.js`, `JS/pagos_inscripcion.js` y `JS/perfil_admin.js`; usa `fetchConAuth` y `escaparHtml`.
- Endpoints existentes que debes conservar: `GET /api/metodos-pago`, `POST /api/pagos-transferencia`, `GET /api/mis-solicitudes-pago`, `GET/POST/PUT /api/admin/cuentas-pago`.
- La app móvil nativa no está implementada; reutilizará los mismos endpoints autenticados.