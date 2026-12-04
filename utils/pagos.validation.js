
'use strict';

// ==========================================
// VALIDACIONES DE PAGOS - SONIDO VIVO
// ==========================================

// Comparar montos CLP sin aceptar decimales.
function normalizarMontoCLP(valor) {
    const texto = String(valor ?? '');

    if (!/^[0-9]+$/.test(texto)) {
        return null;
    }

    const monto = Number(texto);

    return Number.isSafeInteger(monto) && monto > 0
        ? monto
        : null;
}

// Comprobar que una orden pertenece al pedido esperado.
function validarOrdenMercadoPago(orden, pedido, pago) {
    if (!orden || !pedido || !pago) {
        return {
            valida: false,
            motivo: 'Faltan datos para validar el pago'
        };
    }

    if (
        String(orden.id) !== String(pago.mp_order_id) ||
        String(orden.referencia) !== String(pedido.codigo_pedido)
    ) {
        return {
            valida: false,
            motivo: 'La orden no corresponde al pedido'
        };
    }

    const montoPedido = normalizarMontoCLP(
        pedido.totalProductos
    );

    const montoRegistrado = normalizarMontoCLP(
        pago.monto_clp
    );

    const montoOrden = normalizarMontoCLP(
        orden.total
    );

    if (
        montoPedido === null ||
        montoPedido !== montoRegistrado ||
        montoPedido !== montoOrden
    ) {
        return {
            valida: false,
            motivo: 'Los importes no coinciden'
        };
    }

    // No aprobar órdenes cuyo pago todavía no está acreditado.
    if (
        orden.estado === 'processed' &&
        orden.detalleEstado === 'accredited'
    ) {
        const montoPagado = normalizarMontoCLP(
            orden.totalPagado
        );

        if (montoPagado !== montoPedido) {
            return {
                valida: false,
                motivo: 'El monto acreditado no coincide'
            };
        }

        return {
            valida: true,
            estadoPago: 'aprobado'
        };
    }

    return {
        valida: true,
        estadoPago: 'en_proceso'
    };
}

module.exports = {
    normalizarMontoCLP,
    validarOrdenMercadoPago
};
