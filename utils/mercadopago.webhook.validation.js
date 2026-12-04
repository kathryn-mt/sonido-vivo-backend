
'use strict';

const {
    createHmac,
    timingSafeEqual
} = require('node:crypto');

// ==========================================
// EXTRAER COMPONENTES DE LA FIRMA
// ==========================================

function extraerFirma(encabezado) {
    if (typeof encabezado !== 'string') {
        return null;
    }

    const partes = {};

    for (const segmento of encabezado.split(',')) {
        const posicion = segmento.indexOf('=');

        if (posicion < 1) {
            continue;
        }

        const clave = segmento.slice(0, posicion).trim();
        const valor = segmento.slice(posicion + 1).trim();

        if (clave === 'ts' || clave === 'v1') {
            if (partes[clave] !== undefined) {
                return null;
            }

            partes[clave] = valor;
        }
    }

    if (
        !/^\d{10,16}$/.test(partes.ts || '') ||
        !/^[a-f0-9]{64}$/i.test(partes.v1 || '')
    ) {
        return null;
    }

    return partes;
}

// ==========================================
// VALIDAR NOTIFICACIÓN DE MERCADO PAGO
// ==========================================

function validarFirmaWebhook({
    firma,
    requestId,
    dataId,
    secreto
}) {
    if (
        typeof requestId !== 'string' ||
        !requestId ||
        typeof dataId !== 'string' ||
        !/^[A-Za-z0-9_-]{1,150}$/.test(dataId) ||
        typeof secreto !== 'string' ||
        !secreto
    ) {
        return false;
    }

    const componentes = extraerFirma(firma);

    if (!componentes) {
        return false;
    }

    // Evitar notificaciones con marcas de tiempo antiguas.
    const timestamp = Number(componentes.ts);
    const timestampMs = componentes.ts.length <= 10
        ? timestamp * 1000
        : timestamp;

    if (
        !Number.isSafeInteger(timestampMs) ||
        Math.abs(Date.now() - timestampMs) > 5 * 60 * 1000
    ) {
        return false;
    }

    // Manifest definido por Mercado Pago.
    const manifest =
        `id:${dataId.toLowerCase()};` +
        `request-id:${requestId};` +
        `ts:${componentes.ts};`;

    const firmaEsperada = createHmac('sha256', secreto)
        .update(manifest)
        .digest();

    const firmaRecibida = Buffer.from(
        componentes.v1,
        'hex'
    );

    return (
        firmaEsperada.length === firmaRecibida.length &&
        timingSafeEqual(firmaEsperada, firmaRecibida)
    );
}

module.exports = {
    extraerFirma,
    validarFirmaWebhook
};
