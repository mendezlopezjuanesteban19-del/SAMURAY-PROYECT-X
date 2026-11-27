/**
 * tienda.js — solicitud de compra con transferencia y comprobante.
 * Requiere auth.js y pagos_manuales.js.
 */

let productoSeleccionado = null;
const $t = (id) => document.getElementById(id);

async function cargarProductosPublicos() {
    const contenedor = document.querySelector('.grid-tienda');
    if (!contenedor) return;

    try {
        const respuesta = await fetch(`${AUTH_API_BASE}/productos`);
        const data = await respuesta.json();
        if (!respuesta.ok) throw new Error(data.detail || 'No se pudieron cargar los productos.');

        contenedor.innerHTML = data.map(producto => `
            <div class="producto-card">
                <img src="${escaparHtml(resolverUrlRecurso(producto.foto_archivo || '/IMAGENES/Samuray.jpg'))}"
                     alt="${escaparHtml(producto.nombre)}" loading="lazy" decoding="async">
                <h4>${escaparHtml(producto.nombre)}</h4>
                ${producto.descripcion ? `<p>${escaparHtml(producto.descripcion)}</p>` : ''}
                <span class="precio">${formatearCOP(Number(producto.precio))}</span>
                <p class="producto-stock" aria-live="polite">
                    ${Number(producto.stock) > 0 ? `Disponible: ${Number(producto.stock)}` : 'Agotado'}
                </p>
                <button class="btn-comprar"
                        data-producto-id="${Number(producto.id)}"
                        data-producto="${escaparHtml(producto.nombre)}"
                        data-precio="${Number(producto.precio)}"
                        ${Number(producto.stock) <= 0 ? 'disabled' : ''}>
                    ${Number(producto.stock) <= 0 ? 'Agotado' : 'Comprar'}
                </button>
            </div>
        `).join('') || '<p>No hay productos disponibles.</p>';

        contenedor.querySelectorAll('.btn-comprar:not(:disabled)').forEach(boton => {
            boton.addEventListener('click', () => abrirModalTienda(boton));
        });
    } catch (error) {
        const mensaje = document.createElement('p');
        mensaje.setAttribute('role', 'status');
        mensaje.textContent = error.message || 'No se pudieron cargar los productos.';
        contenedor.replaceChildren(mensaje);
    }
}

function errorTienda(mensaje = '') {
    $t('tienda-error').textContent = mensaje;
}

async function abrirModalTienda(boton) {
    const usuario = obtenerUsuario();
    if (!usuario || !obtenerToken()) {
        alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para comprar en la tienda.')
            .then(() => { window.location.href = RUTA_LOGIN; });
        return;
    }

    productoSeleccionado = {
        id: Number(boton.dataset.productoId),
        nombre: boton.dataset.producto,
        precio: parseFloat(boton.dataset.precio) || 0
    };
    setTexto('tienda-titulo', `Comprar: ${productoSeleccionado.nombre}`);
    setTexto('tienda-resumen', `Total a transferir: ${formatearCOP(productoSeleccionado.precio)}`);
    $t('form-tienda').reset();
    errorTienda();
    $t('tienda-pagar').disabled = true;
    $t('modalTienda').style.display = 'flex';

    try {
        const cuentas = await cargarCuentasPago('tienda-cuenta-pago', 'tienda-datos-cuenta');
        $t('tienda-pagar').disabled = cuentas.length === 0;
        if (!cuentas.length) errorTienda('El administrador aún no ha configurado una cuenta de pago.');
    } catch (error) {
        errorTienda(error.message || 'No se pudieron cargar las cuentas de pago.');
    }
}

function cerrarModalTienda() {
    $t('modalTienda').style.display = 'none';
}

async function procesarCompraTienda(event) {
    event.preventDefault();
    const cuentaPagoId = $t('tienda-cuenta-pago').value;
    const comprobante = $t('tienda-comprobante').files[0];
    if (!cuentaPagoId) return errorTienda('Selecciona una cuenta para transferir.');
    if (!comprobante) return errorTienda('Adjunta el comprobante de transferencia.');

    const boton = $t('tienda-pagar');
    boton.disabled = true;
    errorTienda();
    try {
        await enviarSolicitudPago({
            tipo: 'tienda',
            referencia: productoSeleccionado.nombre,
            productoId: productoSeleccionado.id,
            cuentaPagoId,
            comprobante
        });
        await cargarProductosPublicos();
        cerrarModalTienda();
        await alertaExito(
            'Comprobante enviado',
            'La compra quedó pendiente. El administrador verificará la transferencia antes de confirmarla.'
        );
        cargarSolicitudesPagoUsuario('mis-pagos-lista');
    } catch (error) {
        errorTienda(error.message || 'No se pudo enviar el comprobante.');
    } finally {
        boton.disabled = false;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (!$t('modalTienda')) return;

    cargarProductosPublicos();
    cargarSolicitudesPagoUsuario('mis-pagos-lista');
    document.querySelectorAll('.btn-comprar[data-producto]').forEach(boton => {
        boton.addEventListener('click', () => abrirModalTienda(boton));
    });
    $t('tienda-cancelar').addEventListener('click', cerrarModalTienda);
    $t('form-tienda').addEventListener('submit', procesarCompraTienda);
    $t('modalTienda').addEventListener('click', event => {
        if (event.target === $t('modalTienda')) cerrarModalTienda();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') cerrarModalTienda();
    });
});
