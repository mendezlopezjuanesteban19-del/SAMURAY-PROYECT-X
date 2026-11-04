import hashlib
import hmac
import os
import random
import secrets
import smtplib
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone, date
from decimal import Decimal
from enum import Enum
from typing import Literal, Optional, List, Union
from dotenv import load_dotenv
load_dotenv()
import bcrypt
import jwt
import mysql.connector
from fastapi import FastAPI, HTTPException, APIRouter, Depends, Header, status
from fastapi.responses import JSONResponse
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
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

api_router = APIRouter(prefix="/api")

# Precios oficiales de cada plan: el servidor NO confía en el monto que envía el navegador.
PRECIOS_PLANES = {
    "INICIACIÓN": 75000,
    "INT / AVANZADO": 118000,
    "KIDS": 15000,
}

# Catálogo de la tienda (mismo nombre y precio que muestra el index.html)
PRECIOS_PRODUCTOS = {
    "Chaleco": 60000,
    "Buso": 80000,
    "Gorra Samuray Edition": 45000,
    "Sudadera negra y estampada": 75000,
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

# ==================== MODELOS PYDANTIC ====================

class UsuarioCrear(BaseModel):
    nombre: str
    correo: str
    telefono: Optional[str] = None
    contraseña: str
    rol: RolEnum
    codigo_acceso: Optional[str] = None


class LoginRequest(BaseModel):
    correo: str
    contraseña: str


class CrearSuscripcionRequest(BaseModel):
    usuario_id: int
    tipo_plan: str
    metodo_pago: str
    monto: float


class PagoRequest(BaseModel):
    usuario_id: int
    nombre_titular: str
    plan_nombre: str
    monto: float
    metodo_pago: str
    detalles_pago: Optional[dict] = None


class PagoNequiRequest(BaseModel):
    usuario_id: int
    nombre_titular: str
    plan_nombre: str
    monto: float
    telefono_nequi: str


class GrupoCrear(BaseModel):
    # El creador real se toma siempre del token, así que este campo se acepta pero se ignora.
    id_usuario: Optional[Union[int, str]] = None
    nombre: str
    descripcion: Optional[str] = None
    foto_url: Optional[str] = None


class GrupoActualizar(BaseModel):
    id_usuario: Optional[Union[int, str]] = None
    nombre: Optional[str] = None
    descripcion: Optional[str] = None
    foto_url: Optional[str] = None


class AsignarMiembros(BaseModel):
    usuario_ids: List[int]


class CompraTienda(BaseModel):
    usuario_id: int
    producto: str
    monto: float
    metodo_pago: Literal["Nequi", "Tarjeta"]
    correo: EmailStr


class ContenidoCrear(BaseModel):
    tipo_contenido: Literal["imagen", "video"]
    url_recurso: str
    titulo: Optional[str] = None
    descripcion: Optional[str] = None

# ==================== AUTENTICACIÓN Y USUARIOS ====================

@api_router.post("/login/")
def login(datos: LoginRequest):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT * FROM usuarios WHERE email = %s", (datos.correo,))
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

        token = crear_token({
            "id": usuario["id"],
            "nombre": usuario["nombre"],
            "email": usuario["email"],
            "rol": usuario["rol"],
        })

        return {
            "token": token,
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
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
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
        raise HTTPException(status_code=400, detail="Ya existe un usuario con ese correo.")
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al guardar usuario: {err.msg}")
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


def _validar_plan_y_monto(plan: str, monto: float):
    if plan not in PRECIOS_PLANES:
        raise HTTPException(status_code=400, detail=f"Plan desconocido: {plan}")
    if int(monto) != PRECIOS_PLANES[plan]:
        raise HTTPException(status_code=400, detail="El monto no coincide con el precio del plan.")


@api_router.post("/crear-suscripcion")
def crear_suscripcion(
    datos: CrearSuscripcionRequest,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    verificar_propietario_o_admin(datos.usuario_id, usuario_actual)
    _validar_plan_y_monto(datos.tipo_plan, datos.monto)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        existente = _plan_activo(cursor, datos.usuario_id)
        if existente:
            raise HTTPException(
                status_code=400,
                detail=f"El usuario ya está inscrito en {existente['plan_nombre']}"
            )

        num_factura = f"FAC-{random.randint(100000, 999999)}"
        ahora = datetime.now()

        # profesor_id, fecha/hora de clase quedan en NULL: se asignan luego al agendar.
        cursor.execute(
            """
            INSERT INTO inscripciones
                (usuario_id, num_factura, plan_nombre, nombre_clase, monto, metodo_pago,
                 fecha_pago, estado_pago)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                datos.usuario_id, num_factura, datos.tipo_plan, datos.tipo_plan,
                datos.monto, datos.metodo_pago, ahora, "APROBADO"
            )
        )
        conexion.commit()

        return {
            "status": "exito",
            "mensaje": "Suscripción registrada exitosamente",
            "num_factura": num_factura,
            "fecha": ahora.strftime("%Y-%m-%d %H:%M:%S"),
        }
    except mysql.connector.Error as err:
        conexion.rollback()
        print(f"--- ERROR MYSQL DETALLADO: {err} ---")
        raise HTTPException(status_code=400, detail=f"Error en la base de datos (MySQL): {err.msg}")
    finally:
        cursor.close()
        conexion.close()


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
def procesar_pago(
    pago: PagoRequest,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ESTUDIANTE.value))
):
    if usuario_actual["id"] != pago.usuario_id:
        raise HTTPException(status_code=403, detail="No puedes inscribir a otro usuario.")
    _validar_plan_y_monto(pago.plan_nombre, pago.monto)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        existente = _plan_activo(cursor, pago.usuario_id)
        if existente:
            raise HTTPException(
                status_code=400,
                detail=f"El usuario ya está inscrito en la clase {existente['plan_nombre']}"
            )

        num_factura = f"FAC-{random.randint(100000, 999999)}"
        fecha_actual = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        cursor.execute(
            """
            INSERT INTO inscripciones (usuario_id, num_factura, plan_nombre, nombre_clase, monto,
                                       metodo_pago, fecha_pago, estado_pago)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (pago.usuario_id, num_factura, pago.plan_nombre, pago.plan_nombre, pago.monto,
             pago.metodo_pago, fecha_actual, "APROBADO")
        )
        conexion.commit()

        return {
            "status": "exito",
            "mensaje": "Pago registrado con éxito",
            "num_factura": num_factura,
            "fecha": fecha_actual,
            "plan_nombre": pago.plan_nombre,
            "monto": pago.monto
        }
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al guardar el pago: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/procesar-pago-nequi")
def procesar_pago_nequi(
    pago: PagoNequiRequest,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ESTUDIANTE.value))
):
    if usuario_actual["id"] != pago.usuario_id:
        raise HTTPException(status_code=403, detail="No puedes inscribir a otro usuario.")
    _validar_plan_y_monto(pago.plan_nombre, pago.monto)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        existente = _plan_activo(cursor, pago.usuario_id)
        if existente:
            raise HTTPException(
                status_code=400,
                detail=f"El usuario ya cuenta con una inscripción activa en {existente['plan_nombre']}"
            )

        id_transaccion = f"NEQ-{random.randint(1000000, 9999999)}"
        num_factura = f"FAC-{random.randint(100000, 999999)}"
        fecha_actual = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        cursor.execute(
            """
            INSERT INTO inscripciones (usuario_id, num_factura, plan_nombre, nombre_clase, monto,
                                       metodo_pago, fecha_pago, id_transaccion_pasarela, estado_pago)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (pago.usuario_id, num_factura, pago.plan_nombre, pago.plan_nombre, pago.monto,
             "Nequi", fecha_actual, id_transaccion, "APROBADO")
        )
        conexion.commit()

        return {
            "status": "exito",
            "mensaje": "Notificación Nequi enviada al dispositivo. Confirmando transacción...",
            "id_transaccion": id_transaccion,
            "num_factura": num_factura,
            "fecha": fecha_actual,
            "plan_nombre": pago.plan_nombre
        }
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al iniciar pago Nequi: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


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
        raise HTTPException(status_code=400, detail=f"Error al cancelar inscripción: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== TIENDA ====================

@api_router.post("/comprar")
def comprar_producto(
    compra: CompraTienda,
    usuario_actual: dict = Depends(obtener_usuario_actual)
):
    verificar_propietario_o_admin(compra.usuario_id, usuario_actual)

    # El precio sale del servidor, no del navegador.
    if compra.producto not in PRECIOS_PRODUCTOS:
        raise HTTPException(status_code=400, detail=f"Producto desconocido: {compra.producto}")
    precio = PRECIOS_PRODUCTOS[compra.producto]
    if int(compra.monto) != precio:
        raise HTTPException(status_code=400, detail="El monto no coincide con el precio del producto.")

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        # Producto: se busca por nombre y, si aún no está en la tabla, se crea.
        cursor.execute("SELECT id FROM productos WHERE nombre = %s", (compra.producto,))
        fila = cursor.fetchone()
        if fila:
            producto_id = fila["id"]
        else:
            cursor.execute(
                "INSERT INTO productos (nombre, precio, categoria) VALUES (%s, %s, %s)",
                (compra.producto, precio, "merch")
            )
            producto_id = cursor.lastrowid

        num_factura = f"TIE-{random.randint(100000, 999999)}"
        ahora = datetime.now()

        cursor.execute(
            """
            INSERT INTO ventas (usuario_id, total, estado, num_factura, metodo_pago, correo_contacto)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (compra.usuario_id, precio, "completada", num_factura, compra.metodo_pago, compra.correo)
        )
        venta_id = cursor.lastrowid

        cursor.execute(
            "INSERT INTO detalle_ventas (venta_id, producto_id, cantidad, precio_unitario) VALUES (%s, %s, %s, %s)",
            (venta_id, producto_id, 1, precio)
        )
        conexion.commit()

        return {
            "status": "exito",
            "mensaje": "Compra registrada con éxito",
            "num_factura": num_factura,
            "fecha": ahora.strftime("%Y-%m-%d %H:%M:%S"),
            "producto": compra.producto,
            "monto": precio,
            "correo": compra.correo,
        }
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al registrar la compra: {err.msg}")
    finally:
        cursor.close()
        conexion.close()

# ==================== GRUPOS ====================

@api_router.post("/grupos")
def crear_grupo(grupo: GrupoCrear, usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            "INSERT INTO grupos (nombre, descripcion, foto_url, creado_por) VALUES (%s, %s, %s, %s)",
            (grupo.nombre, grupo.descripcion, grupo.foto_url, usuario_actual["id"])
        )
        conexion.commit()
        return {"mensaje": "Grupo creado correctamente", "id": cursor.lastrowid}
    except mysql.connector.IntegrityError:
        conexion.rollback()
        raise HTTPException(status_code=400, detail="Ya existe un grupo con ese nombre.")
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al crear grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/grupos")
def listar_grupos(usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value, RolEnum.PROFESOR.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, nombre, descripcion, foto_url, fecha_creacion FROM grupos ORDER BY nombre")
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
    if datos.foto_url is not None:
        campos.append("foto_url = %s")
        valores.append(datos.foto_url)

    if not campos:
        raise HTTPException(status_code=400, detail="No enviaste ningún campo para actualizar.")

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
        raise HTTPException(status_code=400, detail=f"Error al actualizar grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/grupos/{grupo_id}")
def eliminar_grupo(grupo_id: int, usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("DELETE FROM grupos WHERE id = %s", (grupo_id,))
        conexion.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Grupo no encontrado.")

        return {"mensaje": "Grupo eliminado correctamente"}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al eliminar grupo: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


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
        raise HTTPException(status_code=400, detail=f"Error al asignar miembros: {err.msg}")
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
        raise HTTPException(status_code=400, detail=f"Error al quitar miembro: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.get("/mi-grupo/{usuario_id}")
def obtener_mi_grupo(usuario_id: int, usuario_actual: dict = Depends(obtener_usuario_actual)):
    verificar_propietario_o_admin(usuario_id, usuario_actual)

    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        # El front espera { tiene_grupo, grupo: { nombre, descripcion, foto_url } }
        cursor.execute(
            """
            SELECT g.id, g.nombre, g.descripcion, g.foto_url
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

@api_router.get("/contenido")
def listar_contenido():
    conexion = obtener_conexion()
    cursor = conexion.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, tipo_contenido, titulo, url_recurso, descripcion, fecha_publicacion
            FROM contenido_academia
            ORDER BY fecha_publicacion DESC, id DESC
            """
        )
        return [serializar(fila) for fila in cursor.fetchall()]
    finally:
        cursor.close()
        conexion.close()


@api_router.post("/contenido")
def publicar_contenido(
    datos: ContenidoCrear,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO contenido_academia (tipo_contenido, titulo, url_recurso, descripcion, creado_por)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (datos.tipo_contenido, datos.titulo, datos.url_recurso, datos.descripcion, usuario_actual["id"])
        )
        conexion.commit()
        return {"mensaje": "Contenido publicado correctamente", "id": cursor.lastrowid}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al publicar contenido: {err.msg}")
    finally:
        cursor.close()
        conexion.close()


@api_router.delete("/contenido/{contenido_id}")
def eliminar_contenido(
    contenido_id: int,
    usuario_actual: dict = Depends(requiere_rol(RolEnum.ADMIN.value))
):
    conexion = obtener_conexion()
    cursor = conexion.cursor()
    try:
        cursor.execute("DELETE FROM contenido_academia WHERE id = %s", (contenido_id,))
        conexion.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Contenido no encontrado.")

        return {"mensaje": "Contenido eliminado correctamente"}
    except mysql.connector.Error as err:
        conexion.rollback()
        raise HTTPException(status_code=400, detail=f"Error al eliminar contenido: {err.msg}")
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
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 6 caracteres.")

    invalido = HTTPException(status_code=400, detail="Código inválido o vencido. Solicita uno nuevo.")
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


# ==================== REGISTRO DE RUTAS ====================

app.include_router(api_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)