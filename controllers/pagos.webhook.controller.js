
'use strict';

const pool = require('../db');
const pedidosService = require('../services/pedidos.service');
const pagosService = require('../services/pagos.service');
const mercadoPagoService = require('../services/mercadopago.service');

const {
    validarFirmaWebhook
} = require('../utils/mercadopago.webhook.validation');

// ==========================================
// RECIBIR NOTIFICACIÓN DE MERCADO PAGO
// ==========================================

async function recibirNotificacion(req, res) {
    const secreto = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secreto) {
        console.error('Falta configurar el secreto del webhook');

        return res.status(503).json({
            mensaje: 'Notificaciones no configuradas'
        });
    }

    const idOrden = req.query['data.id'];
    const tipo = req.query.type;

    // Solo procesar notificaciones de órdenes.
    if (tipo !== 'order') {
        return res.sendStatus(200);
    }

    if (
        typeof idOrden !== 'string' ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(idOrden)
    ) {
        return res.sendStatus(400);
    }

    // ======================================
    // 1. VALIDAR FIRMA DE LA NOTIFICACIÓN
    // ======================================

    const firmaValida = validarFirmaWebhook({
        firma: req.get('x-signature'),
        requestId: req.get('x-request-id'),
        dataId: idOrden,
        secreto
    });

    if (!firmaValida) {
        return res.status(401).json({
            mensaje: 'Firma de notificación inválida'
        });
    }

    try {
        // ==================================
        // 2. IDENTIFICAR ORDEN LOCAL
        // ==================================

        const resultado = await pool.query(
            `SELECT id_pedido
             FROM public.pagos_mercadopago
             WHERE mp_order_id = $1`,
            [idOrden]
        );

        if (resultado.rows.length === 0) {
            // Puede ser una notificación que llegó
            // antes de guardar la orden local.
            // No aprobar ni crear pedidos aquí.
            return res.sendStatus(200);
        }

        const idPedido = Number(
            resultado.rows[0].id_pedido
        );

        // ==================================
        // 3. CONSULTAR MERCADO PAGO
        // ==================================

        const orden =
            await mercadoPagoService.consultarOrdenMercadoPago(
                idOrden
            );

        // ==================================
        // 4. CONSULTAR PEDIDO REAL
        // ==================================

        const pedido =
            await pedidosService.obtenerPedidoPorId(
                idPedido,
                0,
                'ADMINISTRADOR'
            );

        // ==================================
        // 5. VALIDAR Y REGISTRAR ACREDITACIÓN
        // ==================================

        await pagosService.registrarPagoVerificado(
            idPedido,
            orden,
            pedido
        );

        return res.sendStatus(200);

    } catch (error) {
        console.error(
            'Error al procesar webhook de Mercado Pago:',
            error.message
        );

        // Un error temporal permite reintentar
        // la notificación.
        return res.sendStatus(503);
    }
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
    recibirNotificacion
};
