/**
 * registro_inicio.js — pantalla de login / registro.
 * Requiere: SweetAlert2 y auth.js (antes de este script).
 */

const PERFIL_POR_ROL = {
    admin: 'perfil_admin.html',
    profesor: 'perfil_instructor.html',
    estudiante: 'pagos_inscripcion.html'
};

const PERFIL_POR_PLAN_NOMBRE = {
    'INICIACIÓN': 'perfil_estudiante_iniciacion.html',
    'INT / AVANZADO': 'perfil_estudiante_Int_Avanzado.html',
    'KIDS': 'perfil_kids.html'
};

async function redirigirSegunRol(usuario) {
    if (usuario.rol === 'admin') {
        window.location.href = PERFIL_POR_ROL.admin;
        return;
    }
    if (usuario.rol === 'profesor') {
        window.location.href = PERFIL_POR_ROL.profesor;
        return;
    }
    // Estudiante: decidir el perfil según la suscripción activa
    try {
        
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/suscripcion-activa/${usuario.id}`);
        const data = await respuesta.json();

        window.location.href = data.tiene_suscripcion
            ? (PERFIL_POR_PLAN_NOMBRE[data.plan_nombre] || 'perfil_estudiante_iniciacion.html')
            : 'pagos_inscripcion.html';
    } catch (error) {
        window.location.href = 'pagos_inscripcion.html';
    }
}

/** Convierte el error de FastAPI (string o arreglo de Pydantic) en texto legible. */
function mensajeDeError(detail, porDefecto) {
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map(err => err.msg).join(', ');
    return porDefecto;
}

// ==================== REGISTRO ====================
async function manejarRegistro(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-registro-submit');
    btn.disabled = true;

    const datosUsuario = {
        nombre: document.getElementById('reg-nombre').value.trim(),
        correo: document.getElementById('reg-correo').value.trim().toLowerCase(),
        telefono: document.getElementById('reg-telefono').value.trim() || null,
        contraseña: document.getElementById('reg-password').value,
        rol: document.getElementById('rol').value,
        codigo_acceso: document.getElementById('reg-codigo').value || null
    };

    try {
        const respuesta = await fetch(`${AUTH_API_BASE}/registro/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosUsuario)
        });
        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(mensajeDeError(resultado.detail, 'Error al registrar usuario'));
        }

        document.getElementById('form-registro').reset();
        await alertaExito('¡Registro exitoso!', 'Tu cuenta fue creada. Ahora puedes iniciar sesión.');
        mostrarPanel('login');
    } catch (error) {
        await alertaError('Error al registrar', error.message);
    } finally {
        btn.disabled = false;
    }
}

// ==================== LOGIN ====================
async function manejarLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-login-submit');
    btn.disabled = true;

    const datosLogin = {
        correo: document.getElementById('login-correo').value.trim().toLowerCase(),
        contraseña: document.getElementById('login-password').value
    };

    try {
        const respuesta = await fetch(`${AUTH_API_BASE}/login/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosLogin)
        });
        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            await alertaError(
                'Error de inicio de sesión',
                mensajeDeError(resultado.detail, 'Credenciales incorrectas')
            );
            return;
        }

        guardarSesion(resultado.token, resultado.usuario);
        redirigirSegunRol(resultado.usuario);
    } catch (error) {
        console.error('Error al conectar:', error);
        await alertaError('Sin conexión', 'No se pudo conectar con el servidor Backend.');
    } finally {
        btn.disabled = false;
    }
}

// ==================== PANEL LOGIN / REGISTRO ====================
function mostrarPanel(cual) {
    const container = document.querySelector('.container');
    if (container) container.classList.toggle('toggle', cual === 'registro');
}

// ==================== MOSTRAR / OCULTAR CONTRASEÑA ====================
function activarVerPassword() {
    document.querySelectorAll('.ver-pass').forEach(btn => {
        btn.addEventListener('click', () => {
            const input = btn.parentElement.querySelector('input');
            const visible = input.type === 'text';
            input.type = visible ? 'password' : 'text';
            btn.querySelector('ion-icon').setAttribute('name', visible ? 'eye-outline' : 'eye-off-outline');
            btn.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
        });
    });
}

function activarCodigoAcceso() {
    const rol = document.getElementById('rol');
    const caja = document.getElementById('caja-codigo');
    const codigo = document.getElementById('reg-codigo');

    const actualizar = () => {
        const requiereCodigo = rol.value === 'profesor' || rol.value === 'admin';
        caja.style.display = requiereCodigo ? 'flex' : 'none';
        codigo.required = requiereCodigo;
        if (!requiereCodigo) codigo.value = '';
    };

    rol.addEventListener('change', actualizar);
    actualizar();
}

// ==================== GOOGLE (inicio de sesión y registro) ====================
let googleClientId = '';

const ICONO_GOOGLE = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3A12 12 0 1 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 1 0 44 24c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z"/><path fill="#4CAF50" d="M24 44a20 20 0 0 0 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>`;

async function manejarGoogle(respuestaGoogle) {
    try {
        const respuesta = await fetch(`${AUTH_API_BASE}/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential: respuestaGoogle.credential })
        });
        const resultado = await respuesta.json();
        if (!respuesta.ok) throw new Error(mensajeDeError(resultado.detail, 'No se pudo entrar con Google'));

        guardarSesion(resultado.token, resultado.usuario);
        if (resultado.nuevo) {
            await alertaExito('¡Cuenta creada!', `Bienvenido, ${resultado.usuario.nombre}. Te registramos con tu cuenta de Google.`);
        }
        redirigirSegunRol(resultado.usuario);
    } catch (error) {
        await alertaError('Error con Google', error.message);
    }
}

function botonGoogleDeRespaldo(slot, texto, mensaje) {
    slot.innerHTML = `<button type="button" class="btn-google-falso">${ICONO_GOOGLE}${texto}</button>`;
    slot.firstElementChild.addEventListener('click', () => alertaInfo('Google no disponible', mensaje));
}

async function iniciarGoogle() {
    const slots = [
        { el: document.getElementById('google-login'), texto: 'signin_with' , etiqueta: 'Continuar con Google' },
        { el: document.getElementById('google-registro'), texto: 'signup_with', etiqueta: 'Registrarme con Google' }
    ];

    try {
        const r = await fetch(`${AUTH_API_BASE}/auth/google-config`);
        googleClientId = (await r.json()).client_id || '';
    } catch (e) {
        googleClientId = '';
    }

    if (!googleClientId) {
        slots.forEach(s => botonGoogleDeRespaldo(
            s.el, s.etiqueta,
            'El administrador aún debe configurar GOOGLE_CLIENT_ID en el servidor para activar este acceso.'
        ));
        return;
    }

    // La librería de Google carga con async: esperamos a que esté lista
    let intentos = 0;
    while (!(window.google && google.accounts && google.accounts.id) && intentos++ < 50) {
        await new Promise(r => setTimeout(r, 100));
    }
    if (!(window.google && google.accounts && google.accounts.id)) {
        slots.forEach(s => botonGoogleDeRespaldo(s.el, s.etiqueta, 'No se pudo cargar Google. Revisa tu conexión e inténtalo de nuevo.'));
        return;
    }

    google.accounts.id.initialize({ client_id: googleClientId, callback: manejarGoogle });
    slots.forEach(s => google.accounts.id.renderButton(s.el, {
        type: 'standard', theme: 'filled_black', size: 'large',
        text: s.texto, shape: 'pill', width: 320, locale: 'es'
    }));
}

// ==================== RECUPERAR CONTRASEÑA ====================
function nivelFuerza(p) {
    let n = 0;
    if (p.length >= 6) n++;
    if (p.length >= 10) n++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++;
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) n++;
    return p ? Math.max(n, 1) : 0;
}

function iniciarRecuperacion() {
    const modal = document.getElementById('modal-recuperar');
    const f1 = document.getElementById('form-rec-1');
    const f2 = document.getElementById('form-rec-2');
    const correoInput = document.getElementById('rec-correo');
    let correoActual = '';

    const abrir = () => {
        f1.hidden = false; f2.hidden = true;
        f1.reset(); f2.reset();
        correoInput.value = document.getElementById('login-correo').value.trim();
        modal.classList.add('abierto');
        modal.setAttribute('aria-hidden', 'false');
        setTimeout(() => correoInput.focus(), 150);
    };
    const cerrar = () => {
        modal.classList.remove('abierto');
        modal.setAttribute('aria-hidden', 'true');
    };

    document.getElementById('link-olvido').addEventListener('click', e => { e.preventDefault(); abrir(); });
    document.getElementById('rec-cerrar').addEventListener('click', cerrar);
    modal.addEventListener('mousedown', e => { if (e.target === modal) cerrar(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('abierto')) cerrar(); });

    async function pedirCodigo(boton) {
        boton.disabled = true;
        try {
            const r = await fetch(`${AUTH_API_BASE}/recuperar/solicitar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ correo: correoActual })
            });
            const data = await r.json();
            if (!r.ok) throw new Error(mensajeDeError(data.detail, 'No se pudo enviar el código'));
            return true;
        } catch (error) {
            await alertaError('No se pudo enviar el código', error.message);
            return false;
        } finally {
            boton.disabled = false;
        }
    }

    f1.addEventListener('submit', async e => {
        e.preventDefault();
        correoActual = correoInput.value.trim();
        if (await pedirCodigo(document.getElementById('btn-rec-1'))) {
            document.getElementById('rec-info').textContent =
                `Si ${correoActual} está registrado, recibirás un código de 6 dígitos (vence en 15 min).`;
            f1.hidden = true; f2.hidden = false;
            document.getElementById('rec-codigo').focus();
        }
    });

    document.getElementById('rec-reenviar').addEventListener('click', async e => {
        e.preventDefault();
        if (await pedirCodigo(document.getElementById('btn-rec-2'))) {
            mostrarToast('success', 'Código reenviado (espera 1 minuto entre envíos)');
        }
    });

    document.getElementById('rec-codigo').addEventListener('input', e => {
        e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    });
    document.getElementById('rec-pass').addEventListener('input', e => {
        document.getElementById('rec-fuerza').dataset.nivel = nivelFuerza(e.target.value);
    });

    f2.addEventListener('submit', async e => {
        e.preventDefault();
        const nueva = document.getElementById('rec-pass').value;
        if (nueva !== document.getElementById('rec-pass2').value) {
            await alertaAdvertencia('Las contraseñas no coinciden', 'Escríbela igual en los dos campos.');
            return;
        }
        const btn = document.getElementById('btn-rec-2');
        btn.disabled = true;
        try {
            const r = await fetch(`${AUTH_API_BASE}/recuperar/restablecer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    correo: correoActual,
                    codigo: document.getElementById('rec-codigo').value,
                    nueva_contraseña: nueva
                })
            });
            const data = await r.json();
            if (!r.ok) throw new Error(mensajeDeError(data.detail, 'No se pudo cambiar la contraseña'));

            cerrar();
            document.getElementById('login-correo').value = correoActual;
            document.getElementById('login-password').value = '';
            await alertaExito('¡Contraseña actualizada!', 'Ya puedes iniciar sesión con tu nueva contraseña.');
            document.getElementById('login-password').focus();
        } catch (error) {
            await alertaError('No se pudo cambiar la contraseña', error.message);
        } finally {
            btn.disabled = false;
        }
    });
}

// ==================== INICIALIZACIÓN ====================
document.addEventListener('DOMContentLoaded', () => {
    // Toggle visual entre "iniciar sesión" y "registrarse"
    document.getElementById('bt-sing-in')?.addEventListener('click', () => mostrarPanel('login'));
    document.getElementById('btn-sing-up')?.addEventListener('click', () => mostrarPanel('registro'));
    document.querySelectorAll('[data-ir]').forEach(a => a.addEventListener('click', e => {
        e.preventDefault();
        mostrarPanel(a.dataset.ir);
    }));

    document.getElementById('form-registro').addEventListener('submit', manejarRegistro);
    document.getElementById('form-login').addEventListener('submit', manejarLogin);

    activarVerPassword();
    activarCodigoAcceso();
    iniciarRecuperacion();
    iniciarGoogle();
});