import hashlib
import hmac
import os
import random
import re
import secrets
import smtplib
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone, date, time as datetime_time
from decimal import Decimal
from enum import Enum
from typing import Literal, Optional, List, Tuple, Union
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent / ".env")
import bcrypt
import jwt
import mysql.connector
from cryptography.fernet import Fernet, InvalidToken
from fastapi import FastAPI, HTTPException, APIRouter, Depends, Header, status, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.background import BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr

from database import obtener_conexion as _abrir_conexion


# ==================== CONFIGURACIÓN GENERAL ====================

app = FastAPI(title="Samuray Project API")

# Orígenes permitidos (Live Server u otro servidor local). Se pueden añadir más
# con la variable de entorno CORS_ORIGINS separada por comas.
ORIGENES_PERMITIDOS = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    *[o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()],
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGENES_PERMITIDOS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def limitar_subida_musica(request: Request, call_next):
    if request.url.path == "/api/musica/canciones/archivo":
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                supera_limite = int(content_length) > 51 * 1024 * 1024
            except ValueError:
                return JSONResponse(status_code=400, content={"detail": "Content-Length no válido."})
            if supera_limite:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "La solicitud de música no debe superar 51 MB."}
                )
    return await call_next(request)


api_router = APIRouter(prefix="/api")

# Precios oficiales de cada plan: el servidor NO confía en el monto que envía el navegador.
PRECIOS_PLANES = {
    "INICIACIÓN": 75000,
    "INT / AVANZADO": 118000,
    "KIDS": 15000,
}



# ==================== BASE DE DATOS ====================

def obtener_conexion():
    """Conexión a MySQL o error 500 si no está disponible."""
    conexion = _abrir_conexion()
    if not conexion:
        raise HTTPException(status_code=500, detail="Error de conexión a la base de datos")
    return conexion


def serializar(fila: dict) -> dict:
    """Convierte fechas y Decimals a tipos que JSON entiende."""
    for clave, valor in fila.items():
        if isinstance(valor, (date, datetime)):
            fila[clave] = valor.isoformat()
        elif isinstance(valor, Decimal):
            fila[clave] = float(valor)
        elif isinstance(valor, timedelta):  # columnas TIME
            fila[clave] = str(valor)
    return fila


def _texto_notificacion_seguro(valor: str) -> str:
    """Redacta secuencias numéricas largas que podrían ser cuentas o documentos."""
    return re.sub(r"(?<!\w)(?:\d[\s.-]?){6,}\d(?!\w)", "[dato oculto]", valor)


def crear_notificacion(
    cursor,
    remitente_id: Optional[int],
    tipo: str,
    titulo: str,
    mensaje: str,
    alcance: str,
    rol_destino: Optional[str] = None,
    usuario_id: Optional[int] = None,
    grupo_id: Optional[int] = None,
    prioridad: str = "normal",
    caduca_en: Optional[datetime] = None,
) -> int:
    """Crea una notificación y materializa sus destinatarios en una sola inserción."""
    filtros = {
        "todos": None,
        "profesores": "profesor",
        "estudiantes": "estudiante",
        "administradores": "admin",
    }
    if alcance == "usuario":
        if usuario_id is None:
            raise HTTPException(status_code=422, detail="Debes indicar el usuario destinatario.")
        destinatarios = [usuario_id]
        cursor.execute("SELECT id FROM usuarios WHERE id = %s", (usuario_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró el usuario destinatario.")
    elif alcance == "grupo":
        if grupo_id is None:
            raise HTTPException(status_code=422, detail="Debes seleccionar un grupo destinatario.")
        cursor.execute("SELECT id FROM grupos WHERE id = %s", (grupo_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró el grupo destinatario.")
        if rol_destino:
            cursor.execute(
                """
                SELECT gm.usuario_id
                FROM grupo_miembros gm
                JOIN usuarios u ON u.id = gm.usuario_id
                WHERE gm.grupo_id = %s AND u.rol = %s
                ORDER BY gm.usuario_id
                """,
                (grupo_id, rol_destino),
            )
        else:
            cursor.execute(
                "SELECT usuario_id FROM grupo_miembros WHERE grupo_id = %s ORDER BY usuario_id",
                (grupo_id,),
            )
        destinatarios = [fila["usuario_id"] for fila in cursor.fetchall()]
        if not destinatarios:
            raise HTTPException(status_code=422, detail="No se puede enviar a un grupo sin miembros.")
    elif alcance in filtros:
        rol = filtros[alcance]
        if rol:
            cursor.execute("SELECT id FROM usuarios WHERE rol = %s", (rol,))
        else:
            cursor.execute("SELECT id FROM usuarios")
        destinatarios = [fila["id"] for fila in cursor.fetchall()]
    else:
        raise HTTPException(status_code=500, detail="El alcance de la notificación no es válido.")

    titulo_seguro = _texto_notificacion_seguro(titulo.strip())
    mensaje_seguro = _texto_notificacion_seguro(mensaje.strip())
    cursor.execute(
        """
        INSERT INTO notificaciones
            (remitente_id, tipo, titulo, mensaje, alcance, grupo_id, rol_destino, prioridad, caduca_en)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            remitente_id, tipo, titulo_seguro, mensaje_seguro, alcance, grupo_id if alcance == "grupo" else None,
            rol_destino, prioridad, caduca_en
        )
    )
    notificacion_id = cursor.lastrowid
    if destinatarios:
        cursor.executemany(
            """
            INSERT INTO notificaciones_destinatarios (notificacion_id, usuario_id)
            VALUES (%s, %s)
            """,
            [(notificacion_id, destinatario_id) for destinatario_id in destinatarios]
        )
    return notificacion_id


# ==================== JWT Y AUTENTICACIÓN ====================

JWT_SECRET = os.environ.get("JWT_SECRET", "cambia-esta-clave-secreta-en-produccion")
JWT_ALGORITHM = "HS256"
JWT_EXPIRACION_HORAS = 12


class RolEnum(str, Enum):
    ADMIN = "admin"
    PROFESOR = "profesor"
    ESTUDIANTE = "estudiante"


def cifrar_contraseña(contraseña: str) -> str:
    return bcrypt.hashpw(contraseña.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def contraseña_valida(contraseña: str, guardada: str) -> bool:
    """Valida contra bcrypt. Si la cuenta es antigua (texto plano) también la acepta."""
    if guardada and guardada.startswith("$2"):
        try:
            return bcrypt.checkpw(contraseña.encode("utf-8"), guardada.encode("utf-8"))
        except ValueError:
            return False
    return guardada == contraseña


def crear_token(usuario: dict) -> str:
    ahora = datetime.now(timezone.utc)
    payload = {
        "sub": str(usuario["id"]),
        "nombre": usuario["nombre"],
        "email": usuario["email"],
        "rol": usuario["rol"],
        "exp": ahora + timedelta(hours=JWT_EXPIRACION_HORAS),
        "iat": ahora,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def obtener_usuario_actual(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token no proporcionado. Inicia sesión.")

    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="La sesión expiró, inicia sesión de nuevo.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token inválido.")

    return {
        "id": int(payload["sub"]),
        "nombre": payload.get("nombre"),
        "email": payload.get("email"),
        "rol": payload.get("rol"),
    }


def requiere_rol(*roles_permitidos: str):
    def dependencia(usuario_actual: dict = Depends(obtener_usuario_actual)) -> dict:
        if usuario_actual["rol"] not in roles_permitidos:
            raise HTTPException(
                status_code=403,
                detail="No tienes permisos para acceder a este recurso."
            )
        return usuario_actual
    return dependencia


def verificar_propietario_o_admin(usuario_id: int, usuario_actual: dict):
    if usuario_actual["rol"] != RolEnum.ADMIN.value and usuario_actual["id"] != usuario_id:
        raise HTTPException(status_code=403, detail="No tienes permiso sobre este usuario.")


def _fernet_datos_pago() -> Fernet:
    clave = os.environ.get("PAYMENT_DATA_ENCRYPTION_KEY", "").strip()
    if not clave:
        raise HTTPException(
            status_code=503,
            detail="Falta configurar PAYMENT_DATA_ENCRYPTION_KEY en el servidor."
        )
    try:
        return Fernet(clave.encode("ascii"))
    except (ValueError, UnicodeEncodeError):
        raise HTTPException(status_code=500, detail="La clave de cifrado de pagos no es válida.")


def _cifrar_dato_pago(valor: str) -> str:
    return _fernet_datos_pago().encrypt(valor.encode("utf-8")).decode("ascii")


def _descifrar_dato_pago(valor: str) -> str:
    try:
        return _fernet_datos_pago().decrypt(valor.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeEncodeError):
        raise HTTPException(status_code=500, detail="No se pudo descifrar la información de pago.")


def _validar_cuenta_pago(datos: "CuentaPagoRequest"):
    if not datos.numero_cuenta.strip() or len(datos.numero_cuenta.strip()) > 100:
        raise HTTPException(status_code=500, detail="El número de cuenta es obligatorio y no debe exceder 100 caracteres.")
    if not datos.titular.strip() or len(datos.titular.strip()) > 150:
        raise HTTPException(status_code=500, detail="El nombre del titular es obligatorio.")
    if not datos.documento.strip() or len(datos.documento.strip()) > 40:
        raise HTTPException(status_code=500, detail="El documento del titular es obligatorio.")
    numero = "".join(c for c in datos.numero_cuenta if c not in " -")
    if not numero.isdigit():
        raise HTTPException(status_code=500, detail="El número solo debe contener dígitos (se permiten espacios o guiones).")
    if datos.metodo == "Nequi" and not (len(numero) == 10 and numero.startswith("3")):
        raise HTTPException(status_code=500, detail="El celular de Nequi debe tener 10 dígitos y empezar por 3.")
    if datos.metodo == "Transferencia":
        if not (datos.banco or "").strip():
            raise HTTPException(status_code=500, detail="Indica el banco para una transferencia bancaria.")
        if not 6 <= len(numero) <= 20:
            raise HTTPException(status_code=500, detail="El número de cuenta debe tener entre 6 y 20 dígitos.")


def _serializar_cuenta_admin(fila: dict) -> dict:
    fila["numero_cuenta"] = _descifrar_dato_pago(fila.pop("numero_cuenta_cifrado"))
    fila["documento"] = _descifrar_dato_pago(fila.pop("documento_cifrado"))
    fila["titular"] = _descifrar_dato_pago(fila.pop("titular_cifrado"))
    return fila

# ==================== MODELOS PYDANTIC ====================

class UsuarioCrear(BaseModel):
    nombre: str
    correo: str
    telefono: Optional[str] = None
    contraseña: str
    rol: RolEnum
    codigo_acceso: Optional[str] = None

class PerfilActualizar(BaseModel):
    nombre: str
    correo: EmailStr
    telefono: Optional[str] = None
    contraseña: Optional[str] = None


class LoginRequest(BaseModel):
    correo: str
    contraseña: str


class GrupoActualizar(BaseModel):
    nombre: Optional[str] = None
    descripcion: Optional[str] = None


class AsignarMiembros(BaseModel):
    usuario_ids: List[int]


class CuentaPagoRequest(BaseModel):
    metodo: Literal["Nequi", "Transferencia"]
    banco: Optional[str] = None
    tipo_cuenta: Optional[str] = None
    numero_cuenta: str
    titular: str
    documento: str
    instrucciones: Optional[str] = None
    activa: bool = True


class RevisarSolicitudPago(BaseModel):
    estado: Literal["aprobado", "rechazado"]
    observacion: Optional[str] = None


class NotificacionCrear(BaseModel):
    titulo: str
    mensaje: str
    alcance: Optional[str] = None
    usuario_id: Optional[int] = None
    grupo_id: Optional[int] = None
    prioridad: Literal["baja", "normal", "alta"] = "normal"
    caduca_en: Optional[datetime] = None


class ClaseAgendadaDatos(BaseModel):
    instructor_id: int
    grupo_id: int
    fecha: date
    hora: datetime_time
    duracion_minutos: int = 60


class CancionUrlRequest(BaseModel):
    titulo: str
    artista: Optional[str] = None
    url: str


class PlaylistCrearRequest(BaseModel):
    nombre: str


class PlaylistAgregarCancionRequest(BaseModel):
    cancion_id: int


class ContenidoCrear(BaseModel):
    tipo_contenido: Literal["imagen", "video"]
    url_recurso: str
    titulo: Optional[str] = None
    descripcion: Optional[str] = None
    clase_destino: Optional[Literal[
        "clasesiniciacion.html",
        "clasesint_avanzado.html",
        "clasesprogramadas.html",
    ]] = None


class ContenidoActualizar(BaseModel):
    titulo: Optional[str] = None
    descripcion: Optional[str] = None
    clase_destino: Optional[Literal[
        "clasesiniciacion.html",
        "clasesint_avanzado.html",
        "clasesprogramadas.html",
    ]] = None


class ProductoActualizar(BaseModel):
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    precio: Optional[Decimal] = None
    stock: Optional[int] = None
    categoria: Optional[str] = None
    activo: Optional[bool] = None

# ==================== AUTENTICACIÓN Y USUARIOS ====================

@api_router.post("/login/")
def login(datos: LoginRequest):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        correo = datos.correo.strip().lower()
        cursor.execute("SELECT * FROM usuarios WHERE LOWER(email) = %s", (correo,))
        usuario = cursor.fetchone()

        if not usuario or not contraseña_valida(datos.contraseña, usuario["contrasena"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Correo o contraseña incorrectos"
            )

        # Cuenta antigua con contraseña en texto plano: se actualiza a bcrypt al entrar.
        if not usuario["contrasena"].startswith("$2"):
            cursor.execute(
                "UPDATE usuarios SET contrasena = %s WHERE id = %s",
                (cifrar_contraseña(datos.contraseña), usuario["id"])
            )
            conexion.commit()

        JWT_TOKEN = crear_token({
            "id": usuario["id"],
            "nombre": usuario["nombre"],
            "email": usuario["email"],
            "rol": usuario["rol"],
        })

        return {
            "token": JWT_TOKEN,
            "usuario": {
                "id": usuario["id"],
                "nombre": usuario["nombre"],
                "email": usuario["email"],
                "correo": usuario["email"],
                "rol": usuario["rol"],
            }
        }
    except mysql.connector.Error as err:
        print(f"Error MySQL en Login: {err}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error de base de datos: {err.msg}"
        )
    finally:
        cursor.close()
        conexion.close()


MAX_PROFESORES = int(os.environ.get("MAX_PROFESORES", "50"))


def _insertar_usuario(usuario: UsuarioCrear) -> int:
    if len(usuario.contraseña) < 6:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="La contraseña debe tener al menos 6 caracteres."
        )

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        usuario.nombre = usuario.nombre.strip()
        usuario.correo = usuario.correo.strip().lower()
        usuario.telefono = usuario.telefono.strip() if usuario.telefono else None

        # NUEVO: límite de profesores
        if usuario.rol == RolEnum.PROFESOR:
            cursor.execute("SELECT COUNT(*) FROM usuarios WHERE rol = 'profesor'")
            if cursor.fetchone()[0] >= MAX_PROFESORES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Se alcanzó el máximo de {MAX_PROFESORES} profesores registrados."
                )

        cursor.execute(
            """
            INSERT INTO usuarios (nombre, email, telefono, contrasena, rol)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                usuario.nombre,
                usuario.correo,
                usuario.telefono,
                cifrar_contraseña(usuario.contraseña),
                usuario.rol.value,
            )
        )
        conexion.commit()
        return cursor.lastrowid
    except mysql.connector.IntegrityError:
        conexion.rollback()
        raise HTTPException(status_code=409, detail="Ya existe un usuario con ese correo.")
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al guardar usuario: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


def _hay_admins() -> bool:
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("SELECT COUNT(*) FROM usuarios WHERE rol = 'admin'")
        return cursor.fetchone()[0] > 0
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/registro/")
def registrar_usuario(usuario: UsuarioCrear, tareas: BackgroundTasks):
    if usuario.rol in (RolEnum.PROFESOR, RolEnum.ADMIN):
        esperado = os.environ.get(
            "CODIGO_ADMIN" if usuario.rol == RolEnum.ADMIN else "CODIGO_PROFESOR"
        )
        recibido = usuario.codigo_acceso or ""
        if not esperado or not hmac.compare_digest(esperado, recibido):
            raise HTTPException(
                status_code=403,
                detail="Código de acceso inválido para ese rol."
            )
    id_creado = _insertar_usuario(usuario)
    tareas.add_task(_enviar_bienvenida, usuario.correo, usuario.nombre, usuario.rol.value)
    return {"mensaje": f"Cuenta de {usuario.rol.value} creada correctamente", "id": id_creado}


@api_router.post("/usuarios/")
def crear_usuario(
    usuario: UsuarioCrear,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    id_creado = _insertar_usuario(usuario)
    return {"mensaje": f"Cuenta de {usuario.rol.value} creada correctamente", "id": id_creado}


@api_router.post("/usuarios/staff")
def crear_usuario_staff(
    usuario: UsuarioCrear,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    id_creado = _insertar_usuario(usuario)
    return {"mensaje": f"Cuenta de {usuario.rol.value} creada correctamente", "id": id_creado}


@api_router.get("/usuarios")
def listar_usuarios(usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, nombre, email, telefono, rol FROM usuarios ORDER BY nombre")
        return cursor.fetchall()
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/perfil")
def obtener_perfil(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT id, nombre, email, telefono, rol FROM usuarios WHERE id = %s",
            (usuario_actual["id"],)
        )
        usuario = cursor.fetchone()
        if not usuario:
            raise HTTPException(status_code=404, detail="Usuario no encontrado.")
        return usuario
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/perfil")
def actualizar_perfil(
    datos: PerfilActualizar,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    nombre = datos.nombre.strip()
    if not nombre:
        raise HTTPException(status_code=422, detail="El nombre es obligatorio.")

    correo = str(datos.correo).strip().lower()
    telefono = datos.telefono.strip() if datos.telefono else None
    nueva_contraseña = datos.contraseña.strip() if datos.contraseña else None

    if nueva_contraseña and len(nueva_contraseña) < 6:
        raise HTTPException(
            status_code=422,
            detail="La contraseña debe tener al menos 6 caracteres."
        )

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT id FROM usuarios WHERE LOWER(email) = %s AND id <> %s",
            (correo, usuario_actual["id"])
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Ya existe una cuenta con ese correo."
            )

        if nueva_contraseña:
            cursor.execute(
                """
                UPDATE usuarios
                SET nombre = %s, email = %s, telefono = %s, contrasena = %s
                WHERE id = %s
                """,
                (
                    nombre,
                    correo,
                    telefono,
                    cifrar_contraseña(nueva_contraseña),
                    usuario_actual["id"]
                )
            )
        else:
            cursor.execute(
                """
                UPDATE usuarios
                SET nombre = %s, email = %s, telefono = %s
                WHERE id = %s
                """,
                (nombre, correo, telefono, usuario_actual["id"])
            )

        if cursor.rowcount == 0:
            cursor.execute("SELECT id FROM usuarios WHERE id = %s", (usuario_actual["id"],))
            if not cursor.fetchone():
                raise HTTPException(status_code=404, detail="Usuario no encontrado.")
        conexion.commit()

        cursor.execute(
            "SELECT id, nombre, email, telefono, rol FROM usuarios WHERE id = %s",
            (usuario_actual["id"],)
        )
        usuario = cursor.fetchone()
        usuario["correo"] = usuario["email"]
        return {"token": crear_token(usuario), "usuario": usuario}
    except mysql.connector.IntegrityError:
        conexion.rollback()
        raise HTTPException(status_code=409, detail="Ya existe una cuenta con ese correo.")
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al actualizar el perfil: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== CUENTAS DE PAGO Y TRANSFERENCIAS ====================

CARPETA_COMPROBANTES_PAGO = Path(__file__).resolve().parent / "private_uploads" / "payment_receipts"
MAX_COMPROBANTE_BYTES = 5 * 1024 * 1024
FIRMAS_COMPROBANTES = {
    b"%PDF-": (".pdf", "application/pdf"),
    b"\x89PNG\r\n\x1a\n": (".png", "image/png"),
    b"\xff\xd8\xff": (".jpg", "image/jpeg"),
}


@api_router.get("/metodos-pago")
def listar_metodos_pago(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, metodo, banco, tipo_cuenta, numero_cuenta_cifrado,
                   titular_cifrado, instrucciones
            FROM cuentas_pago
            WHERE activa = 1
            ORDER BY metodo, id
            """
        )
        cuentas = cursor.fetchall()
        return [
            {
                "id": cuenta["id"],
                "metodo": cuenta["metodo"],
                "banco": cuenta["banco"],
                "tipo_cuenta": cuenta["tipo_cuenta"],
                "numero_cuenta": _descifrar_dato_pago(cuenta["numero_cuenta_cifrado"]),
                "titular": _descifrar_dato_pago(cuenta["titular_cifrado"]),
                "instrucciones": cuenta["instrucciones"],
            }
            for cuenta in cuentas
        ]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar métodos de pago: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/admin/cuentas-pago")
def listar_cuentas_pago_admin(
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, metodo, banco, tipo_cuenta, numero_cuenta_cifrado,
                   titular_cifrado, documento_cifrado, instrucciones, activa
            FROM cuentas_pago
            WHERE admin_id = %s
            ORDER BY id DESC
            """,
            (usuario_actual["id"],)
        )
        return [_serializar_cuenta_admin(cuenta) for cuenta in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar cuentas de pago: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/admin/cuentas-pago", status_code=201)
def crear_cuenta_pago(
    datos: CuentaPagoRequest,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    _validar_cuenta_pago(datos)
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO cuentas_pago
                (admin_id, metodo, banco, tipo_cuenta, numero_cuenta_cifrado,
                 titular_cifrado, documento_cifrado, instrucciones, activa)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                usuario_actual["id"], datos.metodo, (datos.banco or "").strip() or None,
                (datos.tipo_cuenta or "").strip() or None,
                _cifrar_dato_pago("".join(c for c in datos.numero_cuenta if c not in " -")),
                _cifrar_dato_pago(datos.titular.strip()),
                _cifrar_dato_pago(datos.documento.strip()),
                (datos.instrucciones or "").strip() or None, datos.activa
            )
        )
        conexion.commit()
        return {"id": cursor.lastrowid, "mensaje": "Cuenta de pago creada."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al guardar la cuenta: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/admin/cuentas-pago/{cuenta_id}")
def actualizar_cuenta_pago(
    cuenta_id: int,
    datos: CuentaPagoRequest,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    _validar_cuenta_pago(datos)
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "SELECT id FROM cuentas_pago WHERE id = %s AND admin_id = %s",
            (cuenta_id, usuario_actual["id"])
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró la cuenta de pago.")
        cursor.execute(
            """
            UPDATE cuentas_pago
            SET metodo = %s, banco = %s, tipo_cuenta = %s,
                numero_cuenta_cifrado = %s, titular_cifrado = %s,
                documento_cifrado = %s, instrucciones = %s, activa = %s
            WHERE id = %s AND admin_id = %s
            """,
            (
                datos.metodo, (datos.banco or "").strip() or None,
                (datos.tipo_cuenta or "").strip() or None,
                _cifrar_dato_pago("".join(c for c in datos.numero_cuenta if c not in " -")),
                _cifrar_dato_pago(datos.titular.strip()),
                _cifrar_dato_pago(datos.documento.strip()),
                (datos.instrucciones or "").strip() or None, datos.activa,
                cuenta_id, usuario_actual["id"]
            )
        )
        conexion.commit()
        return {"mensaje": "Cuenta de pago actualizada."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al actualizar la cuenta: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/admin/cuentas-pago/{cuenta_id}")
def desactivar_cuenta_pago(
    cuenta_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "UPDATE cuentas_pago SET activa = 0 WHERE id = %s AND admin_id = %s",
            (cuenta_id, usuario_actual["id"])
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="No se encontró la cuenta de pago.")
        conexion.commit()
        return {"mensaje": "Cuenta desactivada; los pagos anteriores se conservan."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al desactivar la cuenta: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/pagos-transferencia", status_code=201)
async def crear_solicitud_pago(
    tipo: Literal["inscripcion", "tienda"] = Form(...),
    referencia: str = Form(...),
    cuenta_pago_id: int = Form(...),
    producto_id: Optional[int] = Form(None),
    comprobante: UploadFile = File(...),
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    referencia = referencia.strip()
    if not referencia or len(referencia) > 150:
        raise HTTPException(status_code=422, detail="La referencia del pago no es válida.")

    if tipo == "inscripcion":
        if referencia not in PRECIOS_PLANES:
            raise HTTPException(status_code=422, detail="El plan seleccionado no existe.")
        monto = PRECIOS_PLANES[referencia]
    else:
        if producto_id is not None and producto_id < 1:
            raise HTTPException(status_code=422, detail="El producto seleccionado no es válido.")
        monto = None

    contenido = await comprobante.read(MAX_COMPROBANTE_BYTES + 1)
    if len(contenido) > MAX_COMPROBANTE_BYTES:
        raise HTTPException(status_code=413, detail="El comprobante no debe superar 5 MB.")
    firma = next(
        ((extension, tipo_mime) for prefijo, (extension, tipo_mime) in FIRMAS_COMPROBANTES.items()
         if contenido.startswith(prefijo)),
        None
    )
    if not firma:
        raise HTTPException(status_code=415, detail="El comprobante debe ser PDF, PNG o JPG.")

    extension, _ = firma
    nombre_archivo = f"{secrets.token_hex(24)}{extension}.enc"
    ruta_comprobante = CARPETA_COMPROBANTES_PAGO / nombre_archivo
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT metodo FROM cuentas_pago WHERE id = %s AND activa = 1",
            (cuenta_pago_id,)
        )
        cuenta = cursor.fetchone()
        if not cuenta:
            raise HTTPException(status_code=409, detail="El método de pago ya no está disponible.")

        if tipo == "inscripcion":
            existente = _plan_activo(cursor, usuario_actual["id"])
            if existente:
                raise HTTPException(status_code=409, detail=f"Ya tienes una inscripción en {existente['plan_nombre']}.")
            cursor.execute(
                """
                SELECT id FROM solicitudes_pago
                WHERE usuario_id = %s AND tipo = %s AND referencia = %s AND estado = 'pendiente'
                LIMIT 1
                """,
                (usuario_actual["id"], tipo, referencia)
            )
        else:
            if producto_id is not None:
                cursor.execute(
                    """
                    SELECT id, nombre, precio, stock, activo
                    FROM productos
                    WHERE id = %s
                    FOR UPDATE
                    """,
                    (producto_id,),
                )
                producto = cursor.fetchone()
            else:
                cursor.execute(
                    """
                    SELECT id, nombre, precio, stock, activo
                    FROM productos
                    WHERE nombre = %s
                    ORDER BY id
                    LIMIT 2
                    FOR UPDATE
                    """,
                    (referencia,),
                )
                productos_encontrados = cursor.fetchall()
                if len(productos_encontrados) > 1:
                    raise HTTPException(
                        status_code=409,
                        detail="Hay varios productos con ese nombre. Actualiza la tienda e inténtalo de nuevo.",
                    )
                producto = productos_encontrados[0] if productos_encontrados else None
            if not producto:
                raise HTTPException(status_code=404, detail="El producto seleccionado ya no existe.")
            if not producto["activo"]:
                raise HTTPException(status_code=409, detail="El producto ya no está disponible.")
            if producto["stock"] < 1:
                raise HTTPException(status_code=409, detail="No hay unidades disponibles de este producto.")

            producto_id = producto["id"]
            referencia = producto["nombre"]
            monto = producto["precio"]
            cursor.execute(
                """
                SELECT id FROM solicitudes_pago
                WHERE usuario_id = %s AND tipo = 'tienda' AND estado = 'pendiente'
                  AND (producto_id = %s OR (producto_id IS NULL AND referencia = %s))
                LIMIT 1
                """,
                (usuario_actual["id"], producto_id, referencia),
            )
        if cursor.fetchone():
            raise HTTPException(status_code=409, detail="Ya existe un pago pendiente para esta compra o inscripción.")

        stock_reservado = tipo == "tienda"
        if stock_reservado:
            cursor.execute(
                """
                UPDATE productos
                SET stock = stock - 1
                WHERE id = %s AND activo = 1 AND stock > 0
                """,
                (producto_id,),
            )
            if cursor.rowcount != 1:
                raise HTTPException(status_code=409, detail="El stock cambió. Actualiza la tienda e inténtalo de nuevo.")

        cursor.execute(
            "SELECT email FROM usuarios WHERE id = %s",
            (usuario_actual["id"],)
        )
        usuario = cursor.fetchone()
        if not usuario:
            raise HTTPException(status_code=404, detail="No se encontró el usuario.")

        try:
            CARPETA_COMPROBANTES_PAGO.mkdir(parents=True, exist_ok=True)
            ruta_comprobante.write_bytes(_fernet_datos_pago().encrypt(contenido))
        except OSError:
            raise HTTPException(status_code=500, detail="No se pudo guardar el comprobante.")

        cursor.execute(
            """
            INSERT INTO solicitudes_pago
                (usuario_id, cuenta_pago_id, producto_id, stock_reservado, tipo, referencia,
                 monto, metodo_pago, correo_contacto, comprobante_archivo, estado)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'pendiente')
            """,
            (
                usuario_actual["id"], cuenta_pago_id, producto_id if tipo == "tienda" else None,
                stock_reservado, tipo, referencia, monto, cuenta["metodo"],
                usuario["email"], nombre_archivo
            )
        )
        solicitud_id = cursor.lastrowid
        crear_notificacion(
            cursor=cursor,
            remitente_id=usuario_actual["id"],
            tipo="sistema",
            titulo="Nuevo comprobante de pago",
            mensaje="Se recibió un comprobante de pago y está pendiente de revisión.",
            alcance="administradores",
            rol_destino=RolEnum.ADMIN.value,
            prioridad="normal",
        )
        conexion.commit()
        return {
            "id": solicitud_id,
            "estado": "pendiente",
            "monto": monto,
            "mensaje": "Comprobante recibido. El pago quedará pendiente hasta que un administrador lo verifique."
        }
    except mysql.connector.Error as err:
        conexion.rollback()
        try:
            ruta_comprobante.unlink()
        except FileNotFoundError:
            pass
        raise HTTPException(status_code=500, detail=f"Error al registrar el pago: {err.msg}")
    except HTTPException:
        conexion.rollback()
        try:
            ruta_comprobante.unlink()
        except FileNotFoundError:
            pass
        raise
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/admin/solicitudes-pago")
def listar_solicitudes_pago_admin(
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT s.id, s.usuario_id, u.nombre AS usuario, s.tipo, s.referencia,
                   s.monto, s.metodo_pago, s.correo_contacto, s.estado,
                   s.observacion, s.num_factura, s.fecha_creacion,
                   c.banco
            FROM solicitudes_pago s
            JOIN usuarios u ON u.id = s.usuario_id
            JOIN cuentas_pago c ON c.id = s.cuenta_pago_id
            WHERE s.estado = 'pendiente'
            ORDER BY s.fecha_creacion ASC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar pagos pendientes: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/mis-solicitudes-pago")
def listar_mis_solicitudes_pago(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, tipo, referencia, monto, metodo_pago, estado,
                   observacion, num_factura, fecha_creacion, fecha_revision
            FROM solicitudes_pago
            WHERE usuario_id = %s
            ORDER BY fecha_creacion DESC
            LIMIT 20
            """,
            (usuario_actual["id"],)
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar tus pagos: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/admin/solicitudes-pago/{solicitud_id}/comprobante")
def descargar_comprobante_pago(
    solicitud_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "SELECT comprobante_archivo FROM solicitudes_pago WHERE id = %s",
            (solicitud_id,)
        )
        fila = cursor.fetchone()
        if not fila:
            raise HTTPException(status_code=404, detail="No se encontró el comprobante.")
        nombre_archivo = Path(fila[0]).name
        ruta = CARPETA_COMPROBANTES_PAGO / nombre_archivo
        if not ruta.is_file():
            raise HTTPException(status_code=404, detail="El archivo del comprobante no está disponible.")
        extension = Path(ruta.stem).suffix.lower()
        tipos_mime = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg"}
        if extension not in tipos_mime:
            raise HTTPException(status_code=500, detail="El archivo del comprobante tiene un formato no válido.")
        try:
            contenido = _fernet_datos_pago().decrypt(ruta.read_bytes())
        except InvalidToken:
            raise HTTPException(status_code=500, detail="No se pudo descifrar el comprobante.")
        return Response(
            content=contenido,
            media_type=tipos_mime[extension],
            headers={"Content-Disposition": f'attachment; filename="comprobante-{solicitud_id}{extension}"'}
        )
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al buscar el comprobante: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.patch("/admin/solicitudes-pago/{solicitud_id}")
def revisar_solicitud_pago(
    solicitud_id: int,
    datos: RevisarSolicitudPago,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    observacion = (datos.observacion or "").strip() or None
    if observacion and len(observacion) > 500:
        raise HTTPException(status_code=422, detail="La observación no debe exceder 500 caracteres.")

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT * FROM solicitudes_pago WHERE id = %s FOR UPDATE",
            (solicitud_id,)
        )
        solicitud = cursor.fetchone()
        if not solicitud:
            raise HTTPException(status_code=404, detail="No se encontró la solicitud de pago.")
        if solicitud["estado"] != "pendiente":
            raise HTTPException(status_code=409, detail="Esta solicitud ya fue revisada.")

        num_factura = None
        ahora = datetime.now()
        if datos.estado == "aprobado":
            num_factura = f"{'FAC' if solicitud['tipo'] == 'inscripcion' else 'TIE'}-{random.randint(100000, 999999)}"
            if solicitud["tipo"] == "inscripcion":
                existente = _plan_activo(cursor, solicitud["usuario_id"])
                if existente:
                    raise HTTPException(
                        status_code=409,
                        detail=f"El usuario ya tiene una inscripción activa en {existente['plan_nombre']}."
                    )
                cursor.execute(
                    """
                    INSERT INTO inscripciones
                        (usuario_id, num_factura, plan_nombre, nombre_clase, monto,
                         metodo_pago, fecha_pago, estado_pago)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, 'APROBADO')
                    """,
                    (
                        solicitud["usuario_id"], num_factura, solicitud["referencia"],
                        solicitud["referencia"], solicitud["monto"],
                        solicitud["metodo_pago"], ahora
                    )
                )
            else:
                producto_id_solicitud = solicitud.get("producto_id")
                if producto_id_solicitud is not None:
                    cursor.execute(
                        """
                        SELECT id, stock, activo
                        FROM productos
                        WHERE id = %s
                        FOR UPDATE
                        """,
                        (producto_id_solicitud,),
                    )
                    producto = cursor.fetchone()
                else:
                    cursor.execute(
                        """
                        SELECT id, stock, activo
                        FROM productos
                        WHERE nombre = %s
                        ORDER BY id
                        LIMIT 2
                        FOR UPDATE
                        """,
                        (solicitud["referencia"],),
                    )
                    productos_encontrados = cursor.fetchall()
                    if len(productos_encontrados) > 1:
                        raise HTTPException(
                            status_code=409,
                            detail="No se puede asociar esta solicitud a un único producto. Revisa el catálogo.",
                        )
                    producto = productos_encontrados[0] if productos_encontrados else None
                    producto_id_solicitud = producto["id"] if producto else None

                if not producto:
                    raise HTTPException(
                        status_code=409,
                        detail="El producto de esta solicitud ya no existe; no se puede aprobar el pago.",
                    )
                if not solicitud.get("stock_reservado"):
                    if not producto["activo"]:
                        raise HTTPException(
                            status_code=409,
                            detail="El producto está inactivo y esta solicitud no tiene stock reservado.",
                        )
                    if producto["stock"] < 1:
                        raise HTTPException(
                            status_code=409,
                            detail="No hay stock disponible para aprobar esta compra.",
                        )
                    cursor.execute(
                        """
                        UPDATE productos
                        SET stock = stock - 1
                        WHERE id = %s AND activo = 1 AND stock > 0
                        """,
                        (producto_id_solicitud,),
                    )
                    if cursor.rowcount != 1:
                        raise HTTPException(
                            status_code=409,
                            detail="El stock cambió. No se puede aprobar esta compra.",
                        )

                cursor.execute(
                    """
                    INSERT INTO ventas
                        (usuario_id, total, estado, num_factura, metodo_pago, correo_contacto)
                    VALUES (%s, %s, 'completada', %s, %s, %s)
                    """,
                    (
                        solicitud["usuario_id"], solicitud["monto"], num_factura,
                        solicitud["metodo_pago"], solicitud["correo_contacto"]
                    )
                )
                venta_id = cursor.lastrowid
                cursor.execute(
                    """
                    INSERT INTO detalle_ventas (venta_id, producto_id, cantidad, precio_unitario)
                    VALUES (%s, %s, 1, %s)
                    """,
                    (venta_id, producto_id_solicitud, solicitud["monto"])
                )
        elif solicitud["tipo"] == "tienda" and solicitud.get("stock_reservado"):
            producto_id_solicitud = solicitud.get("producto_id")
            if producto_id_solicitud is None:
                raise HTTPException(
                    status_code=409,
                    detail="No se puede liberar la reserva de stock de esta solicitud.",
                )
            cursor.execute(
                "UPDATE productos SET stock = stock + 1 WHERE id = %s",
                (producto_id_solicitud,),
            )
            if cursor.rowcount != 1:
                raise HTTPException(
                    status_code=409,
                    detail="No se encontró el producto para liberar el stock reservado.",
                )

        cursor.execute(
            """
            UPDATE solicitudes_pago
            SET estado = %s, observacion = %s, revisado_por = %s,
                num_factura = %s, fecha_revision = %s, stock_reservado = 0
            WHERE id = %s AND estado = 'pendiente'
            """,
            (datos.estado, observacion, usuario_actual["id"], num_factura, ahora, solicitud_id)
        )
        estado_texto = "aprobado" if datos.estado == "aprobado" else "rechazado"
        mensaje_notificacion = f"Tu pago fue {estado_texto}."
        if observacion:
            mensaje_notificacion += f" Observación: {observacion}"
        if num_factura:
            mensaje_notificacion += f" Número de factura: {num_factura}."
        crear_notificacion(
            cursor=cursor,
            remitente_id=usuario_actual["id"],
            tipo="sistema",
            titulo=f"Pago {estado_texto}",
            mensaje=mensaje_notificacion,
            alcance="usuario",
            rol_destino=None,
            usuario_id=solicitud["usuario_id"],
            prioridad="normal",
        )
        conexion.commit()
        return {
            "id": solicitud_id,
            "estado": datos.estado,
            "num_factura": num_factura,
            "mensaje": "Pago aprobado y registrado." if datos.estado == "aprobado" else "Pago rechazado."
        }
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al revisar el pago: {err.msg}")
    finally:
        cursor.close()  
        conexion.close()



@api_router.post("/notificaciones", status_code=201)
def enviar_notificacion(
    datos: NotificacionCrear,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    titulo = datos.titulo.strip()
    mensaje = datos.mensaje.strip()
    if not titulo or len(titulo) > 120:
        raise HTTPException(status_code=422, detail="El título es obligatorio y no debe exceder 120 caracteres.")
    if not mensaje or len(mensaje) > 1000:
        raise HTTPException(status_code=422, detail="El mensaje es obligatorio y no debe exceder 1000 caracteres.")

    rol = usuario_actual["rol"]
    if rol == RolEnum.ADMIN.value:
        alcance = datos.alcance
        if alcance not in {"todos", "profesores", "estudiantes", "usuario", "grupo"}:
            raise HTTPException(
                status_code=403,
                detail="Como administrador, elige todos, instructores, estudiantes, un usuario o un grupo."
            )
        if alcance == "usuario" and datos.usuario_id is None:
            raise HTTPException(status_code=422, detail="Selecciona el usuario destinatario.")
        if alcance == "grupo" and datos.grupo_id is None:
            raise HTTPException(status_code=422, detail="Selecciona el grupo destinatario.")
        rol_destino = None
    elif rol in {RolEnum.ESTUDIANTE.value, RolEnum.PROFESOR.value}:
        alcance = "administradores"
        rol_destino = RolEnum.ADMIN.value
    else:
        raise HTTPException(status_code=403, detail="Tu rol no puede enviar notificaciones.")

    caduca_en = datos.caduca_en
    if caduca_en:
        if caduca_en.tzinfo is None:
            caduca_en = caduca_en.replace(tzinfo=timezone.utc)
        caduca_en = caduca_en.astimezone(timezone.utc)
        if caduca_en <= datetime.now(timezone.utc):
            raise HTTPException(status_code=422, detail="La fecha de caducidad debe estar en el futuro.")
        caduca_en = caduca_en.replace(tzinfo=None)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        if rol != RolEnum.ADMIN.value:
            cursor.execute("SELECT id FROM usuarios WHERE id = %s FOR UPDATE", (usuario_actual["id"],))
            cursor.execute(
                """
                SELECT COUNT(*) AS envios
                FROM notificaciones
                WHERE remitente_id = %s AND tipo = 'usuario'
                  AND fecha_creacion >= NOW() - INTERVAL 1 HOUR
                """,
                (usuario_actual["id"],)
            )
            if cursor.fetchone()["envios"] >= 10:
                raise HTTPException(
                    status_code=429,
                    detail="Alcanzaste el límite de 10 mensajes por hora. Intenta más tarde."
                )

        if alcance == "usuario":
            cursor.execute("SELECT id, rol FROM usuarios WHERE id = %s", (datos.usuario_id,))
            destino = cursor.fetchone()
            if not destino:
                raise HTTPException(status_code=404, detail="No se encontró el usuario destinatario.")
            rol_destino = destino["rol"]

        if alcance == "administradores":
            cursor.execute("SELECT id FROM usuarios WHERE rol = 'admin'")
            if not cursor.fetchall():
                raise HTTPException(status_code=503, detail="No hay administradores disponibles para recibir el mensaje.")

        notificacion_id = crear_notificacion(
            cursor=cursor,
            remitente_id=usuario_actual["id"],
            tipo="usuario",
            titulo=titulo,
            mensaje=mensaje,
            alcance=alcance,
            rol_destino=rol_destino,
            usuario_id=datos.usuario_id if alcance == "usuario" else None,
            grupo_id=datos.grupo_id if alcance == "grupo" else None,
            prioridad=datos.prioridad,
            caduca_en=caduca_en,
        )
        respuesta = {"id": notificacion_id, "mensaje": "Notificación enviada correctamente."}
        if alcance == "grupo":
            cursor.execute(
                """
                SELECT COUNT(*) AS total
                FROM notificaciones_destinatarios
                WHERE notificacion_id = %s
                """,
                (notificacion_id,),
            )
            respuesta["destinatarios"] = cursor.fetchone()["total"]
        conexion.commit()
        return respuesta
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al enviar la notificación: {err.msg}")
    except HTTPException:
        conexion.rollback()
        raise
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/notificaciones")
def listar_notificaciones(
    solo_no_leidas: bool = False,
    pagina: int = 1,
    limite: int = 20,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    if pagina < 1 or limite < 1 or limite > 100:
        raise HTTPException(status_code=500, detail="La página debe ser positiva y el límite debe estar entre 1 y 100.")
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        filtro_lectura = " AND nd.leida = 0" if solo_no_leidas else ""
        parametros = (usuario_actual["id"],)
        cursor.execute(
            f"""
            SELECT COUNT(*) AS total
            FROM notificaciones n
            JOIN notificaciones_destinatarios nd ON nd.notificacion_id = n.id
            WHERE nd.usuario_id = %s AND nd.oculta = 0
              AND (n.caduca_en IS NULL OR n.caduca_en > NOW())
              {filtro_lectura}
            """,
            parametros
        )
        total = cursor.fetchone()["total"]
        cursor.execute(
            f"""
            SELECT n.id, n.titulo, n.mensaje, n.tipo, n.prioridad, n.grupo_id,
                   g.nombre AS grupo_nombre,
                   n.fecha_creacion, nd.leida, nd.fecha_lectura,
                   COALESCE(u.nombre, 'Sistema') AS remitente
            FROM notificaciones n
            JOIN notificaciones_destinatarios nd ON nd.notificacion_id = n.id
            LEFT JOIN usuarios u ON u.id = n.remitente_id
            LEFT JOIN grupos g ON g.id = n.grupo_id
            WHERE nd.usuario_id = %s AND nd.oculta = 0
              AND (n.caduca_en IS NULL OR n.caduca_en > NOW())
              {filtro_lectura}
            ORDER BY n.fecha_creacion DESC, n.id DESC
            LIMIT %s OFFSET %s
            """,
            (usuario_actual["id"], limite, (pagina - 1) * limite)
        )
        elementos = [serializar(fila) for fila in cursor.fetchall()]
        return {"items": elementos, "pagina": pagina, "limite": limite, "total": total}
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar notificaciones: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/notificaciones/no-leidas/conteo")
def contar_notificaciones_no_leidas(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT COUNT(*) AS total
            FROM notificaciones n
            JOIN notificaciones_destinatarios nd ON nd.notificacion_id = n.id
            WHERE nd.usuario_id = %s AND nd.leida = 0 AND nd.oculta = 0
              AND (n.caduca_en IS NULL OR n.caduca_en > NOW())
            """,
            (usuario_actual["id"],)
        )
        return {"no_leidas": cursor.fetchone()["total"]}
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al contar notificaciones: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.patch("/notificaciones/{notificacion_id}/leida")
def marcar_notificacion_leida(
    notificacion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            UPDATE notificaciones_destinatarios
            SET leida = 1, fecha_lectura = COALESCE(fecha_lectura, NOW())
            WHERE notificacion_id = %s AND usuario_id = %s AND oculta = 0
            """,
            (notificacion_id, usuario_actual["id"])
        )
        if cursor.rowcount == 0:
            cursor.execute(
                """
                SELECT 1 FROM notificaciones_destinatarios
                WHERE notificacion_id = %s AND usuario_id = %s AND oculta = 0
                """,
                (notificacion_id, usuario_actual["id"])
            )
            if not cursor.fetchone():
                raise HTTPException(status_code=404, detail="No se encontró esa notificación en tu bandeja.")
        conexion.commit()
        return {"mensaje": "Notificación marcada como leída."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al marcar la notificación: {err.msg}")
    except HTTPException:
        conexion.rollback()
        raise
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/notificaciones/leer-todas")
def marcar_todas_notificaciones_leidas(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            UPDATE notificaciones_destinatarios
            SET leida = 1, fecha_lectura = COALESCE(fecha_lectura, NOW())
            WHERE usuario_id = %s AND leida = 0 AND oculta = 0
            """,
            (usuario_actual["id"],)
        )
        cantidad = cursor.rowcount
        conexion.commit()
        return {"marcadas": cantidad, "mensaje": "Todas tus notificaciones están leídas."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al marcar notificaciones: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/notificaciones/{notificacion_id}")
def ocultar_notificacion(
    notificacion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            UPDATE notificaciones_destinatarios
            SET oculta = 1
            WHERE notificacion_id = %s AND usuario_id = %s AND oculta = 0
            """,
            (notificacion_id, usuario_actual["id"])
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="No se encontró esa notificación en tu bandeja.")
        conexion.commit()
        return {"mensaje": "Notificación ocultada de tu bandeja."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al ocultar la notificación: {err.msg}")
    except HTTPException:
        conexion.rollback()
        raise
    finally:
        cursor.close()
        conexion.close()

# ==================== INSCRIPCIONES Y PAGOS ====================

def _plan_activo(cursor, usuario_id: int):
    cursor.execute(
        """
        SELECT plan_nombre FROM inscripciones
        WHERE usuario_id = %s AND estado_inscripcion <> 'cancelada'
        LIMIT 1
        """,
        (usuario_id,)
    )
    return cursor.fetchone()


@api_router.post("/crear-suscripcion")
def crear_suscripcion():
    raise HTTPException(status_code=410, detail="Usa /api/pagos-transferencia y espera la aprobación del comprobante.")


@api_router.get("/suscripcion-activa/{usuario_id}")
def obtener_suscripcion_activa(
    usuario_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    verificar_propietario_o_admin(usuario_id, usuario_actual)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, plan_nombre, num_factura, fecha_pago, monto, metodo_pago, estado_inscripcion
            FROM inscripciones
            WHERE usuario_id = %s AND estado_inscripcion <> 'cancelada'
            ORDER BY id DESC LIMIT 1
            """,
            (usuario_id,)
        )
        suscripcion = cursor.fetchone()

        # El front espera 200 con "tiene_suscripcion".
        if not suscripcion:
            return {"tiene_suscripcion": False}

        return {"tiene_suscripcion": True, **serializar(suscripcion)}
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error en BD: {err.msg}")
    finally:
        cursor.close()
        conexion.close()



@api_router.post("/procesar-pago")
def procesar_pago():
    raise HTTPException(status_code=410, detail="Usa /api/pagos-transferencia y espera la aprobación del comprobante.")


@api_router.post("/procesar-pago-nequi")
def procesar_pago_nequi():
    raise HTTPException(status_code=410, detail="Usa /api/pagos-transferencia y espera la aprobación del comprobante.")


@api_router.get("/verificar-pago/{id_transaccion}")
def verificar_pago(id_transaccion: str, usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT estado_pago, num_factura, usuario_id FROM inscripciones WHERE id_transaccion_pasarela = %s",
            (id_transaccion,)
        )
        resultado = cursor.fetchone()

        if resultado:
            verificar_propietario_o_admin(resultado["usuario_id"], usuario_actual)
            estado = "APPROVED" if resultado["estado_pago"] == "APROBADO" else "PENDING"
            return {"estado": estado, "num_factura": resultado["num_factura"]}

        return {"estado": "DECLINED"}
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/cancelar-inscripcion/{usuario_id}")
def cancelar_inscripcion(usuario_id: int, usuario_actual: dict = Depends(obtener_usuario_actual)):
    verificar_propietario_o_admin(usuario_id, usuario_actual)

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("DELETE FROM inscripciones WHERE usuario_id = %s", (usuario_id,))
        conexion.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="No se encontró una inscripción activa para eliminar.")

        return {"mensaje": "Inscripción cancelada exitosamente."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al cancelar inscripción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== TIENDA ====================

@api_router.post("/comprar")
def comprar_producto():
    raise HTTPException(status_code=410, detail="Usa /api/pagos-transferencia y espera la aprobación del comprobante.")


@api_router.get("/productos")
def listar_productos_publicos():
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, nombre, descripcion, precio, stock, categoria, foto_archivo
            FROM productos
            WHERE activo = 1
            ORDER BY fecha_creacion DESC, id DESC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail="No se pudieron consultar los productos.")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/admin/productos")
def listar_productos_admin(usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, nombre, descripcion, precio, stock, categoria, foto_archivo, activo, fecha_creacion
            FROM productos
            ORDER BY fecha_creacion DESC, id DESC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/admin/productos", status_code=201)
async def crear_producto_admin(
    nombre: str = Form(...),
    descripcion: Optional[str] = Form(None),
    precio: Decimal = Form(...),
    stock: int = Form(0),
    categoria: Optional[str] = Form(None),
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    nombre = nombre.strip()
    if not nombre or len(nombre) > 150:
        raise HTTPException(status_code=422, detail="El nombre del producto es obligatorio y debe tener máximo 150 caracteres.")
    if (
        precio < 0
        or precio > Decimal("99999999.99")
        or precio != precio.quantize(Decimal("0.01"))
        or stock < 0
        or stock > 2147483647
    ):
        raise HTTPException(status_code=422, detail="El precio o el stock no tienen un valor válido.")
    if categoria and len(categoria.strip()) > 50:
        raise HTTPException(status_code=422, detail="La categoría no debe exceder 50 caracteres.")

    foto_archivo = None
    ruta_foto = None
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        foto_archivo, ruta_foto = await _guardar_foto_local(archivo)
        cursor.execute(
            """
            INSERT INTO productos
                (nombre, descripcion, precio, stock, categoria, foto_archivo, activo)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                nombre,
                descripcion.strip() if descripcion else None,
                float(precio),
                stock,
                categoria.strip() if categoria else None,
                foto_archivo,
                True,
            ),
        )
        conexion.commit()
        return {"mensaje": "Producto creado correctamente", "id": cursor.lastrowid}
    except HTTPException:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise
    except mysql.connector.IntegrityError:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise HTTPException(status_code=409, detail="Ya existe un producto con ese nombre.")
    except mysql.connector.Error:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise HTTPException(status_code=500, detail="No se pudo crear el producto.")
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/admin/productos/{producto_id}")
def actualizar_producto_admin(
    producto_id: int,
    datos: ProductoActualizar,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    campos = []
    valores = []
    for clave, valor in datos.model_dump(exclude_unset=True).items():
        if isinstance(valor, str):
            valor = valor.strip() or None
        if clave == "nombre" and (not valor or len(valor) > 150):
            raise HTTPException(status_code=422, detail="El nombre del producto no es válido.")
        if clave == "precio" and valor is not None and valor < 0:
            raise HTTPException(status_code=422, detail="El precio no puede ser negativo.")
        if clave == "precio" and valor is not None and (
            valor > Decimal("99999999.99") or valor != valor.quantize(Decimal("0.01"))
        ):
            raise HTTPException(status_code=422, detail="El precio debe tener máximo dos decimales.")
        if clave == "stock" and valor is not None and valor < 0:
            raise HTTPException(status_code=422, detail="El stock no puede ser negativo.")
        if clave == "stock" and valor is not None and valor > 2147483647:
            raise HTTPException(status_code=422, detail="El stock excede el máximo permitido.")
        if clave == "categoria" and valor is not None and len(valor) > 50:
            raise HTTPException(status_code=422, detail="La categoría no debe exceder 50 caracteres.")
        if clave == "precio" and valor is not None:
            valor = float(valor)
        campos.append(f"{clave} = %s")
        valores.append(valor)

    if not campos:
        raise HTTPException(status_code=422, detail="No se enviaron cambios.")

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("SELECT id FROM productos WHERE id = %s", (producto_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Producto no encontrado.")
        valores.append(producto_id)
        cursor.execute(
            f"UPDATE productos SET {', '.join(campos)} WHERE id = %s",
            tuple(valores),
        )
        conexion.commit()
        return {"mensaje": "Producto actualizado correctamente"}
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo actualizar el producto.")
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/admin/productos/{producto_id}/foto")
async def actualizar_foto_producto(
    producto_id: int,
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    ruta_nueva = None
    try:
        foto_archivo, ruta_nueva = await _guardar_foto_local(archivo)
        cursor.execute("SELECT foto_archivo FROM productos WHERE id = %s", (producto_id,))
        producto = cursor.fetchone()
        if not producto:
            raise HTTPException(status_code=404, detail="Producto no encontrado.")

        cursor.execute(
            "UPDATE productos SET foto_archivo = %s WHERE id = %s",
            (foto_archivo, producto_id),
        )
        conexion.commit()
    except HTTPException:
        conexion.rollback()
        _descartar_foto_local(ruta_nueva)
        raise
    except mysql.connector.Error:
        conexion.rollback()
        _descartar_foto_local(ruta_nueva)
        raise HTTPException(status_code=500, detail="No se pudo actualizar la foto del producto.")
    finally:
        cursor.close()
        conexion.close()

    _eliminar_foto_local(producto["foto_archivo"])
    return {"mensaje": "Foto del producto actualizada correctamente"}


@api_router.delete("/admin/productos/{producto_id}")
def eliminar_producto_admin(
    producto_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, nombre, foto_archivo FROM productos WHERE id = %s", (producto_id,))
        producto = cursor.fetchone()
        if not producto:
            raise HTTPException(status_code=404, detail="Producto no encontrado.")

        cursor.execute(
            "SELECT id FROM detalle_ventas WHERE producto_id = %s LIMIT 1",
            (producto_id,),
        )
        tiene_ventas = cursor.fetchone() is not None
        cursor.execute(
            """
            SELECT id FROM solicitudes_pago
            WHERE producto_id = %s
               OR (tipo = 'tienda' AND producto_id IS NULL AND referencia = %s)
            LIMIT 1
            """,
            (producto_id, producto["nombre"]),
        )
        tiene_solicitudes = cursor.fetchone() is not None
        if tiene_ventas or tiene_solicitudes:
            cursor.execute("UPDATE productos SET activo = 0 WHERE id = %s", (producto_id,))
            conexion.commit()
            return {
                "mensaje": "El producto se desactivó para conservar el historial de pagos y ventas.",
                "desactivado": True,
            }

        cursor.execute("DELETE FROM productos WHERE id = %s", (producto_id,))
        conexion.commit()
        _eliminar_foto_local(producto["foto_archivo"])
        return {"mensaje": "Producto eliminado correctamente"}
    except HTTPException:
        raise
    except mysql.connector.IntegrityError as err:
        conexion.rollback()
        if err.errno == 1451:
            cursor.execute("UPDATE productos SET activo = 0 WHERE id = %s", (producto_id,))
            conexion.commit()
            return {
                "mensaje": "El producto se desactivó para conservar el historial de pagos y ventas.",
                "desactivado": True,
            }
        raise HTTPException(status_code=500, detail="No se pudo eliminar el producto.")
    except mysql.connector.Error:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo eliminar el producto.")
    finally:
        cursor.close()
        conexion.close()

# ==================== CLASES AGENDADAS ====================

ZONA_HORARIA_COLOMBIA = timezone(timedelta(hours=-5))


def _hora_como_time(valor) -> datetime_time:
    if isinstance(valor, timedelta):
        segundos = int(valor.total_seconds())
        return datetime_time(segundos // 3600, (segundos % 3600) // 60, segundos % 60)
    if isinstance(valor, datetime_time):
        return valor
    if isinstance(valor, str):
        return datetime_time.fromisoformat(valor)
    raise HTTPException(status_code=500, detail="No se pudo interpretar la hora de una clase.")


def _minutos_del_dia(valor) -> int:
    hora = _hora_como_time(valor)
    return hora.hour * 60 + hora.minute


def _validar_fecha_hora_clase(fecha: date, hora: datetime_time, duracion_minutos: int) -> None:
    if hora.second or hora.microsecond:
        raise HTTPException(status_code=422, detail="La hora debe indicarse en minutos completos.")
    if not 15 <= duracion_minutos <= 240 or duracion_minutos % 15:
        raise HTTPException(
            status_code=422,
            detail="La duración debe ser de 15 a 240 minutos y avanzar en intervalos de 15.",
        )
    inicio_minutos = hora.hour * 60 + hora.minute
    if inicio_minutos + duracion_minutos > 24 * 60:
        raise HTTPException(status_code=422, detail="La clase no puede extenderse más allá de la medianoche.")
    inicio = datetime.combine(fecha, hora).replace(tzinfo=ZONA_HORARIA_COLOMBIA)
    if inicio <= datetime.now(ZONA_HORARIA_COLOMBIA):
        raise HTTPException(status_code=422, detail="La fecha y hora de la clase deben estar en el futuro.")


def _validar_instructor_y_grupo(cursor, instructor_id: int, grupo_id: int):
    cursor.execute(
        "SELECT id, nombre FROM usuarios WHERE id = %s AND rol = 'profesor' FOR UPDATE",
        (instructor_id,),
    )
    instructor = cursor.fetchone()
    if not instructor:
        raise HTTPException(status_code=422, detail="Selecciona un instructor válido.")

    cursor.execute(
        "SELECT id, nombre FROM grupos WHERE id = %s FOR UPDATE",
        (grupo_id,),
    )
    grupo = cursor.fetchone()
    if not grupo:
        raise HTTPException(status_code=404, detail="No se encontró el grupo seleccionado.")
    return instructor, grupo


def _validar_conflicto_horario(
    cursor,
    instructor_id: int,
    fecha: date,
    hora: datetime_time,
    duracion_minutos: int,
    excluir_clase_id: Optional[int] = None,
) -> None:
    consulta = """
        SELECT hora, duracion_minutos
        FROM clases_agendadas
        WHERE instructor_id = %s AND fecha = %s AND estado = 'programada'
    """
    parametros = [instructor_id, fecha]
    if excluir_clase_id is not None:
        consulta += " AND id <> %s"
        parametros.append(excluir_clase_id)
    consulta += " ORDER BY hora"
    cursor.execute(consulta, tuple(parametros))

    inicio_nuevo = hora.hour * 60 + hora.minute
    fin_nuevo = inicio_nuevo + duracion_minutos
    for clase in cursor.fetchall():
        inicio_existente = _minutos_del_dia(clase["hora"])
        fin_existente = inicio_existente + int(clase["duracion_minutos"])
        if inicio_nuevo < fin_existente and inicio_existente < fin_nuevo:
            raise HTTPException(
                status_code=409,
                detail="El instructor ya tiene una clase en ese horario.",
            )


def _formato_horario_clase(fecha: date, hora: datetime_time) -> str:
    return (
        f"{fecha.strftime('%d/%m/%Y')} a las "
        f"{_hora_como_time(hora).strftime('%H:%M')} (hora de Colombia)"
    )


def _notificar_estudiantes_grupo(
    cursor,
    remitente_id: int,
    grupo_id: int,
    titulo: str,
    mensaje: str,
) -> None:
    cursor.execute(
        """
        SELECT COUNT(*) AS total
        FROM grupo_miembros gm
        JOIN usuarios u ON u.id = gm.usuario_id
        WHERE gm.grupo_id = %s AND u.rol = 'estudiante'
        """,
        (grupo_id,),
    )
    resultado = cursor.fetchone()
    if resultado and resultado["total"]:
        crear_notificacion(
            cursor=cursor,
            remitente_id=remitente_id,
            tipo="usuario",
            titulo=titulo,
            mensaje=mensaje,
            alcance="grupo",
            grupo_id=grupo_id,
            rol_destino=RolEnum.ESTUDIANTE.value,
            prioridad="normal",
        )


def _notificar_instructor(
    cursor,
    remitente_id: int,
    instructor_id: int,
    titulo: str,
    mensaje: str,
) -> None:
    crear_notificacion(
        cursor=cursor,
        remitente_id=remitente_id,
        tipo="usuario",
        titulo=titulo,
        mensaje=mensaje,
        alcance="usuario",
        usuario_id=instructor_id,
        prioridad="normal",
    )


def _notificar_agenda(
    cursor,
    remitente_id: int,
    instructor_id: int,
    grupo_id: int,
    titulo: str,
    mensaje: str,
) -> None:
    _notificar_estudiantes_grupo(cursor, remitente_id, grupo_id, titulo, mensaje)
    _notificar_instructor(cursor, remitente_id, instructor_id, titulo, mensaje)


def _nombre_fecha(valor) -> date:
    return valor.date() if isinstance(valor, datetime) else valor


@api_router.get("/admin/clases-agendadas")
def listar_clases_agendadas_admin(
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT c.id, c.instructor_id, u.nombre AS instructor_nombre,
                   c.grupo_id, g.nombre AS grupo_nombre, c.fecha, c.hora,
                   c.duracion_minutos, c.estado, c.fecha_creacion
            FROM clases_agendadas c
            JOIN usuarios u ON u.id = c.instructor_id
            JOIN grupos g ON g.id = c.grupo_id
            ORDER BY c.fecha DESC, c.hora DESC, c.id DESC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/mis-clases-agendadas")
def listar_mis_clases_agendadas(
    usuario_actual: dict = Depends(requiere_rol(RolEnum.PROFESOR.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT c.id, c.instructor_id, u.nombre AS instructor_nombre,
                   c.grupo_id, g.nombre AS grupo_nombre, c.fecha, c.hora,
                   c.duracion_minutos, c.estado, c.fecha_creacion
            FROM clases_agendadas c
            JOIN usuarios u ON u.id = c.instructor_id
            JOIN grupos g ON g.id = c.grupo_id
            WHERE c.instructor_id = %s
            ORDER BY c.fecha DESC, c.hora DESC, c.id DESC
            """,
            (usuario_actual["id"],),
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/admin/clases-agendadas", status_code=201)
def crear_clase_agendada(
    datos: ClaseAgendadaDatos,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    _validar_fecha_hora_clase(datos.fecha, datos.hora, datos.duracion_minutos)
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        instructor, grupo = _validar_instructor_y_grupo(cursor, datos.instructor_id, datos.grupo_id)
        _validar_conflicto_horario(
            cursor, datos.instructor_id, datos.fecha, datos.hora, datos.duracion_minutos
        )
        cursor.execute(
            """
            INSERT INTO clases_agendadas
                (instructor_id, grupo_id, fecha, hora, duracion_minutos, estado, creado_por)
            VALUES (%s, %s, %s, %s, %s, 'programada', %s)
            """,
            (
                datos.instructor_id, datos.grupo_id, datos.fecha, datos.hora,
                datos.duracion_minutos, usuario_actual["id"],
            ),
        )
        clase_id = cursor.lastrowid
        horario = _formato_horario_clase(datos.fecha, datos.hora)
        mensaje = (
            f"Clase agendada para el grupo «{grupo['nombre']}» con el instructor "
            f"{instructor['nombre']}, el {horario}. Duración: {datos.duracion_minutos} minutos."
        )
        _notificar_agenda(
            cursor, usuario_actual["id"], datos.instructor_id, datos.grupo_id,
            "Nueva clase agendada", mensaje,
        )
        conexion.commit()
        return {"id": clase_id, "mensaje": "Clase agendada y notificaciones enviadas correctamente."}
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo guardar la clase agendada.") from err
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/admin/clases-agendadas/{clase_id}")
def actualizar_clase_agendada(
    clase_id: int,
    datos: ClaseAgendadaDatos,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT c.*, g.nombre AS grupo_anterior_nombre
            FROM clases_agendadas c
            JOIN grupos g ON g.id = c.grupo_id
            WHERE c.id = %s
            FOR UPDATE
            """,
            (clase_id,),
        )
        anterior = cursor.fetchone()
        if not anterior:
            raise HTTPException(status_code=404, detail="No se encontró la clase agendada.")
        if anterior["estado"] != "programada":
            raise HTTPException(status_code=409, detail="No se puede editar una clase cancelada.")

        instructor_anterior_id = int(anterior["instructor_id"])
        grupo_anterior_id = int(anterior["grupo_id"])
        hora_anterior_minutos = _minutos_del_dia(anterior["hora"])
        sin_cambios = (
            instructor_anterior_id == datos.instructor_id
            and grupo_anterior_id == datos.grupo_id
            and _nombre_fecha(anterior["fecha"]) == datos.fecha
            and hora_anterior_minutos == datos.hora.hour * 60 + datos.hora.minute
            and datos.hora.second == 0
            and datos.hora.microsecond == 0
            and int(anterior["duracion_minutos"]) == datos.duracion_minutos
        )
        if sin_cambios:
            conexion.commit()
            return {"id": clase_id, "mensaje": "La agenda ya tenía esos datos; no se enviaron avisos duplicados."}

        _validar_fecha_hora_clase(datos.fecha, datos.hora, datos.duracion_minutos)
        ids_instructores = sorted({instructor_anterior_id, datos.instructor_id})
        marcadores = ", ".join(["%s"] * len(ids_instructores))
        cursor.execute(
            f"SELECT id FROM usuarios WHERE id IN ({marcadores}) ORDER BY id FOR UPDATE",
            tuple(ids_instructores),
        )
        cursor.fetchall()
        instructor, grupo = _validar_instructor_y_grupo(cursor, datos.instructor_id, datos.grupo_id)
        _validar_conflicto_horario(
            cursor, datos.instructor_id, datos.fecha, datos.hora,
            datos.duracion_minutos, excluir_clase_id=clase_id,
        )

        cursor.execute(
            """
            UPDATE clases_agendadas
            SET instructor_id = %s, grupo_id = %s, fecha = %s, hora = %s,
                duracion_minutos = %s
            WHERE id = %s AND estado = 'programada'
            """,
            (
                datos.instructor_id, datos.grupo_id, datos.fecha, datos.hora,
                datos.duracion_minutos, clase_id,
            ),
        )

        fecha_anterior = _nombre_fecha(anterior["fecha"])
        hora_anterior = anterior["hora"]
        mensaje_nuevo = (
            f"La clase del grupo «{grupo['nombre']}» fue reprogramada con el instructor "
            f"{instructor['nombre']} para el {_formato_horario_clase(datos.fecha, datos.hora)}. "
            f"Duración: {datos.duracion_minutos} minutos."
        )
        if instructor_anterior_id != datos.instructor_id:
            _notificar_instructor(
                cursor,
                usuario_actual["id"],
                instructor_anterior_id,
                "Cambio en clase agendada",
                f"Ya no estás asignado a la clase del grupo «{anterior['grupo_anterior_nombre']}» "
                f"que estaba programada para el {_formato_horario_clase(fecha_anterior, hora_anterior)}.",
            )
        if grupo_anterior_id != datos.grupo_id:
            _notificar_estudiantes_grupo(
                cursor,
                usuario_actual["id"],
                grupo_anterior_id,
                "Cambio en clase agendada",
                f"La clase que estaba programada para el {_formato_horario_clase(fecha_anterior, hora_anterior)} "
                "fue reasignada a otro grupo.",
            )
        _notificar_agenda(
            cursor, usuario_actual["id"], datos.instructor_id, datos.grupo_id,
            "Clase reprogramada", mensaje_nuevo,
        )
        conexion.commit()
        return {"id": clase_id, "mensaje": "Clase actualizada y notificaciones enviadas correctamente."}
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo actualizar la clase agendada.") from err
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/admin/clases-agendadas/{clase_id}")
def cancelar_clase_agendada(
    clase_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT c.*, u.nombre AS instructor_nombre, g.nombre AS grupo_nombre
            FROM clases_agendadas c
            JOIN usuarios u ON u.id = c.instructor_id
            JOIN grupos g ON g.id = c.grupo_id
            WHERE c.id = %s
            FOR UPDATE
            """,
            (clase_id,),
        )
        clase = cursor.fetchone()
        if not clase:
            raise HTTPException(status_code=404, detail="No se encontró la clase agendada.")
        if clase["estado"] != "programada":
            raise HTTPException(status_code=409, detail="La clase ya fue cancelada.")

        cursor.execute(
            "UPDATE clases_agendadas SET estado = 'cancelada' WHERE id = %s AND estado = 'programada'",
            (clase_id,),
        )
        fecha_clase = _nombre_fecha(clase["fecha"])
        mensaje = (
            f"La clase del grupo «{clase['grupo_nombre']}» programada para el "
            f"{_formato_horario_clase(fecha_clase, clase['hora'])} fue cancelada."
        )
        _notificar_agenda(
            cursor, usuario_actual["id"], clase["instructor_id"], clase["grupo_id"],
            "Clase cancelada", mensaje,
        )
        conexion.commit()
        return {"id": clase_id, "mensaje": "Clase cancelada y destinatarios notificados correctamente."}
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo cancelar la clase agendada.") from err
    finally:
        cursor.close()
        conexion.close()


# ==================== GRUPOS ====================

@api_router.post("/grupos")
async def crear_grupo(
    nombre: str = Form(...),
    descripcion: Optional[str] = Form(None),
    archivo: Optional[UploadFile] = File(None),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    nombre = nombre.strip()
    if not nombre:
        raise HTTPException(status_code=422, detail="El nombre del grupo es obligatorio.")

    foto_archivo = None
    ruta_foto = None
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        if archivo:
            foto_archivo, ruta_foto = await _guardar_foto_local(archivo)
        cursor.execute(
            "INSERT INTO grupos (nombre, descripcion, foto_archivo, creado_por) VALUES (%s, %s, %s, %s)",
            (nombre, descripcion.strip() if descripcion else None, foto_archivo, usuario_actual["id"])
        )
        conexion.commit()
        return {"mensaje": "Grupo creado correctamente", "id": cursor.lastrowid}
    except HTTPException:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise
    except mysql.connector.IntegrityError:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise HTTPException(status_code=500, detail="Ya existe un grupo con ese nombre.")
    except mysql.connector.Error as err:
        conexion.rollback()
        _descartar_foto_local(ruta_foto)
        raise HTTPException(status_code=500, detail=f"Error al crear grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/grupos")
def listar_grupos(usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value, RolEnum.PROFESOR.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, nombre, descripcion, foto_archivo, fecha_creacion FROM grupos ORDER BY nombre")
        grupos = cursor.fetchall()

        for grupo in grupos:
            cursor.execute(
                """
                SELECT u.id, u.nombre, u.rol
                FROM grupo_miembros gm
                JOIN usuarios u ON u.id = gm.usuario_id
                WHERE gm.grupo_id = %s
                ORDER BY u.nombre
                """,
                (grupo["id"],)
            )
            grupo["miembros"] = cursor.fetchall()
            grupo["fecha_creacion"] = str(grupo["fecha_creacion"])

        return grupos
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/grupos/{grupo_id}")
def actualizar_grupo(
    grupo_id: int,
    datos: GrupoActualizar,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    campos, valores = [], []
    if datos.nombre is not None:
        campos.append("nombre = %s")
        valores.append(datos.nombre)
    if datos.descripcion is not None:
        campos.append("descripcion = %s")
        valores.append(datos.descripcion)
    if not campos:
        raise HTTPException(status_code=500, detail="No enviaste ningún campo para actualizar.")

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        valores.append(grupo_id)
        cursor.execute(f"UPDATE grupos SET {', '.join(campos)} WHERE id = %s", tuple(valores))
        conexion.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Grupo no encontrado.")

        return {"mensaje": "Grupo actualizado correctamente"}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=00, detail=f"Error al actualizar grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/grupos/{grupo_id}")
def eliminar_grupo(grupo_id: int, usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT foto_archivo FROM grupos WHERE id = %s", (grupo_id,))
        grupo = cursor.fetchone()
        if not grupo:
            raise HTTPException(status_code=404, detail="Grupo no encontrado.")

        cursor.execute("DELETE FROM grupos WHERE id = %s", (grupo_id,))
        conexion.commit()
        _eliminar_foto_local(grupo["foto_archivo"])
        return {"mensaje": "Grupo eliminado correctamente"}
    except HTTPException:
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        if err.errno == 1451:
            raise HTTPException(
                status_code=409,
                detail="No se puede eliminar el grupo porque tiene clases agendadas. Cancela primero sus clases.",
            ) from err
        raise HTTPException(status_code=500, detail=f"Error al eliminar grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/grupos/{grupo_id}/foto")
async def actualizar_foto_grupo(
    grupo_id: int,
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    ruta_nueva = None
    try:
        foto_archivo, ruta_nueva = await _guardar_foto_local(archivo)
        cursor.execute("SELECT foto_archivo FROM grupos WHERE id = %s", (grupo_id,))
        grupo = cursor.fetchone()
        if not grupo:
            raise HTTPException(status_code=404, detail="Grupo no encontrado.")

        cursor.execute(
            "UPDATE grupos SET foto_archivo = %s WHERE id = %s",
            (foto_archivo, grupo_id),
        )
        conexion.commit()
    except HTTPException:
        conexion.rollback()
        _descartar_foto_local(ruta_nueva)
        raise
    except mysql.connector.Error:
        conexion.rollback()
        _descartar_foto_local(ruta_nueva)
        raise HTTPException(status_code=500, detail="No se pudo actualizar la foto del grupo.")
    finally:
        cursor.close()
        conexion.close()

    _eliminar_foto_local(grupo["foto_archivo"])
    return {"mensaje": "Foto del grupo actualizada correctamente"}


@api_router.post("/grupos/{grupo_id}/miembros")
def asignar_miembros(
    grupo_id: int,
    datos: AsignarMiembros,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("SELECT id FROM grupos WHERE id = %s", (grupo_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Grupo no encontrado.")

        for usuario_id in datos.usuario_ids:
            cursor.execute(
                """
                INSERT INTO grupo_miembros (grupo_id, usuario_id)
                VALUES (%s, %s)
                ON DUPLICATE KEY UPDATE grupo_id = VALUES(grupo_id)
                """,
                (grupo_id, usuario_id)
            )
        conexion.commit()

        return {"mensaje": "Miembros asignados correctamente"}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al asignar miembros: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/grupos/{grupo_id}/miembros/{usuario_id}")
def quitar_miembro(
    grupo_id: int,
    usuario_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "DELETE FROM grupo_miembros WHERE grupo_id = %s AND usuario_id = %s",
            (grupo_id, usuario_id)
        )
        conexion.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="El usuario no pertenece a ese grupo.")

        return {"mensaje": "Usuario removido del grupo"}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al quitar miembro: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/mi-grupo/{usuario_id}")
def obtener_mi_grupo(usuario_id: int, usuario_actual: dict = Depends(obtener_usuario_actual)):
    verificar_propietario_o_admin(usuario_id, usuario_actual)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT g.id, g.nombre, g.descripcion, g.foto_archivo
            FROM grupo_miembros gm
            JOIN grupos g ON g.id = gm.grupo_id
            WHERE gm.usuario_id = %s
            ORDER BY gm.fecha_ingreso DESC
            LIMIT 1
            """,
            (usuario_id,)
        )
        grupo = cursor.fetchone()

        if not grupo:
            return {"tiene_grupo": False}

        return {"tiene_grupo": True, "grupo": grupo}
    except mysql.connector.Error as err:
        print(f"--- ERROR MYSQL DETALLADO: {err} ---")
        raise HTTPException(status_code=500, detail=f"Error en consulta: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== CONTENIDO DE LA ACADEMIA (fotos y videos) ====================

CARPETA_CONTENIDO = Path(__file__).resolve().parent / "private_uploads" / "contenido"
CARPETA_FOTOS = Path(__file__).resolve().parent / "private_uploads" / "fotos"
MAX_CONTENIDO_BYTES = 51 * 1024 * 1024
MAX_FOTO_BYTES = 10 * 1024 * 1024
ClaseDestino = Literal[
    "clasesiniciacion.html",
    "clasesint_avanzado.html",
    "clasesprogramadas.html",
]
FIRMAS_CONTENIDO = {
    "imagen": (b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"RIFF", b"GIF87a", b"GIF89a"),
    "video": (b"\x00\x00\x00", b"ftyp"),
}


def _archivo_tipo_contenido(contenido: bytes, nombre_archivo: str) -> Optional[str]:
    extension = Path(nombre_archivo).suffix.lower()
    if extension in (".jpg", ".jpeg") and contenido.startswith(b"\xff\xd8\xff"):
        return "imagen"
    if extension == ".png" and contenido.startswith(b"\x89PNG\r\n\x1a\n"):
        return "imagen"
    if extension == ".webp" and contenido.startswith(b"RIFF") and len(contenido) >= 12 and contenido[8:12] == b"WEBP":
        return "imagen"
    if extension == ".gif" and (contenido.startswith(b"GIF87a") or contenido.startswith(b"GIF89a")):
        return "imagen"
    if extension == ".mp4" and len(contenido) >= 12 and contenido[4:8] == b"ftyp":
        return "video"
    return None


def _ruta_archivo_foto(foto_archivo: Optional[str]) -> Optional[Path]:
    if not foto_archivo:
        return None

    prefijo = "/api/fotos/"
    ruta_url = urlparse(foto_archivo).path
    if not ruta_url.startswith(prefijo):
        return None

    nombre_archivo = Path(ruta_url).name
    ruta_archivo = (CARPETA_FOTOS / nombre_archivo).resolve()
    if CARPETA_FOTOS.resolve() not in ruta_archivo.parents:
        return None
    return ruta_archivo


async def _guardar_foto_local(archivo: UploadFile) -> Tuple[str, Path]:
    extension = Path(archivo.filename or "").suffix.lower()
    if extension not in (".jpg", ".jpeg", ".png", ".webp"):
        raise HTTPException(status_code=415, detail="Solo se permiten fotos JPG, PNG o WEBP.")

    contenido = await archivo.read(MAX_FOTO_BYTES + 1)
    if not contenido:
        raise HTTPException(status_code=422, detail="La foto está vacía.")
    if len(contenido) > MAX_FOTO_BYTES:
        raise HTTPException(status_code=413, detail="La foto no debe superar 10 MB.")
    if _archivo_tipo_contenido(contenido, archivo.filename or "") != "imagen":
        raise HTTPException(status_code=415, detail="El archivo no contiene una foto válida.")

    nombre_archivo = f"{secrets.token_urlsafe(24)}{extension}"
    ruta_archivo = CARPETA_FOTOS / nombre_archivo
    try:
        ruta_archivo.parent.mkdir(parents=True, exist_ok=True)
        ruta_archivo.write_bytes(contenido)
    except OSError as err:
        raise HTTPException(status_code=500, detail="No se pudo guardar la foto en el servidor.") from err
    return f"/api/fotos/{nombre_archivo}", ruta_archivo


def _descartar_foto_local(ruta_archivo: Optional[Path]) -> None:
    if ruta_archivo:
        try:
            ruta_archivo.unlink(missing_ok=True)
        except OSError as err:
            raise HTTPException(status_code=500, detail="No se pudo limpiar la foto subida.") from err


def _eliminar_foto_local(foto_archivo: Optional[str]) -> None:
    ruta_archivo = _ruta_archivo_foto(foto_archivo)
    if ruta_archivo:
        try:
            ruta_archivo.unlink(missing_ok=True)
        except OSError as err:
            raise HTTPException(status_code=500, detail="No se pudo eliminar la foto anterior.") from err


def _ruta_archivo_contenido(url_recurso: str) -> Optional[Path]:
    prefijo = "/api/contenido/"
    ruta_url = urlparse(url_recurso).path
    if not ruta_url.startswith(prefijo):
        return None

    nombre_archivo = Path(ruta_url).name
    ruta_archivo = (CARPETA_CONTENIDO / nombre_archivo).resolve()
    if CARPETA_CONTENIDO.resolve() not in ruta_archivo.parents:
        return None
    return ruta_archivo


@api_router.get("/fotos/{nombre_archivo}")
def descargar_foto(nombre_archivo: str):
    nombre_seguro = Path(nombre_archivo).name
    ruta = (CARPETA_FOTOS / nombre_seguro).resolve()
    if CARPETA_FOTOS.resolve() not in ruta.parents or not ruta.is_file():
        raise HTTPException(status_code=404, detail="Foto no encontrada.")
    return FileResponse(ruta)


@api_router.get("/contenido")
def listar_contenido():
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, tipo_contenido, titulo, url_recurso, descripcion, clase_destino, fecha_publicacion
            FROM contenido_academia
            ORDER BY fecha_publicacion DESC, id DESC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/contenido/{contenido_id}")
def actualizar_metadatos_contenido(
    contenido_id: int,
    datos: ContenidoActualizar,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    cambios = datos.model_dump(exclude_unset=True)
    if not cambios:
        raise HTTPException(status_code=422, detail="No se enviaron cambios.")

    campos = []
    valores = []
    for clave, valor in cambios.items():
        if isinstance(valor, str):
            valor = valor.strip() or None
        if clave == "titulo" and valor is not None and len(valor) > 150:
            raise HTTPException(status_code=422, detail="El título no debe exceder 150 caracteres.")
        if clave == "descripcion" and valor is not None and len(valor) > 2000:
            raise HTTPException(status_code=422, detail="La descripción no debe exceder 2000 caracteres.")
        campos.append(f"{clave} = %s")
        valores.append(valor)

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("SELECT id FROM contenido_academia WHERE id = %s", (contenido_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Contenido no encontrado.")
        valores.append(contenido_id)
        cursor.execute(
            f"UPDATE contenido_academia SET {', '.join(campos)} WHERE id = %s",
            tuple(valores),
        )
        conexion.commit()
        return {"mensaje": "Contenido actualizado correctamente."}
    except HTTPException:
        conexion.rollback()
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail="No se pudo actualizar el contenido.") from err
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/contenido")
def publicar_contenido(
    datos: ContenidoCrear,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    if datos.titulo and len(datos.titulo.strip()) > 150:
        raise HTTPException(status_code=422, detail="El título no debe exceder 150 caracteres.")
    if datos.descripcion and len(datos.descripcion.strip()) > 2000:
        raise HTTPException(status_code=422, detail="La descripción no debe exceder 2000 caracteres.")

    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO contenido_academia (tipo_contenido, titulo, url_recurso, descripcion, clase_destino, creado_por)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (
                datos.tipo_contenido,
                datos.titulo,
                datos.url_recurso,
                datos.descripcion,
                datos.clase_destino,
                usuario_actual["id"],
            )
        )
        conexion.commit()
        return {"mensaje": "Contenido publicado correctamente", "id": cursor.lastrowid}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al publicar contenido: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/contenido/subir", status_code=201)
async def subir_contenido(
    titulo: Optional[str] = Form(None),
    descripcion: Optional[str] = Form(None),
    tipo_contenido: Literal["imagen", "video"] = Form(...),
    clase_destino: ClaseDestino = Form(...),
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    if titulo and len(titulo.strip()) > 150:
        raise HTTPException(status_code=422, detail="El título no debe exceder 150 caracteres.")
    if descripcion and len(descripcion.strip()) > 2000:
        raise HTTPException(status_code=422, detail="La descripción no debe exceder 2000 caracteres.")

    extension = Path(archivo.filename or "").suffix.lower()
    if tipo_contenido == "imagen" and extension not in (".jpg", ".jpeg", ".png", ".webp", ".gif"):
        raise HTTPException(status_code=415, detail="Solo se permiten imágenes JPG, PNG, WEBP o GIF.")
    if tipo_contenido == "video" and extension != ".mp4":
        raise HTTPException(status_code=415, detail="Solo se permiten videos MP4.")

    contenido = await archivo.read(MAX_CONTENIDO_BYTES + 1)
    if not contenido:
        raise HTTPException(status_code=422, detail="El archivo está vacío.")
    if len(contenido) > MAX_CONTENIDO_BYTES:
        raise HTTPException(status_code=413, detail="El archivo no debe superar 51 MB.")
    if _archivo_tipo_contenido(contenido, archivo.filename or "") != tipo_contenido:
        raise HTTPException(status_code=415, detail="El contenido no coincide con el tipo seleccionado.")

    nombre_archivo = f"{secrets.token_urlsafe(24)}{extension}"
    ruta_archivo = CARPETA_CONTENIDO / nombre_archivo
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        ruta_archivo.parent.mkdir(parents=True, exist_ok=True)
        ruta_archivo.write_bytes(contenido)
        cursor.execute(
            """
            INSERT INTO contenido_academia (tipo_contenido, titulo, url_recurso, descripcion, clase_destino, creado_por)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (
                tipo_contenido,
                (titulo or "").strip() or None,
                f"/api/contenido/{nombre_archivo}",
                (descripcion or "").strip() or None,
                clase_destino,
                usuario_actual["id"],
            ),
        )
        conexion.commit()
        return {"mensaje": "Contenido publicado correctamente", "id": cursor.lastrowid}
    except (OSError, mysql.connector.Error) as err:
        conexion.rollback()
        try:
            ruta_archivo.unlink()
        except FileNotFoundError:
            pass
        raise HTTPException(status_code=500, detail="No se pudo guardar el contenido.")
    finally:
        cursor.close()
        conexion.close()


@api_router.put("/contenido/{contenido_id}/reemplazar", status_code=200)
async def reemplazar_archivo_contenido(
    contenido_id: int,
    tipo_contenido: Literal["imagen", "video"] = Form(...),
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value)),
):
    extension = Path(archivo.filename or "").suffix.lower()
    extensiones_permitidas = (
        (".jpg", ".jpeg", ".png", ".webp", ".gif")
        if tipo_contenido == "imagen"
        else (".mp4",)
    )
    if extension not in extensiones_permitidas:
        raise HTTPException(status_code=415, detail="El archivo no corresponde al tipo de contenido.")

    contenido = await archivo.read(MAX_CONTENIDO_BYTES + 1)
    if not contenido:
        raise HTTPException(status_code=422, detail="El archivo está vacío.")
    if len(contenido) > MAX_CONTENIDO_BYTES:
        raise HTTPException(status_code=413, detail="El archivo no debe superar 51 MB.")
    if _archivo_tipo_contenido(contenido, archivo.filename or "") != tipo_contenido:
        raise HTTPException(status_code=415, detail="El contenido no coincide con el tipo seleccionado.")

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    ruta_nueva: Optional[Path] = None
    try:
        cursor.execute(
            "SELECT url_recurso FROM contenido_academia WHERE id = %s",
            (contenido_id,),
        )
        registro = cursor.fetchone()
        if not registro:
            raise HTTPException(status_code=404, detail="Contenido no encontrado.")

        nombre_archivo = f"{secrets.token_urlsafe(24)}{extension}"
        ruta_nueva = CARPETA_CONTENIDO / nombre_archivo
        ruta_nueva.parent.mkdir(parents=True, exist_ok=True)
        ruta_nueva.write_bytes(contenido)
        cursor.execute(
            """
            UPDATE contenido_academia
            SET tipo_contenido = %s, url_recurso = %s
            WHERE id = %s
            """,
            (tipo_contenido, f"/api/contenido/{nombre_archivo}", contenido_id),
        )
        conexion.commit()
    except (OSError, mysql.connector.Error) as err:
        conexion.rollback()
        if ruta_nueva:
            try:
                ruta_nueva.unlink()
            except FileNotFoundError:
                pass
        raise HTTPException(status_code=500, detail="No se pudo reemplazar el archivo.")
    finally:
        cursor.close()
        conexion.close()

    ruta_anterior = _ruta_archivo_contenido(registro["url_recurso"])
    if ruta_anterior and ruta_anterior != ruta_nueva:
        try:
            ruta_anterior.unlink(missing_ok=True)
        except OSError as err:
            raise HTTPException(
                status_code=500,
                detail="El archivo fue reemplazado, pero no se pudo eliminar el archivo anterior.",
            ) from err
    return {"mensaje": "Archivo reemplazado correctamente"}


@api_router.get("/contenido/{nombre_archivo}")
def descargar_contenido(nombre_archivo: str):
    nombre_seguro = Path(nombre_archivo).name
    ruta = (CARPETA_CONTENIDO / nombre_seguro).resolve()
    if CARPETA_CONTENIDO.resolve() not in ruta.parents or not ruta.is_file():
        raise HTTPException(status_code=404, detail="Contenido no encontrado.")
    return FileResponse(ruta)


@api_router.delete("/contenido/{contenido_id}")
def eliminar_contenido(
    contenido_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("SELECT url_recurso FROM contenido_academia WHERE id = %s", (contenido_id,))
        registro = cursor.fetchone()
        if not registro:
            raise HTTPException(status_code=404, detail="Contenido no encontrado.")

        cursor.execute("DELETE FROM contenido_academia WHERE id = %s", (contenido_id,))
        conexion.commit()

        ruta_archivo = _ruta_archivo_contenido(registro[0])
        if ruta_archivo:
            try:
                ruta_archivo.unlink(missing_ok=True)
            except OSError as err:
                raise HTTPException(
                    status_code=500,
                    detail="El contenido se eliminó, pero no se pudo borrar su archivo.",
                ) from err

        return {"mensaje": "Contenido eliminado correctamente"}
    except HTTPException:
        raise
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al eliminar contenido: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== GOOGLE Y RECUPERACIÓN DE CONTRASEÑA ====================

GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
RECUPERACION_MINUTOS = 15
RECUPERACION_MAX_INTENTOS = 5


class GoogleLoginRequest(BaseModel):
    credential: str


class SolicitarRecuperacion(BaseModel):
    correo: str


class RestablecerContrasena(BaseModel):
    correo: str
    codigo: str
    nueva_contraseña: str


def _respuesta_sesion(usuario: dict) -> dict:
    token = crear_token(usuario)
    return {
        "token": token,
        "usuario": {
            "id": usuario["id"],
            "nombre": usuario["nombre"],
            "email": usuario["email"],
            "correo": usuario["email"],
            "rol": usuario["rol"],
        },
    }


@api_router.get("/auth/google-config")
def google_config():
    """El front pide aquí el Client ID público (vacío = Google no configurado)."""
    return {"client_id": GOOGLE_CLIENT_ID}


@api_router.post("/auth/google")
def auth_google(datos: GoogleLoginRequest, tareas: BackgroundTasks):
    """Inicia sesión o registra (rol estudiante) con una cuenta de Google."""
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="Google no está configurado en el servidor (falta GOOGLE_CLIENT_ID).")

    try:
        from google.oauth2 import id_token
        from google.auth.transport import requests as google_requests
        info = id_token.verify_oauth2_token(datos.credential, google_requests.Request(), GOOGLE_CLIENT_ID)
    except ImportError:
        raise HTTPException(status_code=503, detail="Falta instalar google-auth en el servidor (pip install google-auth).")
    except ValueError:
        raise HTTPException(status_code=401, detail="No se pudo verificar la cuenta de Google.")

    if not info.get("email") or not info.get("email_verified"):
        raise HTTPException(status_code=401, detail="Tu correo de Google no está verificado.")

    correo = info["email"].lower()
    nombre = info.get("name") or correo.split("@")[0]

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT * FROM usuarios WHERE LOWER(email) = %s", (correo,))
        usuario = cursor.fetchone()
        nuevo = False

        if not usuario:
            # Contraseña aleatoria: la cuenta entra con Google (o la puede fijar con "recuperar contraseña").
            cursor.execute(
                "INSERT INTO usuarios (nombre, email, telefono, contrasena, rol) VALUES (%s, %s, NULL, %s, 'estudiante')",
                (nombre[:100], correo, cifrar_contraseña(secrets.token_urlsafe(32))),
            )
            conexion.commit()
            usuario = {"id": cursor.lastrowid, "nombre": nombre[:100], "email": correo, "rol": "estudiante"}
            nuevo = True

        respuesta = _respuesta_sesion(usuario)
        respuesta["nuevo"] = nuevo
        tareas.add_task(_enviar_bienvenida, usuario["email"], usuario["nombre"], usuario["rol"])
        return respuesta
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error de base de datos: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


def _asegurar_tabla_recuperacion(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS recuperacion_contrasena (
            id INT PRIMARY KEY AUTO_INCREMENT,
            usuario_id INT NOT NULL,
            codigo_hash CHAR(64) NOT NULL,
            expira DATETIME NOT NULL,
            intentos INT NOT NULL DEFAULT 0,
            usado TINYINT(1) NOT NULL DEFAULT 0,
            creado TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_recup_usuario (usuario_id),
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
        """
    )


def _hash_codigo(usuario_id: int, codigo: str) -> str:
    return hmac.new(JWT_SECRET.encode(), f"{usuario_id}:{codigo}".encode(), hashlib.sha256).hexdigest()


def _ahora_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _enviar_bienvenida(correo: str, nombre: str, rol: str):
    """Avisa por correo que la cuenta fue creada. Sin SMTP, lo imprime en consola."""
    host = os.environ.get("SMTP_HOST")
    usuario_smtp = os.environ.get("SMTP_USER")
    clave_smtp = os.environ.get("SMTP_PASSWORD")

    if not (host and usuario_smtp and clave_smtp):
        print(f"[REGISTRO - SMTP sin configurar] Cuenta de {rol} creada para {correo}")
        return

    msg = EmailMessage()
    msg["Subject"] = "¡Registro exitoso! - Samuray Project X"
    msg["From"] = os.environ.get("SMTP_FROM", usuario_smtp)
    msg["To"] = correo
    msg.set_content(
        f"Hola {nombre},\n\n"
        f"Tu cuenta de {rol} en la Academia Samuray Project X fue creada correctamente.\n"
        f"Ya puedes iniciar sesión con este correo.\n\n"
        "Si no fuiste tú, ignora este mensaje o contacta a la academia.\n\n"
        "Academia Samuray Project X"
    )
    try:
        with smtplib.SMTP(host, int(os.environ.get("SMTP_PORT", "587")), timeout=15) as smtp:
            smtp.starttls()
            smtp.login(usuario_smtp, clave_smtp)
            smtp.send_message(msg)
    except Exception as err:
        print(f"[REGISTRO] No se pudo enviar el correo a {correo}: {err}")


def enviar_codigo_recuperacion(correo: str, nombre: str, codigo: str):
    host = os.environ.get("SMTP_HOST")
    usuario_smtp = os.environ.get("SMTP_USER")
    clave_smtp = os.environ.get("SMTP_PASSWORD")

    if not (host and usuario_smtp and clave_smtp):
        print(f"[RECUPERACION] Código para {correo}: {codigo}")
        return

    msg = EmailMessage()
    msg["Subject"] = "Recuperación de contraseña"
    msg["From"] = os.environ.get("SMTP_FROM", usuario_smtp)
    msg["To"] = correo

    msg.set_content(
        f"""
        Hola {nombre},

        Has solicitado recuperar tu contraseña.

        Tu código de verificación es:

        {codigo}

        Este código expira en 15 minutos.

        Si no solicitaste este cambio, ignora este correo.
        """
    )

    try:
        with smtplib.SMTP(
            host,
            int(os.environ.get("SMTP_PORT", "587")),
            timeout=15
        ) as smtp:
            smtp.starttls()
            smtp.login(usuario_smtp, clave_smtp)
            smtp.send_message(msg)
    except Exception as err:
        print(f"Error enviando correo: {err}")


@api_router.post("/recuperar/solicitar")
def solicitar_recuperacion(datos: SolicitarRecuperacion, tareas: BackgroundTasks):
    """Genera y envía un código de 6 dígitos. Responde igual exista o no el correo (no revela cuentas)."""
    generica = {"mensaje": "Si el correo está registrado, te enviamos un código de verificación."}
    correo = datos.correo.strip().lower()

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        _asegurar_tabla_recuperacion(cursor)
        cursor.execute("SELECT id, nombre, email, rol FROM usuarios WHERE LOWER(email) = %s", (correo,))
        usuario = cursor.fetchone()
        if not usuario:
            return generica

        # Máximo un código por minuto por cuenta
        cursor.execute(
            "SELECT 1 FROM recuperacion_contrasena WHERE usuario_id = %s AND creado > (NOW() - INTERVAL 60 SECOND)",
            (usuario["id"],),
        )
        if cursor.fetchone():
            return generica

        codigo = f"{secrets.randbelow(1_000_000):06d}"
        cursor.execute("UPDATE recuperacion_contrasena SET usado = 1 WHERE usuario_id = %s", (usuario["id"],))
        cursor.execute(
            "INSERT INTO recuperacion_contrasena (usuario_id, codigo_hash, expira) VALUES (%s, %s, %s)",
            (usuario["id"], _hash_codigo(usuario["id"], codigo),
             _ahora_utc() + timedelta(minutes=RECUPERACION_MINUTOS)),
        )
        conexion.commit()
        tareas.add_task(
    enviar_codigo_recuperacion,
    usuario["email"],
    usuario["nombre"],
    codigo
)
        return generica
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error de base de datos: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/recuperar/restablecer")
def restablecer_contrasena(datos: RestablecerContrasena):
    if len(datos.nueva_contraseña) < 6:
        raise HTTPException(status_code=500, detail="La contraseña debe tener al menos 6 caracteres.")

    invalido = HTTPException(status_code=500, detail="Código inválido o vencido. Solicita uno nuevo.")
    correo = datos.correo.strip().lower()

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        _asegurar_tabla_recuperacion(cursor)
        cursor.execute("SELECT id FROM usuarios WHERE LOWER(email) = %s", (correo,))
        usuario = cursor.fetchone()
        if not usuario:
            raise invalido

        cursor.execute(
            """
            SELECT * FROM recuperacion_contrasena
            WHERE usuario_id = %s AND usado = 0 ORDER BY id DESC LIMIT 1
            """,
            (usuario["id"],),
        )
        registro = cursor.fetchone()
        if not registro or registro["expira"] < _ahora_utc() or registro["intentos"] >= RECUPERACION_MAX_INTENTOS:
            raise invalido

        if not hmac.compare_digest(registro["codigo_hash"], _hash_codigo(usuario["id"], datos.codigo.strip())):
            cursor.execute("UPDATE recuperacion_contrasena SET intentos = intentos + 1 WHERE id = %s", (registro["id"],))
            conexion.commit()
            raise invalido

        cursor.execute(
            "UPDATE usuarios SET contrasena = %s WHERE id = %s",
            (cifrar_contraseña(datos.nueva_contraseña), usuario["id"]),
        )
        cursor.execute("UPDATE recuperacion_contrasena SET usado = 1 WHERE usuario_id = %s", (usuario["id"],))
        conexion.commit()
        return {"mensaje": "Contraseña actualizada. Ya puedes iniciar sesión."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error de base de datos: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== BIBLIOTECA Y REPRODUCTOR DE MÚSICA ====================

CARPETA_MUSICA = Path(__file__).resolve().parent / "private_uploads" / "music"
MAX_ARCHIVO_MUSICA_BYTES = 50 * 1024 * 1024
TIPOS_MUSICA = {
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
}


def _validar_metadatos_cancion(titulo: str, artista: Optional[str]):
    if not titulo.strip() or len(titulo.strip()) > 150:
        raise HTTPException(status_code=500, detail="El título es obligatorio y debe tener máximo 150 caracteres.")
    if artista and len(artista.strip()) > 150:
        raise HTTPException(status_code=500, detail="El artista debe tener máximo 150 caracteres.")


def _youtube_video_id(parsed_url) -> Optional[str]:
    host = (parsed_url.hostname or "").lower()
    hosts_admitidos = {
        "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
        "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com",
    }
    if host not in hosts_admitidos:
        return None

    partes = [parte for parte in parsed_url.path.split("/") if parte]
    if host == "youtu.be":
        video_id = partes[0] if partes else ""
    elif parsed_url.path.rstrip("/") == "/watch":
        video_id = parse_qs(parsed_url.query).get("v", [""])[0]
    elif len(partes) >= 2 and partes[0] in {"embed", "shorts", "live", "v"}:
        video_id = partes[1]
    else:
        video_id = ""

    caracteres_id_validos = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-"
    if len(video_id) != 11 or any(caracter not in caracteres_id_validos for caracter in video_id):
        raise HTTPException(
            status_code=400,
            detail="Usa un enlace a un video individual de YouTube (watch, youtu.be, shorts o embed)."
        )
    return video_id


def _spotify_track_id(parsed_url) -> Optional[str]:
    host = (parsed_url.hostname or "").lower()
    if host not in {"open.spotify.com", "play.spotify.com"}:
        return None

    partes = [parte for parte in parsed_url.path.split("/") if parte]
    if partes and partes[0].lower().startswith("intl-"):
        partes = partes[1:]
    if partes and partes[0].lower() == "embed":
        partes = partes[1:]

    if (
        len(partes) != 2
        or partes[0].lower() != "track"
        or not re.fullmatch(r"[A-Za-z0-9]{22}", partes[1])
    ):
        raise HTTPException(
            status_code=400,
            detail="Usa un enlace a una canción individual de Spotify."
        )
    return partes[1]


def _validar_url_musica(url: str) -> tuple[str, str]:
    url = url.strip()
    parsed = urlparse(url)
    if (
        len(url) > 2048
        or parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or any(ord(caracter) < 32 for caracter in url)
    ):
        raise HTTPException(status_code=500, detail="Ingresa una URL HTTP/HTTPS válida y directa al archivo.")
    spotify_track_id = _spotify_track_id(parsed)
    if spotify_track_id:
        return f"https://open.spotify.com/track/{spotify_track_id}", "audio/spotify"

    video_id = _youtube_video_id(parsed)
    if video_id:
        return f"https://www.youtube.com/watch?v={video_id}", "video/youtube"

    extension = Path(parsed.path).suffix.lower()
    media_type = TIPOS_MUSICA.get(extension)
    if not media_type:
        raise HTTPException(
            status_code=400,
            detail="Usa un enlace directo .mp3/.mp4, un video individual de YouTube o una canción de Spotify."
        )
    return url, media_type


def _cancion_archivo_usuario(usuario_id: int, nombre_archivo: str) -> Path:
    return CARPETA_MUSICA / str(usuario_id) / Path(nombre_archivo).name


@api_router.get("/musica/canciones")
def listar_canciones_musica(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT c.id, c.titulo, c.artista, c.origen, c.url_audio,
                   c.tipo_mime, c.fecha_creacion,
                   (f.cancion_id IS NOT NULL) AS favorita
            FROM musica_canciones c
            LEFT JOIN musica_favoritas f
                ON f.cancion_id = c.id AND f.usuario_id = c.usuario_id
            WHERE c.usuario_id = %s
            ORDER BY c.fecha_creacion DESC, c.id DESC
            """,
            (usuario_actual["id"],)
        )
        return [serializar(cancion) for cancion in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar tu música: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/musica/canciones/url", status_code=201)
def agregar_cancion_url(
    datos: CancionUrlRequest,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    _validar_metadatos_cancion(datos.titulo, datos.artista)
    url, media_type = _validar_url_musica(datos.url)
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO musica_canciones
                (usuario_id, titulo, artista, origen, url_audio, tipo_mime)
            VALUES (%s, %s, %s, 'url', %s, %s)
            """,
            (
                usuario_actual["id"], datos.titulo.strip(),
                (datos.artista or "").strip() or None, url, media_type
            )
        )
        conexion.commit()
        return {"id": cursor.lastrowid, "mensaje": "Canción agregada a tu biblioteca."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al guardar la canción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/musica/canciones/archivo", status_code=201)
async def subir_cancion_musica(
    titulo: str = Form(...),
    artista: Optional[str] = Form(None),
    archivo: UploadFile = File(...),
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    _validar_metadatos_cancion(titulo, artista)
    extension = Path(archivo.filename or "").suffix.lower()
    media_type = TIPOS_MUSICA.get(extension)
    if not media_type:
        raise HTTPException(status_code=415, detail="Solo se permiten archivos MP3 o MP4.")

    contenido = await archivo.read(MAX_ARCHIVO_MUSICA_BYTES + 1)
    if not contenido:
        raise HTTPException(status_code=500, detail="El archivo está vacío.")
    if len(contenido) > MAX_ARCHIVO_MUSICA_BYTES:
        raise HTTPException(status_code=413, detail="El archivo no debe superar 50 MB.")

    es_mp3 = (
        contenido.startswith(b"ID3")
        or (
            len(contenido) >= 2
            and contenido[0] == 0xFF
            and contenido[1] & 0xE0 == 0xE0
        )
    )
    es_mp4 = len(contenido) >= 12 and contenido[4:8] == b"ftyp"
    if (extension == ".mp3" and not es_mp3) or (extension == ".mp4" and not es_mp4):
        raise HTTPException(status_code=415, detail="El contenido no coincide con la extensión MP3 o MP4.")

    usuario_id = usuario_actual["id"]
    nombre_archivo = f"{secrets.token_urlsafe(24)}{extension}"
    ruta_archivo = _cancion_archivo_usuario(usuario_id, nombre_archivo)
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        ruta_archivo.parent.mkdir(parents=True, exist_ok=True)
        ruta_archivo.write_bytes(contenido)
    except OSError:
        cursor.close()
        conexion.close()
        try:
            ruta_archivo.unlink()
        except FileNotFoundError:
            pass
        raise HTTPException(status_code=500, detail="No se pudo guardar el archivo de música.")

    try:
        cursor.execute(
            """
            INSERT INTO musica_canciones
                (usuario_id, titulo, artista, origen, nombre_archivo, tipo_mime)
            VALUES (%s, %s, %s, 'archivo', %s, %s)
            """,
            (
                usuario_id, titulo.strip(), (artista or "").strip() or None,
                nombre_archivo, media_type
            )
        )
        cancion_id = cursor.lastrowid
        conexion.commit()
        return {"id": cancion_id, "mensaje": "Archivo agregado a tu biblioteca."}
    except mysql.connector.Error as err:
        conexion.rollback()
        try:
            ruta_archivo.unlink()
        except FileNotFoundError:
            pass
        raise HTTPException(status_code=500, detail=f"Error al registrar el archivo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/musica/canciones/{cancion_id}/archivo")
def reproducir_archivo_musica(
    cancion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT nombre_archivo, tipo_mime FROM musica_canciones
            WHERE id = %s AND usuario_id = %s AND origen = 'archivo'
            """,
            (cancion_id, usuario_actual["id"])
        )
        cancion = cursor.fetchone()
        if not cancion:
            raise HTTPException(status_code=404, detail="No se encontró el archivo en tu biblioteca.")
        ruta = _cancion_archivo_usuario(usuario_actual["id"], cancion["nombre_archivo"])
        if not ruta.is_file():
            raise HTTPException(status_code=404, detail="El archivo de música ya no está disponible.")
        return FileResponse(
            ruta,
            media_type=cancion["tipo_mime"],
            filename=f"cancion-{cancion_id}{ruta.suffix.lower()}",
            headers={"Cache-Control": "private, no-store"}
        )
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al leer la canción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/musica/canciones/{cancion_id}")
def eliminar_cancion_musica(
    cancion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT nombre_archivo FROM musica_canciones WHERE id = %s AND usuario_id = %s",
            (cancion_id, usuario_actual["id"])
        )
        cancion = cursor.fetchone()
        if not cancion:
            raise HTTPException(status_code=404, detail="No se encontró la canción en tu biblioteca.")
        cursor.execute(
            "DELETE FROM musica_canciones WHERE id = %s AND usuario_id = %s",
            (cancion_id, usuario_actual["id"])
        )
        conexion.commit()
        if cancion["nombre_archivo"]:
            try:
                _cancion_archivo_usuario(usuario_actual["id"], cancion["nombre_archivo"]).unlink()
            except FileNotFoundError:
                pass
            except OSError:
                raise HTTPException(status_code=500, detail="La canción se eliminó, pero no se pudo borrar su archivo.")
        return {"mensaje": "Canción eliminada de tu biblioteca."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al eliminar la canción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/musica/canciones/{cancion_id}/favorita")
def marcar_cancion_favorita(
    cancion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "SELECT id FROM musica_canciones WHERE id = %s AND usuario_id = %s",
            (cancion_id, usuario_actual["id"])
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró la canción en tu biblioteca.")
        cursor.execute(
            "INSERT IGNORE INTO musica_favoritas (usuario_id, cancion_id) VALUES (%s, %s)",
            (usuario_actual["id"], cancion_id)
        )
        conexion.commit()
        return {"favorita": True}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al guardar favorito: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/musica/canciones/{cancion_id}/favorita")
def quitar_cancion_favorita(
    cancion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            DELETE f FROM musica_favoritas f
            JOIN musica_canciones c ON c.id = f.cancion_id
            WHERE f.usuario_id = %s AND f.cancion_id = %s AND c.usuario_id = %s
            """,
            (usuario_actual["id"], cancion_id, usuario_actual["id"])
        )
        conexion.commit()
        return {"favorita": False}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al quitar favorito: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/musica/playlists")
def listar_playlists_musica(usuario_actual: dict = Depends(obtener_usuario_actual)):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT p.id, p.nombre, COUNT(pc.cancion_id) AS cantidad
            FROM musica_playlists p
            LEFT JOIN musica_playlist_canciones pc ON pc.playlist_id = p.id
            WHERE p.usuario_id = %s
            GROUP BY p.id, p.nombre
            ORDER BY p.nombre
            """,
            (usuario_actual["id"],)
        )
        return cursor.fetchall()
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar playlists: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/musica/playlists", status_code=201)
def crear_playlist_musica(
    datos: PlaylistCrearRequest,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    nombre = datos.nombre.strip()
    if not nombre or len(nombre) > 100:
        raise HTTPException(status_code=500, detail="El nombre de la playlist es obligatorio y debe tener máximo 100 caracteres.")
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "INSERT INTO musica_playlists (usuario_id, nombre) VALUES (%s, %s)",
            (usuario_actual["id"], nombre)
        )
        conexion.commit()
        return {"id": cursor.lastrowid, "nombre": nombre}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al crear playlist: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/musica/playlists/{playlist_id}")
def eliminar_playlist_musica(
    playlist_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "DELETE FROM musica_playlists WHERE id = %s AND usuario_id = %s",
            (playlist_id, usuario_actual["id"])
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="No se encontró la playlist.")
        conexion.commit()
        return {"mensaje": "Playlist eliminada."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al eliminar playlist: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/musica/playlists/{playlist_id}/canciones")
def obtener_canciones_playlist(
    playlist_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT id FROM musica_playlists WHERE id = %s AND usuario_id = %s",
            (playlist_id, usuario_actual["id"])
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró la playlist.")
        cursor.execute(
            """
            SELECT c.id, c.titulo, c.artista, c.origen, c.url_audio,
                   c.tipo_mime, c.fecha_creacion,
                   (f.cancion_id IS NOT NULL) AS favorita
            FROM musica_playlist_canciones pc
            JOIN musica_canciones c ON c.id = pc.cancion_id
            LEFT JOIN musica_favoritas f
                ON f.cancion_id = c.id AND f.usuario_id = c.usuario_id
            WHERE pc.playlist_id = %s AND c.usuario_id = %s
            ORDER BY pc.posicion, c.id
            """,
            (playlist_id, usuario_actual["id"])
        )
        return [serializar(cancion) for cancion in cursor.fetchall()]
    except mysql.connector.Error as err:
        raise HTTPException(status_code=500, detail=f"Error al consultar canciones de playlist: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/musica/playlists/{playlist_id}/canciones", status_code=201)
def agregar_cancion_playlist(
    playlist_id: int,
    datos: PlaylistAgregarCancionRequest,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "SELECT id FROM musica_playlists WHERE id = %s AND usuario_id = %s",
            (playlist_id, usuario_actual["id"])
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró la playlist.")
        cursor.execute(
            "SELECT id FROM musica_canciones WHERE id = %s AND usuario_id = %s",
            (datos.cancion_id, usuario_actual["id"])
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="No se encontró la canción en tu biblioteca.")
        cursor.execute(
            "SELECT COALESCE(MAX(posicion), -1) + 1 FROM musica_playlist_canciones WHERE playlist_id = %s",
            (playlist_id,)
        )
        posicion = cursor.fetchone()[0]
        cursor.execute(
            """
            INSERT INTO musica_playlist_canciones (playlist_id, cancion_id, posicion)
            VALUES (%s, %s, %s)
            """,
            (playlist_id, datos.cancion_id, posicion)
        )
        conexion.commit()
        return {"mensaje": "Canción agregada a la playlist."}
    except mysql.connector.IntegrityError:
        conexion.rollback()
        raise HTTPException(status_code=409, detail="La canción ya está en esta playlist.")
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al agregar a playlist: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/musica/playlists/{playlist_id}/canciones/{cancion_id}")
def quitar_cancion_playlist(
    playlist_id: int,
    cancion_id: int,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            DELETE pc FROM musica_playlist_canciones pc
            JOIN musica_playlists p ON p.id = pc.playlist_id
            JOIN musica_canciones c ON c.id = pc.cancion_id
            WHERE pc.playlist_id = %s AND pc.cancion_id = %s
              AND p.usuario_id = %s AND c.usuario_id = %s
            """,
            (playlist_id, cancion_id, usuario_actual["id"], usuario_actual["id"])
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="No se encontró esa canción en tu playlist.")
        conexion.commit()
        return {"mensaje": "Canción eliminada de la playlist."}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=500, detail=f"Error al quitar canción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== REGISTRO DE RUTAS ====================

app.include_router(api_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)