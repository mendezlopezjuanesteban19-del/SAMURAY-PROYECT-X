/**
 * calendario_instructores.js — calendario filtrado por instructor.
 * Datos simulados (respuesta típica de la API / base de datos).
 */

const clasesAgendadas = [
    { id: 101, instructorId: 1, titulo: 'clase intermedio avanzado', fecha: '2026-09-18', horaInicio: '07:00 pm', horaFin: '8:00 pm', grupo: 'intermedio/avanzado' },
    { id: 102, instructorId: 1, titulo: 'clase kids', fecha: '2026-09-22', horaInicio: '06:00 pm', horaFin: '07:00 pm', grupo: 'kids' },
    { id: 103, instructorId: 2, titulo: 'clase iniciacion', fecha: '2026-09-20', horaInicio: '08:00 pm', horaFin: '9:30 pm', grupo: 'iniciacion' }
];

document.addEventListener('DOMContentLoaded', () => {
    crearCalendario({
        clases: clasesAgendadas,
        selectId: 'instructorSelect',
        filtrar: (clase, instructorId) => clase.instructorId === parseInt(instructorId, 10)
    });
});
