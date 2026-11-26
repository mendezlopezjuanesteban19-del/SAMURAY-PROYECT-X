/**
 * navbar.js — menú de usuario del encabezado (index, clases*, etc.).
 * Requiere #menu-desplegable; crea #btn-perfil si la página no lo trae y oculta #link-login.
 */

const MENUS_POR_ROL = {
    admin: [
        ['perfil_admin.html', 'Perfil Admin'],
        ['calendarioinstructores.html', 'Calendario Profesores'],
        ['calendario_iniciacion.html', 'Calendario Iniciación'],
        ['calendarioint_avanzado.html', 'Calendario Int/Avanzado'],
        ['calendario_kids.html', 'Calendario Kids']
    ],
    profesor: [
        ['calendario_iniciacion.html', 'Calendario Iniciación'],
        ['calendario_kids.html', 'Calendario Kids'],
        ['calendarioint_avanzado.html', 'Calendario Int/Avanzado'],
        ['calendarioinstructores.html', 'Calendario Instructores'],
        ['perfil_instructor.html', 'Perfil instructor']
    ],
    estudiante: [
        ['perfil_estudiante_iniciacion.html', 'Ir al perfil'],
        ['clasesprogramadas.html', 'Ir a la clase'],
        ['calendario_iniciacion.html', 'Ir al calendario']
    ]
};

const ALIAS_ROLES = {
    admin: 'admin',
    profesor: 'profesor', docente: 'profesor', instructor: 'profesor',
    estudiante: 'estudiante', aprendiz: 'estudiante', alumno: 'estudiante'
};

function resolverRol(usuario) {
    if (usuario.esAdmin === true) return 'admin';
    return ALIAS_ROLES[(usuario.rol || '').toLowerCase()] || 'estudiante';
}

document.addEventListener('DOMContentLoaded', () => {
    const linkLogin = document.getElementById('link-login');
    const menu = document.getElementById('menu-desplegable');

    const usuario = obtenerUsuario();
    if (!usuario || !menu) return;

    // El HTML no trae el botón de perfil: se crea junto al menú desplegable
    let btnPerfil = document.getElementById('btn-perfil');
    let linkPerfil = document.getElementById('link-perfil');
    if (!btnPerfil) {
        linkPerfil = document.createElement('a');
        linkPerfil.id = 'link-perfil';
        btnPerfil = document.createElement('button');
        btnPerfil.id = 'btn-perfil';
        btnPerfil.className = 'login';
        linkPerfil.appendChild(btnPerfil);
        menu.parentNode.insertBefore(linkPerfil, menu);
    }

    btnPerfil.textContent = usuario.nombre ? usuario.nombre.split(' ')[0] : 'Perfil';
    if (linkLogin) linkLogin.style.display = 'none';
    if (linkPerfil) {
        linkPerfil.removeAttribute('href');
        linkPerfil.style.cursor = 'pointer';
    }

    const enlaces = MENUS_POR_ROL[resolverRol(usuario)]
        .map(([href, texto]) => `<a href="${href}">${texto}</a>`)
        .join('');
    menu.innerHTML = `${enlaces}<button class="btn-logout" id="btn-cerrar-sesion">Cerrar Sesión</button>`;

    btnPerfil.addEventListener('click', (e) => {
        e.stopPropagation();
        menu.classList.toggle('show');
    });

    window.addEventListener('click', () => menu.classList.remove('show'));

    document.getElementById('btn-cerrar-sesion').addEventListener('click', async () => {
        localStorage.removeItem('token');
        localStorage.removeItem('usuario');
        await alertaExito('Sesión cerrada', 'Has cerrado sesión correctamente.');
        window.location.reload();
    });
});
