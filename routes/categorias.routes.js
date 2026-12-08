'use strict';

const express = require('express');
const router = express.Router();

const controller = require('../controllers/categorias.controller');
const {
    verificarToken,
    verificarRol
} = require('../middlewares/auth.middleware');

// Catálogo público.
router.get('/', controller.listarCategorias);

// Gestión exclusiva del administrador.
router.post(
    '/',
    verificarToken,
    verificarRol(['ADMINISTRADOR']),
    controller.crearCategoria
);

router.put(
    '/:id',
    verificarToken,
    verificarRol(['ADMINISTRADOR']),
    controller.actualizarCategoria
);

router.delete(
    '/:id',
    verificarToken,
    verificarRol(['ADMINISTRADOR']),
    controller.eliminarCategoria
);

module.exports = router;
