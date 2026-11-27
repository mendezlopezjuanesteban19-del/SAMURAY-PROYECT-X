// ==================== CONFIGURACIÓN Y VARIABLES GLOBALES ====================

const API_URL = "http://localhost:8000/api";

const usuarioGuardado = JSON.parse(localStorage.getItem('usuario')) || { id: 1, nombre: "Estudiante Samuray" };

let planSeleccionado = '';
let precioSeleccionado = 0;
let urlRedireccion = '';
let metodoPagoActual = 'Nequi'||'Targeta de credito';

function abrirModalPago(elemento) {
    // 1. Captura los datos del botón presionado (INICIACIÓN, INTERMEDIO, AVANZADO, KIDS)
    planSeleccionado = elemento.getAttribute('data-plan'); 
    precioSeleccionado = parseInt(elemento.getAttribute('data-precio'), 10) || 0;

    // 2. Actualiza el título y el valor dentro de la interfaz del modal
    const tituloModal = document.getElementById('modal-titulo-plan');
    const precioModal = document.getElementById('modal-precio-plan');

    if (tituloModal) {
        tituloModal.textContent = `Inscripción: ${planSeleccionado}`;
    }
    
    if (precioModal) {
        precioModal.textContent = `Total a pagar: $${precioSeleccionado.toLocaleString('es-CO')} COP`;
    }

    // 3. Muestra el modal de pago
    const modalPago = document.getElementById('modal-pago');
    if (modalPago) {
        modalPago.style.display = 'block';
    }

    // 4. Envía el plan seleccionado directamente a la validación del servidor
    verificarEstadoSuscripcionServidor(planSeleccionado);
}

// Función encargada de validar la suscripción activa con el backend
async function verificarEstadoSuscripcionServidor(plan = null) {
    const usuario = JSON.parse(localStorage.getItem('usuario') || '{}');
    const token = localStorage.getItem('token');

    if (!usuario.id || !token) return;

    try {
        // Petición al backend pasando el ID de usuario
        const respuesta = await fetch(`${API_BASE}/suscripcion-activa/${usuario.id}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        if (respuesta.ok) {
            const data = await respuesta.json();
            
            // Si el backend confirma que ya tiene un plan activo
            if (data.activa) {
                console.log(`El usuario ya tiene una suscripción activa en: ${data.plan_nombre}`);
                // Aquí puedes deshabilitar botones o mostrar una advertencia si intenta cambiar de perfil
            }
        }
    } catch (error) {
        console.error('Error al verificar la suscripción:', error);
    }
}

// Auth.js ryepýpe, respuesta backend-gui oñemboguapy jave:
const datosRespuesta = await respuesta.json();

// Ejesareko 'usuario' oguerekopa hína pe correo
localStorage.setItem("usuario", JSON.stringify(datosRespuesta.usuario));

document.addEventListener('DOMContentLoaded', () => {
    // Al cargar la página, verifica el estado general si existe el banner
    if (document.getElementById('banner-suscripcion')) {
        verificarEstadoSuscripcionServidor();
    }
});

// ==================== 1. REGISTRO DE NUEVOS USUARIOS ====================

async function registrarUsuario(event) {
    if (event) event.preventDefault();

    const datosUsuario = {
        nombre: document.getElementById('reg-nombre').value,
        correo: document.getElementById('reg-correo').value,
        telefono: document.getElementById('reg-telefono')?.value || null,
        contraseña: document.getElementById('reg-password').value,
        rol: document.getElementById('reg-rol')?.value || "estudiante" || "instructor"|| " Administrador"
    };

    try {
        const respuesta = await fetch(`${API_URL}/registro/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosUsuario)
        });

        const data = await respuesta.json();

        if (!respuesta.ok) {
            await Swal.fire({ icon: 'error', title: 'Error en el registro', text: data.detail || 'Error en el registro' });
            return;
        }

        await Swal.fire({ icon: 'success', title: '¡Registro exitoso!', text: '¡Usuario registrado exitosamente!' });
        window.location.href = "registro_inicio.html";

    } catch (error) {
        await Swal.fire({ icon: 'error', title: 'Sin conexión', text: 'Error de conexión con el servidor Python.' });
        console.error(error);
    }
}

// ==================== 2. VERIFICAR SUSCRIPCIÓN EN BD ====================

async function verificarEstadoSuscripcionServidor() {
    try {
        const respuesta = await fetch(`${API_URL}/suscripcion-activa/${usuarioGuardado.id}`);
        const data = await respuesta.json();

        if (data.tiene_suscripcion) {
            const banner = document.getElementById('banner-suscripcion');
            if (banner) {
                banner.style.display = 'block';
                banner.innerHTML = `Ya estás inscrito en el plan <strong>${data.plan_nombre}</strong> (Factura: ${data.num_factura}).`;
            }

            const botones = {
                'INICIACIÓN': document.getElementById('btn-iniciacion'),
                'INT / AVANZADO': document.getElementById('btn-intermedio'),
                'KIDS': document.getElementById('btn-kids')
            };

            for (const [key, btn] of Object.entries(botones)) {
                if (btn) {
                    if (key === data.plan_nombre) {
                        btn.textContent = 'Inscrito Activo';
                        btn.disabled = true;
                        btn.style.backgroundColor = '#2e7d32';
                    } else {
                        btn.textContent = 'Bloqueado';
                        btn.disabled = true;
                    }
                }
            }
        }
    } catch (error) {
        console.error("Error al verificar suscripción con la base de datos:", error);
    }
}

// ==================== 3. MODAL Y MÉTODOS DE PAGO ====================

function abrirModal(nombrePlan, precio, url) {
    planSeleccionado = nombrePlan;
    precioSeleccionado = precio;
    urlRedireccion = url;

    document.getElementById('modal-titulo').textContent = `Inscripción - ${nombrePlan}`;
    document.getElementById('modal-precio').textContent = `Total: $${precio.toLocaleString('es-CO')} COP`;
    document.getElementById('modalPago').style.display = 'flex';
}

function cerrarModal() {
    document.getElementById('modalPago').style.display = 'none';
}

function seleccionarMetodo(metodo) {
    metodoPagoActual = metodo;
    const btnNequi = document.getElementById('btn-nequi');
    const btnTarjeta = document.getElementById('btn-tarjeta');
    const camposNequi = document.getElementById('campos-nequi');
    const camposTarjeta = document.getElementById('campos-tarjeta');

    if (metodo === 'Nequi') {
        if (btnNequi) btnNequi.classList.add('activo');
        if (btnTarjeta) btnTarjeta.classList.remove('activo');
        if (camposNequi) camposNequi.style.display = 'block';
        if (camposTarjeta) camposTarjeta.style.display = 'none';
    } else {
        if (btnTarjeta) btnTarjeta.classList.add('activo');
        if (btnNequi) btnNequi.classList.remove('activo');
        if (camposNequi) camposNequi.style.display = 'none';
        if (camposTarjeta) camposTarjeta.style.display = 'block';
    }
}

// ==================== 4. PROCESAR PAGO ====================

async function procesarPago(event) {
    event.preventDefault();
    const nombreTitular = document.getElementById('nombre-titular').value;

    let endpoint = `${API_URL}/procesar-pago`;
    let payload = {};

    if (metodoPagoActual === 'Nequi') {
        endpoint = `${API_URL}/procesar-pago-nequi`;
        payload = {
            usuario_id: usuarioGuardado.id,
            "nombre_titular": '${nombretitular}',
            plan_nombre: '${planSeleccionado}',
            monto: '${precioSeleccionado}',
            telefono_nequi: document.getElementById('telefono-nequi').value
        };
    } else {
        payload = {
            usuario_id: usuarioGuardado.id,
            "nombre_titular": '${nombretitular}',
            plan_nombre: '${planSeleccionado}',
            monto: '${precioSeleccionado}',
            metodo_pago: '${metodoPagoActual}',
            detalles_pago: { tarjeta: document.getElementById('num-tarjeta').value }
        };
    }

    try {
        const respuesta = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await respuesta.json();

        if (!respuesta.ok) {
            await Swal.fire({ icon: 'error', title: 'Error en la transacción', text: data.detail || 'Error al procesar la transacción' });
            return;
        }

        const fechaFactura = data.fecha || new Date().toLocaleString('es-CO');

        descargarFacturaPDF(data.num_factura, nombreTitular, fechaFactura);

        await Swal.fire({ icon: 'success', title: '¡Pago exitoso!', text: `¡Pago de $${precioSeleccionado.toLocaleString('es-CO')} registrado con éxito en la base de datos!` });
        cerrarModal();

        if (urlRedireccion) {
            window.location.href = urlRedireccion;
        } else {
            verificarEstadoSuscripcionServidor();
        }

    } catch (error) {
        await Swal.fire({ icon: 'error', title: 'Sin conexión', text: 'Error de conexión con el servidor Python.' });
        console.error(error);
    }
}

// ==================== 5. GENERAR FACTURA PDF ====================

function descargarFacturaPDF(numFactura, cliente, nombretitular, correo, planSeleccionado, precioSeleccionado, metodoPagoActual, fecha) {
    if (!window.jspdf) {
        console.error("La librería jsPDF no está cargada.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFillColor(229, 9, 20);
    doc.rect(0, 0, 210, 30, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('SAMURAY PROYECT', 15, 20);

    doc.setTextColor(40, 40, 40);
    doc.setFontSize(16);
    doc.text('RECIBO DE PAGO / FACTURA', 15, 45);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`N° Factura: ${numFactura}`, 15, 55);
    
    doc.text(`Fecha: ${fecha}`, 15, 62);
    doc.text(`Cliente: ${cliente}, ${nombretitular} (${correo})`, 15, 69);
    doc.text(`Método de Pago: ${metodoPagoActual}`, 15, 76);

    doc.line(15, 82, 195, 82);

    doc.setFont('helvetica', 'bold');
    doc.text('Concepto', 15, 92);
    doc.text('Monto', 160, 92);

    doc.setFont('helvetica', 'normal');
    doc.text(`Inscripción - Clases ${planSeleccionado}`, 15, 102);
    doc.text(`$${precioSeleccionado.toLocaleString('es-CO')} COP`, 160, 102);

    doc.line(15, 110, 195, 110);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`TOTAL PAGADO: $${precioSeleccionado.toLocaleString('es-CO')} COP`, 120, 122);

    doc.save(`Factura_Samuray_${numFactura}.pdf`);
}


