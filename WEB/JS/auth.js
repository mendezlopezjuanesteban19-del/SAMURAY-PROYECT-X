/**
 * auth.js — helpers compartidos de autenticación (Samuray Proyect).
 * Se carga en TODAS las páginas, DESPUÉS de SweetAlert2 y antes que los demás scripts:
 *   <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
 *   <script src="JS/auth.js"></script>
 */

const HOST_BACKEND =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? '127.0.0.1'
        : window.location.hostname;
const AUTH_API_BASE = `${window.location.protocol}//${HOST_BACKEND}:8000/api`;

function resolverUrlRecurso(url) {
    if (typeof url !== 'string' || !url.trim()) return '';
    const ruta = url.trim();
    return ruta.startsWith('/api/') ? new URL(ruta, AUTH_API_BASE).href : ruta;
}

// Rutas relativas (todos los HTML están en la misma carpeta)
const RUTA_LOGIN = 'registro_inicio.html';
const RUTA_INICIO = 'index.html';

// ==================== PWA ====================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker
            .register('./service-worker.js?v=4', { updateViaCache: 'none' })
            .catch(error => console.error('No se pudo registrar la aplicación PWA:', error));
    });
}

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

function formatearCOP(valor) {
    return `$${Number(valor).toLocaleString('es-CO')} COP`;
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


// ==================== REPRODUCTOR DE MÚSICA ====================
/**
 * Abre el reproductor en la ventana con nombre compartido SIN recargarla.
 * window.open(url, nombre) sobre una ventana ya existente la NAVEGA de nuevo
 * (corta la música). Por eso primero se pide la ventana con url vacía y solo
 * se carga musica.html si estaba en blanco (es decir, recién creada).
 */
function abrirReproductorMusica() {
    const reproductor = window.open(
        '',
        'SamurayMusicPlayer',
        'popup=yes,width=440,height=820,resizable=yes,scrollbars=yes'
    );
    if (!reproductor) {
        alertaAdvertencia('Ventana bloqueada', 'Permite las ventanas emergentes para abrir el reproductor.');
        return;
    }
    let enBlanco = true;
    try { enBlanco = reproductor.location.href === 'about:blank'; } catch (e) { enBlanco = false; }
    if (enBlanco) reproductor.location.href = new URL('musica.html', window.location.href).href;
    reproductor.focus();
}

// ==================== EVENTOS GLOBALES ====================

document.addEventListener('DOMContentLoaded', () => {
    const musicLink = document.getElementById('btn-music-player');
    if (musicLink) {
        musicLink.addEventListener('click', event => {
            event.preventDefault();
            abrirReproductorMusica();
        });
    }

    // Botón de cerrar sesión genérico (si existe en la página)
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => cerrarSesionGlobal());
    }

    const usuario = obtenerUsuario();
    if (!obtenerToken() || !usuario) return;

    const esReproductorMusica = document.body.dataset.musicPlayer === 'true';
    const menuFlotante = document.createElement('div');
    menuFlotante.id = 'samuray-menu-flotante';
    Object.assign(menuFlotante.style, {
        position: 'fixed',
        right: '16px',
        bottom: '16px',
        zIndex: '2000',
        fontFamily: 'Segoe UI, sans-serif'
    });

    const menuEstilos = document.createElement('style');
    menuEstilos.textContent = `
        #samuray-menu-opciones { position:absolute; right:0; bottom:64px; display:flex; flex-direction:column; align-items:stretch; gap:8px; width:min(250px, calc(100vw - 24px)); padding:10px; border:1px solid #d5d8dc; border-radius:12px; background:#fff; box-shadow:0 8px 28px #0005; }
        #samuray-menu-opciones[hidden] { display:none !important; }
        #samuray-menu-opciones .samuray-menu-item { display:flex; align-items:center; gap:9px; width:100%; min-height:44px; padding:10px 12px; border:0; border-radius:8px; background:#d62839; color:#fff; font:600 15px Segoe UI,sans-serif; text-align:left; cursor:pointer; }
        #samuray-menu-opciones .samuray-menu-item:hover { background:#b82030; }
        #samuray-menu-opciones :focus-visible, #samuray-menu-toggle:focus-visible { outline:3px solid #2471a3; outline-offset:2px; }
        #samuray-menu-toggle { display:flex; align-items:center; justify-content:center; width:52px; height:52px; margin-left:auto; padding:0; border:0; border-radius:50%; background:#d62839; color:#fff; box-shadow:0 4px 16px #0006; font:700 24px Segoe UI,sans-serif; cursor:pointer; }
        @media (max-width:520px) { #samuray-menu-flotante { right:12px !important; bottom:12px !important; } #samuray-menu-opciones { bottom:64px; } }
    `;
    document.head.appendChild(menuEstilos);

    const opcionesMenu = document.createElement('div');
    opcionesMenu.id = 'samuray-menu-opciones';
    opcionesMenu.setAttribute('aria-label', 'Accesos rápidos');
    opcionesMenu.hidden = true;

    const btnMenu = document.createElement('button');
    btnMenu.id = 'samuray-menu-toggle';
    btnMenu.type = 'button';
    btnMenu.textContent = '☰';
    btnMenu.setAttribute('aria-label', 'Abrir menú de accesos rápidos');
    btnMenu.setAttribute('aria-expanded', 'false');
    btnMenu.setAttribute('aria-controls', 'samuray-menu-opciones');

    function cerrarMenuRapido() {
        document.dispatchEvent(new Event('samuray:cerrar-menu'));
        opcionesMenu.hidden = true;
        btnMenu.setAttribute('aria-expanded', 'false');
        btnMenu.setAttribute('aria-label', 'Abrir menú de accesos rápidos');
    }

    btnMenu.addEventListener('click', () => {
        if (!opcionesMenu.hidden) {
            cerrarMenuRapido();
            return;
        }
        opcionesMenu.hidden = false;
        btnMenu.setAttribute('aria-expanded', 'true');
        btnMenu.setAttribute('aria-label', 'Cerrar menú de accesos rápidos');
    });
    document.addEventListener('click', event => {
        if (!menuFlotante.contains(event.target) && !opcionesMenu.hidden) cerrarMenuRapido();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !opcionesMenu.hidden) {
            cerrarMenuRapido();
            btnMenu.focus();
        }
    });

    if (!esReproductorMusica) {
        const btnMusica = document.createElement('button');
        btnMusica.type = 'button';
        btnMusica.className = 'samuray-menu-item';
        btnMusica.textContent = '♫ Música';
        btnMusica.setAttribute('aria-label', 'Abrir reproductor de música');
        btnMusica.addEventListener('click', () => {
            cerrarMenuRapido();
            abrirReproductorMusica();
        });
        opcionesMenu.appendChild(btnMusica);
    }

    if (['estudiante', 'profesor'].includes(usuario.rol)) {
        const btnCarrito = document.createElement('button');
        btnCarrito.type = 'button';
        btnCarrito.className = 'samuray-menu-item';
        btnCarrito.textContent = '🛒 Carrito de compras';
        btnCarrito.setAttribute('aria-label', 'Ir a la tienda');
        btnCarrito.addEventListener('click', () => {
            cerrarMenuRapido();
            const tienda = document.getElementById('tienda');
            if (tienda) {
                tienda.scrollIntoView({ behavior: 'smooth', block: 'start' });
                window.history.replaceState(null, '', '#tienda');
            } else {
                window.location.href = new URL('index.html#tienda', window.location.href).href;
            }
        });
        opcionesMenu.appendChild(btnCarrito);
    }

    menuFlotante.append(opcionesMenu, btnMenu);
    document.body.appendChild(menuFlotante);
});