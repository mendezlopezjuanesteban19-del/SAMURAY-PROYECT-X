// Cambia TU_IP_LOCAL por la IPv4 de tu PC en la red local (ej. 192.168.1.25)
const API_BASE_URL = "http://127.0.0.1:8000/api";

export async function loginMovil(correo, contraseña) {
  const respuesta = await fetch(`${API_BASE_URL}/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      correo: correo.trim(),
      contraseña,
    }),
  });

  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.detail || "Error al iniciar sesión");
  }

  // Retorna { token, usuario: { id, nombre, email, correo, rol } }
  return datos;
}

export async function apiMovil(ruta, token, opciones = {}) {
  const respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
    ...opciones,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opciones.headers || {}),
    },
  });

  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.detail || "Error en la petición");
  }
  return datos;
}