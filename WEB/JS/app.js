// Ejemplo base para cliente móvil (fetch / axios)
const API_BASE = "http://TU_IP_LOCAL:8000/api"; // o https://tu-dominio.com/api

export async function iniciarSesionMovil(correo, contraseña) {
  const resp = await fetch(`${API_BASE}/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ correo, contraseña }),
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.detail || "No se pudo iniciar sesión");
  }

  // Guarda data.token y data.usuario en almacenamiento seguro del dispositivo
  return data;
}

export async function peticionAutenticada(ruta, token, opciones = {}) {
  const resp = await fetch(`${API_BASE}${ruta}`, {
    ...opciones,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(opciones.headers || {}),
    },
  });

  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.detail || "Error en la solicitud");
  }
  return data;
}