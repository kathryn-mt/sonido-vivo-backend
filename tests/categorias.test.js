'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const pool = require('../db');
const rutasCategorias = require('../routes/categorias.routes');

const secretoAnterior = process.env.JWT_SECRET;
process.env.JWT_SECRET = 'secreto-exclusivo-testing-categorias';

const app = express();
app.use(express.json());
app.use('/api/v1/categorias', rutasCategorias);

let servidor;
let urlBase;

test.before(async () => {
    await new Promise(resolve => {
        servidor = app.listen(0, '127.0.0.1', resolve);
    });

    urlBase = 'http://127.0.0.1:' +
        servidor.address().port + '/api/v1/categorias';
});

test.after(async () => {
    await new Promise(resolve => servidor.close(resolve));

    if (secretoAnterior === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = secretoAnterior;
    }
});

function generarToken(rol) {
    return jwt.sign(
        { sub: 999, rol },
        process.env.JWT_SECRET,
        { expiresIn: '5m' }
    );
}

async function peticion(metodo, ruta = '', datos, rol) {
    const headers = {};
    const opciones = { method: metodo, headers };

    if (datos !== undefined) {
        headers['Content-Type'] = 'application/json';
        opciones.body = JSON.stringify(datos);
    }

    if (rol) {
        headers.Authorization = 'Bearer ' + generarToken(rol);
    }

    return fetch(urlBase + ruta, opciones);
}

function simularConsultas(t, respuestas, rol) {
    const pendientes = rol
        ? [{ rows: [{ id_usuario: 999, activo: 1, rol }] }, ...respuestas]
        : [...respuestas];

    return t.mock.method(pool, 'query', async () => {
        if (!pendientes.length) {
            throw new Error('Consulta SQL inesperada');
        }

        const resultado = pendientes.shift();

        if (resultado instanceof Error) {
            throw resultado;
        }

        return resultado;
    });
}

const categoria = {
    id_categoria: 1,
    nombre: 'Guitarras',
    descripcion: 'Instrumentos de cuerda'
};

test('GET lista categorías públicas - 200', async t => {
    simularConsultas(t, [{ rows: [categoria] }]);

    const respuesta = await peticion('GET');
    const datos = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(datos.length, 1);
    assert.equal(datos[0].nombre, 'Guitarras');
});

test('POST sin autenticación - 401', async t => {
    const consulta = simularConsultas(t, []);

    const respuesta = await peticion('POST', '', {
        nombre: 'Equipos DJ'
    });

    assert.equal(respuesta.status, 401);
    assert.equal(consulta.mock.callCount(), 0);
});

test('POST como cliente - 403', async t => {
    simularConsultas(t, [], 'CLIENTE');

    const respuesta = await peticion(
        'POST', '', { nombre: 'Equipos DJ' }, 'CLIENTE'
    );

    assert.equal(respuesta.status, 403);
});

test('POST como vendedor - 403', async t => {
    simularConsultas(t, [], 'VENDEDOR');

    const respuesta = await peticion(
        'POST', '', { nombre: 'Equipos DJ' }, 'VENDEDOR'
    );

    assert.equal(respuesta.status, 403);
});

test('POST crea categoría como administrador - 201', async t => {
    simularConsultas(t, [
        { rows: [categoria] }
    ], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'POST',
        '',
        {
            nombre: 'Guitarras',
            descripcion: 'Instrumentos de cuerda'
        },
        'ADMINISTRADOR'
    );

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 201);
    assert.equal(datos.nombre, 'Guitarras');
});

test('POST rechaza nombre vacío - 400', async t => {
    const consulta = simularConsultas(t, [], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'POST',
        '',
        { nombre: '   ' },
        'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 1);
});

test('POST rechaza categoría duplicada - 409', async t => {
    const error = new Error('Categoría duplicada');
    error.code = '23505';

    simularConsultas(t, [error], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'POST',
        '',
        { nombre: 'Guitarras' },
        'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 409);
});

test('PUT modifica categoría - 200', async t => {
    const modificada = {
        ...categoria,
        nombre: 'Guitarras eléctricas'
    };

    simularConsultas(t, [
        { rows: [modificada] }
    ], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'PUT',
        '/1',
        {
            nombre: 'Guitarras eléctricas',
            descripcion: 'Instrumentos eléctricos'
        },
        'ADMINISTRADOR'
    );

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(datos.nombre, 'Guitarras eléctricas');
});

test('PUT rechaza ID inválido - 400', async t => {
    simularConsultas(t, [], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'PUT',
        '/0',
        { nombre: 'Guitarras' },
        'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 400);
});

test('DELETE elimina categoría libre - 200', async t => {
    simularConsultas(t, [
        { rows: [{ id_categoria: 1 }] }
    ], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'DELETE', '/1', undefined, 'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 200);
});

test('DELETE como vendedor - 403', async t => {
    simularConsultas(t, [], 'VENDEDOR');

    const respuesta = await peticion(
        'DELETE', '/1', undefined, 'VENDEDOR'
    );

    assert.equal(respuesta.status, 403);
});

test('DELETE rechaza categoría con productos - 409', async t => {
    const error = new Error('Restricción de clave foránea');
    error.code = '23503';

    simularConsultas(t, [error], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'DELETE', '/1', undefined, 'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 409);
});
