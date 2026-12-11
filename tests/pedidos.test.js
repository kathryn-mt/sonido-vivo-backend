
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const pool = require('../db');
const pedidosRoutes = require('../routes/pedidos.routes');

// ==========================================
// CONFIGURACIÓN DE PRUEBAS
// ==========================================

const secretoAnterior = process.env.JWT_SECRET;

process.env.JWT_SECRET = 'secreto-exclusivo-testing-pedidos';

const app = express();

app.use(express.json());
app.use('/api/v1/pedidos', pedidosRoutes);

let servidor;
let urlBase;

// ==========================================
// INICIAR SERVIDOR TEMPORAL
// ==========================================

test.before(async function () {
    await new Promise(function (resolve) {
        servidor = app.listen(0, '127.0.0.1', resolve);
    });

    urlBase =
        'http://127.0.0.1:' +
        servidor.address().port +
        '/api/v1/pedidos';
});

// ==========================================
// CERRAR SERVIDOR
// ==========================================

test.after(async function () {
    if (servidor) {
        await new Promise(function (resolve) {
            servidor.close(resolve);
        });
    }

    if (secretoAnterior === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = secretoAnterior;
    }
});

// ==========================================
// GENERAR JWT
// ==========================================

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

// ==========================================
// USUARIO SIMULADO
// ==========================================

function crearFilaUsuario(rol) {
    return {
        id_usuario: 999,
        activo: 1,
        rol: rol
    };
}

// ==========================================
// DATOS VÁLIDOS
// ==========================================

function crearPedidoValido() {
    return {
        productos: [
            {
                id: 1,
                cantidad: 2
            }
        ],
        entrega: {
            tipo: 'retiro'
        }
    };
}

// ==========================================
// PRODUCTO SIMULADO
// ==========================================

function crearFilaProducto() {
    return {
        id: 1,
        nombre: 'Micrófono de prueba',
        sku: 'TEST-001',
        precio_clp: '100000',
        stock: 10,
        activo: 1
    };
}

// ==========================================
// PEDIDO SIMULADO
// ==========================================

function crearFilaPedido() {
    return {
        id_pedido: 100,
        id_usuario: 999,
        codigo_pedido: 'SV-TEST-001',
        fecha_pedido: new Date('2026-11-28T12:00:00Z'),
        estado: 'Pendiente',
        total_clp: '200000'
    };
}

// ==========================================
// PETICIONES HTTP
// ==========================================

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

// ==========================================
// SIMULAR pool.query
// ==========================================

function simularConsultasPool(t, respuestas) {
    const pendientes = respuestas.slice();

    return t.mock.method(
        pool,
        'query',
        async function () {
            if (pendientes.length === 0) {
                throw new Error('Consulta pool.query inesperada');
            }

            const resultado = pendientes.shift();

            if (resultado instanceof Error) {
                throw resultado;
            }

            return resultado;
        }
    );
}

// ==========================================
// SIMULAR TRANSACCIONES
// ==========================================

function simularConexion(t, respuestas) {
    const pendientes = respuestas.slice();

    const llamadas = [];

    let liberada = false;

    const cliente = {
        query: async function (sql, parametros) {
            llamadas.push({
                sql: sql,
                parametros: parametros
            });

            if (pendientes.length === 0) {
                throw new Error(
                    'Consulta de transacción inesperada: ' + sql
                );
            }

            const resultado = pendientes.shift();

            if (resultado instanceof Error) {
                throw resultado;
            }

            return resultado;
        },

        release: function () {
            liberada = true;
        }
    };

    const conexion = t.mock.method(
        pool,
        'connect',
        async function () {
            return cliente;
        }
    );

    return {
        conexion,
        llamadas,
        fueLiberada: function () {
            return liberada;
        }
    };
}

// ==========================================
// RESPUESTAS DE CREACIÓN EXITOSA
// ==========================================

function respuestasCrearPedido() {
    return [
        { rows: [] }, // BEGIN

        { rows: [crearFilaProducto()] },

        { rows: [{ id_estado_pedido: 1 }] },

        { rows: [{ id_tipo_entrega: 1 }] },

        {
            rows: [
                {
                    id_pedido: 100,
                    codigo_pedido: 'SV-TEST-001',
                    fecha_pedido: new Date(),
                    estado: 'Pendiente',
                    total_clp: '200000'
                }
            ]
        },

        { rows: [] }, // INSERT historial inicial

        { rows: [] }, // INSERT detalle

        { rows: [{ stock: 8 }] }, // UPDATE stock

        { rows: [] } // COMMIT
    ];
}

// ==========================================
// TEST 1: CREAR PEDIDO
// ==========================================

test(
    'POST crea un pedido correctamente - 201',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] }
        ]);

        const conexion = simularConexion(
            t,
            respuestasCrearPedido()
        );

        const respuesta = await peticion(
            'POST',
            '',
            crearPedidoValido(),
            'CLIENTE'
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 201);

        assert.equal(
            datos.mensaje,
            'Pedido registrado correctamente'
        );

        assert.equal(datos.pedido.id, 100);

        assert.equal(
            datos.pedido.estado,
            'Pendiente'
        );

        assert.equal(
            datos.pedido.totalProductos,
            200000
        );

        assert.equal(
            conexion.conexion.mock.callCount(),
            1
        );

        assert.equal(
            conexion.fueLiberada(),
            true
        );

        assert.ok(
            conexion.llamadas.some(
                llamada => llamada.sql.includes('COMMIT')
            )
        );

        assert.ok(
            conexion.llamadas.some(
                llamada =>
                    llamada.sql.includes(
                        'INSERT INTO public.historial_estados_pedido'
                    )
            )
        );
    }
);

// ==========================================
// TEST 2: SIN AUTENTICACIÓN
// ==========================================

test(
    'POST rechaza pedido sin autenticación - 401',
    async function (t) {

        const consulta = simularConsultasPool(t, []);

        const respuesta = await peticion(
            'POST',
            '',
            crearPedidoValido()
        );

        assert.equal(respuesta.status, 401);

        assert.equal(
            consulta.mock.callCount(),
            0
        );
    }
);

// ==========================================
// TEST 3: ROL SIN PERMISOS
// ==========================================

test(
    'POST rechaza pedido de vendedor - 403',
    async function (t) {

        const consulta = simularConsultasPool(t, [
            { rows: [crearFilaUsuario('VENDEDOR')] }
        ]);

        const respuesta = await peticion(
            'POST',
            '',
            crearPedidoValido(),
            'VENDEDOR'
        );

        assert.equal(respuesta.status, 403);

        assert.equal(
            consulta.mock.callCount(),
            1
        );
    }
);

// ==========================================
// TEST 4: PRODUCTOS INVÁLIDOS
// ==========================================

test(
    'POST rechaza productos inválidos - 400',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] }
        ]);

        const datos = crearPedidoValido();

        datos.productos = [];

        const respuesta = await peticion(
            'POST',
            '',
            datos,
            'CLIENTE'
        );

        const resultado = await respuesta.json();

        assert.equal(respuesta.status, 400);

        assert.match(
            resultado.mensaje,
            /producto/i
        );
    }
);

// ==========================================
// TEST 5: STOCK INSUFICIENTE
// ==========================================

test(
    'POST rechaza pedido sin stock suficiente - 409',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] }
        ]);

        const producto = crearFilaProducto();

        producto.stock = 1;

        const conexion = simularConexion(t, [
            { rows: [] }, // BEGIN
            { rows: [producto] },
            { rows: [] } // ROLLBACK
        ]);

        const datos = crearPedidoValido();

        const respuesta = await peticion(
            'POST',
            '',
            datos,
            'CLIENTE'
        );

        const resultado = await respuesta.json();

        assert.equal(respuesta.status, 409);

        assert.match(
            resultado.mensaje,
            /stock insuficiente/i
        );

        assert.ok(
            conexion.llamadas.some(
                llamada => llamada.sql.includes('ROLLBACK')
            )
        );

        assert.equal(
            conexion.fueLiberada(),
            true
        );
    }
);

// ==========================================
// TEST 6: LISTAR PEDIDOS
// ==========================================

test(
    'GET lista pedidos del cliente - 200',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] },
            { rows: [crearFilaPedido()] }
        ]);

        const respuesta = await peticion(
            'GET',
            '',
            null,
            'CLIENTE'
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);

        assert.equal(datos.length, 1);

        assert.equal(
            datos[0].codigo_pedido,
            'SV-TEST-001'
        );

        assert.equal(
            datos[0].estado,
            'Pendiente'
        );
    }
);

// ==========================================
// TEST 7: CONSULTAR PEDIDO
// ==========================================

test(
    'GET consulta un pedido por ID - 200',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] },

            {
                rows: [
                    {
                        ...crearFilaPedido(),
                        tipo_entrega: 'retiro',
                        direccion_entrega: null,
                        comuna_entrega: null,
                        region_entrega: null
                    }
                ]
            },

            {
                rows: [
                    {
                        id_producto: 1,
                        nombre: 'Micrófono de prueba',
                        sku: 'TEST-001',
                        cantidad: 2,
                        precio_unitario_clp: '100000',
                        subtotal_clp: '200000'
                    }
                ]
            },

            {
                rows: [
                    {
                        id_historial: 1,
                        estado_anterior: null,
                        estado_nuevo: 'Pendiente',
                        id_usuario_responsable: 7,
                        fecha_cambio: new Date(
                            '2026-12-10T12:00:00.000Z'
                        )
                    }
                ]
            }
        ]);

        const respuesta = await peticion(
            'GET',
            '/100',
            null,
            'CLIENTE'
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);

        assert.equal(datos.id, 100);

        assert.equal(datos.productos.length, 1);

        assert.equal(datos.historial.length, 1);
        assert.equal(datos.historial[0].estadoAnterior, null);
        assert.equal(datos.historial[0].estadoNuevo, 'Pendiente');

        assert.equal(
            datos.productos[0].nombre,
            'Micrófono de prueba'
        );

        assert.equal(
            datos.productos[0].sku,
            'TEST-001'
        );
    }
);

// ==========================================
// TEST 8: ACTUALIZAR ESTADO
// ==========================================

test(
    'PATCH actualiza estado del pedido - 200',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('ADMINISTRADOR')] }
        ]);

                const conexion = simularConexion(t, [
            { rows: [] }, // BEGIN

            // SELECT del estado actual del pedido
            {
                rows: [
                    { estado: 'Confirmado' }
                ]
            },

            // Obtener ID del nuevo estado
            {
                rows: [
                    { id_estado_pedido: 2 }
                ]
            },

            // UPDATE del pedido
            {
                rows: [
                    {
                        id_pedido: 100,
                        codigo_pedido: 'SV-TEST-001',
                        estado: 'En preparación',
                        id_estado_pedido: 2
                    }
                ]
            },

            { rows: [] }, // INSERT historial
            { rows: [] }  // COMMIT
        ]);   

        const respuesta = await peticion(
            'PATCH',
            '/100/estado',
            {
                estado: 'En preparación'
            },
            'ADMINISTRADOR'
        );

        const datos = await respuesta.json();

        assert.equal(respuesta.status, 200);

        assert.equal(
            datos.pedido.estado,
            'En preparación'
        );

        assert.ok(
            conexion.llamadas.some(
                llamada => llamada.sql.includes('COMMIT')
            )
        );

        assert.equal(
            conexion.fueLiberada(),
            true
        );
    }
);

// ==========================================
// TEST 9: ESTADO INVÁLIDO
// ==========================================

test(
    'PATCH rechaza estado no permitido - 400',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('ADMINISTRADOR')] }
        ]);

        const conexion = t.mock.method(
            pool,
            'connect',
            async function () {
                throw new Error(
                    'No debería abrir una conexión'
                );
            }
        );

        const respuesta = await peticion(
            'PATCH',
            '/100/estado',
            {
                estado: 'Despachado'
            },
            'ADMINISTRADOR'
        );

        assert.equal(respuesta.status, 400);

        assert.equal(
            conexion.mock.callCount(),
            0
        );
    }
);

// ==========================================
// TEST 10: PATCH SIN CUERPO
// ==========================================

test(
    'PATCH sin cuerpo devuelve 400 y no abre una transacción',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('ADMINISTRADOR')] }
        ]);

        const conexion = t.mock.method(
            pool,
            'connect',
            async function () {
                throw new Error(
                    'No debería abrir una conexión'
                );
            }
        );

        const respuesta = await peticion(
            'PATCH',
            '/100/estado',
            null,
            'ADMINISTRADOR'
        );

        const resultado = await respuesta.json();

        assert.equal(respuesta.status, 400);
        assert.match(resultado.mensaje, /estado/i);
        assert.equal(conexion.mock.callCount(), 0);
    }
);

// ==========================================
// TEST 11: ERROR EN TRANSACCIÓN
// ==========================================

test(
    'POST revierte transacción ante error de PostgreSQL',
    async function (t) {

        simularConsultasPool(t, [
            { rows: [crearFilaUsuario('CLIENTE')] }
        ]);

        const conexion = simularConexion(t, [
            { rows: [] }, // BEGIN
            { rows: [crearFilaProducto()] },
            { rows: [{ id_estado_pedido: 1 }] },
            { rows: [{ id_tipo_entrega: 1 }] },

            new Error('Error interno simulado')
        ]);

        const respuesta = await peticion(
            'POST',
            '',
            crearPedidoValido(),
            'CLIENTE'
        );

        assert.equal(respuesta.status, 500);

        assert.ok(
            conexion.llamadas.some(
                llamada => llamada.sql.includes('ROLLBACK')
            )
        );

        assert.equal(
            conexion.fueLiberada(),
            true
        );
    }
);
