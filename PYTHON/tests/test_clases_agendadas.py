import unittest
from datetime import date, datetime, time, timedelta
from unittest.mock import patch

from fastapi import HTTPException

import main
from main import (
    ClaseAgendadaDatos,
    actualizar_clase_agendada,
    cancelar_clase_agendada,
    crear_clase_agendada,
)


class CursorClasesAgendadas:
    def __init__(self, clase_existente=None, conflictos=None):
        self.clase_existente = clase_existente
        self.conflictos = conflictos or []
        self.consultas = []
        self.lastrowid = 41
        self.rowcount = 1
        self._resultado = None
        self._filas = []

    def execute(self, consulta, parametros=()):
        self.consultas.append((consulta, parametros))
        if "SELECT id, nombre FROM usuarios WHERE id = %s AND rol = 'profesor'" in consulta:
            self._resultado = {"id": parametros[0], "nombre": "Instructor Uno"}
        elif "SELECT id, nombre FROM grupos WHERE id = %s" in consulta:
            self._resultado = {"id": parametros[0], "nombre": "Grupo A"}
        elif "SELECT hora, duracion_minutos" in consulta:
            self._filas = self.conflictos
        elif "SELECT COUNT(*) AS total" in consulta:
            self._resultado = {"total": 0}
        elif "FROM clases_agendadas c" in consulta:
            self._resultado = self.clase_existente
        else:
            self._resultado = None

    def fetchone(self):
        return self._resultado

    def fetchall(self):
        return self._filas

    def close(self):
        pass


class ConexionClasesAgendadas:
    def __init__(self, cursor):
        self._cursor = cursor
        self.committed = False
        self.rolled_back = False

    def cursor(self, **kwargs):
        return self._cursor

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        pass


def datos_futuros():
    fecha = date.today() + timedelta(days=3)
    return ClaseAgendadaDatos(
        instructor_id=7,
        grupo_id=12,
        fecha=fecha,
        hora=time(14, 30),
        duracion_minutos=60,
    )


class ClasesAgendadasTests(unittest.TestCase):
    def test_create_persists_schedule_and_notifies_selected_instructor(self):
        cursor = CursorClasesAgendadas()
        conexion = ConexionClasesAgendadas(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion") as notificar:
            resultado = crear_clase_agendada(datos_futuros(), {"id": 2})

        self.assertTrue(conexion.committed)
        self.assertEqual(41, resultado["id"])
        self.assertTrue(any("INSERT INTO clases_agendadas" in sql for sql, _ in cursor.consultas))
        llamada_instructor = next(
            llamada for llamada in notificar.call_args_list
            if llamada.kwargs.get("alcance") == "usuario"
        )
        self.assertEqual(7, llamada_instructor.kwargs["usuario_id"])
        self.assertIn("Grupo A", llamada_instructor.kwargs["mensaje"])

    def test_overlapping_schedule_is_rejected_and_rolled_back(self):
        datos = datos_futuros()
        cursor = CursorClasesAgendadas(
            conflictos=[{"hora": time(14, 0), "duracion_minutos": 60}]
        )
        conexion = ConexionClasesAgendadas(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion") as notificar:
            with self.assertRaises(HTTPException) as error:
                crear_clase_agendada(datos, {"id": 2})

        self.assertEqual(409, error.exception.status_code)
        self.assertTrue(conexion.rolled_back)
        self.assertFalse(conexion.committed)
        notificar.assert_not_called()

    def test_repeated_update_does_not_send_duplicate_notifications(self):
        datos = datos_futuros()
        existente = {
            "id": 41,
            "instructor_id": datos.instructor_id,
            "grupo_id": datos.grupo_id,
            "fecha": datos.fecha,
            "hora": datos.hora,
            "duracion_minutos": datos.duracion_minutos,
            "estado": "programada",
            "grupo_anterior_nombre": "Grupo A",
        }
        cursor = CursorClasesAgendadas(clase_existente=existente)
        conexion = ConexionClasesAgendadas(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion") as notificar:
            resultado = actualizar_clase_agendada(41, datos, {"id": 2})

        self.assertTrue(conexion.committed)
        self.assertIn("no se enviaron avisos duplicados", resultado["mensaje"])
        notificar.assert_not_called()

    def test_reschedule_updates_persisted_time_and_notifies_instructor(self):
        datos = datos_futuros()
        existente = {
            "id": 41,
            "instructor_id": datos.instructor_id,
            "grupo_id": datos.grupo_id,
            "fecha": datos.fecha,
            "hora": time(13, 30),
            "duracion_minutos": datos.duracion_minutos,
            "estado": "programada",
            "grupo_anterior_nombre": "Grupo A",
        }
        cursor = CursorClasesAgendadas(clase_existente=existente)
        conexion = ConexionClasesAgendadas(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion") as notificar:
            resultado = actualizar_clase_agendada(41, datos, {"id": 2})

        self.assertTrue(conexion.committed)
        self.assertTrue(any("UPDATE clases_agendadas" in sql for sql, _ in cursor.consultas))
        self.assertIn("notificaciones enviadas", resultado["mensaje"])
        self.assertTrue(any(
            llamada.kwargs.get("alcance") == "usuario"
            and llamada.kwargs.get("usuario_id") == datos.instructor_id
            and "14:30" in llamada.kwargs.get("mensaje", "")
            for llamada in notificar.call_args_list
        ))

    def test_cancellation_persists_status_and_notifies_instructor(self):
        futura = datos_futuros()
        existente = {
            "id": 41,
            "instructor_id": futura.instructor_id,
            "grupo_id": futura.grupo_id,
            "fecha": futura.fecha,
            "hora": futura.hora,
            "duracion_minutos": futura.duracion_minutos,
            "estado": "programada",
            "instructor_nombre": "Instructor Uno",
            "grupo_nombre": "Grupo A",
        }
        cursor = CursorClasesAgendadas(clase_existente=existente)
        conexion = ConexionClasesAgendadas(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion") as notificar:
            resultado = cancelar_clase_agendada(41, {"id": 2})

        self.assertTrue(conexion.committed)
        self.assertTrue(any("estado = 'cancelada'" in sql for sql, _ in cursor.consultas))
        self.assertIn("cancelada", resultado["mensaje"])
        self.assertTrue(any(
            llamada.kwargs.get("alcance") == "usuario"
            and llamada.kwargs.get("usuario_id") == futura.instructor_id
            for llamada in notificar.call_args_list
        ))

    def test_non_admin_is_rejected_by_route_dependency(self):
        ruta = next(
            ruta for ruta in main.api_router.routes
            if getattr(ruta, "path", None) == "/api/admin/clases-agendadas"
            and "POST" in getattr(ruta, "methods", set())
        )
        dependencia_rol = ruta.dependant.dependencies[0].call

        with self.assertRaises(HTTPException) as error:
            dependencia_rol({"id": 9, "rol": "estudiante"})

        self.assertEqual(403, error.exception.status_code)


if __name__ == "__main__":
    unittest.main()
