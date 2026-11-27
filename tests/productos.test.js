// PRUEBAS AUTOMATIZADAS DE PRODUCTOS - KATY

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const pool = require('../db');
const rutasProductos = require('../routes/productos.routes');


// CONFIGURACION EXCLUSIVA DE PRUEBAS

const secretoAnterior = process.env.JWT_SECRET;

process.env.JWT_SECRET = 'secreto-exclusivo-testing-productos';

const app = express();

app.use(express.json());
app.use('/api/v1/productos', rutasProductos);

let servidor;
let urlBase;


// INICIAR SERVIDOR TEMPORAL

test.before(async function () {

    await new Promise(function (resolve) {

        servidor = app.listen(0, '127.0.0.1', resolve);

    });

    urlBase = 'http://127.0.0.1:' +
        servidor.address().port +
        '/api/v1/productos';
});


// CERRAR SERVIDOR TEMPORAL

test.after(async function () {

    await new Promise(function (resolve) {
        servidor.close(resolve);
    });

    await pool.end();

    if (secretoAnterior === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = secretoAnterior;
    }
});


// GENERAR TOKEN DE PRUEBA

function generarToken(rol) {

    return jwt.sign(
        {
            sub: 999,
            rol: rol
        },
        process.env.JWT_SECRET,
        {
            expiresIn: '5m'
        }
    );
}


// DATOS VALIDOS PARA REGISTRAR PRODUCTOS

function crearDatosValidos() {

    return {
        codigo: 'TEST-001',
        nombre: 'Microfono de prueba',
        marca: 'Shure',
        modelo: 'SM58',
        categoria: 'Micrófonos',
        precio: 100000,
        precioAnterior: 150000,
        stock: 10,
        descripcion: 'Producto exclusivo de testing',
        imagen: '/assets/microfono.jpg'
    };
}


// SIMULAR FILA DE POSTGRESQL

function crearFilaProducto() {

    return {
        id_producto: 99,
        id_categoria: 8,
        sku: 'TEST-001',
        nombre: 'Microfono de prueba',
        marca: 'Shure',
        modelo: 'SM58',
        categoria: 'Micrófonos',
        precio_clp: '100000',
        precio_anterior_clp: '150000',
        stock: 10,
        descripcion: 'Producto exclusivo de testing',
        imagen_url: '/assets/microfono.jpg',
        activo: 1
    };
}

function crearFilaUsuario(rol) {

    return {
        id_usuario: 999,
        activo: 1,
        rol: rol
    };
}


// REALIZAR PETICIONES HTTP

async function peticion(metodo, ruta, datos, rol) {

    const headers = {};

    const opciones = {
        method: metodo,
        headers: headers
    };

    if (datos !== null && datos !== undefined) {

        headers['Content-Type'] = 'application/json';

        opciones.body = JSON.stringify(datos);
    }

    if (rol) {

        headers.Authorization =
            'Bearer ' + generarToken(rol);
    }

    return await fetch(
        urlBase + ruta,
        opciones
    );
}


// SIMULAR CONSULTAS SIN MODIFICAR POSTGRESQL

function simularConsultas(t, respuestas, rol) {

    const pendientes = rol
        ? [{ rows: [crearFilaUsuario(rol)] }].concat(respuestas)
        : respuestas.slice();

    return t.mock.method(
        pool,
        'query',
        async function () {

            if (pendientes.length === 0) {

                throw new Error(
                    'Consulta SQL inesperada'
                );
            }

            const resultado = pendientes.shift();

            if (resultado instanceof Error) {
                throw resultado;
            }

            return resultado;
        }
    );
}


// TEST 1: LISTAR PRODUCTOS

test('GET lista productos correctamente - 200',
async function (t) {

    simularConsultas(t, [
        { rows: [crearFilaProducto()] }
    ]);

    const respuesta = await peticion('GET', '');

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(datos.length, 1);
    assert.equal(datos[0].id, 99);
    assert.equal(datos[0].precio, 100000);
    assert.equal(datos[0].precioAnterior, 150000);
});


// TEST 2: CONSULTAR PRODUCTO

test('GET obtiene un producto por ID - 200',
async function (t) {

    simularConsultas(t, [
        { rows: [crearFilaProducto()] }
    ]);

    const respuesta = await peticion('GET', '/99');

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(datos.codigo, 'TEST-001');
});


// TEST 3: PRODUCTO INEXISTENTE

test('GET rechaza un producto inexistente - 404',
async function (t) {

    simularConsultas(t, [
        { rows: [] }
    ]);

    const respuesta = await peticion('GET', '/99999');

    assert.equal(respuesta.status, 404);
});


// TEST 4: ID INVALIDO

test('GET rechaza un ID invalido - 400',
async function (t) {

    const consulta = simularConsultas(t, []);

    const respuesta = await peticion('GET', '/0');

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 0);
});


// TEST 5: SIN AUTENTICACION

test('POST sin autenticacion - 401',
async function (t) {

    const consulta = simularConsultas(t, []);

    const respuesta = await peticion(
        'POST',
        '',
        crearDatosValidos()
    );

    assert.equal(respuesta.status, 401);
    assert.equal(consulta.mock.callCount(), 0);
});


// TEST 6: CLIENTE SIN PERMISOS

test('POST como cliente - 403',
async function (t) {

    const consulta = simularConsultas(t, [], 'CLIENTE');

    const respuesta = await peticion(
        'POST',
        '',
        crearDatosValidos(),
        'CLIENTE'
    );

    assert.equal(respuesta.status, 403);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 7: CREAR COMO VENDEDOR

test('POST registra producto como vendedor - 201',
async function (t) {

    const consulta = simularConsultas(t, [
        { rows: [{ id_categoria: 8 }] },
        { rows: [{ id_producto: 99 }] },
        { rows: [crearFilaProducto()] }
    ], 'VENDEDOR');

    const respuesta = await peticion(
        'POST',
        '',
        crearDatosValidos(),
        'VENDEDOR'
    );

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 201);
    assert.equal(datos.id, 99);
    assert.equal(datos.precioAnterior, 150000);
    assert.equal(consulta.mock.callCount(), 4);

    const parametros = consulta.mock.calls[2].arguments[1];

    assert.equal(parametros[1], 'TEST-001');
    assert.equal(parametros[6], 100000);
    assert.equal(parametros[7], 150000);
});


// TEST 8: CODIGO DUPLICADO

test('POST rechaza codigo duplicado - 409',
async function (t) {

    const error = new Error('Codigo duplicado');
    error.code = '23505';

    simularConsultas(t, [
        { rows: [{ id_categoria: 8 }] },
        error
    ], 'VENDEDOR');

    const respuesta = await peticion(
        'POST',
        '',
        crearDatosValidos(),
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 409);
});


// TEST 9: CATEGORIA INEXISTENTE

test('POST rechaza categoria inexistente - 400',
async function (t) {

    simularConsultas(t, [
        { rows: [] }
    ], 'VENDEDOR');

    const respuesta = await peticion(
        'POST',
        '',
        crearDatosValidos(),
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 400);
});


// TEST 10: PRECIO CERO

test('POST rechaza precio cero - 400',
async function (t) {

    const consulta = simularConsultas(t, [], 'VENDEDOR');

    const datos = crearDatosValidos();
    datos.precio = 0;

    const respuesta = await peticion(
        'POST',
        '',
        datos,
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 11: PRECIO ANTERIOR INVALIDO

test('POST rechaza precio anterior menor - 400',
async function (t) {

    const consulta = simularConsultas(t, [], 'VENDEDOR');

    const datos = crearDatosValidos();
    datos.precioAnterior = 50000;

    const respuesta = await peticion(
        'POST',
        '',
        datos,
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 12: MARCA OBLIGATORIA

test('POST rechaza marca vacia - 400',
async function (t) {

    const consulta = simularConsultas(t, [], 'VENDEDOR');

    const datos = crearDatosValidos();
    datos.marca = '';

    const respuesta = await peticion(
        'POST',
        '',
        datos,
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 13: STOCK INVALIDO

test('POST rechaza stock negativo - 400',
async function (t) {

    const consulta = simularConsultas(t, [], 'VENDEDOR');

    const datos = crearDatosValidos();
    datos.stock = -5;

    const respuesta = await peticion(
        'POST',
        '',
        datos,
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 400);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 14: MODIFICAR PRODUCTO

test('PUT modifica producto como vendedor - 200',
async function (t) {

    const fila = crearFilaProducto();

    fila.precio_clp = '80000';
    fila.stock = 15;

    simularConsultas(t, [
        { rows: [{ id_categoria: 8 }] },
        { rows: [{ id_producto: 99 }] },
        { rows: [fila] }
    ], 'VENDEDOR');

    const datos = crearDatosValidos();

    datos.precio = 80000;
    datos.stock = 15;

    const respuesta = await peticion(
        'PUT',
        '/99',
        datos,
        'VENDEDOR'
    );

    const producto = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(producto.precio, 80000);
    assert.equal(producto.stock, 15);
});


// TEST 15: VENDEDOR NO PUEDE ELIMINAR

test('DELETE como vendedor - 403',
async function (t) {

    const consulta = simularConsultas(t, [], 'VENDEDOR');

    const respuesta = await peticion(
        'DELETE',
        '/99',
        null,
        'VENDEDOR'
    );

    assert.equal(respuesta.status, 403);
    assert.equal(consulta.mock.callCount(), 1);
});


// TEST 16: ADMINISTRADOR PUEDE ELIMINAR

test('DELETE como administrador - 200',
async function (t) {

    simularConsultas(t, [
        { rows: [{ id_producto: 99 }] }
    ], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'DELETE',
        '/99',
        null,
        'ADMINISTRADOR'
    );

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(datos.id, 99);
    assert.equal(
        datos.mensaje,
        'Producto eliminado correctamente'
    );
});


// TEST 17: ELIMINAR PRODUCTO INEXISTENTE

test('DELETE producto inexistente - 404',
async function (t) {

    simularConsultas(t, [
        { rows: [] }
    ], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'DELETE',
        '/99999',
        null,
        'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 404);
});


// TEST 18: PRODUCTO ASOCIADO A PEDIDOS

test('DELETE producto asociado a pedidos - 409',
async function (t) {

    const error = new Error('Restriccion de clave foranea');
    error.code = '23503';

    simularConsultas(t, [error], 'ADMINISTRADOR');

    const respuesta = await peticion(
        'DELETE',
        '/99',
        null,
        'ADMINISTRADOR'
    );

    assert.equal(respuesta.status, 409);
});


// TEST 19: ERROR DE BASE DE DATOS

test('GET controla error de PostgreSQL - 503',
async function (t) {

    simularConsultas(t, [
        new Error('Fallo de conexion simulado')
    ]);

    const respuesta = await peticion('GET', '');

    const datos = await respuesta.json();

    assert.equal(respuesta.status, 503);

    assert.equal(
        datos.mensaje,
        'No fue posible consultar los productos'
    );
});
