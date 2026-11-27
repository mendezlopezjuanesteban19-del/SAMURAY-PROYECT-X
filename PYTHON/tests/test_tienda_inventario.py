import unittest
from unittest.mock import patch

from fastapi import HTTPException

from main import (
    ContenidoActualizar,
    ProductoActualizar,
    RevisarSolicitudPago,
    actualizar_metadatos_contenido,
    actualizar_producto_admin,
    revisar_solicitud_pago,
)


class CursorTienda:
    def __init__(self, solicitud=None, producto=None):
        self.solicitud = solicitud
        self.producto = producto
        self.consultas = []
        self.lastrowid = 77
        self.rowcount = 1
        self._resultado = None

    def execute(self, consulta, parametros=()):
        self.consultas.append((consulta, parametros))
        if "SELECT * FROM solicitudes_pago" in consulta:
            self._resultado = self.solicitud
        elif "SELECT id, stock, activo" in consulta:
            self._resultado = self.producto
        elif "SELECT id FROM productos" in consulta or "SELECT id FROM contenido_academia" in consulta:
            self._resultado = {"id": parametros[0]}
        else:
            self._resultado = None

    def fetchone(self):
        return self._resultado

    def close(self):
        pass


class ConexionTienda:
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


class TiendaInventarioTests(unittest.TestCase):
    def test_approval_records_the_product_linked_to_the_payment(self):
        cursor = CursorTienda(
            solicitud={
                "id": 13,
                "estado": "pendiente",
                "usuario_id": 5,
                "tipo": "tienda",
                "producto_id": 29,
                "stock_reservado": 1,
                "monto": 65000,
                "metodo_pago": "transferencia",
                "correo_contacto": "estudiante@example.com",
                "referencia": "Camiseta",
            },
            producto={"id": 29, "stock": 2, "activo": 1},
        )
        conexion = ConexionTienda(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion"):
            resultado = revisar_solicitud_pago(
                13,
                RevisarSolicitudPago(estado="aprobado"),
                {"id": 1},
            )

        detalle = next(
            (parametros for consulta, parametros in cursor.consultas if "INSERT INTO detalle_ventas" in consulta),
            None,
        )
        self.assertTrue(conexion.committed)
        self.assertEqual("aprobado", resultado["estado"])
        self.assertEqual((77, 29, 65000), detalle)

    def test_rejection_releases_reserved_stock_and_clears_reservation(self):
        cursor = CursorTienda(
            solicitud={
                "id": 13,
                "estado": "pendiente",
                "usuario_id": 5,
                "tipo": "tienda",
                "producto_id": 29,
                "stock_reservado": 1,
                "monto": 65000,
                "metodo_pago": "transferencia",
                "correo_contacto": "estudiante@example.com",
                "referencia": "Camiseta",
            }
        )
        conexion = ConexionTienda(cursor)

        with patch("main.obtener_conexion", return_value=conexion), patch("main.crear_notificacion"):
            resultado = revisar_solicitud_pago(
                13,
                RevisarSolicitudPago(estado="rechazado"),
                {"id": 1},
            )

        consultas = [consulta for consulta, _ in cursor.consultas]
        self.assertTrue(conexion.committed)
        self.assertEqual("rechazado", resultado["estado"])
        self.assertTrue(any("UPDATE productos SET stock = stock + 1" in consulta for consulta in consultas))
        self.assertTrue(any("stock_reservado = 0" in consulta for consulta in consultas))

    def test_failed_approval_rolls_back_without_product_stock(self):
        cursor = CursorTienda(
            solicitud={
                "id": 13,
                "estado": "pendiente",
                "usuario_id": 5,
                "tipo": "tienda",
                "producto_id": 29,
                "stock_reservado": 0,
                "monto": 65000,
                "metodo_pago": "transferencia",
                "correo_contacto": "estudiante@example.com",
                "referencia": "Camiseta",
            },
            producto=None,
        )
        conexion = ConexionTienda(cursor)

        with patch("main.obtener_conexion", return_value=conexion):
            with self.assertRaises(HTTPException) as error:
                revisar_solicitud_pago(
                    13,
                    RevisarSolicitudPago(estado="aprobado"),
                    {"id": 1},
                )

        self.assertEqual(409, error.exception.status_code)
        self.assertTrue(conexion.rolled_back)
        self.assertFalse(conexion.committed)

    def test_admin_can_update_product_stock(self):
        cursor = CursorTienda()
        conexion = ConexionTienda(cursor)

        with patch("main.obtener_conexion", return_value=conexion):
            resultado = actualizar_producto_admin(
                29,
                ProductoActualizar(stock=8),
                {"id": 1},
            )

        update = next(
            (parametros for consulta, parametros in cursor.consultas if consulta.startswith("UPDATE productos SET")),
            None,
        )
        self.assertTrue(conexion.committed)
        self.assertEqual("Producto actualizado correctamente", resultado["mensaje"])
        self.assertEqual((8, 29), update)

    def test_admin_can_edit_library_metadata(self):
        cursor = CursorTienda()
        conexion = ConexionTienda(cursor)

        with patch("main.obtener_conexion", return_value=conexion):
            resultado = actualizar_metadatos_contenido(
                14,
                ContenidoActualizar(titulo="  Ensayo especial  ", descripcion="  Video del ensayo  "),
                {"id": 1},
            )

        update = next(
            (parametros for consulta, parametros in cursor.consultas if consulta.startswith("UPDATE contenido_academia")),
            None,
        )
        self.assertTrue(conexion.committed)
        self.assertEqual("Contenido actualizado correctamente.", resultado["mensaje"])
        self.assertEqual(("Ensayo especial", "Video del ensayo", 14), update)

    def test_library_metadata_length_is_validated_before_database_access(self):
        with patch("main.obtener_conexion") as obtener_conexion:
            with self.assertRaises(HTTPException) as error:
                actualizar_metadatos_contenido(
                    14,
                    ContenidoActualizar(titulo="x" * 151),
                    {"id": 1},
                )

        self.assertEqual(422, error.exception.status_code)
        obtener_conexion.assert_not_called()


if __name__ == "__main__":
    unittest.main()
