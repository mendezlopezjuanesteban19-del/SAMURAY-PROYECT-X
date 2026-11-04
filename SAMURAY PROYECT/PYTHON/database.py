import os

import mysql.connector


def obtener_conexion():
    """Abre una conexión nueva a MySQL (configurable por variables de entorno)."""
    try:
        return mysql.connector.connect(
            host=os.environ.get("DB_HOST", "localhost"),
            user=os.environ.get("DB_USER", "root"),
            password=os.environ.get("DB_PASSWORD", ""),
            # El script SQL crea la base de datos en minúsculas ("samuray").
            # En Linux MySQL distingue mayúsculas, por eso antes fallaba con "Samuray".
            database=os.environ.get("DB_NAME", "samuray"),
            port=int(os.environ.get("DB_PORT", "3310")),
        )
    except mysql.connector.Error as err:
        print(f"Error de conexión a MySQL: {err}")
        return None

    
