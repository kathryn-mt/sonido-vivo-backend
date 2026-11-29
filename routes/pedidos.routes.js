
const express = require('express');
const router = express.Router();

const authMiddleware = require('../middlewares/auth.middleware');

const verificarToken = authMiddleware.verificarToken;
const verificarRol = authMiddleware.verificarRol;

const pedidosController = require('../controllers/pedidos.controller');

// Crear un pedido: cliente autenticado
router.post(
    '/',
    verificarToken,
    verificarRol(['CLIENTE']),
    pedidosController.crearPedido
);

// Listar pedidos según el rol
router.get(
    '/',
    verificarToken,
    verificarRol(['CLIENTE', 'VENDEDOR', 'ADMINISTRADOR']),
    pedidosController.listarPedidos
);

// Consultar un pedido específico
router.get(
    '/:id',
    verificarToken,
    verificarRol(['CLIENTE', 'VENDEDOR', 'ADMINISTRADOR']),
    pedidosController.obtenerPedidoPorId
);

// Cambiar estado: vendedor o administrador
router.patch(
    '/:id/estado',
    verificarToken,
    verificarRol(['VENDEDOR', 'ADMINISTRADOR']),
    pedidosController.actualizarEstadoPedido
);

module.exports = router;
