/**
 * perfil_admin.js — panel de gestión administrativa.
 * Requiere: auth.js (antes de este script).
 */

let usuariosCache = [];
let gruposCache = [];
let contenidoCache = [];
const seleccionados = new Set();

const $ = (id) => document.getElementById(id);
const COLOR_ERROR = '#ff4d4d';

document.addEventListener('DOMContentLoaded', () => {
    // Solo el rol "admin" puede entrar a esta página.
    if (!protegerPagina(['admin'])) return;

    cargarUsuarios();
    cargarGrupos();
    cargarContenido();
});

/** Lee el cuerpo JSON y lanza error con el detalle si la respuesta no fue OK. */
async function leerJson(respuesta, mensajeError) {
    const data = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(data.detail || mensajeError);
    return data;
}

function limpiarCampos(...ids) {
    ids.forEach(id => { if ($(id)) $(id).value = ''; });
}

// ==================== USUARIOS ====================
async function cargarUsuarios() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/usuarios`);
        usuariosCache = await leerJson(respuesta, 'No se pudo cargar la lista de usuarios');
        renderUsuarios();
    } catch (error) {
        $('tabla-usuarios').innerHTML =
            `<tr><td colspan="5" style="color:${COLOR_ERROR};">Error al cargar usuarios: ${escaparHtml(error.message)}</td></tr>`;
    }
}

function renderUsuarios() {
    $('tabla-usuarios').innerHTML = usuariosCache.map(u => `
        <tr>
            <td><input type="checkbox" data-id="${Number(u.id)}" onchange="toggleSeleccion(${Number(u.id)}, this.checked)"></td>
            <td><strong>${escaparHtml(u.nombre)}</strong></td>
            <td>${escaparHtml(u.email)}</td>
            <td><span class="badge-rol badge-${escaparHtml(u.rol)}">${escaparHtml(u.rol)}</span></td>
            <td>${escaparHtml(u.telefono || '-')}</td>
        </tr>
    `).join('');

    // Profesores = subconjunto de usuarios con rol profesor
    const profesores = usuariosCache.filter(u => u.rol === 'profesor');

    $('tabla-profesores').innerHTML = profesores.length
        ? profesores.map(p => `
            <tr>
                <td><strong>${escaparHtml(p.nombre)}</strong></td>
                <td>${escaparHtml(p.email)}</td>
                <td>${escaparHtml(p.telefono || '-')}</td>
            </tr>`).join('')
        : '<tr><td colspan="3">No hay profesores registrados.</td></tr>';

    $('select-profesor').innerHTML = profesores
        .map(p => `<option value="${escaparHtml(p.nombre)}">${escaparHtml(p.nombre)}</option>`)
        .join('');
}

function toggleSeleccion(id, marcado) {
    if (marcado) seleccionados.add(id);
    else seleccionados.delete(id);
}

// ==================== GRUPOS ====================
async function cargarGrupos() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/grupos`);
        gruposCache = await leerJson(respuesta, 'No se pudo cargar la lista de grupos');
        renderGrupos();
        actualizarSelectsGrupo();
    } catch (error) {
        $('contenedor-grupos').innerHTML =
            `<p style="color:${COLOR_ERROR};">Error al cargar grupos: ${escaparHtml(error.message)}</p>`;
    }
}

async function crearGrupo() {
    // El formulario no trae el campo #usuario-Registrado: se usa el admin en sesión
    const id_usuario = $('usuario-Registrado')?.value.trim() || obtenerUsuario()?.id;
    const nombre = $('nuevo-nombre-grupo').value.trim();
    const descripcion = $('nueva-desc-grupo').value.trim();
    const foto_url = $('nueva-foto-grupo').value.trim();

    if (!nombre) return alertaAdvertencia('Nombre requerido', 'Ingresa un nombre de grupo válido.');

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/grupos`, {
            method: 'POST',
            body: JSON.stringify({ id_usuario, nombre, descripcion: descripcion || null, foto_url: foto_url || null })
        });
        await leerJson(respuesta, 'Error al crear el grupo');

        limpiarCampos('usuario-Registrado', 'nuevo-nombre-grupo', 'nueva-desc-grupo', 'nueva-foto-grupo');
        await cargarGrupos();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function agregarSeleccionadosAGrupo() {
    const grupoId = $('select-grupo-destino').value;
    if (!grupoId) return alertaAdvertencia('Grupo requerido', 'Selecciona un grupo destino.');
    if (seleccionados.size === 0) return alertaAdvertencia('Sin usuarios', 'Selecciona al menos un usuario en la tabla de arriba.');

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/grupos/${grupoId}/miembros`, {
            method: 'POST',
            body: JSON.stringify({ usuario_ids: Array.from(seleccionados) })
        });
        await leerJson(respuesta, 'Error al asignar miembros');

        seleccionados.clear();
        document.querySelectorAll('#tabla-usuarios input[type="checkbox"]').forEach(c => { c.checked = false; });
        await cargarGrupos();
        await alertaExito('Listo', 'Usuarios agregados al grupo correctamente.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function quitarMiembro(grupoId, usuarioId) {
    if (!(await confirmarAccion('¿Quitar usuario?', '¿Quitar a este usuario del grupo?', 'Sí, quitar'))) return;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/grupos/${grupoId}/miembros/${usuarioId}`, {
            method: 'DELETE'
        });
        await leerJson(respuesta, 'Error al quitar miembro');
        await cargarGrupos();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

function renderGrupos() {
    $('contenedor-grupos').innerHTML = gruposCache.map(g => `
        <div class="group-card">
            ${g.foto_url ? `<img src="${escaparHtml(g.foto_url)}" alt="${escaparHtml(g.nombre)}">` : ''}
            <h4>${escaparHtml(g.nombre)}</h4>
            ${g.descripcion ? `<p class="descripcion">${escaparHtml(g.descripcion)}</p>` : ''}
            <strong style="font-size:0.8rem;color:#8d99ae;">Miembros (${g.miembros.length}):</strong>
            <ul class="lista-miembros">
                ${g.miembros.length === 0
                    ? '<li style="color:#6c757d;">Sin miembros aún.</li>'
                    : g.miembros.map(m => `
                        <li>
                            ${escaparHtml(m.nombre)} <span class="badge-rol badge-${escaparHtml(m.rol)}" style="font-size:0.65rem;">${escaparHtml(m.rol)}</span>
                            <button class="btn-delete" onclick="quitarMiembro(${Number(g.id)}, ${Number(m.id)})">Quitar</button>
                        </li>`).join('')}
            </ul>
        </div>
    `).join('') || '<p style="color:#6c757d;">Aún no has creado ningún grupo.</p>';
}

function actualizarSelectsGrupo() {
    const opciones = gruposCache
        .map(g => `<option value="${Number(g.id)}">${escaparHtml(g.nombre)}</option>`)
        .join('');

    $('select-grupo-destino').innerHTML = `<option value="">-- Selecciona un grupo --</option>${opciones}`;
    $('select-grupo-notificar').innerHTML = opciones;
}

// ==================== CONTENIDO DE LA ACADEMIA ====================
async function cargarContenido() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/contenido`);
        contenidoCache = await leerJson(respuesta, 'No se pudo cargar el contenido');
        renderContenido();
    } catch (error) {
        $('contenedor-contenido').innerHTML =
            `<p style="color:${COLOR_ERROR};">Error al cargar el contenido: ${escaparHtml(error.message)}</p>`;
    }
}

async function publicarContenido() {
    const tipo_contenido = $('nuevo-contenido-tipo').value;
    const titulo = $('nuevo-contenido-titulo').value.trim();
    const url_recurso = $('nuevo-contenido-url').value.trim();
    const descripcion = $('nuevo-contenido-desc').value.trim();

    if (!url_recurso) return alertaAdvertencia('URL requerida', 'Ingresa la URL del recurso (foto o video).');

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/contenido`, {
            method: 'POST',
            body: JSON.stringify({
                tipo_contenido,
                url_recurso,
                titulo: titulo || null,
                descripcion: descripcion || null
            })
        });
        await leerJson(respuesta, 'Error al publicar el contenido');

        limpiarCampos('nuevo-contenido-titulo', 'nuevo-contenido-url', 'nuevo-contenido-desc');
        await cargarContenido();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function eliminarContenido(id) {
    if (!(await confirmarAccion('¿Eliminar contenido?', '¿Eliminar este contenido de la academia?', 'Sí, eliminar'))) return;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/contenido/${id}`, { method: 'DELETE' });
        await leerJson(respuesta, 'Error al eliminar el contenido');
        await cargarContenido();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

function renderContenido() {
    $('contenedor-contenido').innerHTML = contenidoCache.map(c => {
        const esVideo = c.tipo_contenido === 'video';
        const url = escaparHtml(c.url_recurso);
        return `
        <div class="content-card">
            <div class="media-wrap">
                ${esVideo
                    ? `<video src="${url}" controls></video>`
                    : `<img src="${url}" alt="${escaparHtml(c.titulo || 'Contenido de la academia')}">`}
            </div>
            <div class="content-body">
                <h4>${escaparHtml(c.titulo || (esVideo ? 'Video sin título' : 'Foto sin título'))}</h4>
                ${c.descripcion ? `<p class="descripcion">${escaparHtml(c.descripcion)}</p>` : ''}
                <div class="content-footer">
                    <span class="fecha">${new Date(c.fecha_publicacion).toLocaleDateString('es-CO')}</span>
                    <button class="btn-delete" onclick="eliminarContenido(${Number(c.id)})">Eliminar</button>
                </div>
            </div>
        </div>`;
    }).join('') || '<p style="color:#6c757d;">Aún no has publicado fotos ni videos.</p>';
}

// ==================== AGENDAMIENTO (demo local) ====================
function agendarYNotificar() {
    const prof = $('select-profesor').value;
    const grupoSelect = $('select-grupo-notificar');
    const grupo = grupoSelect.options[grupoSelect.selectedIndex]?.text || '';
    const fecha = $('fecha-clase').value;
    const hora = $('hora-clase').value;

    if (!fecha || !hora) return alertaAdvertencia('Datos incompletos', 'Por favor selecciona el día y la hora de la clase.');
    if (!prof || !grupo) return alertaAdvertencia('Datos incompletos', 'Selecciona un profesor y un grupo.');

    const mensajeProf = `Notificación enviada a ${escaparHtml(prof)}: Tienes una clase agendada para el grupo "${escaparHtml(grupo)}" el día ${escaparHtml(fecha)} a las ${escaparHtml(hora)}.`;
    const mensajeAlumnos = `Notificación enviada a los alumnos del grupo "${escaparHtml(grupo)}": Clase confirmada con ${escaparHtml(prof)} el ${escaparHtml(fecha)} a las ${escaparHtml(hora)}.`;

    const log = $('mensajes-log');
    log.innerHTML = `<p style="margin-bottom:6px;">🔔 <strong>${new Date().toLocaleTimeString()}:</strong><br>${mensajeProf}<br>${mensajeAlumnos}</p>` + log.innerHTML;

    alertaExito('Clase agendada', 'Clase agendada exitosamente. Se han enviado los avisos a los instructores y alumnos.');
}
