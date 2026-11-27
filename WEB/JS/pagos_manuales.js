async function cargarCuentasPago(selectId, detallesId) {
    const select = document.getElementById(selectId);
    const detalles = document.getElementById(detallesId);
    if (!select || !detalles) return [];

    select.disabled = true;
    select.innerHTML = '<option value="">Cargando cuentas...</option>';
    detalles.textContent = '';

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/metodos-pago`);
        const cuentas = await respuesta.json();
        select.innerHTML = cuentas.length
            ? '<option value="">Selecciona una cuenta</option>' +
              cuentas.map(cuenta => `<option value="${Number(cuenta.id)}">${escaparHtml(cuenta.metodo)}${cuenta.banco ? ` - ${escaparHtml(cuenta.banco)}` : ''}</option>`).join('')
            : '<option value="">No hay cuentas de pago disponibles</option>';

        const mostrarCuenta = () => {
            const cuenta = cuentas.find(item => String(item.id) === select.value);
            detalles.replaceChildren();
            if (!cuenta) return;

            const campos = [
                ['Método', cuenta.metodo],
                ['Banco', cuenta.banco],
                ['Tipo de cuenta', cuenta.tipo_cuenta],
                ['Número / celular', cuenta.numero_cuenta],
                ['Titular', cuenta.titular],
                ['Instrucciones', cuenta.instrucciones]
            ];
            campos.forEach(([etiqueta, valor]) => {
                if (!valor) return;
                const fila = document.createElement('p');
                const titulo = document.createElement('strong');
                titulo.textContent = `${etiqueta}: `;
                fila.append(titulo, document.createTextNode(valor));
                detalles.appendChild(fila);
            });
        };
        select.onchange = mostrarCuenta;
        select.disabled = cuentas.length === 0;
        mostrarCuenta();
        return cuentas;
    } catch (error) {
        select.innerHTML = '<option value="">No se pudieron cargar las cuentas</option>';
        detalles.textContent = error.message || 'No se pudieron consultar los datos de pago.';
        throw error;
    }
}

async function enviarSolicitudPago({ tipo, referencia, productoId, cuentaPagoId, comprobante }) {
    const formulario = new FormData();
    formulario.append('tipo', tipo);
    formulario.append('referencia', referencia);
    if (productoId !== undefined && productoId !== null) {
        formulario.append('producto_id', String(productoId));
    }
    formulario.append('cuenta_pago_id', cuentaPagoId);
    formulario.append('comprobante', comprobante);

    const respuesta = await fetch(`${AUTH_API_BASE}/pagos-transferencia`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${obtenerToken()}` },
        body: formulario
    });
    const resultado = await respuesta.json().catch(() => ({}));

    if (respuesta.status === 401) {
        await alertaInfo('Sesión expirada', 'Inicia sesión nuevamente para enviar el comprobante.');
        cerrarSesionGlobal();
        throw new Error('Sesión expirada.');
    }
    if (!respuesta.ok) {
        const detalle = typeof resultado.detail === 'string'
            ? resultado.detail
            : `Error HTTP ${respuesta.status}`;
        throw new Error(detalle);
    }
    return resultado;
}

let solicitudesPagoUsuarioCache = [];

async function cargarSolicitudesPagoUsuario(contenedorId) {
    const contenedor = document.getElementById(contenedorId);
    if (!contenedor || !obtenerToken()) return;

    try {
        const respuesta = await fetchConAuth(`${AUTH_API_BASE}/mis-solicitudes-pago`);
        solicitudesPagoUsuarioCache = await respuesta.json();
        const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
        contenedor.innerHTML = solicitudesPagoUsuarioCache.map((solicitud, indice) => `
            <article class="datos-cuenta-pago">
                <p><strong>${escaparHtml(solicitud.tipo)}:</strong> ${escaparHtml(solicitud.referencia)}</p>
                <p><strong>Monto:</strong> ${moneda.format(Number(solicitud.monto))}</p>
                <p><strong>Estado:</strong> ${escaparHtml(solicitud.estado)}</p>
                ${solicitud.num_factura ? `<p><strong>Factura:</strong> ${escaparHtml(solicitud.num_factura)}</p>` : ''}
                ${solicitud.observacion ? `<p><strong>Observación:</strong> ${escaparHtml(solicitud.observacion)}</p>` : ''}
                ${solicitud.num_factura ? `<button type="button" class="btn-action" data-factura-index="${indice}">Descargar factura</button>` : ''}
            </article>
        `).join('') || '<p>Aún no has enviado comprobantes.</p>';
        contenedor.querySelectorAll('[data-factura-index]').forEach(boton => {
            boton.addEventListener('click', () => descargarFacturaSolicitud(Number(boton.dataset.facturaIndex)));
        });
    } catch (error) {
        contenedor.textContent = error.message || 'No se pudieron consultar tus pagos.';
    }
}

function descargarFacturaSolicitud(indice) {
    const solicitud = solicitudesPagoUsuarioCache[indice];
    if (!solicitud || !solicitud.num_factura || typeof generarFacturaPDF !== 'function') return;
    generarFacturaPDF({
        numFactura: solicitud.num_factura,
        cliente: obtenerNombre(obtenerUsuario()),
        plan: solicitud.referencia,
        monto: Number(solicitud.monto),
        metodoPago: solicitud.metodo_pago,
        fecha: solicitud.fecha_revision || solicitud.fecha_creacion,
        concepto: solicitud.tipo === 'tienda' ? `Compra tienda - ${solicitud.referencia}` : undefined
    });
}
