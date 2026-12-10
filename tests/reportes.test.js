'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const secretoAnterior = process.env.JWT_SECRET;
const JWT_SECRET = 'secreto-exclusivo-testing-reportes';
process.env.JWT_SECRET = JWT_SECRET;

const pool = require('../db');
const reportesRoutes = require('../routes/reportes.routes');

const app = express();
app.use('/api/v1/reportes', reportesRoutes);

let servidor;
let urlBase;

test.before(async function() {
    await new Promise(function(resolve, reject) {
        servidor = app.listen(0, '127.0.0.1', resolve);
        servidor.once('error', reject);
    });

    urlBase = 'http://127.0.0.1:' + servidor.address().port +
        '/api/v1/reportes';
});

test.after(async function() {
    if (servidor) {
        await new Promise(function(resolve, reject) {
            servidor.close(function(error) {
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    }

    if (secretoAnterior === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = secretoAnterior;
    }
});

function crearToken() {
    return jwt.sign(
        {},
        JWT_SECRET,
        { subject: '7', expiresIn: '5m' }
    );
}

async function solicitar(ruta, opciones) {
    const config = opciones || {};
    const headers = {};

    if (config.token !== false) {
        headers.authorization = 'Bearer ' + (config.token || crearToken());
    }

    return fetch(urlBase + ruta, { headers });
}

function simularConsultas(t, rol, respuestaReporte, errorReporte) {
    const consultas = [];

    t.mock.method(pool, 'query', async function(sql, valores) {
        consultas.push({ sql, valores });

        if (
            sql.includes('INNER JOIN roles') &&
            sql.includes('WHERE u.id_usuario = $1')
        ) {
            return {
                rows: [{ id_usuario: 7, activo: 1, rol }]
            };
        }

        if (errorReporte) {
            throw errorReporte;
        }

        return respuestaReporte;
    });

    return consultas;
}

function consultasReporte(consultas) {
    return consultas.filter(function(consulta) {
        return !consulta.sql.includes('INNER JOIN roles');
    });
}

test('requiere autenticación y permite reportes solo al administrador', async function(t) {
    let consultas = 0;
    t.mock.method(pool, 'query', async function() {
        consultas += 1;
        return {
            rows: [{ id_usuario: 7, activo: 1, rol: 'CLIENTE' }]
        };
    });

    const sinToken = await solicitar('/resumen', { token: false });
    const cliente = await solicitar('/resumen');

    assert.equal(sinToken.status, 401);
    assert.equal(cliente.status, 403);
    assert.equal(consultas, 1);
});

test('resumen calcula ventas solo desde pagos aprobados', async function(t) {
    const consultas = simularConsultas(t, 'ADMINISTRADOR', {
        rows: [{
            total_usuarios: '8',
            total_productos: '12',
            total_pedidos: '20',
            total_ventas_aprobadas_clp: '125000',
            pedidos_pagados: '2',
            pagos_pendientes: '3',
            pagos_rechazados: '1',
            pagos_cancelados: '0',
            pagos_con_error: '0'
        }]
    });

    const respuesta = await solicitar('/resumen');
    const cuerpo = await respuesta.json();
    const consulta = consultasReporte(consultas)[0];

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.resumen.total_ventas_aprobadas_clp, '125000');
    assert.equal(cuerpo.resumen.pedidos_pagados, 2);
    assert.equal(cuerpo.resumen.pagos_pendientes, 3);
    assert.equal(cuerpo.resumen.pagos_rechazados, 1);
    assert.match(consulta.sql, /WHERE estado_pago = 'aprobado'/);
    assert.match(consulta.sql, /estado_pago = ANY\(\$1::varchar\[\]\)/);
    assert.doesNotMatch(consulta.sql, /JOIN public\.detalle_pedido/);
    assert.deepEqual(consulta.valores, [['pendiente', 'creando', 'en_proceso']]);
});

test('consulta ventas diarias usando fechas inclusivas y fecha de confirmación', async function(t) {
    const consultas = simularConsultas(t, 'ADMINISTRADOR', {
        rows: [{
            periodo: '2026-12-08',
            ventas_aprobadas_clp: '85000',
            pedidos_pagados: '1'
        }]
    });

    const respuesta = await solicitar(
        '/ventas?fecha_inicio=2026-12-01&fecha_fin=2026-12-08&agrupacion=dia'
    );
    const cuerpo = await respuesta.json();
    const consulta = consultasReporte(consultas)[0];

    assert.equal(respuesta.status, 200);
    assert.deepEqual(consulta.valores, [
        '2026-12-01',
        '2026-12-08',
        'YYYY-MM-DD',
        'America/Santiago'
    ]);
    assert.match(consulta.sql, /estado_pago = 'aprobado'/);
    assert.match(
        consulta.sql,
        /fecha_confirmacion >=\s+\(\$1::date::timestamp AT TIME ZONE \$4\)/
    );
    assert.match(
        consulta.sql,
        /fecha_confirmacion <\s+\(\(\$2::date \+ INTERVAL '1 day'\) AT TIME ZONE \$4\)/
    );
    assert.equal(cuerpo.ventas[0].periodo, '2026-12-08');
});

test('agrupa las ventas mensuales', async function(t) {
    const consultas = simularConsultas(t, 'ADMINISTRADOR', { rows: [] });

    const respuesta = await solicitar(
        '/ventas?fecha_inicio=2026-01-01&fecha_fin=2026-12-31&agrupacion=mes'
    );
    const consulta = consultasReporte(consultas)[0];

    assert.equal(respuesta.status, 200);
    assert.deepEqual(consulta.valores, [
        '2026-01-01',
        '2026-12-31',
        'YYYY-MM',
        'America/Santiago'
    ]);
    assert.match(consulta.sql, /DATE_TRUNC\(\s*'month'/);
});

test('rechaza fechas inválidas, rangos invertidos y agrupaciones desconocidas', async function(t) {
    let consultasReporteRealizadas = 0;
    t.mock.method(pool, 'query', async function(sql) {
        if (
            sql.includes('INNER JOIN roles') &&
            sql.includes('WHERE u.id_usuario = $1')
        ) {
            return {
                rows: [{ id_usuario: 7, activo: 1, rol: 'ADMINISTRADOR' }]
            };
        }

        consultasReporteRealizadas += 1;
        return { rows: [] };
    });

    const rutas = [
        '/ventas?fecha_inicio=2026-02-30&fecha_fin=2026-03-01',
        '/ventas?fecha_inicio=2026-03-02&fecha_fin=2026-03-01',
        '/ventas?fecha_inicio=2026-03-01&fecha_fin=2026-03-02&agrupacion=semana'
    ];

    for (const ruta of rutas) {
        const respuesta = await solicitar(ruta);
        assert.equal(respuesta.status, 400);
    }

    assert.equal(consultasReporteRealizadas, 0);
});

test('devuelve una serie vacía cuando no hay ventas en el rango', async function(t) {
    simularConsultas(t, 'ADMINISTRADOR', { rows: [] });

    const respuesta = await solicitar(
        '/ventas?fecha_inicio=2026-12-01&fecha_fin=2026-12-31'
    );
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.deepEqual(cuerpo.ventas, []);
});

test('resume estados de pago actuales sin convertirlos en ventas', async function(t) {
    simularConsultas(t, 'ADMINISTRADOR', {
        rows: [
            { estado_pago: 'aprobado', cantidad: '4' },
            { estado_pago: 'rechazado', cantidad: '2' }
        ]
    });

    const respuesta = await solicitar('/pagos');
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.deepEqual(cuerpo.pagos, [
        { estado_pago: 'aprobado', cantidad: 4 },
        { estado_pago: 'rechazado', cantidad: 2 }
    ]);
});

test('obtiene productos vendidos desde detalles de pedidos pagados', async function(t) {
    const consultas = simularConsultas(t, 'ADMINISTRADOR', {
        rows: [{
            id_producto: '3',
            nombre: 'Guitarra de prueba',
            unidades_vendidas: '5',
            ventas_aprobadas_clp: '250000'
        }]
    });

    const respuesta = await solicitar('/ventas/productos');
    const cuerpo = await respuesta.json();
    const consulta = consultasReporte(consultas)[0];

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.productos[0].unidades_vendidas, 5);
    assert.match(consulta.sql, /pago\.estado_pago = 'aprobado'/);
    assert.match(consulta.sql, /public\.detalle_pedido/);
    assert.doesNotMatch(consulta.sql, /correo|password|run/);
});

test('responde con error genérico si PostgreSQL falla', async function(t) {
    simularConsultas(
        t,
        'ADMINISTRADOR',
        null,
        new Error('detalle interno de conexión')
    );
    t.mock.method(console, 'error', function() {});

    const respuesta = await solicitar('/resumen');
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 500);
    assert.deepEqual(cuerpo, {
        mensaje: 'No fue posible consultar los reportes'
    });
});