/**
 * calendario_grupos.js — calendario por grupo (iniciación, kids, int/avanzado).
 * Las clases las define el administrador / tu backend (API).
 */

const clasesAgendadasPorAdmin = [
    { id: 1, titulo: 'Ensayo General Kids', fecha: '2026-09-22', horaInicio: '04:00 pm', horaFin: '05:30 pm', aula: 'Salón 1', grupo: 'kids' },
    { id: 2, titulo: 'Clase de Técnica e Iniciación', fecha: '2026-09-20', horaInicio: '06:00 pm', horaFin: '07:30 pm', aula: 'Salón Principal', grupo: 'iniciacion' },
    { id: 3, titulo: 'Montaje Coreográfico Avanzado', fecha: '2026-09-18', horaInicio: '07:00 pm', horaFin: '09:00 pm', aula: 'Salón Central', grupo: 'intermedio/avanzado' }
];

document.addEventListener('DOMContentLoaded', () => {
    crearCalendario({
        clases: clasesAgendadasPorAdmin,
        selectId: 'grupoSelect',
        filtrar: (clase, grupo) => clase.grupo === grupo
    });
});
