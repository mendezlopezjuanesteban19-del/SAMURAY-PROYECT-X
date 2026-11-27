import os
from pathlib import Path
from dotenv import load_dotenv
import mysql.connector

# Carga PYTHON/.env sin importar desde qué carpeta lances uvicorn
load_dotenv(Path(__file__).resolve().parent / ".env")


def obtener_conexion():
    """Abre una conexión nueva a MySQL usando las variables de entorno."""
    try:
        return mysql.connector.connect(
            host=os.environ.get("DB_HOST", "localhost"),
            user=os.environ.get("DB_USER", "root"),
            password=os.environ.get("DB_PASSWORD", ""),
            database=os.environ.get("DB_NAME", "samuray"),
            port=int(os.environ.get("DB_PORT", "3310")),
        )
    except mysql.connector.Error as err:
        print(f"Error de conexión a MySQL: {err}")
        return None