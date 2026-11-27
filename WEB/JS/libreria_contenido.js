document.addEventListener('DOMContentLoaded', cargarContenidoDeClase);

async function cargarContenidoDeClase() {
    const destino = document.body.dataset.claseDestino;
    const contenedor = document.querySelector('#media-library .grid-library');
    if (!destino || !contenedor) return;

    try {
        const respuesta = await fetch(`${AUTH_API_BASE}/contenido`);
        if (!respuesta.ok) throw new Error('No se pudo cargar el contenido de la librería.');

        const contenido = await respuesta.json();
        contenido
            .filter(item => item.clase_destino === destino)
            .forEach(item => contenedor.appendChild(crearTarjetaContenido(item)));
    } catch (error) {
        console.error('No se pudo cargar el contenido de la librería:', error);
        const mensaje = document.createElement('p');
        mensaje.className = 'library-load-error';
        mensaje.setAttribute('role', 'status');
        mensaje.textContent = 'No se pudo cargar el contenido nuevo de la librería.';
        contenedor.appendChild(mensaje);
    }
}

function crearTarjetaContenido(item) {
    const video = item.tipo_contenido === 'video';
    const tarjeta = document.createElement('article');
    tarjeta.className = 'library-card';

    const marco = document.createElement('div');
    marco.className = 'media-container';

    const medio = document.createElement(video ? 'video' : 'img');
    medio.src = resolverUrlRecurso(item.url_recurso);
    if (video) {
        medio.controls = true;
        medio.preload = 'metadata';
    } else {
        medio.alt = item.titulo || 'Contenido de la academia';
    }
    marco.appendChild(medio);

    const contenido = document.createElement('div');
    contenido.className = 'card-content';

    const insignia = document.createElement('span');
    insignia.className = video ? 'badge video-badge' : 'badge';
    insignia.textContent = video ? 'Video de clase' : 'Foto de clase';

    const titulo = document.createElement('h3');
    titulo.className = 'card-title';
    titulo.textContent = item.titulo || (video ? 'Video de clase' : 'Foto de clase');

    contenido.append(insignia, titulo);
    if (item.descripcion) {
        const descripcion = document.createElement('p');
        descripcion.className = 'card-desc';
        descripcion.textContent = item.descripcion;
        contenido.appendChild(descripcion);
    }

    tarjeta.append(marco, contenido);
    return tarjeta;
}
