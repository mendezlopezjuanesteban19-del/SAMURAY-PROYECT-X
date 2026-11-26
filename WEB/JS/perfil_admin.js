/**
 * perfil_admin.js — panel de gestión administrativa.
 * Requiere: auth.js (antes de este script).
 */

let usuariosCache = [];
let gruposCache = [];
let contenidoCache = [];
let productosCache = [];
const seleccionados = new Set();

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
    const nombre = $('nuevo-nombre-grupo').value.trim();
    const descripcion = $('nueva-desc-grupo').value.trim();
    const archivo = $('nueva-foto-grupo')?.files?.[0];

    if (!nombre) return alertaAdvertencia('Nombre requerido', 'Ingresa un nombre de grupo válido.');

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
        await cargarGrupos();
        await alertaExito(
            'Grupo creado',
            archivo ? 'El grupo y su foto se guardaron correctamente.' : 'El grupo se creó sin foto.'
        );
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
            ${g.foto_archivo ? `<img src="${escaparHtml(g.foto_archivo)}" alt="${escaparHtml(g.nombre)}">` : ''}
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
    const descripcion = $('nuevo-contenido-desc').value.trim();
    const clase_destino = $('select-clase-destino').value;
    const archivo = $('archivo_contenido')?.files?.[0];

    if (!archivo) {
        return alertaAdvertencia('Archivo requerido', 'Selecciona una foto o video.');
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
        $('archivo_contenido').value = '';
        await cargarContenido();
        await alertaExito('Contenido publicado', 'El material ya aparece en la librería de la clase seleccionada.');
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
        const url = escaparHtml(c.url_recurso);
        const clase = {
            'clasesiniciacion.html': 'Iniciación',
            'clasesint_avanzado.html': 'INT/Avanzado',
            'clasesprogramadas.html': 'Programadas'
        }[c.clase_destino] || 'Sin asignar';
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
                <p class="descripcion">Librería: ${clase}</p>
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
    const archivo = $('archivo-foto-producto')?.files?.[0];

    if (!nombre || !Number.isFinite(precio) || precio < 0 || !archivo) {
        await alertaAdvertencia('Datos incompletos', 'Ingresa nombre, precio y selecciona una foto del ordenador.');
        return;
    }

    try {
        const formData = new FormData();
        formData.append('nombre', nombre);
        formData.append('descripcion', descripcion);
        formData.append('precio', String(precio));
        formData.append('stock', '0');
        formData.append('categoria', 'merch');
        formData.append('archivo', archivo);
        const respuesta = await fetch(`${AUTH_API_BASE}/admin/productos`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: formData
        });
        await leerJson(respuesta, 'No se pudo crear el producto');
        limpiarCampos('nuevo-nombre-producto', 'nueva-desc-producto', 'nuevo-precio-producto');
        $('archivo-foto-producto').value = '';
        await cargarProductosAdmin();
        await alertaExito('Producto agregado', 'El producto y su foto ya están disponibles en la tienda.');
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
    if (!(await confirmarAccion('¿Eliminar producto?', 'El producto desaparecerá de la tienda.', 'Sí, eliminar'))) return;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/admin/productos/${productoId}`, {
            method: 'DELETE'
        });
        await leerJson(respuesta, 'No se pudo eliminar el producto');
        await cargarProductosAdmin();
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
                ? `<div class="media-wrap"><img src="${escaparHtml(producto.foto_archivo)}" alt="${escaparHtml(producto.nombre)}"></div>`
                : ''}
            <div class="content-body">
                <h4>${escaparHtml(producto.nombre)}</h4>
                ${producto.descripcion ? `<p>${escaparHtml(producto.descripcion)}</p>` : ''}
                <p><strong>${formatearCOP(Number(producto.precio))}</strong> · Stock: ${Number(producto.stock)}</p>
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
