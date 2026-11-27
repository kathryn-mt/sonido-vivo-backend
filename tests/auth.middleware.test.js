const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const pool = require('../db');
const productosRoutes = require('../routes/productos.routes');

const secretoAnterior = process.env.JWT_SECRET;
const JWT_SECRET = 'secreto-exclusivo-testing-auth';
process.env.JWT_SECRET = JWT_SECRET;

const app = express();
app.use('/api/v1/productos', productosRoutes);

let servidor;
let urlBase;

test.before(async function() {
    await new Promise(function(resolve, reject) {
        servidor = app.listen(0, '127.0.0.1', function() {
            resolve();
        });
        servidor.once('error', reject);
    });

    urlBase = 'http://127.0.0.1:' + servidor.address().port;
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

function crearToken(rol, opciones) {
    return jwt.sign(
        { rol: rol },
        JWT_SECRET,
        Object.assign(
            { subject: '5', expiresIn: '5m' },
            opciones
        )
    );
}

async function eliminarProducto(token) {
    const headers = {};

    if (token) {
        headers.authorization = 'Bearer ' + token;
    }

    return fetch(urlBase + '/api/v1/productos/1', {
        method: 'DELETE',
        headers: headers
    });
}

function simularConsultas(t, respuestaUsuario, respuestaOperacion) {
    const consultas = [];

    t.mock.method(pool, 'query', async function(sql) {
        consultas.push(sql);

        if (
            sql.includes('INNER JOIN roles') &&
            sql.includes('WHERE u.id_usuario = $1')
        ) {
            if (respuestaUsuario instanceof Error) {
                throw respuestaUsuario;
            }
            return respuestaUsuario;
        }

        if (sql.includes('DELETE FROM productos')) {
            if (respuestaOperacion instanceof Error) {
                throw respuestaOperacion;
            }
            return respuestaOperacion;
        }

        assert.fail('Consulta SQL inesperada: ' + sql);
    });

    return consultas;
}

function usuarioActivo(rol) {
    return {
        rows: [{
            id_usuario: 5,
            activo: 1,
            rol: rol
        }]
    };
}

test('permite a un usuario activo con JWT válido acceder', async function(t) {
    const consultas = simularConsultas(
        t,
        usuarioActivo('ADMINISTRADOR'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(
        crearToken('ADMINISTRADOR')
    );
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.id, 1);
    assert.equal(consultas.length, 2);
});

test('rechaza con 401 a un usuario desactivado aunque el JWT sea válido', async function(t) {
    const consultas = simularConsultas(
        t,
        {
            rows: [{
                id_usuario: 5,
                activo: 0,
                rol: 'ADMINISTRADOR'
            }]
        },
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(
        crearToken('ADMINISTRADOR')
    );

    assert.equal(respuesta.status, 401);
    assert.equal(consultas.length, 1);
});

test('rechaza con 401 a un usuario inexistente', async function(t) {
    const consultas = simularConsultas(
        t,
        { rows: [] },
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(
        crearToken('ADMINISTRADOR')
    );

    assert.equal(respuesta.status, 401);
    assert.equal(consultas.length, 1);
});

test('rechaza con 401 un token vencido sin consultar PostgreSQL', async function(t) {
    const consultas = simularConsultas(
        t,
        usuarioActivo('ADMINISTRADOR'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(
        crearToken('ADMINISTRADOR', { expiresIn: -1 })
    );
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.mensaje, 'El token ha expirado');
    assert.equal(consultas.length, 0);
});

test('rechaza con 401 un token inválido sin consultar PostgreSQL', async function(t) {
    const consultas = simularConsultas(
        t,
        usuarioActivo('ADMINISTRADOR'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto('token-invalido');
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.mensaje, 'Token inválido');
    assert.equal(consultas.length, 0);
});

test('autoriza según el rol actualizado de PostgreSQL, no el del JWT', async function(t) {
    const consultas = simularConsultas(
        t,
        usuarioActivo('ADMINISTRADOR'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(crearToken('CLIENTE'));

    assert.equal(respuesta.status, 200);
    assert.equal(consultas.length, 2);
    assert.equal(consultas[1].includes('DELETE FROM productos'), true);
});

test('deniega con 403 al cliente que intenta una operación administrativa', async function(t) {
    const consultas = simularConsultas(
        t,
        usuarioActivo('CLIENTE'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(crearToken('CLIENTE'));

    assert.equal(respuesta.status, 403);
    assert.equal(consultas.length, 1);
});

test('deniega el acceso si PostgreSQL falla sin exponer detalles', async function(t) {
    const consultas = simularConsultas(
        t,
        new Error('detalle interno de conexión'),
        { rows: [{ id_producto: 1 }] }
    );

    const respuesta = await eliminarProducto(
        crearToken('ADMINISTRADOR')
    );
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 500);
    assert.deepEqual(cuerpo, {
        mensaje: 'Error al verificar la sesión'
    });
    assert.equal(JSON.stringify(cuerpo).includes('detalle interno'), false);
    assert.equal(consultas.length, 1);
});
