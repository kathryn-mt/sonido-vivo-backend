
const express = require('express');
const authRoutes = require('./routes/auth.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const productosRoutes = require('./routes/productos.routes');
const categoriasRoutes = require('./routes/categorias.routes');
const pedidosRoutes = require('./routes/pedidos.routes');
const swaggerDocs = require('./docs/swagger');
const pagosRoutes = require('./routes/pagos.routes');
const reportesRoutes = require('./routes/reportes.routes');
// Crear servidor Express
const app = express();
require('dotenv').config();

const PORT = Number(process.env.PORT) || 3000;

// CONFIGURACIÓN DEL SERVIDOR

app.use(express.json());

swaggerDocs.register(app);

// RUTAS DE AUTENTICACIÓN - NOEMÍ
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/usuarios', usuariosRoutes);

// RUTAS DE PRODUCTOS - KATY
app.use('/api/v1/productos', productosRoutes);
app.use('/api/v1/categorias', categoriasRoutes);

// RUTAS DE PEDIDOS - MATÍAS
app.use('/api/v1/pedidos', pedidosRoutes);
app.use('/api/v1/pagos', pagosRoutes);
app.use('/api/v1/reportes', reportesRoutes);

// RUTA PARA COMPROBAR EL SERVIDOR
app.get('/api/saludo', (req, res) => {
    return res.status(200).json({
        mensaje: 'Hola desde el backend de Sonido Vivo',
        servicio: 'Amazon EC2 con Node.js y Express'
    });
});

// ==========================================
// INICIAR SERVIDOR
// ==========================================

// Iniciar el servidor solo cuando se ejecuta
// directamente con node server.js.
if (require.main === module) {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(
            `Servidor de Sonido Vivo funcionando en el puerto ${PORT}`
        );
    });
}

// Exportar Express para pruebas automatizadas.
module.exports = app;
