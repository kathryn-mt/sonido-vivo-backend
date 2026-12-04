
'use strict';

const express = require('express');
const router = express.Router();

// ==========================================
// MIDDLEWARES DE AUTENTICACIÓN
// ==========================================

const {
    verificarToken,
    verificarRol
} = require('../middlewares/auth.middleware');

// ==========================================
// CONTROLADOR DE PAGOS
// ==========================================

const pagosController = require(
    '../controllers/pagos.controller'
);
// ==========================================
// CONTROLADOR DE NOTIFICACIONES
// ==========================================

const pagosWebhookController = require(
    '../controllers/pagos.webhook.controller'
);

// ==========================================
// RUTAS DE MERCADO PAGO
// ==========================================

// Crear o recuperar una orden de Checkout Pro.
// POST /api/v1/pagos
router.post(
    '/',
    verificarToken,
    verificarRol(['CLIENTE']),
    pagosController.crearPago
);

// Consultar el estado del pago de un pedido.
// GET /api/v1/pagos/:idPedido/estado
router.get(
    '/:idPedido/estado',
    verificarToken,
    verificarRol(['CLIENTE']),
    pagosController.consultarEstadoPago
);

// ==========================================
// EXPORTAR RUTAS
// ==========================================
// ==========================================
// WEBHOOK DE MERCADO PAGO
// ==========================================

// POST /api/v1/pagos/webhook
// Mercado Pago no utiliza el JWT del cliente.
// La autenticidad se valida mediante x-signature.
router.post(
    '/webhook',
    pagosWebhookController.recibirNotificacion
);
module.exports = router;
