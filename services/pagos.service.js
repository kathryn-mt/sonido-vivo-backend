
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

    // Consultar el registro persistente.
    const pago = await obtenerPagoPorPedido(idPedido);

    if (!pago || !pago.mp_order_id) {
        throw crearError('No existe una orden registrada', 404);
    }

    // Comprobar identidad, referencia e importes.
    const validacion = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    if (!validacion.valida) {
        throw crearError(
            `Orden no verificada: ${validacion.motivo}`,
            409
        );
    }

    // Nunca aprobar un pago sin acreditación.
    if (validacion.estadoPago !== 'aprobado') {
        return {
            actualizado: false,
            estado_pago: pago.estado_pago,
            mensaje: 'La orden todavía no está acreditada'
        };
    }

    // Actualización atómica e idempotente.
    const resultado = await pool.query(
        `UPDATE public.pagos_mercadopago
         SET
            estado_pago = 'aprobado',
            fecha_confirmacion = COALESCE(
                fecha_confirmacion,
                NOW()
            ),
            fecha_actualizacion = NOW()
         WHERE id_pedido = $1
           AND mp_order_id = $2
           AND monto_clp = $3
           AND estado_pago = 'en_proceso'
         RETURNING
            id_pago,
            id_pedido,
            mp_order_id,
            estado_pago,
            fecha_confirmacion`,
        [
            idPedido,
            String(orden.id),
            pedido.totalProductos
        ]
    );

    if (resultado.rows.length > 0) {
        return {
            actualizado: true,
            ...resultado.rows[0]
        };
    }

    // Una consulta repetida no debe generar otra aprobación.
    const actual = await obtenerPagoPorPedido(idPedido);

    if (
        actual &&
        actual.estado_pago === 'aprobado' &&
        String(actual.mp_order_id) === String(orden.id)
    ) {
        return {
            actualizado: false,
            estado_pago: 'aprobado',
            mensaje: 'El pago ya estaba aprobado'
        };
    }

    throw crearError(
        'El estado actual no permite confirmar el pago',
        409
    );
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
