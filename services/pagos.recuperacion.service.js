
'use strict';

const pagosService = require('./pagos.service');
const mercadoPagoService = require('./mercadopago.service');
const {
    normalizarMontoCLP
} = require('../utils/pagos.validation');

// ==========================================
// ERRORES
// ==========================================

function crearError(mensaje, status = 409) {
    const error = new Error(mensaje);
    error.status = status;
    return error;
}

// ==========================================
// VALIDAR ORDEN RECUPERADA
// ==========================================

function validarOrdenRecuperada(orden, pedido, pago) {
    if (!orden || !pedido || !pago) {
        throw crearError('Faltan datos para recuperar el pago');
    }

    if (String(orden.referencia) !== pedido.codigo_pedido) {
        throw crearError('La referencia no coincide');
    }

    const montoPedido = normalizarMontoCLP(
        pedido.totalProductos
    );

    const montoPago = normalizarMontoCLP(
        pago.monto_clp
    );

    const montoOrden = normalizarMontoCLP(
        orden.total
    );

    if (
        montoPedido === null ||
        montoPedido !== montoPago ||
        montoPedido !== montoOrden
    ) {
        throw crearError('El importe no coincide');
    }

    if (orden.moneda !== 'CLP' || pago.moneda !== 'CLP') {
        throw crearError('La moneda no coincide');
    }

    return true;
}

// ==========================================
// RECUPERAR ORDEN INTERRUMPIDA
// ==========================================

async function recuperarOrdenInterrumpida(pedido) {
    if (
        !pedido ||
        !Number.isSafeInteger(pedido.id) ||
        pedido.id <= 0
    ) {
        throw crearError('Pedido inválido', 400);
    }

    const pago = await pagosService.obtenerPagoPorPedido(
        pedido.id
    );

    if (!pago) {
        throw crearError('Pago no registrado', 404);
    }

    if (pago.mp_order_id) {
        return {
            recuperado: false,
            motivo: 'La orden ya está registrada',
            estado_pago: pago.estado_pago
        };
    }

    if (pago.estado_pago !== 'creando') {
        throw crearError(
            'El pago no está pendiente de recuperación'
        );
    }

    // Buscar la orden sin generar un nuevo cobro.
    const encontrada =
        await mercadoPagoService.buscarOrdenPorReferencia(
            pedido.codigo_pedido
        );

    if (!encontrada) {
        return {
            recuperado: false,
            requiereRevision: true,
            motivo: 'Orden no localizada; requiere conciliación'
        };
    }

    // Consultar directamente los datos completos.
    const orden =
        await mercadoPagoService.consultarOrdenMercadoPago(
            encontrada.id
        );

    validarOrdenRecuperada(orden, pedido, pago);

    // Solo recuperamos checkouts que siguen esperando pago.
    // Otros estados requieren conciliación específica.
    if (orden.estado !== 'created') {
        return {
            recuperado: false,
            requiereRevision: true,
            estadoMercadoPago: orden.estado,
            motivo: 'La orden requiere conciliación de estado'
        };
    }

    const checkoutUrl =
        orden.checkout_url || encontrada.checkout_url;

    if (
        typeof checkoutUrl !== 'string' ||
        !checkoutUrl.startsWith('https://')
    ) {
        return {
            recuperado: false,
            requiereRevision: true,
            motivo: 'La orden no tiene un enlace de pago válido'
        };
    }

    // Registrar la orden existente, sin crear otra.
    const guardado =
        await pagosService.guardarOrdenMercadoPago(
            pedido.id,
            {
                id: orden.id,
                checkout_url: checkoutUrl
            }
        );

    return {
        recuperado: true,
        idOrden: guardado.mp_order_id,
        estado_pago: guardado.estado_pago,
        checkout_url: guardado.checkout_url
    };
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
    validarOrdenRecuperada,
    recuperarOrdenInterrumpida
};
