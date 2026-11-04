const mysql = require('mysql2/promise');

// Conexión configurable por variables de entorno (con los valores locales por defecto)
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'Samuray',
    waitForConnections: true,
    connectionLimit: 10
});

module.exports = pool;
