Implementa en el proyecto “Samuray Project X” la actualización del perfil para todos los usuarios autenticados: administrador, profesor y estudiante.

Archivos principales:
- WEB/ACTUALIZAR_PERFIL.html
- WEB/JS/auth.js
- PYTHON/main.py
- BASE DE DATOS/samuray.sql

Requisitos funcionales:

1. El usuario debe iniciar sesión antes de abrir ACTUALIZAR_PERFIL.html.
2. Al cargar la página:
   - Obtener el usuario desde localStorage mediante obtenerUsuario().
   - Obtener sus datos actuales desde el endpoint protegido GET /api/perfil.
   - Mostrar nombre, correo y teléfono en los campos del formulario.
   - El rol no debe ser editable.
   - Mostrar una interfaz adecuada para los tres roles.

3. Corrige ACTUALIZAR_PERFIL.html:
   - Eliminar código JavaScript con errores o elementos inexistentes.
   - No consultar valores de campos antes de enviarlos.
   - Leer los valores dentro del evento submit.
   - Usar fetchConAuth() y SweetAlert2.
   - No usar sweetalert() ni sweet.actualizarPerfil(), porque no coinciden con la versión actual.
   - Cargar auth.js antes de ejecutar el código propio.

4. Backend:
   - El endpoint PUT /api/perfil ya debe existir y solo permitir usuarios autenticados.
   - Actualizar únicamente el usuario identificado por su JWT.
   - Permitir modificar nombre, correo y teléfono.
   - Permitir cambiar contraseña opcionalmente.
   - Si la contraseña queda vacía, conservar la contraseña actual.
   - Si se proporciona una contraseña nueva, exigir al menos seis caracteres y almacenarla cifrada con bcrypt.
   - Normalizar el nombre, correo y teléfono.
   - Convertir el correo a minúsculas antes de guardar y buscarlo.
   - Evitar que un usuario pueda modificar el perfil de otra persona mediante el id recibido.
   - Nunca actualizar ni exponer el campo de contraseña o su hash.

5. Validaciones:
   - Nombre obligatorio.
   - Correo válido.
   - Teléfono opcional.
   - No permitir registrar un correo que ya pertenezca a otro usuario.
   - Mostrar error HTTP 409 si el correo ya está registrado.
   - Mostrar errores HTTP 422 para datos inválidos.
   - Mantener bcrypt activo.
   - Mantener intactos los roles almacenados en la tabla usuarios.
   - No exponer contraseñas ni hashes en respuestas JSON.

6. Respuesta esperada:
   - Generar un nuevo JWT después de actualizar los datos.
   - Devolver el usuario actualizado sin contraseñas.
   - Actualizar token y usuario en localStorage.
   - Mantener el rol original.
   - Mostrar un mensaje de actualización exitosa.

7. Redirección según el rol devuelto:
   - admin -> WEB/perfil_admin.html
   - profesor -> WEB/perfil_instructor.html
   - estudiante -> verificar su suscripción activa y dirigirse al perfil correspondiente:
     - INICIACIÓN -> perfil_estudiante_iniciacion.html
     - INT / AVANZADO -> perfil_estudiante_Int_Avanzado.html
     - KIDS -> perfil_kids.html
     - Sin suscripción -> pagos_inscripcion.html

8. Protección de la página:
   - Permitir acceso a admin, profesor y estudiante.
   - Si no existe sesión, redirigir al inicio de sesión.
   - Mostrar el rol actual en la interfaz.

9. Pruebas mínimas:
   - Actualizar nombre y teléfono sin cambiar contraseña.
   - Actualizar el correo a minúsculas y verificar que funcione el siguiente inicio de sesión.
   - Cambiar contraseña y verificar el nuevo acceso.
   - Intentar usar una contraseña menor a seis caracteres.
   - Intentar asignar un correo ya registrado por otro usuario.
   - Verificar que administrador, profesor y estudiante puedan actualizar solo su propio perfil.
   - Confirmar que el usuario no pueda cambiar su propio rol.
   - Confirmar que no se exponga información sensible.

10. Ejecuta las validaciones disponibles:
   - python -m compileall -q PYTHON
   - iniciar FastAPI en http://127.0.0.1:8000
   - probar GET /api/perfil
   - probar PUT /api/perfil
   - comprobar las respuestas HTTP y el localStorage
   - resumir los archivos modificados y los defectos corregidos

Haz cambios precisos, conserva el comportamiento existente y no desactives la autenticación ni la seguridad.