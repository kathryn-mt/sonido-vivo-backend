
'use strict';

const API_URL = 'https://api.mercadopago.com';
const TIEMPO_ESPERA_MS = 15000;

// ==========================================
// CONFIGURACIÓN Y VALIDACIONES
// ==========================================

function obtenerAccessToken() {
    const token = process.env.MERCADOPAGO_ACCESS_TOKEN;

    if (!token) {
        throw new Error('Falta configurar Mercado Pago');
    }

    return token;
}

function validarIdOrden(idOrden) {
    return (
        typeof idOrden === 'string' &&
        /^[A-Za-z0-9_-]{1,150}$/.test(idOrden)
    );
}

function validarReferencia(referencia) {
    return (
        typeof referencia === 'string' &&
        /^[A-Za-z0-9_-]{1,64}$/.test(referencia)
    );
}

function validarIdempotencia(clave) {
    return (
        typeof clave === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clave)
    );
}

// ==========================================
// PETICIONES A MERCADO PAGO
// ==========================================

async function solicitarMercadoPago(ruta, opciones = {}) {
    const token = obtenerAccessToken();

    const respuesta = await fetch(`${API_URL}${ruta}`, {
        ...opciones,
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            ...(opciones.body
                ? { 'Content-Type': 'application/json' }
                : {}),
            ...opciones.headers
        },
        signal: AbortSignal.timeout(TIEMPO_ESPERA_MS)
    });

    if (!respuesta.ok) {
        const error = new Error(
            `Mercado Pago respondió HTTP ${respuesta.status}`
        );
        error.statusMercadoPago = respuesta.status;
        throw error;
    }

    return respuesta.json();
}

// ==========================================
// 1. CREAR ORDEN CHECKOUT PRO
// ==========================================

async function crearOrdenMercadoPago({
    productos,
    correo,
    referencia,
    idempotencyKey
}) {
    if (!validarIdempotencia(idempotencyKey)) {
        throw new Error('Clave de idempotencia inválida');
    }

    if (!validarReferencia(referencia)) {
        throw new Error('Referencia de pedido inválida');
    }

    if (
        typeof correo !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
    ) {
        throw new Error('Correo del comprador inválido');
    }

    if (!Array.isArray(productos) || productos.length === 0) {
        throw new Error('La orden debe contener productos');
    }

    const items = productos.map((producto) => {
        const precio = Number(producto.precio);
        const cantidad = Number(producto.cantidad);

        if (
            !Number.isSafeInteger(precio) ||
            precio <= 0 ||
            !Number.isSafeInteger(cantidad) ||
            cantidad <= 0 ||
            typeof producto.nombre !== 'string' ||
            !producto.nombre.trim()
        ) {
            throw new Error('Producto con datos inválidos');
        }

        return {
            title: producto.nombre.trim(),
            quantity: cantidad,
            unit_price: String(precio)
        };
    });

    const total = items.reduce(
        (suma, item) =>
            suma + Number(item.unit_price) * item.quantity,
        0
    );

    if (!Number.isSafeInteger(total) || total <= 0) {
        throw new Error('Total de la orden inválido');
    }

    const cuerpo = {
        type: 'online',
        processing_mode: 'manual',
        total_amount: String(total),
        external_reference: referencia,
        payer: {
            email: correo.trim().toLowerCase()
        },
        items
    };

    const datos = await solicitarMercadoPago(
        '/v1/orders',
        {
            method: 'POST',
            headers: {
                'X-Idempotency-Key': idempotencyKey
            },
            body: JSON.stringify(cuerpo)
        }
    );

    if (!datos.id || !datos.checkout_url) {
        throw new Error(
            'Mercado Pago devolvió una orden incompleta'
        );
    }

    return {
        id: String(datos.id),
        checkout_url: datos.checkout_url,
        estado: datos.status
    };
}

// ==========================================
// 2. CONSULTAR ORDEN POR IDENTIFICADOR
// ==========================================

async function consultarOrdenMercadoPago(idOrden) {
    if (!validarIdOrden(idOrden)) {
        throw new Error('ID de orden inválido');
    }

    const datos = await solicitarMercadoPago(
        `/v1/orders/${encodeURIComponent(idOrden)}`,
        { method: 'GET' }
    );

    if (String(datos.id) !== idOrden) {
        throw new Error(
            'La respuesta no corresponde a la orden solicitada'
        );
    }

    return {
        id: String(datos.id),
        estado: datos.status,
        detalleEstado: datos.status_detail,
        referencia: datos.external_reference,
        total: datos.total_amount,
        totalPagado: datos.total_paid_amount,
        moneda: datos.currency,
        checkout_url: datos.checkout_url
    };
}

// ==========================================
// 3. BUSCAR ORDEN POR REFERENCIA
// ==========================================

async function buscarOrdenPorReferencia(referencia) {
    if (!validarReferencia(referencia)) {
        throw new Error('Referencia de pedido inválida');
    }

    // Consultar una ventana menor al máximo de 30 días.
    // Para pedidos históricos se ampliará con fechas
    // tomadas del registro original en PostgreSQL.
    const hasta = new Date();
    const desde = new Date(
        hasta.getTime() - 29 * 24 * 60 * 60 * 1000
    );

    const parametros = new URLSearchParams({
    begin_date: desde.toISOString(),
    end_date: hasta.toISOString(),
    external_reference: referencia,
    type: 'online',
    limit: '20',
    offset: '0'
    });

    const datos = await solicitarMercadoPago(
        `/v1/orders?${parametros.toString()}`,
        { method: 'GET' }
    );

    if (!Array.isArray(datos.data)) {
        throw new Error(
            'Respuesta de búsqueda de órdenes inválida'
        );
    }

    const coincidencias = datos.data.filter(
        (orden) =>
            orden.external_reference === referencia
    );

    // No elegir automáticamente una orden si hay varias.
    // El caso requiere conciliación antes de continuar.
    if (coincidencias.length > 1) {
        throw new Error(
            'Existen varias órdenes para el mismo pedido'
        );
    }

    // Si hay más páginas, tampoco asumimos que
    // la primera página contiene todas las órdenes.
    const totalResultados = Number(
        datos.paging?.total ?? coincidencias.length
    );

    if (totalResultados > 20) {
        throw new Error(
            'La búsqueda requiere revisar más resultados'
        );
    }

    const orden = coincidencias[0];

    if (!orden) {
        return null;
    }

    return {
        id: String(orden.id),
        referencia: orden.external_reference,
        estado: orden.status,
        detalleEstado: orden.status_detail,
        total: orden.total_amount,
        moneda: orden.currency,
        checkout_url: orden.checkout_url
    };
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
    crearOrdenMercadoPago,
    consultarOrdenMercadoPago,
    buscarOrdenPorReferencia
};
