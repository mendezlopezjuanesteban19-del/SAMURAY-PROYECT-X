import unittest

from main import CARPETA_FOTOS, _archivo_tipo_contenido, _ruta_archivo_foto


class FotosLocalesTests(unittest.TestCase):
    def test_jpg_requires_matching_extension_and_signature(self):
        self.assertEqual(_archivo_tipo_contenido(b"\xff\xd8\xffdata", "foto.jpg"), "imagen")
        self.assertIsNone(_archivo_tipo_contenido(b"not an image", "foto.jpg"))
        self.assertIsNone(_archivo_tipo_contenido(b"\xff\xd8\xffdata", "foto.png"))

    def test_photo_url_must_point_to_local_upload_route(self):
        self.assertEqual(
            _ruta_archivo_foto("/api/fotos/archivo.jpg"),
            CARPETA_FOTOS / "archivo.jpg",
        )
        self.assertIsNone(_ruta_archivo_foto("https://example.com/foto.jpg"))


if __name__ == "__main__":
    unittest.main()
