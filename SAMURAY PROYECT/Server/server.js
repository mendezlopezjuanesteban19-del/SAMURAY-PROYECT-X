const express = require('express');
const path = require('path');
const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Archivos estáticos (tu frontend: html, css, js, y sweetalert2 si lo sirves desde node_modules)
app.use(express.static(path.join(__dirname, 'public')));
app.use('/sweetalert2', express.static(path.join(__dirname, 'node_modules/sweetalert2/dist')));

// Ruta de prueba: verifica que el servidor y la base de datos funcionan
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ ok: true, db: 'conectada' });
        
    } catch (err) {
        console.error(err);
        res.status(500).json({ ok: false, error: 'No se pudo conectar a la base de datos' });
    }
});

// Ejemplo de CRUD (cambia "productos" por el nombre real de tu tabla)

// ==================== CRUD POR ROLES (en memoria) ====================

let usuarios = [
    { id: 1, nombre: 'Ana Pérez',   correo: 'ana@correo.com',   rol: 'estudiante',    programa: 'Salsa - Iniciación' },
    { id: 2, nombre: 'Carlos Ruiz', correo: 'carlos@correo.com', rol: 'profesor',      programa: 'Salsa - Avanzado' },
    { id: 3, nombre: 'Laura Díaz',  correo: 'laura@correo.com',  rol: 'administrador', programa: 'Gestión académica' }
];
let siguienteId = 4;

// Crea las 5 operaciones para un rol. "ruta" es la URL y "rol" el valor guardado.
function crearCrudPorRol(ruta, rol) {
    const etiqueta = rol.charAt(0).toUpperCase() + rol.slice(1);

    // GET - listar todos los de ese rol
    app.get(`/${ruta}`, (req, res) => {
        res.json(usuarios.filter(u => u.rol === rol));
    });

    // GET - uno por ID
    app.get(`/${ruta}/:id`, (req, res) => {
        const u = usuarios.find(u => u.id === Number(req.params.id) && u.rol === rol);
        if (!u) return res.status(404).json({ error: `${etiqueta} no encontrado` });
        res.json(u);
    });

    // POST - crear
    app.post(`/${ruta}`, (req, res) => {
        const { nombre, correo, programa } = req.body;
        if (!nombre || !correo || !programa) {
            return res.status(400).json({ error: 'nombre, correo y programa son obligatorios' });
        }
        const nuevo = { id: siguienteId++, nombre, correo, rol, programa };
        usuarios.push(nuevo);
        res.status(201).json(nuevo);
    });

    // PUT - reemplazar todas las propiedades
    app.put(`/${ruta}/:id`, (req, res) => {
        const i = usuarios.findIndex(u => u.id === Number(req.params.id) && u.rol === rol);
        if (i === -1) return res.status(404).json({ error: `${etiqueta} no encontrado` });

        const { nombre, correo } = req.body;
        if (!nombre || !correo) {
            return res.status(400).json({ error: 'PUT requiere nombre, correo' });
        }
        usuarios[i] = { id: usuarios[i].id, nombre, correo, rol };
        res.json(usuarios[i]);
    });

    // PATCH - actualizar solo lo enviado
    app.patch(`/${ruta}/:id`, (req, res) => {
        const u = usuarios.find(u => u.id === Number(req.params.id) && u.rol === rol);
        if (!u) return res.status(404).json({ error: `${etiqueta} no encontrado` });

        const { nombre, correo} = req.body;
        if (nombre !== undefined)   u.nombre = nombre;
        if (correo !== undefined)   u.correo = correo;
        res.json(u);
    });

    // DELETE - eliminar
    app.delete(`/${ruta}/:id`, (req, res) => {
        const i = usuarios.findIndex(u => u.id === Number(req.params.id) && u.rol === rol);
        if (i === -1) return res.status(404).json({ error: `${etiqueta} no encontrado` });

        const [eliminado] = usuarios.splice(i, 1);
        res.json({ mensaje: `${etiqueta} eliminado`, usuario: eliminado });
    });
}

crearCrudPorRol('estudiantes', 'estudiante');
crearCrudPorRol('profesores', 'profesor');
crearCrudPorRol('administradores', 'administrador');

// Extra: ver todos los usuarios juntos
app.get('/usuarios', (req, res) => res.json(usuarios));
 app.get('/api/productos', async (req, res) => {
     try {
         const [rows] = await pool.query('SELECT * FROM productos');
         res.json(rows);
     } catch (err) {
         console.error(err);
         res.status(500).json({ error: 'Error al obtener productos' });
     }
});

 app.post('/api/productos', async (req, res) => {
    try {
       const { nombre, precio } = req.body;
       const [result] = await pool.query(
            'INSERT INTO productos (nombre, precio) VALUES (?, ?)', [nombre, precio]
         );
         res.status(201).json({ id: result.insertId });
     } catch (err) {
         console.error(err);
         res.status(500).json({ error: 'Error al crear producto' });
     }
 });

// 404 para rutas de API no existentes
app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});