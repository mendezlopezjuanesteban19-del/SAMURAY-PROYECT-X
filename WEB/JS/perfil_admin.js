/**
 * perfil_admin.js — panel de gestión administrativa.
 * Requiere: auth.js (antes de este script).
 */

let usuariosCache = [];
let gruposCache = [];
let contenidoCache = [];
let productosCache = [];
let clasesAgendadasCache = [];
const seleccionados = new Set();
let fotoGrupoPreviewUrl = null;

const $ = (id) => document.getElementById(id);
const COLOR_ERROR = '#ff4d4d';

document.addEventListener('DOMContentLoaded', () => {
    // Solo el rol "admin" puede entrar a esta página.
    if (!protegerPagina(['admin'])) return;

    cargarUsuarios();
    cargarGrupos();
    cargarContenido();
    cargarProductosAdmin();
    cargarCuentasPagoAdmin();
    cargarSolicitudesPago();
    cargarClasesAgendadas();
    $('fecha-clase').min = fechaActualColombia();
    $('nueva-foto-grupo')?.addEventListener('change', mostrarVistaPreviaFotoGrupo);
    $('form-agendar-clase')?.addEventListener('submit', guardarClaseAgendada);
    $('clases-agendadas')?.addEventListener('click', manejarAccionesClasesAgendadas);
    $('cancelar-edicion-clase')?.addEventListener('click', limpiarFormularioClase);
    $('form-cuenta-pago').addEventListener('submit', guardarCuentaPago);
    $('cuenta-pago-cancelar').addEventListener('click', limpiarFormularioCuentaPago);
    $('tabla-cuentas-pago').addEventListener('click', manejarAccionesCuentaPago);
    $('tabla-pagos-pendientes').addEventListener('click', manejarAccionesSolicitudPago);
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
            <td>${escaparHtml(u.estado_mensualidad || 'Cumpliendo' || 'No Cumple')}</td>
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
                <td>${escaparHtml(p.estado_mensualidad || 'No Aplica')}</td>
            </tr>`).join('')
        : '<tr><td colspan="3">No hay profesores registrados.</td></tr>';

    $('select-profesor').innerHTML = `<option value="">-- Selecciona un instructor --</option>` +
        profesores
            .map(p => `<option value="${Number(p.id)}">${escaparHtml(p.nombre)}</option>`)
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
    const nombre = $('nuevo-nombre-grupo').value.trim();
    const descripcion = $('nueva-desc-grupo').value.trim();
    const archivo = $('nueva-foto-grupo')?.files?.[0];

    if (!nombre) return alertaAdvertencia('Nombre requerido', 'Ingresa un nombre de grupo válido.');
    if (archivo && archivo.size > 10 * 1024 * 1024) {
        return alertaAdvertencia('Foto demasiado grande', 'La foto del grupo no debe superar 10 MB.');
    }

    try {
        const formData = new FormData();
        formData.append('nombre', nombre);
        formData.append('descripcion', descripcion);
        if (archivo) formData.append('archivo', archivo);

        const respuesta = await fetch(`${AUTH_API_BASE}/grupos`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'Error al crear el grupo');

        limpiarCampos('nuevo-nombre-grupo', 'nueva-desc-grupo');
        $('nueva-foto-grupo').value = '';
        limpiarVistaPreviaFotoGrupo();
        await cargarGrupos();
        await alertaExito(
            'Grupo creado',
            archivo ? 'El grupo y su foto se guardaron correctamente.' : 'El grupo se creó sin foto.'
        );
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

function mostrarVistaPreviaFotoGrupo() {
    const archivo = $('nueva-foto-grupo')?.files?.[0];
    const contenedor = $('vista-previa-foto-grupo');
    const imagen = $('imagen-previa-foto-grupo');
    const estado = $('estado-previa-foto-grupo');
    limpiarVistaPreviaFotoGrupo();
    if (!archivo || !contenedor || !imagen || !estado) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
        contenedor.hidden = false;
        estado.textContent = 'Selecciona una imagen JPG, PNG o WEBP.';
        return;
    }
    if (archivo.size > 10 * 1024 * 1024) {
        contenedor.hidden = false;
        estado.textContent = 'La foto supera el límite de 10 MB.';
        return;
    }

    fotoGrupoPreviewUrl = URL.createObjectURL(archivo);
    imagen.src = fotoGrupoPreviewUrl;
    contenedor.hidden = false;
    imagen.onload = () => {
        const ancho = imagen.naturalWidth;
        const alto = imagen.naturalHeight;
        estado.textContent = `${ancho} × ${alto} píxeles · se conservará el archivo original.`;
        if (Math.min(ancho, alto) < 500) {
            estado.textContent += ' La imagen puede verse poco nítida en pantallas grandes.';
        }
    };
    imagen.onerror = () => {
        estado.textContent = 'No se pudo mostrar la vista previa de esta imagen.';
    };
}

function limpiarVistaPreviaFotoGrupo() {
    const contenedor = $('vista-previa-foto-grupo');
    const imagen = $('imagen-previa-foto-grupo');
    const estado = $('estado-previa-foto-grupo');
    if (fotoGrupoPreviewUrl) URL.revokeObjectURL(fotoGrupoPreviewUrl);
    fotoGrupoPreviewUrl = null;
    if (imagen) {
        imagen.onload = null;
        imagen.onerror = null;
        imagen.removeAttribute('src');
    }
    if (estado) estado.textContent = '';
    if (contenedor) contenedor.hidden = true;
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
            ${g.foto_archivo ? `<img src="${escaparHtml(resolverUrlRecurso(g.foto_archivo))}" alt="Foto del grupo ${escaparHtml(g.nombre)}" loading="lazy" decoding="async">` : ''}
            <h4>${escaparHtml(g.nombre)}</h4>
            ${g.descripcion ? `<p class="descripcion">${escaparHtml(g.descripcion)}</p>` : ''}
            <label class="btn-action" for="reemplazar-foto-grupo-${Number(g.id)}">Cambiar foto</label>
            <input id="reemplazar-foto-grupo-${Number(g.id)}" type="file" accept="image/jpeg,image/png,image/webp"
                   onchange="reemplazarFotoGrupo(${Number(g.id)}, this)" hidden>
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

async function reemplazarFotoGrupo(grupoId, input) {
    const archivo = input.files?.[0];
    if (!archivo) return;

    try {
        const formData = new FormData();
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/grupos/${Number(grupoId)}/foto`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'No se pudo actualizar la foto del grupo');
        await cargarGrupos();
        await alertaExito('Foto actualizada', 'La nueva foto del grupo ya está guardada.');
    } catch (error) {
        await alertaError('Error', error.message);
    } finally {
        input.value = '';
    }
}

function actualizarSelectsGrupo() {
    const opciones = gruposCache
        .map(g => `<option value="${Number(g.id)}">${escaparHtml(g.nombre)}</option>`)
        .join('');

    $('select-grupo-destino').innerHTML = `<option value="">-- Selecciona un grupo --</option>${opciones}`;
    $('select-grupo-notificar').innerHTML = `<option value="">-- Selecciona un grupo --</option>${opciones}`;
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
    const tipoInput = $('nuevo-contenido-tipo');
    const tituloInput = $('nuevo-contenido-titulo');
    const descripcionInput = $('nuevo-contenido-desc');
    const destinoInput = $('select-clase-destino');
    const archivoInput = $('archivo_contenido');

    if (!tipoInput || !tituloInput || !descripcionInput || !destinoInput || !archivoInput) {
        await alertaError('Formulario incompleto', 'Recarga el panel de administración e inténtalo de nuevo.');
        return;
    }

    const tipo_contenido = tipoInput.value;
    const titulo = tituloInput.value.trim();
    const descripcion = descripcionInput.value.trim();
    const clase_destino = destinoInput.value;
    const archivo = archivoInput.files[0];

    if (!archivo) {
        return alertaAdvertencia('Archivo requerido', 'Selecciona una foto o video.');
    }
    if (titulo.length > 150) {
        return alertaAdvertencia('Título demasiado largo', 'El título no debe superar 150 caracteres.');
    }

    try {
        const formData = new FormData();
        formData.append('tipo_contenido', tipo_contenido);
        formData.append('clase_destino', clase_destino);
        formData.append('titulo', titulo);
        formData.append('descripcion', descripcion);
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/contenido/subir`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'Error al publicar el contenido');

        limpiarCampos('nuevo-contenido-titulo', 'nuevo-contenido-desc');
        archivoInput.value = '';
        await cargarContenido();
        await alertaExito('Contenido publicado', 'El material ya aparece en la librería de la clase seleccionada.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function guardarMetadatosContenido(id) {
    const titulo = $(`contenido-titulo-${Number(id)}`).value.trim();
    const descripcion = $(`contenido-descripcion-${Number(id)}`).value.trim();
    const claseDestino = $(`contenido-destino-${Number(id)}`).value;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/contenido/${Number(id)}`, {
            method: 'PUT',
            body: JSON.stringify({
                titulo: titulo || null,
                descripcion: descripcion || null,
                clase_destino: claseDestino || null
            })
        });
        await leerJson(respuesta, 'No se pudieron guardar los cambios del contenido');
        await cargarContenido();
        await alertaExito('Contenido actualizado', 'Los cambios ya aparecen en la librería correspondiente.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function reemplazarContenido(id, input) {
    const archivo = input.files?.[0];
    const contenido = contenidoCache.find(item => Number(item.id) === Number(id));
    if (!archivo || !contenido) return;

    if (!(await confirmarAccion('¿Reemplazar archivo?', 'El archivo actual de este contenido será sustituido.', 'Sí, reemplazar'))) {
        input.value = '';
        return;
    }

    try {
        const formData = new FormData();
        formData.append('tipo_contenido', contenido.tipo_contenido);
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/contenido/${Number(id)}/reemplazar`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'Error al reemplazar el archivo');
        await cargarContenido();
        await alertaExito('Archivo reemplazado', 'La librería ya muestra el nuevo archivo.');
    } catch (error) {
        await alertaError('Error', error.message);
    } finally {
        input.value = '';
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
        const url = escaparHtml(resolverUrlRecurso(c.url_recurso));
        const clase = {
            'clasesiniciacion.html': 'Iniciación',
            'clasesint_avanzado.html': 'INT/Avanzado',
            'clasesprogramadas.html': 'Programadas'
        }[c.clase_destino] || 'Sin asignar';
        const destinos = [
            ['clasesiniciacion.html', 'Iniciación'],
            ['clasesint_avanzado.html', 'INT/Avanzado'],
            ['clasesprogramadas.html', 'Programadas']
        ];
        return `
        <div class="content-card">
            <div class="media-wrap">
                ${esVideo
                    ? `<video src="${url}" controls></video>`
                    : `<img src="${url}" alt="${escaparHtml(c.titulo || 'Contenido de la academia')}" loading="lazy" decoding="async">`}
            </div>
            <div class="content-body">
                <h4>${escaparHtml(c.titulo || (esVideo ? 'Video sin título' : 'Foto sin título'))}</h4>
                ${c.descripcion ? `<p class="descripcion">${escaparHtml(c.descripcion)}</p>` : ''}
                <p class="descripcion">Librería: ${clase}</p>
                <div class="content-editor">
                    <label for="contenido-titulo-${Number(c.id)}">Título</label>
                    <input id="contenido-titulo-${Number(c.id)}" type="text" maxlength="150" value="${escaparHtml(c.titulo || '')}">
                    <label for="contenido-descripcion-${Number(c.id)}">Descripción</label>
                    <textarea id="contenido-descripcion-${Number(c.id)}" maxlength="2000">${escaparHtml(c.descripcion || '')}</textarea>
                    <label for="contenido-destino-${Number(c.id)}">Sección de la librería</label>
                    <select id="contenido-destino-${Number(c.id)}">
                        <option value="" ${c.clase_destino ? '' : 'selected'}>Sin asignar</option>
                        ${destinos.map(([valor, etiqueta]) =>
                            `<option value="${valor}" ${c.clase_destino === valor ? 'selected' : ''}>${etiqueta}</option>`
                        ).join('')}
                    </select>
                    <button type="button" class="btn-action" onclick="guardarMetadatosContenido(${Number(c.id)})">Guardar cambios</button>
                </div>
                <div class="content-footer">
                    <span class="fecha">${new Date(c.fecha_publicacion).toLocaleDateString('es-CO')}</span>
                    <label class="btn-action" for="reemplazar-archivo-${Number(c.id)}">Sustituir archivo</label>
                    <input
                        id="reemplazar-archivo-${Number(c.id)}"
                        type="file"
                        accept="${esVideo ? 'video/mp4' : 'image/jpeg,image/png,image/webp,image/gif'}"
                        onchange="reemplazarContenido(${Number(c.id)}, this)"
                        hidden>
                    <button class="btn-delete" onclick="eliminarContenido(${Number(c.id)})">Eliminar</button>
                </div>
            </div>
        </div>`;
    }).join('') || '<p style="color:#6c757d;">Aún no has publicado fotos ni videos.</p>';
}

// ==================== PRODUCTOS ====================
async function cargarProductosAdmin() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/productos`);
        productosCache = await leerJson(respuesta, 'No se pudieron cargar los productos');
        renderProductosAdmin();
    } catch (error) {
        $('contenedor-productos').innerHTML =
            `<p style="color:${COLOR_ERROR};">Error: ${escaparHtml(error.message)}</p>`;
    }
}

async function crearProducto() {
    const nombre = $('nuevo-nombre-producto').value.trim();
    const descripcion = $('nueva-desc-producto').value.trim();
    const precio = Number($('nuevo-precio-producto').value);
    const stock = Number($('nuevo-stock-producto').value);
    const categoria = $('nueva-categoria-producto').value.trim();
    const archivo = $('archivo-foto-producto')?.files?.[0];

    if (!nombre || !Number.isFinite(precio) || precio < 0 ||
        !Number.isSafeInteger(stock) || stock < 0 || !archivo) {
        await alertaAdvertencia('Datos incompletos', 'Ingresa nombre, un precio válido, stock entero y selecciona una foto.');
        return;
    }

    try {
        const formData = new FormData();
        formData.append('nombre', nombre);
        formData.append('descripcion', descripcion);
        formData.append('precio', String(precio));
        formData.append('stock', String(stock));
        formData.append('categoria', categoria);
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/admin/productos`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'No se pudo crear el producto');
        limpiarCampos('nuevo-nombre-producto', 'nueva-desc-producto', 'nuevo-precio-producto', 'nuevo-stock-producto');
        $('nuevo-stock-producto').value = '0';
        $('archivo-foto-producto').value = '';
        await cargarProductosAdmin();
        await alertaExito('Producto agregado', 'El producto y su foto ya están disponibles en la tienda.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function guardarCambiosProducto(productoId) {
    const id = Number(productoId);
    const nombre = $(`producto-nombre-${id}`).value.trim();
    const descripcion = $(`producto-descripcion-${id}`).value.trim();
    const precio = Number($(`producto-precio-${id}`).value);
    const stock = Number($(`producto-stock-${id}`).value);
    const categoria = $(`producto-categoria-${id}`).value.trim();

    if (!nombre || !Number.isFinite(precio) || precio < 0 ||
        !Number.isSafeInteger(stock) || stock < 0 || categoria.length > 50) {
        await alertaAdvertencia('Datos no válidos', 'Revisa nombre, precio, stock entero y categoría (máximo 50 caracteres).');
        return;
    }

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/productos/${id}`, {
            method: 'PUT',
            body: JSON.stringify({
                nombre,
                descripcion: descripcion || null,
                precio,
                stock,
                categoria: categoria || null
            })
        });
        await leerJson(respuesta, 'No se pudieron guardar los cambios del producto');
        await cargarProductosAdmin();
        await alertaExito('Producto actualizado', 'La información y el stock de la tienda se actualizaron.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function reemplazarFotoProducto(productoId, input) {
    const archivo = input.files?.[0];
    if (!archivo) return;

    try {
        const formData = new FormData();
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/admin/productos/${Number(productoId)}/foto`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'No se pudo actualizar la foto del producto');
        await cargarProductosAdmin();
        await alertaExito('Foto actualizada', 'La nueva foto del producto ya está guardada.');
    } catch (error) {
        await alertaError('Error', error.message);
    } finally {
        input.value = '';
    }
}

async function eliminarProducto(productoId) {
    if (!(await confirmarAccion(
        '¿Eliminar producto?',
        'Si tiene pagos o ventas asociados, se desactivará para conservar el historial.',
        'Sí, continuar'
    ))) return;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/productos/${productoId}`, {
            method: 'DELETE'
        });
        const resultado = await leerJson(respuesta, 'No se pudo eliminar el producto');
        await cargarProductosAdmin();
        await alertaExito('Gestión de producto', resultado.mensaje);
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function cambiarEstadoProducto(productoId, activo) {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/productos/${productoId}`, {
            method: 'PUT',
            body: JSON.stringify({ activo })
        });
        await leerJson(respuesta, 'No se pudo actualizar el producto');
        await cargarProductosAdmin();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

function renderProductosAdmin() {
    $('contenedor-productos').innerHTML = productosCache.map(producto => `
        <div class="content-card">
            ${producto.foto_archivo
                ? `<div class="media-wrap"><img src="${escaparHtml(resolverUrlRecurso(producto.foto_archivo))}" alt="${escaparHtml(producto.nombre)}" loading="lazy" decoding="async"></div>`
                : ''}
            <div class="content-body">
                <h4>${escaparHtml(producto.nombre)}</h4>
                ${producto.descripcion ? `<p>${escaparHtml(producto.descripcion)}</p>` : ''}
                <p><strong>${formatearCOP(Number(producto.precio))}</strong> · Stock disponible: ${Number(producto.stock)}</p>
                <p class="descripcion">Categoría: ${escaparHtml(producto.categoria || 'Sin categoría')} · ${producto.activo ? 'Activo' : 'Inactivo'}</p>
                <div class="content-editor">
                    <label for="producto-nombre-${Number(producto.id)}">Nombre</label>
                    <input id="producto-nombre-${Number(producto.id)}" type="text" maxlength="150" value="${escaparHtml(producto.nombre)}">
                    <label for="producto-descripcion-${Number(producto.id)}">Descripción</label>
                    <textarea id="producto-descripcion-${Number(producto.id)}">${escaparHtml(producto.descripcion || '')}</textarea>
                    <label for="producto-precio-${Number(producto.id)}">Precio (COP)</label>
                    <input id="producto-precio-${Number(producto.id)}" type="number" min="0" step="0.01" value="${Number(producto.precio)}">
                    <label for="producto-stock-${Number(producto.id)}">Stock disponible</label>
                    <input id="producto-stock-${Number(producto.id)}" type="number" min="0" step="1" value="${Number(producto.stock)}">
                    <label for="producto-categoria-${Number(producto.id)}">Categoría</label>
                    <input id="producto-categoria-${Number(producto.id)}" type="text" maxlength="50" value="${escaparHtml(producto.categoria || '')}">
                    <button type="button" class="btn-action" onclick="guardarCambiosProducto(${Number(producto.id)})">Guardar cambios</button>
                </div>
                <div class="content-footer">
                    <label class="btn-action" for="reemplazar-foto-producto-${Number(producto.id)}">Cambiar foto</label>
                    <input id="reemplazar-foto-producto-${Number(producto.id)}" type="file"
                           accept="image/jpeg,image/png,image/webp"
                           onchange="reemplazarFotoProducto(${Number(producto.id)}, this)" hidden>
                    <button class="btn-action" onclick="cambiarEstadoProducto(${Number(producto.id)}, ${producto.activo ? 'false' : 'true'})">
                        ${producto.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button class="btn-delete" onclick="eliminarProducto(${Number(producto.id)})">Eliminar</button>
                </div>
            </div>
        </div>
    `).join('') || '<p style="color:#6c757d;">Aún no hay productos.</p>';
}

// ==================== CUENTAS Y PAGOS ====================
let cuentasPagoCache = [];

async function cargarCuentasPagoAdmin() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/cuentas-pago`);
        cuentasPagoCache = await leerJson(respuesta, 'No se pudieron cargar las cuentas de pago');
        renderCuentasPagoAdmin();
    } catch (error) {
        $('tabla-cuentas-pago').innerHTML =
            `<tr><td colspan="6" style="color:${COLOR_ERROR};">Error: ${escaparHtml(error.message)}</td></tr>`;
    }
}

function renderCuentasPagoAdmin() {
    $('tabla-cuentas-pago').innerHTML = cuentasPagoCache.map(cuenta => `
        <tr>
            <td>${escaparHtml(cuenta.metodo)}</td>
            <td>${escaparHtml(cuenta.banco || '-')}</td>
            <td>${escaparHtml(cuenta.numero_cuenta)}</td>
            <td>${escaparHtml(cuenta.titular)}</td>
            <td>${cuenta.activa ? 'Activa' : 'Inactiva'}</td>
            <td>
                <button class="btn-action" type="button" data-action="edit" data-id="${Number(cuenta.id)}">Editar</button>
                ${cuenta.activa ? `<button class="btn-delete" type="button" data-action="disable" data-id="${Number(cuenta.id)}">Desactivar</button>` : ''}
            </td>
        </tr>
    `).join('') || '<tr><td colspan="6">Aún no hay cuentas de pago configuradas.</td></tr>';
}

function manejarAccionesCuentaPago(event) {
    const boton = event.target.closest('button[data-action]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    if (boton.dataset.action === 'edit') editarCuentaPago(id);
    if (boton.dataset.action === 'disable') desactivarCuentaPago(id);
}

function editarCuentaPago(id) {
    const cuenta = cuentasPagoCache.find(item => Number(item.id) === id);
    if (!cuenta) return;
    $('cuenta-pago-id').value = cuenta.id;
    $('cuenta-pago-metodo').value = cuenta.metodo;
    $('cuenta-pago-banco').value = cuenta.banco || '';
    $('cuenta-pago-tipo').value = cuenta.tipo_cuenta || '';
    $('cuenta-pago-numero').value = cuenta.numero_cuenta;
    $('cuenta-pago-titular').value = cuenta.titular;
    $('cuenta-pago-documento').value = cuenta.documento;
    $('cuenta-pago-instrucciones').value = cuenta.instrucciones || '';
    $('cuenta-pago-activa').checked = Boolean(cuenta.activa);
    $('cuenta-pago-guardar').textContent = 'Actualizar cuenta';
    $('cuenta-pago-cancelar').style.display = 'inline-block';
    $('cuenta-pago-numero').focus();
}

function limpiarFormularioCuentaPago() {
    $('form-cuenta-pago').reset();
    $('cuenta-pago-id').value = '';
    $('cuenta-pago-activa').checked = true;
    $('cuenta-pago-guardar').textContent = 'Guardar cuenta';
    $('cuenta-pago-cancelar').style.display = 'none';
}

async function guardarCuentaPago(event) {
    event.preventDefault();
    const id = $('cuenta-pago-id').value;
    const datos = {
        metodo: $('cuenta-pago-metodo').value,
        banco: $('cuenta-pago-banco').value.trim() || null,
        tipo_cuenta: $('cuenta-pago-tipo').value.trim() || null,
        numero_cuenta: $('cuenta-pago-numero').value.trim(),
        titular: $('cuenta-pago-titular').value.trim(),
        documento: $('cuenta-pago-documento').value.trim(),
        instrucciones: $('cuenta-pago-instrucciones').value.trim() || null,
        activa: $('cuenta-pago-activa').checked
    };
    try {
        const respuesta = await fetchConAuth(
            `${AUTH_API_BASE}/admin/cuentas-pago${id ? `/${id}` : ''}`,
            { method: id ? 'PUT' : 'POST', body: JSON.stringify(datos) }
        );
        await leerJson(respuesta, 'No se pudo guardar la cuenta');
        limpiarFormularioCuentaPago();
        await cargarCuentasPagoAdmin();
        await alertaExito('Cuenta guardada', 'La información de pago quedó actualizada.');
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function desactivarCuentaPago(id) {
    if (!(await confirmarAccion('¿Desactivar cuenta?', 'Dejará de mostrarse como opción de pago.'))) return;
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/cuentas-pago/${id}`, { method: 'DELETE' });
        await leerJson(respuesta, 'No se pudo desactivar la cuenta');
        await cargarCuentasPagoAdmin();
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

async function cargarSolicitudesPago() {
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/solicitudes-pago`);
        const solicitudes = await leerJson(respuesta, 'No se pudieron cargar los pagos pendientes');
        renderSolicitudesPago(solicitudes);
    } catch (error) {
        $('tabla-pagos-pendientes').innerHTML =
            `<tr><td colspan="7" style="color:${COLOR_ERROR};">Error: ${escaparHtml(error.message)}</td></tr>`;
    }
}

function renderSolicitudesPago(solicitudes) {
    const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
    $('tabla-pagos-pendientes').innerHTML = solicitudes.map(solicitud => `
        <tr>
            <td>${escaparHtml(solicitud.usuario)}<br>${escaparHtml(solicitud.correo_contacto)}</td>
            <td>${escaparHtml(solicitud.tipo)}</td>
            <td>${escaparHtml(solicitud.referencia)}</td>
            <td>${moneda.format(Number(solicitud.monto))}</td>
            <td>${escaparHtml(solicitud.metodo_pago)}${solicitud.banco ? `<br>${escaparHtml(solicitud.banco)}` : ''}</td>
            <td><button class="btn-action" type="button" data-action="receipt" data-id="${Number(solicitud.id)}">Ver</button></td>
            <td>
                <button class="btn-action" type="button" data-action="approve" data-id="${Number(solicitud.id)}">Aprobar</button>
                <button class="btn-delete" type="button" data-action="reject" data-id="${Number(solicitud.id)}">Rechazar</button>
            </td>
        </tr>
    `).join('') || '<tr><td colspan="7">No hay comprobantes pendientes.</td></tr>';
}

function manejarAccionesSolicitudPago(event) {
    const boton = event.target.closest('button[data-action]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    if (boton.dataset.action === 'receipt') verComprobantePago(id);
    if (boton.dataset.action === 'approve') revisarSolicitudPago(id, 'aprobado');
    if (boton.dataset.action === 'reject') revisarSolicitudPago(id, 'rechazado');
}

async function verComprobantePago(id) {
    const ventana = window.open('about:blank', '_blank');
    if (!ventana) {
        await alertaAdvertencia('Ventana bloqueada', 'Permite las ventanas emergentes para abrir el comprobante.');
        return;
    }
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/solicitudes-pago/${id}/comprobante`);
        const url = URL.createObjectURL(await respuesta.blob());
        ventana.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
        ventana.close();
        await alertaError('Error', error.message || 'No se pudo abrir el comprobante.');
    }
}

async function revisarSolicitudPago(id, estado) {
    const accion = estado === 'aprobado' ? 'aprobar' : 'rechazar';
    if (!(await confirmarAccion(`¿${accion} el pago?`, 'Verifica el comprobante antes de confirmar.'))) return;
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/solicitudes-pago/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ estado })
        });
        const resultado = await leerJson(respuesta, 'No se pudo revisar el pago');
        await cargarSolicitudesPago();
        await alertaExito(estado === 'aprobado' ? 'Pago aprobado' : 'Pago rechazado', resultado.mensaje);
    } catch (error) {
        await alertaError('Error', error.message);
    }
}

// ==================== CLASES AGENDADAS ====================
async function cargarClasesAgendadas() {
    const contenedor = $('clases-agendadas');
    if (!contenedor) return;
    contenedor.innerHTML = '<tr><td colspan="7">Cargando clases agendadas...</td></tr>';

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/clases-agendadas`);
        clasesAgendadasCache = await leerJson(respuesta, 'No se pudieron cargar las clases agendadas');
        renderClasesAgendadas();
    } catch (error) {
        contenedor.innerHTML =
            `<tr><td colspan="7" style="color:${COLOR_ERROR};">Error: ${escaparHtml(error.message)}</td></tr>`;
    }
}

function renderClasesAgendadas() {
    $('clases-agendadas').innerHTML = clasesAgendadasCache.map(clase => {
        const cancelada = clase.estado === 'cancelada';
        const fecha = String(clase.fecha || '').slice(0, 10);
        const hora = String(clase.hora || '').slice(0, 5);
        return `
            <tr>
                <td>${escaparHtml(fecha)}</td>
                <td>${escaparHtml(hora)}</td>
                <td>${escaparHtml(clase.instructor_nombre)}</td>
                <td>${escaparHtml(clase.grupo_nombre)}</td>
                <td>${Number(clase.duracion_minutos)} min</td>
                <td>${cancelada ? 'Cancelada' : 'Programada'}</td>
                <td>
                    ${cancelada ? '' : `
                        <button class="btn-action" type="button" data-accion-clase="editar" data-id="${Number(clase.id)}">Reprogramar</button>
                        <button class="btn-delete" type="button" data-accion-clase="cancelar" data-id="${Number(clase.id)}">Cancelar</button>
                    `}
                </td>
            </tr>
        `;
    }).join('') || '<tr><td colspan="7">Aún no hay clases agendadas.</td></tr>';
}

function fechaActualColombia() {
    return new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function guardarClaseAgendada(event) {
    event.preventDefault();
    const formulario = $('form-agendar-clase');
    const boton = $('guardar-clase');
    const id = Number($('clase-agendada-id').value) || null;
    const datos = {
        instructor_id: Number($('select-profesor').value),
        grupo_id: Number($('select-grupo-notificar').value),
        fecha: $('fecha-clase').value,
        hora: $('hora-clase').value,
        duracion_minutos: Number($('duracion-clase').value)
    };
    if (!datos.instructor_id || !datos.grupo_id || !datos.fecha || !datos.hora ||
        !Number.isInteger(datos.duracion_minutos)) {
        await alertaAdvertencia('Datos incompletos', 'Selecciona instructor, grupo, fecha, hora y duración.');
        return;
    }

    boton.disabled = true;
    try {
        const respuesta = await fetchConAuth(
            `${AUTH_API_BASE}/admin/clases-agendadas${id ? `/${id}` : ''}`,
            {
                method: id ? 'PUT' : 'POST',
                body: JSON.stringify(datos)
            }
        );
        const resultado = await leerJson(respuesta, 'No se pudo guardar la clase');
        await cargarClasesAgendadas();
        formulario.reset();
        $('clase-agendada-id').value = '';
        $('duracion-clase').value = '60';
        $('cancelar-edicion-clase').hidden = true;
        boton.textContent = 'Agendar clase';
        await alertaExito(id ? 'Clase actualizada' : 'Clase agendada', resultado.mensaje);
    } catch (error) {
        await alertaError('Error', error.message);
    } finally {
        boton.disabled = false;
    }
}

function editarClaseAgendada(id) {
    const clase = clasesAgendadasCache.find(item => Number(item.id) === Number(id));
    if (!clase || clase.estado !== 'programada') return;

    $('clase-agendada-id').value = String(clase.id);
    $('select-profesor').value = String(clase.instructor_id);
    $('select-grupo-notificar').value = String(clase.grupo_id);
    $('fecha-clase').value = String(clase.fecha).slice(0, 10);
    $('hora-clase').value = String(clase.hora).slice(0, 5);
    $('duracion-clase').value = String(clase.duracion_minutos);
    $('guardar-clase').textContent = 'Guardar cambios';
    $('cancelar-edicion-clase').hidden = false;
    $('form-agendar-clase').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function limpiarFormularioClase() {
    $('form-agendar-clase').reset();
    $('clase-agendada-id').value = '';
    $('duracion-clase').value = '60';
    $('guardar-clase').textContent = 'Agendar clase';
    $('cancelar-edicion-clase').hidden = true;
}

async function manejarAccionesClasesAgendadas(event) {
    const boton = event.target.closest('[data-accion-clase]');
    if (!boton) return;
    const id = Number(boton.dataset.id);
    if (boton.dataset.accionClase === 'editar') {
        editarClaseAgendada(id);
        return;
    }
    if (!(await confirmarAccion(
        '¿Cancelar clase?',
        'Se actualizará la agenda y se notificará al instructor y al grupo.',
        'Sí, cancelar clase'
    ))) return;

    boton.disabled = true;
    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/clases-agendadas/${id}`, {
            method: 'DELETE'
        });
        const resultado = await leerJson(respuesta, 'No se pudo cancelar la clase');
        if (Number($('clase-agendada-id').value) === id) limpiarFormularioClase();
        await cargarClasesAgendadas();
        await alertaExito('Clase cancelada', resultado.mensaje);
    } catch (error) {
        boton.disabled = false;
        await alertaError('Error', error.message);
    }
}
