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

    setTexto('user-nombre', obtenerNombre(usuario, 'N/A'));
    setTexto('user-correo', obtenerCorreo(usuario));
    setTexto('user-rol', rolEtiqueta);

    cargarEstadoSuscripcion(usuario.id);
    cargarMiGrupo(usuario.id);
});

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
                    ${g.foto_url ? `<img src="${escaparHtml(g.foto_url)}" alt="${escaparHtml(g.nombre)}" style="width:100%; max-height:220px; object-fit:cover; border-radius:6px; margin-bottom:10px;">` : ''}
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
