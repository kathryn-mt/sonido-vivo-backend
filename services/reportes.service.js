'use strict';

const pool = require('../db');

const ESTADOS_PENDIENTES = ['pendiente', 'creando', 'en_proceso'];
const ZONA_HORARIA_REPORTES = 'America/Santiago';

async function obtenerResumen() {
    const resultado = await pool.query(
        `SELECT
            (SELECT COUNT(*) FROM public.usuarios) AS total_usuarios,
            (SELECT COUNT(*) FROM public.productos) AS total_productos,
            (SELECT COUNT(*) FROM public.pedidos) AS total_pedidos,
            (SELECT COALESCE(SUM(monto_clp), 0)::text
             FROM public.pagos_mercadopago
             WHERE estado_pago = 'aprobado') AS total_ventas_aprobadas_clp,
            (SELECT COUNT(*)
             FROM public.pagos_mercadopago
             WHERE estado_pago = 'aprobado') AS pedidos_pagados,
            (SELECT COUNT(*)
             FROM public.pagos_mercadopago
             WHERE estado_pago = ANY($1::varchar[])) AS pagos_pendientes,
            (SELECT COUNT(*)
             FROM public.pagos_mercadopago
             WHERE estado_pago = 'rechazado') AS pagos_rechazados,
            (SELECT COUNT(*)
             FROM public.pagos_mercadopago
             WHERE estado_pago = 'cancelado') AS pagos_cancelados,
            (SELECT COUNT(*)
             FROM public.pagos_mercadopago
             WHERE estado_pago = 'error') AS pagos_con_error`,
        [ESTADOS_PENDIENTES]
    );

    const resumen = resultado.rows[0];

    return {
        total_usuarios: Number(resumen.total_usuarios),
        total_productos: Number(resumen.total_productos),
        total_pedidos: Number(resumen.total_pedidos),
        total_ventas_aprobadas_clp: resumen.total_ventas_aprobadas_clp,
        pedidos_pagados: Number(resumen.pedidos_pagados),
        pagos_pendientes: Number(resumen.pagos_pendientes),
        pagos_rechazados: Number(resumen.pagos_rechazados),
        pagos_cancelados: Number(resumen.pagos_cancelados),
        pagos_con_error: Number(resumen.pagos_con_error)
    };
}

async function obtenerVentas(fechaInicio, fechaFin, agrupacion) {
    const truncamiento = agrupacion === 'mes' ? 'month' : 'day';

    const resultado = await pool.query(
        `SELECT
            TO_CHAR(
                DATE_TRUNC(
                    '${truncamiento}',
                    fecha_confirmacion AT TIME ZONE $4
                ),
                $3
            ) AS periodo,
            COALESCE(SUM(monto_clp), 0)::text AS ventas_aprobadas_clp,
            COUNT(*) AS pedidos_pagados
         FROM public.pagos_mercadopago
         WHERE estado_pago = 'aprobado'
              AND fecha_confirmacion >=
                    ($1::date::timestamp AT TIME ZONE $4)
              AND fecha_confirmacion <
                    (($2::date + INTERVAL '1 day') AT TIME ZONE $4)
            GROUP BY DATE_TRUNC(
                '${truncamiento}',
                fecha_confirmacion AT TIME ZONE $4
            )
            ORDER BY DATE_TRUNC(
                '${truncamiento}',
                fecha_confirmacion AT TIME ZONE $4
            )`,
        [
            fechaInicio,
            fechaFin,
            agrupacion === 'mes' ? 'YYYY-MM' : 'YYYY-MM-DD',
            ZONA_HORARIA_REPORTES
        ]
    );

    return resultado.rows.map(function(fila) {
        return {
            periodo: fila.periodo,
            ventas_aprobadas_clp: fila.ventas_aprobadas_clp,
            pedidos_pagados: Number(fila.pedidos_pagados)
        };
    });
}

async function obtenerResumenPagos() {
    const resultado = await pool.query(
        `SELECT estado_pago, COUNT(*) AS cantidad
         FROM public.pagos_mercadopago
         GROUP BY estado_pago
         ORDER BY estado_pago`
    );

    return resultado.rows.map(function(fila) {
        return {
            estado_pago: fila.estado_pago,
            cantidad: Number(fila.cantidad)
        };
    });
}

async function obtenerProductosMasVendidos() {
    const resultado = await pool.query(
        `SELECT
            d.id_producto,
            COALESCE(d.nombre_producto_snapshot, p.nombre) AS nombre,
            SUM(d.cantidad) AS unidades_vendidas,
            SUM(d.subtotal_clp)::text AS ventas_aprobadas_clp
         FROM public.pagos_mercadopago pago
         INNER JOIN public.pedidos pedido
            ON pedido.id_pedido = pago.id_pedido
         INNER JOIN public.detalle_pedido d
            ON d.id_pedido = pedido.id_pedido
         INNER JOIN public.productos p
            ON p.id_producto = d.id_producto
         WHERE pago.estado_pago = 'aprobado'
         GROUP BY
            d.id_producto,
            COALESCE(d.nombre_producto_snapshot, p.nombre)
         ORDER BY SUM(d.cantidad) DESC, d.id_producto ASC
         LIMIT 10`
    );

    return resultado.rows.map(function(fila) {
        return {
            id_producto: Number(fila.id_producto),
            nombre: fila.nombre,
            unidades_vendidas: Number(fila.unidades_vendidas),
            ventas_aprobadas_clp: fila.ventas_aprobadas_clp
        };
    });
}

module.exports = {
    obtenerResumen,
    obtenerVentas,
    obtenerResumenPagos,
    obtenerProductosMasVendidos
};