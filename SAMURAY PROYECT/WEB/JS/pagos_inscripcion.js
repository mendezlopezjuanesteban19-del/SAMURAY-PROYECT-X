/**
 * pagos_inscripcion.js — modal de pago y creación de la suscripción.
 * Requiere: auth.js y factura.js (antes de este script).
 */

let planSeleccionado = '';
let precioSeleccionado = 0;
let metodoSeleccionado = 'Nequi'; // Valor por defecto

const PERFIL_POR_PLAN = [
    { clave: 'kids', pagina: 'perfil_kids.html' },
    { clave: 'avanzado', pagina: 'perfil_estudiante_Int_Avanzado.html' },
    { clave: 'int', pagina: 'perfil_estudiante_Int_Avanzado.html' }
];

function paginaDestinoPorPlan(plan) {
    const nombre = plan.toLowerCase();
    const coincidencia = PERFIL_POR_PLAN.find(p => nombre.includes(p.clave));
    return coincidencia ? coincidencia.pagina : 'perfil_estudiante_iniciacion.html';
}

function mostrarModal(visible) {
    const modal = document.getElementById('modalPago');
    if (modal) modal.style.display = visible ? 'flex' : 'none';
}

// 1. Abrir el modal de pasarela de pago
function abrirModalPago(boton) {
    if (!obtenerUsuario()) {
        alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para inscribirte a una clase.')
            .then(() => { window.location.href = RUTA_LOGIN; });
        return;
    }

    planSeleccionado = boton.getAttribute('data-plan');
    precioSeleccionado = parseInt(boton.getAttribute('data-precio'), 10) || 0;

    setTexto('modal-titulo', `Inscripción: ${planSeleccionado}`);
    setTexto('modal-precio', formatearCOP(precioSeleccionado));
    mostrarModal(true);
}

// 2. Cerrar modal
function cerrarModal() {
    mostrarModal(false);
}

// 3. Alternar entre Nequi y Tarjeta
function seleccionarMetodo(metodo) {
    metodoSeleccionado = metodo;
    const esNequi = metodo === 'Nequi';

    document.getElementById('campos-nequi').style.display = esNequi ? 'block' : 'none';
    document.getElementById('campos-tarjeta').style.display = esNequi ? 'none' : 'block';
    document.getElementById('btn-nequi').classList.toggle('activo', esNequi);
    document.getElementById('btn-tarjeta').classList.toggle('activo', !esNequi);
}

// 4. Procesar pago y crear la suscripción en el backend
async function ejecutarTransaccion(event) {
    event.preventDefault();

    const usuario = obtenerUsuario();
    if (!usuario || !usuario.id) {
        await alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para realizar un pago.');
        window.location.href = RUTA_LOGIN;
        return;
    }

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/crear-suscripcion`, {
            method: 'POST',
            body: JSON.stringify({
                usuario_id: usuario.id,
                tipo_plan: planSeleccionado,
                monto: precioSeleccionado,
                metodo_pago: metodoSeleccionado
            })
        });
        const resultado = await respuesta.json();

        if (resultado.status !== 'exito') {
            await alertaError('Error en el pago', resultado.detail || 'No se pudo procesar la inscripción.');
            return;
        }

        generarFacturaPDF({
            numFactura: resultado.num_factura,
            cliente: obtenerNombre(usuario),
            plan: planSeleccionado,
            monto: precioSeleccionado,
            metodoPago: metodoSeleccionado,
            fecha: resultado.fecha
        });

        await alertaExito('¡Inscripción exitosa!', `Factura #: ${resultado.num_factura}`);
        window.location.href = paginaDestinoPorPlan(planSeleccionado);
    } catch (error) {
        console.error('Error en la transacción:', error);
        await alertaError('Error en el pago', error.message || 'No se pudo conectar con el servidor.');
    }
}
