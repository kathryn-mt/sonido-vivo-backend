'use strict';

const reportesService = require('../services/reportes.service');

function esFechaValida(fecha) {
    if (
        typeof fecha !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ) {
        return false;
    }

    const fechaParseada = new Date(fecha + 'T00:00:00.000Z');

    return Number.isFinite(fechaParseada.getTime()) &&
        fechaParseada.toISOString().slice(0, 10) === fecha;
}

function responderError(res, error) {
    console.error('Error en reportes administrativos:', error.message);

    return res.status(500).json({
        mensaje: 'No fue posible consultar los reportes'
    });
}

async function obtenerResumen(req, res) {
    try {
        const resumen = await reportesService.obtenerResumen();

        return res.status(200).json({
            mensaje: 'Resumen administrativo consultado correctamente',
            resumen
        });
    } catch (error) {
        return responderError(res, error);
    }
}

async function obtenerVentas(req, res) {
    const fechaInicio = req.query.fecha_inicio;
    const fechaFin = req.query.fecha_fin;
    const agrupacion = req.query.agrupacion || 'dia';

    if (!esFechaValida(fechaInicio) || !esFechaValida(fechaFin)) {
        return res.status(400).json({
            mensaje: 'fecha_inicio y fecha_fin deben usar el formato YYYY-MM-DD y ser fechas válidas'
        });
    }

    if (fechaInicio > fechaFin) {
        return res.status(400).json({
            mensaje: 'fecha_inicio no puede ser posterior a fecha_fin'
        });
    }

    if (!['dia', 'mes'].includes(agrupacion)) {
        return res.status(400).json({
            mensaje: 'agrupacion debe ser dia o mes'
        });
    }

    try {
        const ventas = await reportesService.obtenerVentas(
            fechaInicio,
            fechaFin,
            agrupacion
        );

        return res.status(200).json({
            mensaje: 'Ventas consultadas correctamente',
            filtros: {
                fecha_inicio: fechaInicio,
                fecha_fin: fechaFin,
                agrupacion
            },
            ventas
        });
    } catch (error) {
        return responderError(res, error);
    }
}

async function obtenerResumenPagos(req, res) {
    try {
        const pagos = await reportesService.obtenerResumenPagos();

        return res.status(200).json({
            mensaje: 'Resumen de pagos consultado correctamente',
            pagos
        });
    } catch (error) {
        return responderError(res, error);
    }
}

async function obtenerProductosMasVendidos(req, res) {
    try {
        const productos =
            await reportesService.obtenerProductosMasVendidos();

        return res.status(200).json({
            mensaje: 'Productos más vendidos consultados correctamente',
            productos
        });
    } catch (error) {
        return responderError(res, error);
    }
}

module.exports = {
    obtenerResumen,
    obtenerVentas,
    obtenerResumenPagos,
    obtenerProductosMasVendidos
};