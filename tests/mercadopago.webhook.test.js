
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');

const {
    extraerFirma,
    validarFirmaWebhook
} = require('../utils/mercadopago.webhook.validation');

// ==========================================
// DATOS FICTICIOS, SIN CREDENCIALES REALES
// ==========================================

function crearNotificacionValida() {
    const secreto = 'secreto-ficticio-de-prueba';
    const requestId = 'solicitud-123';
    const dataId = 'ORD123456';
    const ts = String(Date.now());

    const manifest =
        `id:${dataId.toLowerCase()};` +
        `request-id:${requestId};` +
        `ts:${ts};`;

    const hash = createHmac('sha256', secreto)
        .update(manifest)
        .digest('hex');

    return {
        firma: `ts=${ts},v1=${hash}`,
        requestId,
        dataId,
        secreto
    };
}

// ==========================================
// PRUEBAS DE SEGURIDAD
// ==========================================

test('Acepta una firma válida', () => {
    const datos = crearNotificacionValida();

    assert.equal(validarFirmaWebhook(datos), true);
});

test('Rechaza una firma modificada', () => {
    const datos = crearNotificacionValida();

    datos.firma = `ts=${Date.now()},v1=${'0'.repeat(64)}`;

    assert.equal(validarFirmaWebhook(datos), false);
});

test('Rechaza una clave secreta incorrecta', () => {
    const datos = crearNotificacionValida();

    datos.secreto = 'otra-clave';

    assert.equal(validarFirmaWebhook(datos), false);
});

test('Rechaza un ID de solicitud diferente', () => {
    const datos = crearNotificacionValida();

    datos.requestId = 'otra-solicitud';

    assert.equal(validarFirmaWebhook(datos), false);
});

test('Rechaza notificaciones antiguas', () => {
    const datos = crearNotificacionValida();

    datos.firma =
        `ts=${Date.now() - 600000},v1=${'0'.repeat(64)}`;

    assert.equal(validarFirmaWebhook(datos), false);
});

test('Rechaza encabezados incompletos', () => {
    assert.equal(extraerFirma('ts=123'), null);
    assert.equal(extraerFirma('firma-invalida'), null);
});
