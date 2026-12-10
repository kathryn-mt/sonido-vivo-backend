'use strict';

const express = require('express');
const router = express.Router();

const authMiddleware = require('../middlewares/auth.middleware');
const reportesController = require('../controllers/reportes.controller');

function protegerReporte(controlador) {
    return [
        authMiddleware.verificarToken,
        authMiddleware.verificarRol(['ADMINISTRADOR']),
        controlador
    ];
}

router.get(
    '/resumen',
    ...protegerReporte(reportesController.obtenerResumen)
);

router.get(
    '/ventas',
    ...protegerReporte(reportesController.obtenerVentas)
);

router.get(
    '/pagos',
    ...protegerReporte(reportesController.obtenerResumenPagos)
);

router.get(
    '/ventas/productos',
    ...protegerReporte(reportesController.obtenerProductosMasVendidos)
);

module.exports = router;