/**
 * calendario.js — calendario mensual reutilizable.
 *
 * crearCalendario({ clases, selectId, filtrar })
 *   clases   : arreglo de clases { fecha: 'YYYY-MM-DD', horaInicio, horaFin, titulo, ... }
 *   selectId : id del <select> que filtra (grupo o instructor)
 *   filtrar  : (clase, valorDelSelect) => boolean
 */

const NOMBRES_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function crearCalendario({ clases, selectId, filtrar }) {
    const daysGrid = document.getElementById('daysGrid');
    const monthYearText = document.getElementById('monthYearText');
    const select = document.getElementById(selectId);
    const modal = document.getElementById('classModal');
    let currentDate = new Date();

    function mostrarModal(clase) {
        setTexto('modalTitle', clase.titulo);
        setTexto('modalDate', clase.fecha);
        setTexto('modalTime', `${clase.horaInicio} a ${clase.horaFin}`);
        setTexto('modalRoom', clase.aula || 'Por definir');
        setTexto('modalGroup', clase.grupo);
        modal.style.display = 'flex';
    }

    function render() {
        daysGrid.innerHTML = '';
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const primerDia = new Date(year, month, 1).getDay();
        const ultimoDia = new Date(year, month + 1, 0).getDate();

        monthYearText.textContent = `${NOMBRES_MESES[month]} ${year}`;

        // Celdas vacías previas al primer día del mes
        for (let i = 0; i < primerDia; i++) {
            const vacia = document.createElement('div');
            vacia.classList.add('day-cell', 'empty');
            daysGrid.appendChild(vacia);
        }

        for (let dia = 1; dia <= ultimoDia; dia++) {
            const celda = document.createElement('div');
            celda.classList.add('day-cell');

            const numero = document.createElement('div');
            numero.classList.add('day-number');
            numero.textContent = dia;
            celda.appendChild(numero);

            const fecha = `${year}-${String(month + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

            clases
                .filter(c => c.fecha === fecha && filtrar(c, select.value))
                .forEach(clase => {
                    const tarjeta = document.createElement('div');
                    tarjeta.classList.add('class-card');
                    tarjeta.innerHTML = `
                        <div class="class-time">${escaparHtml(clase.horaInicio)} - ${escaparHtml(clase.horaFin)}</div>
                        <div>${escaparHtml(clase.titulo)}</div>`;
                    tarjeta.addEventListener('click', () => mostrarModal(clase));
                    celda.appendChild(tarjeta);
                });

            daysGrid.appendChild(celda);
        }
    }

    document.getElementById('prevMonth').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() - 1);
        render();
    });
    document.getElementById('nextMonth').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() + 1);
        render();
    });
    select.addEventListener('change', render);
    document.getElementById('closeModal').addEventListener('click', () => modal.style.display = 'none');
    window.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

    render();
}
