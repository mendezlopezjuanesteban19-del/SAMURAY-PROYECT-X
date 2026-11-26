/* Campana y bandeja global de notificaciones. Requiere auth.js. */
(function () {
    if (window.__samurayNotificacionesIniciadas) return;
    window.__samurayNotificacionesIniciadas = true;

    document.addEventListener('DOMContentLoaded', iniciarNotificaciones);

    function iniciarNotificaciones() {
        const usuario = typeof obtenerUsuario === 'function' ? obtenerUsuario() : null;
        if (!obtenerToken || !obtenerToken() || !usuario || !document.body) return;

        const css = document.createElement('style');
        css.textContent = `
            #samuray-notificaciones { position:relative; font:14px/1.45 Arial,sans-serif; color:#17202a; }
            #samuray-notificaciones * { box-sizing:border-box; }
            #samuray-notificaciones .sn-campana { position:relative; display:flex; align-items:center; justify-content:flex-start; gap:9px; width:100%; min-height:44px; padding:10px 12px; line-height:1.4; border:0; border-radius:8px; cursor:pointer; background:#d62839; color:#fff; font:600 15px Segoe UI,sans-serif; text-align:left; box-shadow:none; }
            #samuray-notificaciones .sn-badge { position:absolute; top:-5px; right:-5px; min-width:20px; padding:2px 5px; border-radius:12px; background:#17202a; color:#fff; font:bold 12px Arial,sans-serif; }
            #samuray-notificaciones .sn-panel { position:fixed; z-index:2100; bottom:76px; right:16px; width:min(390px, calc(100vw - 24px)); max-height:calc(100vh - 100px); overflow:auto; background:#fff; border:1px solid #d5d8dc; border-radius:12px; box-shadow:0 8px 28px #0004; padding:16px; }
            #samuray-notificaciones [hidden] { display:none !important; }
            #samuray-notificaciones .sn-cabecera { display:flex; align-items:center; justify-content:space-between; gap:8px; }
            #samuray-notificaciones h2 { margin:0; font-size:18px; }
            #samuray-notificaciones .sn-items { list-style:none; margin:12px 0; padding:0; }
            #samuray-notificaciones .sn-item { padding:11px 9px; margin:8px 0; border-radius:8px; background:#f3f5f7; border-left:4px solid transparent; overflow-wrap:anywhere; }
            #samuray-notificaciones .sn-item.no-leida { background:#fff4e5; border-left-color:#d62839; }
            #samuray-notificaciones .sn-item h3 { margin:0 0 4px; font-size:15px; }
            #samuray-notificaciones .sn-meta { color:#5d6d7e; font-size:12px; }
            #samuray-notificaciones .sn-mensaje { margin:7px 0; white-space:pre-wrap; }
            #samuray-notificaciones .sn-acciones { display:flex; gap:8px; flex-wrap:wrap; }
            #samuray-notificaciones button:not(.sn-campana) { cursor:pointer; }
            #samuray-notificaciones .sn-link { border:0; padding:4px 0; background:none; color:#8f1725; text-decoration:underline; font:inherit; }
            #samuray-notificaciones .sn-form { border-top:1px solid #d5d8dc; margin-top:12px; padding-top:12px; display:grid; gap:8px; }
            #samuray-notificaciones .sn-form label { display:grid; gap:4px; font-weight:600; }
            #samuray-notificaciones .sn-form input, #samuray-notificaciones .sn-form select, #samuray-notificaciones .sn-form textarea { width:100%; min-height:38px; padding:8px; border:1px solid #aeb6bf; border-radius:6px; font:inherit; }
            #samuray-notificaciones .sn-form textarea { min-height:84px; resize:vertical; }
            #samuray-notificaciones .sn-enviar, #samuray-notificaciones .sn-marcar-todas { border:0; border-radius:6px; padding:8px 10px; background:#17202a; color:#fff; font:inherit; }
            #samuray-notificaciones .sn-cerrar { border:0; background:transparent; color:#17202a; font-size:22px; cursor:pointer; }
            #samuray-notificaciones :focus-visible { outline:3px solid #2471a3; outline-offset:2px; }
            @media (max-width:520px) { #samuray-menu-flotante { right:12px !important; bottom:12px !important; } #samuray-notificaciones .sn-panel { right:12px; bottom:76px; } }
        `;
        document.head.appendChild(css);

        const root = document.createElement('div');
        root.id = 'samuray-notificaciones';
        const campana = document.createElement('button');
        campana.type = 'button';
        campana.className = 'sn-campana';
        campana.setAttribute('aria-label', 'Abrir notificaciones');
        campana.setAttribute('aria-expanded', 'false');
        campana.setAttribute('aria-controls', 'samuray-panel-notificaciones');
        campana.classList.add('samuray-menu-item');
        campana.textContent = '🔔 Notificaciones';
        const badge = document.createElement('span');
        badge.className = 'sn-badge';
        badge.setAttribute('aria-live', 'polite');
        badge.setAttribute('aria-label', 'Notificaciones no leídas');
        badge.hidden = true;
        campana.appendChild(badge);

        const panel = document.createElement('section');
        panel.id = 'samuray-panel-notificaciones';
        panel.className = 'sn-panel';
        panel.setAttribute('aria-label', 'Bandeja de notificaciones');
        panel.hidden = true;
        const cabecera = document.createElement('div');
        cabecera.className = 'sn-cabecera';
        const titulo = document.createElement('h2');
        titulo.textContent = 'Notificaciones';
        const marcarTodas = document.createElement('button');
        marcarTodas.type = 'button';
        marcarTodas.className = 'sn-marcar-todas';
        marcarTodas.textContent = 'Marcar todas leídas';
        marcarTodas.setAttribute('aria-label', 'Marcar todas las notificaciones como leídas');
        const cerrarPanel = document.createElement('button');
        cerrarPanel.type = 'button';
        cerrarPanel.className = 'sn-cerrar';
        cerrarPanel.textContent = '×';
        cerrarPanel.setAttribute('aria-label', 'Cerrar panel de notificaciones');
        cabecera.append(titulo, marcarTodas, cerrarPanel);

        const lista = document.createElement('ul');
        lista.className = 'sn-items';
        lista.setAttribute('aria-live', 'polite');
        lista.setAttribute('aria-label', 'Lista de notificaciones');
        const formulario = crearFormulario(usuario);
        panel.append(cabecera, lista, formulario);
        root.append(campana, panel);
        const opcionesMenu = document.getElementById('samuray-menu-opciones');
        if (opcionesMenu) {
            opcionesMenu.prepend(root);
        } else {
            Object.assign(root.style, {
                position: 'fixed',
                right: '16px',
                bottom: '16px',
                zIndex: '2000'
            });
            document.body.appendChild(root);
        }

        let conocidas = null;
        let timer = null;
        let actualizando = false;

        campana.addEventListener('click', () => {
            const abierto = panel.hidden;
            panel.hidden = !abierto;
            campana.setAttribute('aria-expanded', String(abierto));
            campana.setAttribute('aria-label', abierto ? 'Cerrar notificaciones' : 'Abrir notificaciones');
            if (abierto) formulario.querySelector('input, select, textarea, button')?.focus();
        });
        cerrarPanel.addEventListener('click', () => {
            panel.hidden = true;
            campana.setAttribute('aria-expanded', 'false');
            campana.setAttribute('aria-label', 'Abrir notificaciones');
            campana.focus();
        });
        document.addEventListener('samuray:cerrar-menu', () => {
            panel.hidden = true;
            campana.setAttribute('aria-expanded', 'false');
            campana.setAttribute('aria-label', 'Abrir notificaciones');
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !panel.hidden) {
                panel.hidden = true;
                campana.setAttribute('aria-expanded', 'false');
                campana.setAttribute('aria-label', 'Abrir notificaciones');
                campana.focus();
            }
        });

        marcarTodas.addEventListener('click', async () => {
            try {
                await fetchConAuth(`${AUTH_API_BASE}/notificaciones/leer-todas`, { method: 'POST' });
                await actualizar();
            } catch (error) {
                mostrarToast('error', error.message || 'No se pudieron marcar las notificaciones.');
            }
        });

        formulario.addEventListener('submit', async (event) => {
            event.preventDefault();
            const tituloInput = formulario.elements.namedItem('titulo');
            const mensajeInput = formulario.elements.namedItem('mensaje');
            const selectAlcance = formulario.elements.namedItem('alcance');
            const selectUsuario = formulario.elements.namedItem('usuario_id');
            const datos = {
                titulo: tituloInput.value.trim(),
                mensaje: mensajeInput.value.trim(),
                alcance: usuario.rol === 'admin' ? selectAlcance.value : 'administradores'
            };
            if (usuario.rol === 'admin' && datos.alcance === 'usuario') {
                datos.usuario_id = Number(selectUsuario.value);
            }
            try {
                await fetchConAuth(`${AUTH_API_BASE}/notificaciones`, {
                    method: 'POST',
                    body: JSON.stringify(datos)
                });
                formulario.reset();
                if (usuario.rol === 'admin') {
                    formulario.querySelector('[data-selector-usuario]').hidden = selectAlcance.value !== 'usuario';
                    formulario.elements.namedItem('usuario_id').required = false;
                }
                mostrarToast('success', 'Notificación enviada.');
                await actualizar();
            } catch (error) {
                mostrarToast('error', error.message || 'No se pudo enviar el mensaje.');
            }
        });

        const selectAlcance = formulario.elements.namedItem('alcance');
        if (selectAlcance) {
            selectAlcance.addEventListener('change', () => {
                formulario.querySelector('[data-selector-usuario]').hidden = selectAlcance.value !== 'usuario';
                formulario.elements.namedItem('usuario_id').required = selectAlcance.value === 'usuario';
            });
        }

        actualizar();
        iniciarPolling();
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) detenerPolling();
            else {
                actualizar();
                iniciarPolling();
            }
        });

        async function actualizar() {
            if (actualizando || document.hidden) return;
            actualizando = true;
            try {
                const [listaResponse, conteoResponse] = await Promise.all([
                    fetchConAuth(`${AUTH_API_BASE}/notificaciones?pagina=1&limite=20`),
                    fetchConAuth(`${AUTH_API_BASE}/notificaciones/no-leidas/conteo`)
                ]);
                const [resultado, conteo] = await Promise.all([listaResponse.json(), conteoResponse.json()]);
                const notificaciones = Array.isArray(resultado.items) ? resultado.items : [];
                const nuevas = conocidas === null
                    ? []
                    : notificaciones.filter(item => !conocidas.has(Number(item.id)));
                conocidas = new Set(notificaciones.map(item => Number(item.id)));
                renderLista(notificaciones);
                const noLeidas = Number(conteo.no_leidas) || 0;
                badge.textContent = noLeidas > 99 ? '99+' : String(noLeidas);
                badge.hidden = noLeidas === 0;
                if (nuevas.some(item => !item.leida)) mostrarToast('info', 'Tienes una nueva notificación.');
            } catch (error) {
                console.error('No se pudieron actualizar las notificaciones:', error);
            } finally {
                actualizando = false;
            }
        }

        function renderLista(items) {
            lista.replaceChildren();
            if (!items.length) {
                const vacio = document.createElement('li');
                vacio.textContent = 'No tienes notificaciones.';
                lista.appendChild(vacio);
                return;
            }
            items.forEach(item => {
                const fila = document.createElement('li');
                fila.className = `sn-item${item.leida ? '' : ' no-leida'}`;
                const encabezado = document.createElement('h3');
                encabezado.textContent = item.titulo;
                const meta = document.createElement('div');
                meta.className = 'sn-meta';
                meta.textContent = `${item.remitente} · ${fechaRelativa(item.fecha_creacion)}`;
                const texto = document.createElement('p');
                texto.className = 'sn-mensaje';
                texto.textContent = item.mensaje;
                const acciones = document.createElement('div');
                acciones.className = 'sn-acciones';
                if (!item.leida) {
                    const leer = document.createElement('button');
                    leer.type = 'button';
                    leer.className = 'sn-link';
                    leer.textContent = 'Marcar leída';
                    leer.setAttribute('aria-label', `Marcar como leída: ${item.titulo}`);
                    leer.addEventListener('click', async () => {
                        await accionNotificacion(`${AUTH_API_BASE}/notificaciones/${item.id}/leida`, 'PATCH');
                    });
                    acciones.appendChild(leer);
                }
                const ocultar = document.createElement('button');
                ocultar.type = 'button';
                ocultar.className = 'sn-link';
                ocultar.textContent = 'Ocultar';
                ocultar.setAttribute('aria-label', `Ocultar notificación: ${item.titulo}`);
                ocultar.addEventListener('click', async () => {
                    await accionNotificacion(`${AUTH_API_BASE}/notificaciones/${item.id}`, 'DELETE');
                });
                acciones.appendChild(ocultar);
                fila.append(encabezado, meta, texto, acciones);
                lista.appendChild(fila);
            });
        }

        async function accionNotificacion(url, method) {
            try {
                await fetchConAuth(url, { method });
                await actualizar();
            } catch (error) {
                mostrarToast('error', error.message || 'No se pudo actualizar la notificación.');
            }
        }

        function iniciarPolling() {
            if (!timer && !document.hidden) timer = window.setInterval(actualizar, 30000);
        }

        function detenerPolling() {
            if (timer) window.clearInterval(timer);
            timer = null;
        }
    }

    function crearFormulario(usuario) {
        const form = document.createElement('form');
        form.className = 'sn-form';
        const titulo = document.createElement('h2');
        titulo.textContent = usuario.rol === 'admin' ? 'Enviar notificación' : 'Escribir al administrador';
        form.appendChild(titulo);

        if (usuario.rol === 'admin') {
            const alcance = document.createElement('select');
            alcance.name = 'alcance';
            alcance.setAttribute('aria-label', 'Destinatarios');
            [
                ['todos', 'Todos los usuarios'],
                ['profesores', 'Todos los instructores'],
                ['estudiantes', 'Todos los estudiantes'],
                ['usuario', 'Un usuario concreto']
            ].forEach(([valor, etiqueta]) => {
                const opcion = document.createElement('option');
                opcion.value = valor;
                opcion.textContent = etiqueta;
                alcance.appendChild(opcion);
            });
            form.appendChild(crearCampo('Destino', alcance));

            const selectorUsuario = document.createElement('div');
            selectorUsuario.hidden = true;
            selectorUsuario.setAttribute('data-selector-usuario', '');
            const usuarioSelect = document.createElement('select');
            usuarioSelect.name = 'usuario_id';
            usuarioSelect.required = false;
            usuarioSelect.setAttribute('aria-label', 'Usuario destinatario');
            const cargando = document.createElement('option');
            cargando.value = '';
            cargando.textContent = 'Cargando usuarios...';
            usuarioSelect.appendChild(cargando);
            selectorUsuario.appendChild(crearCampo('Usuario', usuarioSelect));
            form.appendChild(selectorUsuario);
            fetchConAuth(`${AUTH_API_BASE}/usuarios`)
                .then(response => response.json())
                .then(usuarios => {
                    usuarioSelect.replaceChildren();
                    const primero = document.createElement('option');
                    primero.value = '';
                    primero.textContent = 'Selecciona un usuario';
                    usuarioSelect.appendChild(primero);
                    usuarios.forEach(item => {
                        const opcion = document.createElement('option');
                        opcion.value = String(item.id);
                        opcion.textContent = `${item.nombre} (${item.rol})`;
                        usuarioSelect.appendChild(opcion);
                    });
                })
                .catch(error => {
                    console.error('No se pudo cargar la lista de usuarios para notificar:', error);
                    usuarioSelect.replaceChildren();
                    const opcion = document.createElement('option');
                    opcion.value = '';
                    opcion.textContent = 'No se pudo cargar la lista';
                    usuarioSelect.appendChild(opcion);
                });
        } else {
            const nota = document.createElement('p');
            nota.textContent = 'Tu mensaje será enviado únicamente a los administradores.';
            form.appendChild(nota);
        }

        const tituloInput = document.createElement('input');
        tituloInput.type = 'text';
        tituloInput.name = 'titulo';
        tituloInput.maxLength = 120;
        tituloInput.required = true;
        tituloInput.autocomplete = 'off';
        form.appendChild(crearCampo('Título (máximo 120 caracteres)', tituloInput));

        const mensajeInput = document.createElement('textarea');
        mensajeInput.name = 'mensaje';
        mensajeInput.maxLength = 1000;
        mensajeInput.required = true;
        form.appendChild(crearCampo('Mensaje (máximo 1000 caracteres)', mensajeInput));

        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'sn-enviar';
        submit.textContent = 'Enviar';
        form.appendChild(submit);
        return form;
    }

    function crearCampo(etiqueta, control) {
        const label = document.createElement('label');
        label.append(document.createTextNode(etiqueta), control);
        return label;
    }

    function fechaRelativa(fecha) {
        const momento = new Date(fecha);
        if (Number.isNaN(momento.getTime())) return '';
        const segundos = Math.round((momento.getTime() - Date.now()) / 1000);
        const unidades = [
            ['year', 31536000],
            ['month', 2592000],
            ['week', 604800],
            ['day', 86400],
            ['hour', 3600],
            ['minute', 60]
        ];
        const formato = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
        for (const [unidad, cantidad] of unidades) {
            if (Math.abs(segundos) >= cantidad) return formato.format(Math.round(segundos / cantidad), unidad);
        }
        return formato.format(segundos, 'second');
    }
})();
