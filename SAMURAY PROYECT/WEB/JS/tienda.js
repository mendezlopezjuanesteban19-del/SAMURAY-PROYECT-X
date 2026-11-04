/**
 * tienda.js — compra de productos de la tienda con Nequi o tarjeta.
 * Requiere: auth.js y factura.js (antes de este script).
 *
 * Por seguridad, los datos de la tarjeta/Nequi se validan aquí pero NO se envían
 * ni se guardan: al servidor solo viaja el producto, el método y el correo.
 */

let productoSeleccionado = null;   // { nombre, precio }
let metodoTienda = 'Nequi';

const $t = (id) => document.getElementById(id);

function errorTienda(mensaje = '') {
    $t('tienda-error').textContent = mensaje;
}

function abrirModalTienda(boton) {
    const usuario = obtenerUsuario();
    if (!usuario || !obtenerToken()) {
        alertaAdvertencia('Sesión requerida', 'Debes iniciar sesión para comprar en la tienda.')
            .then(() => { window.location.href = RUTA_LOGIN; });
        return;
    }

    productoSeleccionado = {
        nombre: boton.dataset.producto,
        precio: parseInt(boton.dataset.precio, 10) || 0
    };

    setTexto('tienda-titulo', `Comprar: ${productoSeleccionado.nombre}`);
    setTexto('tienda-resumen', `Total a pagar: ${formatearCOP(productoSeleccionado.precio)}`);

    // El correo y el nombre de la persona registrada se rellenan solos (se pueden editar)
    $t('tienda-correo').value = obtenerCorreo(usuario, '');
    $t('tienda-nombre').value = obtenerNombre(usuario, '');

    ['tienda-nequi', 'tienda-tarjeta', 'tienda-exp', 'tienda-cvv'].forEach(id => { $t(id).value = ''; });
    errorTienda();
    seleccionarMetodoTienda('Nequi');
    $t('modalTienda').style.display = 'flex';
    $t('tienda-nombre').focus();
}

function cerrarModalTienda() {
    $t('modalTienda').style.display = 'none';
}

function seleccionarMetodoTienda(metodo) {
    metodoTienda = metodo;
    const esNequi = metodo === 'Nequi';
    $t('tienda-campos-nequi').style.display = esNequi ? 'block' : 'none';
    $t('tienda-campos-tarjeta').style.display = esNequi ? 'none' : 'block';
    $t('tienda-btn-nequi').classList.toggle('activo', esNequi);
    $t('tienda-btn-tarjeta').classList.toggle('activo', !esNequi);
    errorTienda();
}

// ---------- Validaciones ----------

function tarjetaValidaLuhn(numero) {
    let suma = 0;
    let doble = false;
    for (let i = numero.length - 1; i >= 0; i--) {
        let d = parseInt(numero[i], 10);
        if (doble) { d *= 2; if (d > 9) d -= 9; }
        suma += d;
        doble = !doble;
    }
    return suma % 10 === 0;
}

function vencimientoValido(texto) {
    const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(texto.trim());
    if (!m) return false;
    const mes = parseInt(m[1], 10);
    const anio = 2000 + parseInt(m[2], 10);
    if (mes < 1 || mes > 12) return false;
    const hoy = new Date();
    return anio > hoy.getFullYear() || (anio === hoy.getFullYear() && mes >= hoy.getMonth() + 1);
}

/** Devuelve el texto del error, o '' si todo está bien. */
function validarFormularioTienda() {
    if (!$t('tienda-nombre').value.trim()) return 'Escribe tu nombre completo.';

    const correo = $t('tienda-correo').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return 'Escribe un correo válido.';

    if (metodoTienda === 'Nequi') {
        const tel = $t('tienda-nequi').value.replace(/\s+/g, '');
        if (!/^3\d{9}$/.test(tel)) return 'El número Nequi debe tener 10 dígitos y empezar por 3.';
    } else {
        const num = $t('tienda-tarjeta').value.replace(/[\s-]+/g, '');
        if (!/^\d{13,19}$/.test(num) || !tarjetaValidaLuhn(num)) return 'El número de tarjeta no es válido.';
        if (!vencimientoValido($t('tienda-exp').value)) return 'El vencimiento no es válido (usa MM/AA).';
        if (!/^\d{3,4}$/.test($t('tienda-cvv').value)) return 'El CVV debe tener 3 o 4 dígitos.';
    }
    return '';
}

// ---------- Pago ----------

async function procesarCompraTienda(event) {
    event.preventDefault();

    const problema = validarFormularioTienda();
    if (problema) return errorTienda(problema);
    errorTienda();

    const usuario = obtenerUsuario();
    const nombre = $t('tienda-nombre').value.trim();
    const correo = $t('tienda-correo').value.trim();
    const btn = $t('tienda-pagar');
    btn.disabled = true;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/comprar`, {
            method: 'POST',
            body: JSON.stringify({
                usuario_id: usuario.id,
                producto: productoSeleccionado.nombre,
                monto: productoSeleccionado.precio,
                metodo_pago: metodoTienda,
                correo
            })
        });
        const resultado = await respuesta.json();

        generarFacturaPDF({
            numFactura: resultado.num_factura,
            cliente: `${nombre} (${correo})`,
            plan: productoSeleccionado.nombre,
            monto: productoSeleccionado.precio,
            metodoPago: metodoTienda,
            fecha: resultado.fecha,
            concepto: `Compra tienda - ${productoSeleccionado.nombre}`
        });

        cerrarModalTienda();
        await alertaExito('¡Compra exitosa!', `Factura #${resultado.num_factura}. Recibo a nombre de ${correo}.`);
    } catch (error) {
        errorTienda(error.message || 'No se pudo procesar la compra.');
    } finally {
        btn.disabled = false;
    }
}

// ---------- Eventos ----------

document.addEventListener('DOMContentLoaded', () => {
    if (!$t('modalTienda')) return;

    document.querySelectorAll('.btn-comprar[data-producto]').forEach(boton => {
        boton.addEventListener('click', () => abrirModalTienda(boton));
    });

    $t('tienda-btn-nequi').addEventListener('click', () => seleccionarMetodoTienda('Nequi'));
    $t('tienda-btn-tarjeta').addEventListener('click', () => seleccionarMetodoTienda('Tarjeta'));
    $t('tienda-cancelar').addEventListener('click', cerrarModalTienda);
    $t('form-tienda').addEventListener('submit', procesarCompraTienda);

    // Cerrar al hacer clic fuera del cuadro o con Escape
    $t('modalTienda').addEventListener('click', (e) => { if (e.target === $t('modalTienda')) cerrarModalTienda(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarModalTienda(); });
});
