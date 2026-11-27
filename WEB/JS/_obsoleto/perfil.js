const inputFecha = document.getElementById('fecha-nacimiento');
const hoy = new Date();
const hace18años = new Date(hoy.getFullYear() - 18, hoy.getMonth(), hoy.getDate());
inputFecha.max = hace18años.toISOString().split('T')[0];