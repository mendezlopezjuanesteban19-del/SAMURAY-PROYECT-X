/**
 * factura.js — genera el recibo de pago en PDF (requiere jsPDF cargado en la página).
 */

function formatearCOP(valor) {
    return `$${Number(valor).toLocaleString('es-CO')} COP`;
}

function generarFacturaPDF({ numFactura, cliente, plan, monto, metodoPago, fecha }) {
    if (!window.jspdf) {
        console.error('La librería jsPDF no está cargada.');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const fechaFactura = fecha || new Date().toLocaleString('es-CO');

    // Encabezado
    doc.setFillColor(229, 9, 20);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('SAMURAY PROYECT', 15, 20);

    // Datos de la factura
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(16);
    doc.text('RECIBO DE PAGO / FACTURA', 15, 45);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`N° Factura: ${numFactura}`, 15, 55);
    doc.text(`Fecha: ${fechaFactura}`, 15, 62);
    doc.text(`Cliente: ${cliente}`, 15, 69);
    doc.text(`Método de Pago: ${metodoPago}`, 15, 76);
    doc.line(15, 82, 195, 82);

    // Detalle
    doc.setFont('helvetica', 'bold');
    doc.text('Concepto', 15, 92);
    doc.text('Monto', 160, 92);

    doc.setFont('helvetica', 'normal');
    doc.text(`Inscripción - Clases ${plan}`, 15, 102);
    doc.text(formatearCOP(monto), 160, 102);
    doc.line(15, 110, 195, 110);

    // Total
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`TOTAL PAGADO: ${formatearCOP(monto)}`, 120, 122);

    doc.save(`Factura_Samuray_${numFactura}.pdf`);
}


/**
 * factura.js — genera el recibo de pago en PDF (requiere jsPDF cargado en la página).
 */

function formatearCOP(valor) {
    return `$${Number(valor).toLocaleString('es-CO')} COP`;
}

function generarFacturaPDF({ numFactura, cliente, plan, monto, metodoPago, fecha, concepto }) {
    if (!window.jspdf) {
        console.error('La librería jsPDF no está cargada.');
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const fechaFactura = fecha || new Date().toLocaleString('es-CO');

    // Encabezado
    doc.setFillColor(229, 9, 20);
    doc.rect(0, 0, 210, 30, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('SAMURAY PROYECT', 15, 20);

    // Datos de la factura
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(16);
    doc.text('RECIBO DE PAGO / FACTURA', 15, 45);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`N° Factura: ${numFactura}`, 15, 55);
    doc.text(`Fecha: ${fechaFactura}`, 15, 62);
    doc.text(`Cliente: ${cliente}`, 15, 69);
    doc.text(`Método de Pago: ${metodoPago}`, 15, 76);
    doc.line(15, 82, 195, 82);

    // Detalle
    doc.setFont('helvetica', 'bold');
    doc.text('Concepto', 15, 92);
    doc.text('Monto', 160, 92);

    doc.setFont('helvetica', 'normal');
    doc.text(concepto || `Inscripción - Clases ${plan}`, 15, 102);
    doc.text(formatearCOP(monto), 160, 102);
    doc.line(15, 110, 195, 110);

    // Total
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(`TOTAL PAGADO: ${formatearCOP(monto)}`, 120, 122);

    doc.save(`Factura_Samuray_${numFactura}.pdf`);
}
