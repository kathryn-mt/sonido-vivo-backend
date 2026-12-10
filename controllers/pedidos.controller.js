
const validaciones = require('../utils/pedidos.validation');
const pedidosService = require('../services/pedidos.service');

// ==========================================
// CREAR PEDIDO
// ==========================================

async function crearPedido(req, res) {
    const datos = req.body || {};

    // Validar productos
    const errorProductos = validaciones.validarProductos(
        datos.productos
    );

    if (errorProductos !== null) {
        return res.status(400).json({
            mensaje: errorProductos
        });
    }

    // Validar tipo de entrega
    const errorEntrega = validaciones.validarEntrega(
        datos.entrega
    );

    if (errorEntrega !== null) {
        return res.status(400).json({
            mensaje: errorEntrega
        });
    }

    // Verificar usuario autenticado
    if (!req.usuario || !req.usuario.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesion'
        });
    }

    try {
        const idUsuario = Number(req.usuario.id);

        // Registrar pedido en PostgreSQL
        const pedido = await pedidosService.crearPedido(
            datos,
            idUsuario
        );

        return res.status(201).json({
            mensaje: 'Pedido registrado correctamente',
            pedido: pedido
        });

    } catch (error) {
        // Errores de validacion o stock
        if (
            error.status === 400 ||
            error.status === 401 ||
            error.status === 403 ||
            error.status === 404 ||
            error.status === 409
        ) {
            return res.status(error.status).json({
                mensaje: error.message
            });
        }

        console.error('Error al crear pedido:', error.message);

        return res.status(500).json({
            mensaje: 'No fue posible registrar el pedido'
        });
    }
}

// ==========================================
// LISTAR PEDIDOS
// ==========================================

async function listarPedidos(req, res) {

    // Verificar usuario autenticado
    if (!req.usuario || !req.usuario.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesion'
        });
    }

    try {
        const idUsuario = Number(req.usuario.id);
        const rolUsuario = req.usuario.rol;

        // Consultar pedidos segun el rol
        const pedidos = await pedidosService.listarPedidos(
            idUsuario,
            rolUsuario
        );

        return res.status(200).json(pedidos);

    } catch (error) {
        // Usuario sin permisos
        if (error.status === 403) {
            return res.status(403).json({
                mensaje: error.message
            });
        }

        console.error('Error al listar pedidos:', error.message);

        return res.status(500).json({
            mensaje: 'No fue posible consultar los pedidos'
        });
    }
}

// ==========================================
// CONSULTAR PEDIDO POR ID
// ==========================================


async function obtenerPedidoPorId(req, res) {

    // Validar usuario autenticado
    if (!req.usuario || !req.usuario.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesion'
        });
    }

    // Obtener datos desde la solicitud y el JWT
    const idPedido = Number(req.params.id);
    const idUsuario = Number(req.usuario.id);
    const rolUsuario = req.usuario.rol;

    // Validar identificadores
    if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        return res.status(400).json({
            mensaje: 'ID de pedido no valido'
        });
    }

    if (!Number.isSafeInteger(idUsuario) || idUsuario <= 0) {
        return res.status(401).json({
            mensaje: 'Usuario no valido'
        });
    }

    try {
        // Consultar pedido en PostgreSQL
        const pedido = await pedidosService.obtenerPedidoPorId(
            idPedido,
            idUsuario,
            rolUsuario
        );

        // Devolver pedido y sus productos
        return res.status(200).json(pedido);

    } catch (error) {

        // Manejar errores conocidos
        if (
            error.status === 400 ||
            error.status === 403 ||
            error.status === 404
        ) {
            return res.status(error.status).json({
                mensaje: error.message
            });
        }

        console.error(
            'Error al consultar pedido:',
            error.message
        );

        return res.status(500).json({
            mensaje: 'No fue posible consultar el pedido'
        });
    }
}


// ==========================================
// ACTUALIZAR ESTADO DEL PEDIDO
// ==========================================


async function actualizarEstadoPedido(req, res) {

    // Verificar autenticación
    if (!req.usuario || !req.usuario.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesión'
        });
    }

    // Obtener datos de la solicitud
    const idPedido = Number(req.params.id);
    const estado = req.body && req.body.estado;
    const rolUsuario = req.usuario.rol;

    // Permitir actualización solo a vendedores y administradores
    if (
        rolUsuario !== 'VENDEDOR' &&
        rolUsuario !== 'ADMINISTRADOR'
    ) {
        return res.status(403).json({
            mensaje: 'No tienes permisos para actualizar pedidos'
        });
    }

    // Validar ID
    if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        return res.status(400).json({
            mensaje: 'ID de pedido no válido'
        });
    }

    try {
        // Actualizar estado en PostgreSQL
        const pedido = await pedidosService.actualizarEstadoPedido(
            idPedido,
            estado,
            Number(req.usuario.id)
        );

        return res.status(200).json({
            mensaje: 'Estado actualizado correctamente',
            pedido: pedido
        });

    } catch (error) {

        if ([400, 404, 409].includes(error.status)) {
            return res.status(error.status).json({
                mensaje: error.message
            });
        }

        console.error('Error al actualizar pedido:', error.message);

        return res.status(500).json({
            mensaje: 'No fue posible actualizar el pedido'
        });
    }
}

// ==========================================
// EXPORTAR CONTROLADORES
// ==========================================

module.exports = {
    crearPedido: crearPedido,
    listarPedidos: listarPedidos,
    obtenerPedidoPorId: obtenerPedidoPorId,
    actualizarEstadoPedido: actualizarEstadoPedido
};
