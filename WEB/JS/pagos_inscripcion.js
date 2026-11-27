/**
 * pagos_inscripcion.js — inscripción con transferencia y aprobación manual.
 * Requiere auth.js y pagos_manuales.js.
 */

let planSeleccionado = '';
let precioSeleccionado = 0;

function mostrarModal(visible) {
    const modal = document.getElementById('modalPago');
    if (modal) modal.style.display = visible ? 'flex' : 'none';
}

async function abrirModalPago(boton) {
    const usuario = obtenerUsuario();
    if (!usuario || !obtenerToken()) {
        alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para inscribirte a una clase.')
            .then(() => { window.location.href = RUTA_LOGIN; });
        return;
    }

    planSeleccionado = boton.dataset.plan;
    precioSeleccionado = parseInt(boton.dataset.precio, 10) || 0;
    setTexto('modal-titulo', `Inscripción: ${planSeleccionado}`);
    setTexto('modal-precio', `Total a transferir: ${formatearCOP(precioSeleccionado)}`);
    document.getElementById('form-pago').reset();
    setTexto('pago-error', '');
    document.getElementById('pago-enviar').disabled = true;
    mostrarModal(true);

    try {
        const cuentas = await cargarCuentasPago('pago-cuenta-pago', 'pago-datos-cuenta');
        document.getElementById('pago-enviar').disabled = cuentas.length === 0;
        if (!cuentas.length) {
            setTexto('pago-error', 'El administrador aún no ha configurado una cuenta de pago.');
        }
    } catch (error) {
        setTexto('pago-error', error.message || 'No se pudieron cargar las cuentas de pago.');
    }
}

function cerrarModal() {
    mostrarModal(false);
}

async function ejecutarTransaccion(event) {
    event.preventDefault();
    const cuentaPagoId = document.getElementById('pago-cuenta-pago').value;
    const comprobante = document.getElementById('pago-comprobante').files[0];
    if (!cuentaPagoId) return setTexto('pago-error', 'Selecciona una cuenta para transferir.');
    if (!comprobante) return setTexto('pago-error', 'Adjunta el comprobante de transferencia.');

    const boton = document.getElementById('pago-enviar');
    boton.disabled = true;
    setTexto('pago-error', '');
    try {
        await enviarSolicitudPago({
            tipo: 'inscripcion',
            referencia: planSeleccionado,
            cuentaPagoId,
            comprobante
        });
        cerrarModal();
        await alertaExito(
            'Comprobante enviado',
            'La inscripción quedará pendiente hasta que el administrador verifique la transferencia.'
        );
        cargarSolicitudesPagoUsuario('mis-pagos-lista');
    } catch (error) {
        setTexto('pago-error', error.message || 'No se pudo enviar el comprobante.');
    } finally {
        boton.disabled = false;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    cargarSolicitudesPagoUsuario('mis-pagos-lista');
});
