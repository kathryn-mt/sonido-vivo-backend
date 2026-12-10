
'use strict';

const { randomUUID } = require('node:crypto');
const pool = require('../db');

const {
    validarOrdenMercadoPago
} = require('../utils/pagos.validation');

// ==========================================
// ERRORES
// ==========================================

function crearError(mensaje, estado = 500) {
    const error = new Error(mensaje);
    error.status = estado;
    return error;
}

// ==========================================
// 1. CONSULTAR PAGO
// ==========================================

async function obtenerPagoPorPedido(idPedido) {
    const resultado = await pool.query(
        `SELECT
            id_pago,
            id_pedido,
            mp_order_id,
            idempotency_key,
            monto_clp,
            moneda,
            estado_pago,
            checkout_url,
            fecha_creacion,
            fecha_actualizacion,
            fecha_confirmacion
         FROM public.pagos_mercadopago
         WHERE id_pedido = $1`,
        [idPedido]
    );

    return resultado.rows[0] || null;
}

// ==========================================
// 2. RESERVAR PAGO
// ==========================================

async function reservarPago(idPedido, montoClp) {
    if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        throw crearError('ID de pedido inválido', 400);
    }

    if (!Number.isSafeInteger(montoClp) || montoClp <= 0) {
        throw crearError('Monto del pago inválido', 400);
    }

    await pool.query(
        `INSERT INTO public.pagos_mercadopago (
            id_pedido,
            idempotency_key,
            monto_clp,
            moneda,
            estado_pago
         )
         VALUES ($1, $2, $3, 'CLP', 'pendiente')
         ON CONFLICT (id_pedido) DO NOTHING`,
        [idPedido, randomUUID(), montoClp]
    );

    const pago = await obtenerPagoPorPedido(idPedido);

    if (!pago) {
        throw crearError('No fue posible reservar el pago');
    }

    if (Number(pago.monto_clp) !== montoClp) {
        throw crearError('El monto del pago no coincide', 409);
    }

    return pago;
}

// ==========================================
// 3. RECLAMAR CREACIÓN DE ORDEN
// ==========================================

async function reclamarCreacionPago(idPedido) {
    const resultado = await pool.query(
        `UPDATE public.pagos_mercadopago
         SET
            estado_pago = 'creando',
            fecha_actualizacion = NOW()
         WHERE id_pedido = $1
           AND estado_pago = 'pendiente'
           AND mp_order_id IS NULL
           AND checkout_url IS NULL
         RETURNING
            id_pago,
            id_pedido,
            idempotency_key,
            monto_clp,
            estado_pago`,
        [idPedido]
    );

    return resultado.rows[0] || null;
}

// ==========================================
// 4. GUARDAR ORDEN DE MERCADO PAGO
// ==========================================

async function guardarOrdenMercadoPago(idPedido, orden) {
    if (
        !orden ||
        !orden.id ||
        typeof orden.checkout_url !== 'string' ||
        !orden.checkout_url.startsWith('https://')
    ) {
        throw crearError('Respuesta de Mercado Pago inválida', 502);
    }

    const resultado = await pool.query(
        `UPDATE public.pagos_mercadopago
         SET
            mp_order_id = $2,
            checkout_url = $3,
            estado_pago = 'en_proceso',
            fecha_actualizacion = NOW()
         WHERE id_pedido = $1
           AND estado_pago = 'creando'
           AND (
               mp_order_id IS NULL
               OR mp_order_id = $2
           )
         RETURNING *`,
        [
            idPedido,
            String(orden.id),
            orden.checkout_url
        ]
    );

    if (resultado.rows.length === 0) {
        throw crearError('No fue posible guardar la orden', 409);
    }

    return resultado.rows[0];
}

// ==========================================
// 5. RECUPERAR CHECKOUT EXISTENTE
// ==========================================

async function obtenerCheckoutExistente(idPedido) {
    const pago = await obtenerPagoPorPedido(idPedido);

    if (!pago) {
        return null;
    }

    if (pago.estado_pago === 'aprobado') {
        throw crearError('Este pedido ya está pagado', 409);
    }

    if (
        pago.estado_pago === 'en_proceso' &&
        pago.mp_order_id &&
        pago.checkout_url
    ) {
        return {
            id: pago.mp_order_id,
            checkout_url: pago.checkout_url,
            estado_pago: pago.estado_pago
        };
    }

    return null;
}

// ==========================================
// 6. REGISTRAR ACREDITACIÓN VERIFICADA
// ==========================================


async function registrarPagoVerificado(idPedido, orden, pedido) {
    if (
        !Number.isSafeInteger(idPedido) ||
        idPedido <= 0 ||
        !pedido ||
        pedido.id !== idPedido
    ) {
        throw crearError('Pedido inválido', 400);
    }

    // Validar identidad, referencia e importes.
    const validacion = validarOrdenMercadoPago(
        orden,
        pedido,
        await obtenerPagoPorPedido(idPedido)
    );

    if (!validacion.valida) {
        throw crearError(
            `Orden no verificada: ${validacion.motivo}`,
            409
        );
    }

    if (validacion.estadoPago !== 'aprobado') {
        const pagoPendiente = await obtenerPagoPorPedido(idPedido);

        return {
            actualizado: false,
            estado_pago: pagoPendiente.estado_pago,
            mensaje: 'La orden todavía no está acreditada'
        };
    }

    const cliente = await pool.connect();
    let transaccionIniciada = false;

    try {
        await cliente.query('BEGIN');
        transaccionIniciada = true;

        // Bloquear el pago para evitar actualizaciones simultáneas.
        const resultadoPago = await cliente.query(
            `SELECT *
             FROM public.pagos_mercadopago
             WHERE id_pedido = $1
             FOR UPDATE`,
            [idPedido]
        );

        const pago = resultadoPago.rows[0];

        if (
            !pago ||
            String(pago.mp_order_id) !== String(orden.id) ||
            Number(pago.monto_clp) !== Number(pedido.totalProductos)
        ) {
            throw crearError('El pago no coincide con el pedido', 409);
        }

        if (pago.estado_pago === 'en_proceso') {
            await cliente.query(
                `UPDATE public.pagos_mercadopago
                 SET estado_pago = 'aprobado',
                     fecha_confirmacion = COALESCE(fecha_confirmacion, NOW()),
                     fecha_actualizacion = NOW()
                 WHERE id_pedido = $1`,
                [idPedido]
            );
        } else if (pago.estado_pago !== 'aprobado') {
            throw crearError(
                'El estado actual no permite confirmar el pago',
                409
            );
        }

        // Bloquear el pedido.
        const resultadoPedido = await cliente.query(
            `SELECT estado
             FROM public.pedidos
             WHERE id_pedido = $1
             FOR UPDATE`,
            [idPedido]
        );

        if (resultadoPedido.rows.length === 0) {
            throw crearError('Pedido no encontrado', 404);
        }

        const estadoActual = resultadoPedido.rows[0].estado;

        if (estadoActual === 'Cancelado') {
            throw crearError(
                'No se puede confirmar un pedido cancelado',
                409
            );
        }

        // Confirmar solamente si todavía está pendiente.
        // No retroceder pedidos que ya están en preparación o más avanzados.
        if (estadoActual === 'Pendiente') {
            const estadoConfirmado = await cliente.query(
                `SELECT id_estado_pedido
                 FROM public.estados_pedido
                 WHERE nombre = 'Confirmado'`
            );

            if (estadoConfirmado.rows.length === 0) {
                throw crearError('No existe el estado Confirmado');

            }

            await cliente.query(
                `UPDATE public.pedidos
                 SET estado = 'Confirmado',
                     id_estado_pedido = $1
                 WHERE id_pedido = $2`,
                [
                    estadoConfirmado.rows[0].id_estado_pedido,
                    idPedido
                ]

            );

            // Registrar una sola transición en el historial.
            await cliente.query(
                `INSERT INTO public.historial_estados_pedido (
                    id_pedido,
                    estado_anterior,
                    estado_nuevo,
                    id_usuario_responsable
                )
                VALUES ($1, $2, $3, $4)`,
                [
                    idPedido,
                    estadoActual,
                    'Confirmado',
                    null
                ]
            );

        }

        await cliente.query('COMMIT');
        transaccionIniciada = false;

        return {
            actualizado: true,
            id_pedido: idPedido,
            estado_pago: 'aprobado',
            estado_pedido: estadoActual === 'Pendiente'
                ? 'Confirmado'
                : estadoActual
        };

    } catch (error) {
        if (transaccionIniciada) {
            await cliente.query('ROLLBACK');
        }

        throw error;

    } finally {
        cliente.release();
    }
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
    obtenerPagoPorPedido,
    reservarPago,
    reclamarCreacionPago,
    guardarOrdenMercadoPago,
    obtenerCheckoutExistente,
    registrarPagoVerificado
};
