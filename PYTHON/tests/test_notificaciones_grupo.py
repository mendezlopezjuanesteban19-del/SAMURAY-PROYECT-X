import unittest
from unittest.mock import patch

from fastapi import HTTPException

from main import NotificacionCrear, crear_notificacion, enviar_notificacion


class CursorNotificacionesGrupo:
    def __init__(self, grupo_existe=True, miembros=None, roles=None):
        self.grupo_existe = grupo_existe
        self.miembros = miembros or []
        self.roles = roles or {}
        self.lastrowid = 42
        self.destinatarios_insertados = []
        self.notificacion_insertada = False
        self.notificacion_sql = None
        self.notificacion_parametros = None
        self._resultado = None

    def execute(self, consulta, parametros=()):
        if "SELECT id FROM grupos" in consulta:
            self._resultado = {"id": parametros[0]} if self.grupo_existe else None
        elif "SELECT usuario_id FROM grupo_miembros" in consulta:
            self._resultado = [{"usuario_id": usuario_id} for usuario_id in self.miembros]
        elif "SELECT gm.usuario_id" in consulta:
            rol_destino = parametros[1]
            self._resultado = [
                {"usuario_id": usuario_id}
                for usuario_id in self.miembros
                if self.roles.get(usuario_id, "estudiante") == rol_destino
            ]
        elif "SELECT COUNT(*) AS total" in consulta:
            self._resultado = {"total": len(self.destinatarios_insertados)}
        elif "SELECT id FROM usuarios WHERE rol = 'admin'" in consulta:
            self._resultado = [{"id": 99}]
        elif "SELECT id FROM usuarios WHERE rol = %s" in consulta:
            self._resultado = [{"id": 99}]
        elif "SELECT id FROM usuarios WHERE id = %s FOR UPDATE" in consulta:
            self._resultado = {"id": parametros[0]}
        elif "SELECT COUNT(*) AS envios" in consulta:
            self._resultado = {"envios": 0}
        elif "INSERT INTO notificaciones" in consulta:
            self.notificacion_insertada = True
            self.notificacion_sql = consulta
            self.notificacion_parametros = parametros

    def fetchone(self):
        return self._resultado

    def fetchall(self):
        return self._resultado

    def executemany(self, consulta, parametros):
        self.destinatarios_insertados.extend(parametros)

    def close(self):
        pass


class ConexionNotificacionesGrupo:
    def __init__(self, cursor):
        self._cursor = cursor
        self.committed = False

    def cursor(self, **kwargs):
        return self._cursor

    def commit(self):
        self.committed = True

    def rollback(self):
        self.committed = False

    def close(self):
        pass


class NotificacionesGrupoTests(unittest.TestCase):
    def test_group_notification_targets_current_members_in_bulk(self):
        cursor = CursorNotificacionesGrupo(miembros=[7, 11])

        notification_id = crear_notificacion(
            cursor=cursor,
            remitente_id=3,
            tipo="usuario",
            titulo="Aviso del grupo",
            mensaje="Cambio de horario",
            alcance="grupo",
            grupo_id=5,
        )

        self.assertEqual(notification_id, 42)
        self.assertTrue(cursor.notificacion_insertada)
        self.assertIn("grupo_id", cursor.notificacion_sql)
        self.assertEqual(5, cursor.notificacion_parametros[5])
        self.assertEqual([(42, 7), (42, 11)], cursor.destinatarios_insertados)

    def test_group_notification_can_be_limited_to_students(self):
        cursor = CursorNotificacionesGrupo(
            miembros=[7, 11],
            roles={7: "estudiante", 11: "profesor"},
        )

        crear_notificacion(
            cursor=cursor,
            remitente_id=3,
            tipo="usuario",
            titulo="Clase reprogramada",
            mensaje="La clase será el viernes.",
            alcance="grupo",
            grupo_id=5,
            rol_destino="estudiante",
        )

        self.assertEqual([(42, 7)], cursor.destinatarios_insertados)

    def test_admin_endpoint_returns_count_of_materialized_group_recipients(self):
        cursor = CursorNotificacionesGrupo(miembros=[7, 11])
        connection = ConexionNotificacionesGrupo(cursor)
        datos = NotificacionCrear(
            titulo="Aviso del grupo",
            mensaje="Cambio de horario",
            alcance="grupo",
            grupo_id=5,
        )

        with patch("main.obtener_conexion", return_value=connection):
            resultado = enviar_notificacion(datos, {"id": 3, "rol": "admin"})

        self.assertTrue(connection.committed)
        self.assertEqual(2, resultado["destinatarios"])
        self.assertEqual([(42, 7), (42, 11)], cursor.destinatarios_insertados)

    def test_non_admin_group_target_is_forced_to_administrators(self):
        cursor = CursorNotificacionesGrupo()
        connection = ConexionNotificacionesGrupo(cursor)
        datos = NotificacionCrear(
            titulo="Mensaje",
            mensaje="Hola",
            alcance="grupo",
            grupo_id=5,
        )

        with patch("main.obtener_conexion", return_value=connection):
            resultado = enviar_notificacion(datos, {"id": 7, "rol": "estudiante"})

        self.assertTrue(connection.committed)
        self.assertEqual("administradores", cursor.notificacion_parametros[4])
        self.assertIsNone(cursor.notificacion_parametros[5])
        self.assertEqual([(42, 99)], cursor.destinatarios_insertados)
        self.assertNotIn("destinatarios", resultado)

    def test_missing_group_is_rejected_without_creating_notification(self):
        cursor = CursorNotificacionesGrupo(grupo_existe=False)

        with self.assertRaises(HTTPException) as error:
            crear_notificacion(
                cursor=cursor,
                remitente_id=3,
                tipo="usuario",
                titulo="Aviso del grupo",
                mensaje="Cambio de horario",
                alcance="grupo",
                grupo_id=5,
            )

        self.assertEqual(404, error.exception.status_code)
        self.assertFalse(cursor.notificacion_insertada)

    def test_empty_group_is_rejected_without_creating_notification(self):
        cursor = CursorNotificacionesGrupo(miembros=[])

        with self.assertRaises(HTTPException) as error:
            crear_notificacion(
                cursor=cursor,
                remitente_id=3,
                tipo="usuario",
                titulo="Aviso del grupo",
                mensaje="Cambio de horario",
                alcance="grupo",
                grupo_id=5,
            )

        self.assertEqual(422, error.exception.status_code)
        self.assertFalse(cursor.notificacion_insertada)


if __name__ == "__main__":
    unittest.main()
