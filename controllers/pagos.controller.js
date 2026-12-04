
'use strict';

const pool = require('../db');
const pedidosService = require('../services/pedidos.service');
const pagosService = require('../services/pagos.service');
const mercadoPagoService = require('../services/mercadopago.service');

// ==========================================
// ERRORES Y VALIDACIONES
// ==========================================

function crearError(mensaje, status = 409) {
    const error = new Error(mensaje);
    error.status = status;
    return error;
}

function validarIdPedido(valor) {
    const id = Number(valor);

    return Number.isSafeInteger(id) && id > 0
        ? id
        : null;
}

function calcularTotal(productos) {
    if (!Array.isArray(productos) || productos.length === 0) {
        throw crearError('El pedido no contiene productos');
    }

    let total = 0;

    for (const producto of productos) {
        const precio = producto.precio;
        const cantidad = producto.cantidad;

        if (
            !Number.isSafeInteger(precio) ||
            precio <= 0 ||
            !Number.isSafeInteger(cantidad) ||
            cantidad <= 0
        ) {
            throw crearError('Producto con datos inválidos');
        }

        const subtotal = precio * cantidad;

        if (
            !Number.isSafeInteger(subtotal) ||
            !Number.isSafeInteger(total + subtotal)
        ) {
            throw crearError('Importe del pedido inválido');
        }

        total += subtotal;
    }

    return total;
}

function responderError(res, error) {
    if ([400, 401, 403, 404, 409].includes(error.status)) {
        return res.status(error.status).json({
            mensaje: error.message
        });
    }

    console.error('Error en pagos:', error.message);

    return res.status(502).json({
        mensaje: 'No fue posible completar la consulta de pago'
    });
}

// ==========================================
// 1. CREAR O RECUPERAR CHECKOUT
// ==========================================

async function crearPago(req, res) {
    if (!req.usuario?.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesión'
        });
    }

    if (req.usuario.rol !== 'CLIENTE') {
        return res.status(403).json({
            mensaje: 'Solo los clientes pueden iniciar pagos'
        });
    }

    const idPedido = validarIdPedido(req.body?.idPedido);

    if (!idPedido) {
        return res.status(400).json({
            mensaje: 'ID de pedido no válido'
        });
    }

    try {
        const pedido = await pedidosService.obtenerPedidoPorId(
            idPedido,
            Number(req.usuario.id),
            'CLIENTE'
        );

        if (pedido.estado !== 'Pendiente') {
            throw crearError('El pedido no está pendiente');
        }

        const total = calcularTotal(pedido.productos);

        if (total !== pedido.totalProductos) {
            throw crearError('El total del pedido no coincide');
        }

        const resultadoUsuario = await pool.query(
            `SELECT correo
             FROM public.usuarios
             WHERE id_usuario = $1
               AND activo = true`,
            [req.usuario.id]
        );

        const correo = resultadoUsuario.rows[0]?.correo;

        if (!correo) {
            throw crearError('Comprador no disponible', 401);
        }

        const pago = await pagosService.reservarPago(
            idPedido,
            total
        );

        if (pago.estado_pago === 'aprobado') {
            throw crearError('El pedido ya está pagado');
        }

        if (
            ['rechazado', 'cancelado', 'error'].includes(
                pago.estado_pago
            )
        ) {
            throw crearError(
                'El pago requiere revisión antes de reintentarse'
            );
        }

        const existente =
            await pagosService.obtenerCheckoutExistente(idPedido);

        if (existente) {
            return res.status(200).json({
                mensaje: 'Checkout existente',
                pago: existente
            });
        }

        const reserva =
            await pagosService.reclamarCreacionPago(idPedido);

        if (!reserva) {
            return res.status(202).json({
                mensaje: 'La orden está siendo preparada'
            });
        }

        const orden =
            await mercadoPagoService.crearOrdenMercadoPago({
                productos: pedido.productos,
                correo,
                referencia: pedido.codigo_pedido,
                idempotencyKey: String(
                    reserva.idempotency_key
                )
            });

        const guardado =
            await pagosService.guardarOrdenMercadoPago(
                idPedido,
                orden
            );

        return res.status(201).json({
            mensaje: 'Checkout creado correctamente',
            pago: {
                id: guardado.mp_order_id,
                checkout_url: guardado.checkout_url,
                estado_pago: guardado.estado_pago
            }
        });

    } catch (error) {
        return responderError(res, error);
    }
}

// ==========================================
// 2. CONSULTAR ESTADO DEL PAGO
// ==========================================

async function consultarEstadoPago(req, res) {
    if (!req.usuario?.id) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesión'
        });
    }

    if (req.usuario.rol !== 'CLIENTE') {
        return res.status(403).json({
            mensaje: 'Solo los clientes pueden consultar sus pagos'
        });
    }

    const idPedido = validarIdPedido(req.params.idPedido);

    if (!idPedido) {
        return res.status(400).json({
            mensaje: 'ID de pedido no válido'
        });
    }

    try {
        // Verificar que el pedido pertenezca al cliente.
        const pedido = await pedidosService.obtenerPedidoPorId(
            idPedido,
            Number(req.usuario.id),
            'CLIENTE'
        );

        const pago = await pagosService.obtenerPagoPorPedido(
            idPedido
        );

        if (!pago) {
            return res.status(404).json({
                mensaje: 'Este pedido no tiene un pago registrado'
            });
        }

        // La orden aún no existe o está en preparación.
        if (!pago.mp_order_id) {
            return res.status(200).json({
                idPedido,
                estado_pago: pago.estado_pago,
                verificado: false
            });
        }

        // Consultar a Mercado Pago desde el servidor.
        const orden =
            await mercadoPagoService.consultarOrdenMercadoPago(
                String(pago.mp_order_id)
            );

        // Validar y registrar una acreditación confirmada.
        const resultado =
            await pagosService.registrarPagoVerificado(
                idPedido,
                orden,
                pedido
            );

        return res.status(200).json({
            idPedido,
            estado_pago: resultado.estado_pago,
            actualizado: resultado.actualizado,
            verificado: true
        });

    } catch (error) {
        return responderError(res, error);
    }
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
    crearPago,
    consultarEstadoPago
};
