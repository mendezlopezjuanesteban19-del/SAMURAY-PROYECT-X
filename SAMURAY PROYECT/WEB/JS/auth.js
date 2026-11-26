/**
 * auth.js — helpers compartidos de autenticación (Samuray Proyect).
 * Se carga en TODAS las páginas, DESPUÉS de SweetAlert2 y antes que los demás scripts:
 *   <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
 *   <script src="JS/auth.js"></script>
 */

const AUTH_API_BASE = 'http://127.0.0.1:8000/api';

// Rutas relativas (todos los HTML están en la misma carpeta)
const RUTA_LOGIN = 'registro_inicio.html';
const RUTA_INICIO = 'index.html';

// ==================== ALERTAS (SweetAlert2) ====================
// Todas devuelven una Promise: usa `await` o `.then()` cuando necesites
// esperar a que el usuario cierre la alerta (por ejemplo, antes de redirigir).

/** Alerta base. Si SweetAlert2 no cargó, cae al alert() nativo. */
function mostrarAlerta(icono, titulo, texto = '', opciones = {}) {
    if (typeof Swal === 'undefined') {
        alert(texto ? `aca fallo ${titulo}\n${texto}` : titulo);
        return Promise.resolve({ isConfirmed: true });
    }
    return Swal.fire({
        icon: icono,
        title: titulo,
        text: texto,
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#3085d6',
        ...opciones
    });
}

function alertaExito(titulo, texto = '', opciones = {}) {
    return mostrarAlerta('success', titulo, texto, opciones);
}

function alertaError(titulo, texto = '', opciones = {}) {
    return mostrarAlerta('error', titulo, texto, opciones);
}

function alertaAdvertencia(titulo, texto = '', opciones = {}) {
    return mostrarAlerta('warning', titulo, texto, opciones);
}

function alertaInfo(titulo, texto = '', opciones = {}) {
    return mostrarAlerta('info', titulo, texto, opciones);
}

/** Notificación pequeña que se cierra sola (no bloquea al usuario). */
function mostrarToast(icono, titulo, milisegundos = 3000) {
    if (typeof Swal === 'undefined') {
        alert(titulo);
        return Promise.resolve();
    }
    return Swal.fire({
        toast: true,
        position: 'top-end',
        icon: icono,
        title: titulo,
        showConfirmButton: false,
        timer: milisegundos,
        timerProgressBar: true
    });
}

/**
 * Reemplazo de confirm(). Devuelve Promise<boolean>.
 *   if (await confirmarAccion('¿Eliminar?', 'No se puede deshacer')) { ... }
 */
async function confirmarAccion(titulo, texto = '', textoConfirmar = 'Sí, continuar') {
    if (typeof Swal === 'undefined') {
        return confirm(texto ? `${titulo}\n${texto}` : titulo);
    }
    const resultado = await Swal.fire({
        icon: 'question',
        title: titulo,
        text: texto,
        showCancelButton: true,
        confirmButtonText: textoConfirmar,
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        reverseButtons: true
    });
    return resultado.isConfirmed;
}

// ==================== SESIÓN ====================

function guardarSesion(token, usuario) {
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
}

function obtenerToken() {
    return localStorage.getItem('token');
}

function obtenerUsuario() {
    try {
        return JSON.parse(localStorage.getItem('usuario')) || null;
    } catch (error) {
        console.error('Sesión corrupta en localStorage:', error);
        return null;
    }
}

function cerrarSesionGlobal(redirigirA = RUTA_LOGIN) {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    window.location.href = redirigirA;
}

// Alias usado por los botones onclick="cerrarSesion()" de varias páginas
function cerrarSesion() {
    cerrarSesionGlobal();
}

/**
 * Protege la página actual: exige sesión activa y, si se indica,
 * uno de los roles permitidos. Redirige automáticamente si no cumple.
 * Nota: la redirección ocurre cuando el usuario cierra la alerta.
 */
function protegerPagina(rolesPermitidos = null) {
    const token = obtenerToken();
    const usuario = obtenerUsuario();

    if (!token || !usuario) {
        alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para acceder a esta página.', {
            allowOutsideClick: false,
            allowEscapeKey: false
        }).then(() => { window.location.href = RUTA_LOGIN; });
        return null;
    }

    if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
        alertaError('Acceso denegado', 'No tienes permiso para acceder a esta sección.', {
            allowOutsideClick: false,
            allowEscapeKey: false
        }).then(() => { window.location.href = RUTA_INICIO; });
        return null;
    }

    return usuario;
}

// ==================== HELPERS DE DATOS ====================

/** El backend puede devolver el correo como email, correo o correo_electronico. */
function obtenerCorreo(usuario, porDefecto = 'N/A') {
    return usuario?.email || usuario?.correo || usuario?.correo_electronico || porDefecto;
}

function obtenerNombre(usuario, porDefecto = 'Estudiante') {
    return usuario?.nombre || usuario?.nombre_completo || porDefecto;
}

/** Escapa texto antes de meterlo en innerHTML (evita inyección de HTML/JS). */
function escaparHtml(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

/** Escribe texto en un elemento por id (si existe). */
function setTexto(id, texto) {
    const el = document.getElementById(id);
    if (el) el.textContent = texto;
}

// ==================== PETICIONES ====================

async function fetchConAuth(url, opciones = {}) {
    const token = obtenerToken();

    const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opciones.headers || {})
    };

    try {
        const respuesta = await fetch(url, { ...opciones, headers });

        // Sesión expirada
        if (respuesta.status === 401) {
            await alertaInfo('Sesión expirada', 'Tu sesión ha expirado. Por favor, ingresa nuevamente.', {
                allowOutsideClick: false,
                allowEscapeKey: false
            });
            cerrarSesionGlobal();
            throw new Error('Sesión expirada');
        }

        // Respuestas no exitosas (400, 422, 500...)
        if (!respuesta.ok) {
            const errorJson = await respuesta.json().catch(() => ({}));
            let mensaje = errorJson.detail || errorJson.mensaje || `Error HTTP ${respuesta.status}`;

            if (Array.isArray(mensaje)) {
                mensaje = mensaje.map(e => e.msg).join(', ');
            }
            throw new Error(mensaje);
        }

        return respuesta;
    } catch (error) {
        console.error(`Error en petición a ${url}:`, error.message);
        throw error;
    }
}

// ==================== EVENTOS GLOBALES ====================

document.addEventListener('DOMContentLoaded', () => {
    // Botón de cerrar sesión genérico (si existe en la página)
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => cerrarSesionGlobal());
    }
});