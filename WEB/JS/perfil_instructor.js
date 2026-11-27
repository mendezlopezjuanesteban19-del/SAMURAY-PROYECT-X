/**
 * perfil_instructor.js — perfil del profesor.
 * Requiere: auth.js (antes de este script).
 */

document.addEventListener('DOMContentLoaded', () => {
    // Solo profesores pueden ver este perfil (el admin tiene su propio panel).
    const usuario = protegerPagina(['profesor']);
    if (!usuario) return;

    setTexto('user-nombre', obtenerNombre(usuario, 'N/A'));
    setTexto('user-correo', obtenerCorreo(usuario));
    setTexto('user-rol', (usuario.rol || 'profesor').toUpperCase());
    setTexto('user-estado', 'No Aplica'); // Estado de suscripción no aplica para instructores
});
