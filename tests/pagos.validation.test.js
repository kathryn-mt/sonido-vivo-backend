
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
    normalizarMontoCLP,
    validarOrdenMercadoPago
} = require('../utils/pagos.validation');

// ==========================================
// DATOS FICTICIOS PARA PRUEBAS
// ==========================================

function crearDatosPrueba() {
    return {
        pedido: {
            id: 1,
            codigo_pedido: 'SV-PRUEBA-001',
            totalProductos: 25000
        },
        pago: {
            mp_order_id: 'ORD-123',
            monto_clp: '25000'
        },
        orden: {
            id: 'ORD-123',
            referencia: 'SV-PRUEBA-001',
            total: '25000',
            totalPagado: '25000',
            estado: 'processed',
            detalleEstado: 'accredited'
        }
    };
}

// ==========================================
// VALIDAR MONTOS EN PESOS CHILENOS
// ==========================================

test('Acepta un monto CLP entero positivo', () => {
    assert.equal(normalizarMontoCLP('25000'), 25000);
});

test('Rechaza montos negativos', () => {
    assert.equal(normalizarMontoCLP('-1000'), null);
});

test('Rechaza montos con decimales', () => {
    assert.equal(normalizarMontoCLP('2500.50'), null);
});

test('Rechaza montos vacíos', () => {
    assert.equal(normalizarMontoCLP(''), null);
});

// ==========================================
// VALIDAR ÓRDENES DE MERCADO PAGO
// ==========================================

test('Aprueba una orden acreditada con datos correctos', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, true);
    assert.equal(resultado.estadoPago, 'aprobado');
});

test('Rechaza una orden de otro pedido', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    orden.referencia = 'SV-OTRO-PEDIDO';

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, false);
});

test('Rechaza una orden con monto incorrecto', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    orden.total = '15000';

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, false);
});

test('Rechaza una orden con identificador diferente', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    orden.id = 'ORD-DIFERENTE';

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, false);
});

test('No aprueba una orden sin acreditación', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    orden.estado = 'action_required';
    orden.detalleEstado = 'waiting_payment';

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, true);
    assert.equal(resultado.estadoPago, 'en_proceso');
});

test('Rechaza acreditación con monto pagado diferente', () => {
    const { orden, pedido, pago } = crearDatosPrueba();

    orden.totalPagado = '10000';

    const resultado = validarOrdenMercadoPago(
        orden,
        pedido,
        pago
    );

    assert.equal(resultado.valida, false);
});
