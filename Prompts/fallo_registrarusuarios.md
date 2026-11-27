Investiga y corrige por qué no puedo registrar usuarios con los roles administrador y profesor en este proyecto.

Revisa primero:
- WEB/registro_inicio.html
- WEB/JS/registro_inicio.js
- WEB/JS/auth.js
- PYTHON/main.py
- PYTHON/database.py
- El archivo PYTHON/.env

Diagnostica todo el flujo completo:

1. Confirmar que el frontend envía correctamente el rol seleccionado y el código de acceso.
2. Verificar que el campo código aparece y se envía para administrador y profesor.
3. Revisar las rutas /api/registro/ y /api/login/.
4. Verificar que las variables CODIGO_ADMIN y CODIGO_PROFESOR existan en PYTHON/.env.
5. Comprobar que los códigos estén cargados por python-dotenv.
6. Revisar la validación hmac.compare_digest en registrar_usuario.
7. Confirmar que los valores del enum coincidan con admin, profesor y estudiante.
8. Revisar la tabla usuarios y asegurarte de que las columnas admitan los tres roles.
9. Revisar el límite MAX_PROFESORES, que no esté impidiendo el registro.
10. Revisar mensajes 403, 409, 422 y 500 en la consola del navegador y en FastAPI.
11. Verificar que el servidor FastAPI esté iniciado en http://127.0.0.1:8000.
12. Verificar que Live Server u otro servidor frontend esté permitido por CORS.
13. Comprobar que MySQL esté ejecutándose y que la configuración DB_HOST, DB_PORT, DB_USER, DB_PASSWORD y DB_NAME sea correcta.

Corrige la causa real sin usar valores falsos ni desactivar la validación de seguridad. No publiques ni cambies los códigos de acceso reales.

Debes:
- Aplicar cambios precisos.
- Mantener el registro de estudiantes funcionando.
- Mantener protegidos los registros de administrador y profesor.
- Mostrar errores claros al usuario.
- Probar manualmente el registro de cada rol.
- Ejecutar las pruebas o validaciones disponibles.
- Resumir exactamente qué causaba el problema y qué archivos modificaste.


Corrige por qué no puedo iniciar sesión con un usuario ya registrado, tanto en administrador, profesor como estudiante.

Revisa el flujo completo en:
- WEB/registro_inicio.html
- WEB/JS/registro_inicio.js
- WEB/JS/auth.js
- PYTHON/main.py
- PYTHON/database.py
- BASE DE DATOS/samuray.sql
- PYTHON/.env

Diagnostica y corrige específicamente:

1. En PYTHON/main.py, revisar la ruta real del endpoint de login:
   - AUTH_API_BASE termina en /api.
   - El frontend solicita /api/login/.
   - api_router ya tiene el prefijo /api.
   - La ruta @api_router.post("/api/login/") podría estar creando /api/api/login/.
   - Cambiarla a @api_router.post("/login/") si corresponde.

2. Revisar registrar_usuario y confirmar que la contraseña se guarda cifrada con bcrypt.
3. Revisar login y confirmar que lee contrasena de la tabla usuarios.
4. Confirmar que contraseña_valida compara correctamente:
   - contraseñas bcrypt existentes.
   - contraseñas antiguas almacenadas en texto plano.
5. Revisar crear_token():
   - Debe recibir la clave email o correo, no una combinación incorrecta.
   - La llamada actual usa correo, mientras crear_token intenta usar usuario["email"].
   - Esto puede producir un error KeyError y HTTP 500.

6. Revisar la respuesta del login en PYTHON/main.py:
   - usuario["contraseña"] está escrito incorrectamente.
   - La columna real de MySQL se llama contrasena.
   - Corrige la respuesta sin exponer contraseñas ni hashes.

7. Revisar que el correo usado en el formulario sea exactamente el registrado.
   - El backend debe buscar usuario por el campo email.
   - Normaliza espacios al guardar y al iniciar sesión.
   - Compara correos sin hacerlos sensibles a mayúsculas/minúsculas si la base lo permite.

8. Revisar el rol devuelto por la API:
   - Debe ser admin, profesor o estudiante.
   - Verifica el enum RolEnum y la columna rol de MySQL.
   - Confirma que redirigirSegunRol muestra el perfil correcto.

9. Revisar que el servidor FastAPI esté iniciando sin errores:
   uvicorn main:app --reload --host 127.0.0.1 --port 8000

10. Abrir las herramientas de desarrollador y revisar:
   - URL solicitada.
   - Código HTTP recibido.
   - Mensaje detail.
   - Errores 401, 404, 422 o 500.
   - Errores CORS.
   - Si el servidor MySQL está disponible.

11. Evita desactivar bcrypt, quitar códigos de acceso o cambiar permisos:
   - Corrige el problema real.
   - Mantén las contraseñas cifradas.
   - Mantén la validación de administrador y profesor.
   - No añadas ni publiques claves secretas.

Después de corregir:
- Prueba iniciar sesión con una cuenta estudiante.
- Prueba una cuenta profesor.
- Prueba una cuenta administrador.
- Verifica que se genere un JWT válido.
- Verifica que se guarde la sesión en localStorage.
- Verifica que cada usuario llegue al perfil correspondiente.
- Confirma que una contraseña incorrecta devuelva 401.
- Confirma que un correo inexistente devuelva el mismo error sin revelar si existe.
- Ejecuta las pruebas disponibles y resume qué defectos encontraste y qué archivos modificaste.