/**
 * perfil_estudiante.js — perfil de estudiante (iniciación, int/avanzado y kids).
 * Requiere: auth.js (antes de este script).
 *
 * Opciones por página (atributos en <body>):
 *   data-clases-url   → página con las clases del plan (para "Ver clases disponibles")
 *   data-rol-etiqueta → texto del rol a mostrar (por defecto, el rol del usuario)
 */

document.addEventListener('DOMContentLoaded', () => {
    // Solo estudiantes pueden ver este perfil.
    const usuario = protegerPagina(['estudiante']);
    if (!usuario) return;

    const rolEtiqueta = document.body.dataset.rolEtiqueta || (usuario.rol || 'estudiante').toUpperCase();
    setTexto('user-rol', rolEtiqueta);

    document.getElementById('btn-editar-perfil')?.addEventListener('click', abrirFormularioPerfil);
    document.getElementById('btn-cancelar-edicion')?.addEventListener('click', cerrarFormularioPerfil);
    document.getElementById('form-editar-perfil')?.addEventListener('submit', guardarCambiosPerfil);

    cargarPerfil();
    cargarEstadoSuscripcion(usuario.id);
    cargarMiGrupo(usuario.id);
});

async function cargarPerfil() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/perfil`);
        const data = await respuesta.json();
        actualizarDatosPerfil(data);
    } catch (error) {
        console.error('Error al obtener el perfil:', error);
        const usuario = obtenerUsuario();
        setTexto('user-nombre', obtenerNombre(usuario, 'N/A'));
        setTexto('user-correo', obtenerCorreo(usuario));
        setTexto('user-telefono', usuario?.telefono || 'No registrado');
        setTexto('user-rol', usuario?.rol?.toUpperCase() || 'ESTUDIANTE');
        setTexto('user-estado', 'Cumpliendo', 'No Cumple');
    }
}

function actualizarDatosPerfil(usuario) {
    setTexto('user-nombre', usuario.nombre);
    setTexto('user-correo', usuario.email || usuario.correo);
    setTexto('user-telefono', usuario.telefono || 'No registrado');
    setTexto('user-estado', usuario.estado_mensualidad || 'No disponible');

    const telefonoInput = document.getElementById('perfil-telefono');
    if (nombreInput) nombreInput.value = usuario.nombre || '';
    if (correoInput) correoInput.value = usuario.email || usuario.correo || '';
    if (telefonoInput) telefonoInput.value = usuario.telefono || '';
}

function abrirFormularioPerfil() {
    document.getElementById('form-editar-perfil').hidden = false;
    document.getElementById('btn-editar-perfil').hidden = true;
    document.getElementById('perfil-nombre').focus();
}

function cerrarFormularioPerfil() {
    document.getElementById('form-editar-perfil').hidden = true;
    document.getElementById('btn-editar-perfil').hidden = false;
}

async function guardarCambiosPerfil(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const botonGuardar = formulario.querySelector('[type="submit"]');
    botonGuardar.disabled = true;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/perfil`, {
            method: 'PUT',
            body: JSON.stringify({
                nombre: document.getElementById('perfil-nombre').value.trim(),
                correo: document.getElementById('perfil-correo').value.trim(),
                telefono: document.getElementById('perfil-telefono').value.trim() || null
            })
        });
        const data = await respuesta.json();

        guardarSesion(data.token, data.usuario);
        actualizarDatosPerfil(data.usuario);
        cerrarFormularioPerfil();
        await alertaExito('Perfil actualizado', 'Tus datos se guardaron correctamente.');
    } catch (error) {
        console.error('Error al actualizar el perfil:', error);
        await alertaError('No se pudo actualizar', error.message || 'Intenta nuevamente.');
    } finally {
        botonGuardar.disabled = false;
    }
}

async function cargarEstadoSuscripcion(usuarioId) {
    const divSuscripcion = document.getElementById('suscripcion-info');
    const urlClases = document.body.dataset.clasesUrl || 'pagos_inscripcion.html';

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/suscripcion-activa/${usuarioId}`);
        const data = await respuesta.json();

        if (data.tiene_suscripcion) {
            divSuscripcion.innerHTML = `
                <div style="background-color: #1b4332; padding: 15px; border-radius: 6px; color: #d8f3dc;">
                    <p><strong>Plan Activo:</strong> ${escaparHtml(data.plan_nombre)}</p>
                    <p><strong>Factura:</strong> ${escaparHtml(data.num_factura)}</p>
                    <p><strong>Fecha de Pago:</strong> ${escaparHtml(data.fecha_pago)}</p>
                    <button onclick="cancelarInscripcion(${Number(usuarioId)})" style="margin-top: 10px; background: #d90429; color: white; border: none; padding: 8px 15px; border-radius: 4px; cursor: pointer;">
                        Cancelar Suscripción
                    </button>
                </div>`;
        } else {
            divSuscripcion.innerHTML = `
                <p style="color: #bbb;">No tienes ninguna clase o plan activo actualmente.</p>
                <a href="${urlClases}" style="color: #e50914; text-decoration: underline;">Ver clases disponibles</a>`;
        }
    } catch (error) {
        console.error('Error al obtener suscripción:', error);
        divSuscripcion.innerHTML = `<p style="color: #ff4d4d;">Error al conectar con el servidor.</p>`;
    }
}

async function cargarMiGrupo(usuarioId) {
    const divGrupo = document.getElementById('grupo-info');

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/mi-grupo/${usuarioId}`);
        const data = await respuesta.json();

        if (data.tiene_grupo) {
            const g = data.grupo;
            divGrupo.innerHTML = `
                <div style="background-color:#1d3557; padding:15px; border-radius:6px; color:#f1faee;">
                    ${g.foto_archivo ? `<img src="${escaparHtml(resolverUrlRecurso(g.foto_archivo))}" alt="Foto del grupo ${escaparHtml(g.nombre)}" loading="lazy" decoding="async" style="display:block; width:100%; height:auto; max-height:360px; object-fit:contain; object-position:center; background:#0d0f12; border-radius:6px; margin:0 auto 10px;">` : ''}
                    <p><strong>Grupo:</strong> ${escaparHtml(g.nombre)}</p>
                    ${g.descripcion ? `<p style="margin-top:6px;">${escaparHtml(g.descripcion)}</p>` : ''}
                </div>`;
        } else {
            divGrupo.innerHTML = `<p style="color:#bbb;">Aún no has sido asignado a ningún grupo.</p>`;
        }
    } catch (error) {
        console.error('Error al obtener grupo:', error);
        divGrupo.innerHTML = `<p style="color:#ff4d4d;">Error al conectar con el servidor.</p>`;
    }
}

async function cancelarInscripcion(usuarioId) {
    const confirmado = await confirmarAccion(
        '¿Cancelar inscripción?',
        '¿Está seguro de que desea cancelar su inscripción activa?',
        'Sí, cancelar'
    );
    if (!confirmado) return;

    try {
        await fetchConAuth(`${AUTH_API_BASE}/cancelar-inscripcion/${usuarioId}`, { method: 'DELETE' });
        await alertaExito('Inscripción cancelada', 'Inscripción cancelada con éxito.');
        cargarEstadoSuscripcion(usuarioId);
    } catch (error) {
        console.error('Error al cancelar inscripción:', error);
        await alertaError('Error al cancelar', error.message || 'No se pudo cancelar.');
    }
}
