'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../server');

// Ejecutar solicitudes HTTP sin Supertest.
async function solicitarWebhook() {
    const servidor = app.listen(0, '127.0.0.1');

    try {
        await new Promise((resolve, reject) => {
            if (servidor.listening) return resolve();
            servidor.once('listening', resolve);
            servidor.once('error', reject);
        });

        const puerto = servidor.address().port;

        const url = new URL(
            `http://127.0.0.1:${puerto}/api/v1/pagos/webhook`
        );

        url.searchParams.set('type', 'order');
        url.searchParams.set('data.id', 'ORD123456');

        const respuesta = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        });

        return {
            status: respuesta.status,
            cuerpo: await respuesta.text()
        };
    } finally {
        await new Promise((resolve, reject) => {
            servidor.close(error => {
                if (error) reject(error);
                else resolve();
            });
        });
    }
}

test('Webhook sin secreto responde 503', async () => {
    const anterior = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    try {
        delete process.env.MERCADOPAGO_WEBHOOK_SECRET;

        const respuesta = await solicitarWebhook();

        assert.equal(respuesta.status, 503);
    } finally {
        if (anterior === undefined) {
            delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
        } else {
            process.env.MERCADOPAGO_WEBHOOK_SECRET = anterior;
        }
    }
});

test('Webhook sin firma responde 401', async () => {
    const anterior = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    try {
        process.env.MERCADOPAGO_WEBHOOK_SECRET =
            'secreto-ficticio-de-prueba';

        const respuesta = await solicitarWebhook();

        assert.equal(respuesta.status, 401);
    } finally {
        if (anterior === undefined) {
            delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
        } else {
            process.env.MERCADOPAGO_WEBHOOK_SECRET = anterior;
        }
    }
});

test('Webhook sin secreto no revela información sensible', async () => {
    const anterior = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    try {
        delete process.env.MERCADOPAGO_WEBHOOK_SECRET;

        const respuesta = await solicitarWebhook();

        assert.equal(respuesta.status, 503);
        assert.match(
            respuesta.cuerpo,
            /Notificaciones no configuradas/
        );
        assert.doesNotMatch(
            respuesta.cuerpo,
            /ACCESS_TOKEN|password|postgresql/i
        );
    } finally {
        if (anterior === undefined) {
            delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
        } else {
            process.env.MERCADOPAGO_WEBHOOK_SECRET = anterior;
        }
    }
});
