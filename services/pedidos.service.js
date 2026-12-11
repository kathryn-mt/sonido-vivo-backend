
const pool = require('../db');
const crypto = require('node:crypto');
const validaciones = require('../utils/pedidos.validation');

// ==========================================
// ERRORES
// ==========================================

function crearError(mensaje, estado) {
    const error = new Error(mensaje);
    error.status = estado;
    return error;
}

// ==========================================
// VALIDAR PRODUCTOS
// ==========================================

function validarProductos(productos) {
    if (!Array.isArray(productos) || productos.length === 0) {
        throw crearError('El pedido debe contener productos', 400);
    }

    const identificadores = new Set();

    for (const producto of productos) {
        if (
            !producto ||
            !Number.isSafeInteger(producto.id) ||
            producto.id <= 0 ||
            !Number.isSafeInteger(producto.cantidad) ||
            producto.cantidad <= 0 ||
            producto.cantidad > 2147483647
        ) {
            throw crearError('Producto o cantidad no válida', 400);
        }

        if (identificadores.has(producto.id)) {
            throw crearError('Producto repetido en el pedido', 400);
        }

        identificadores.add(producto.id);
    }
}

// ==========================================
// VALIDAR ENTREGA
// ==========================================

function validarEntrega(entrega) {
    if (
        !entrega ||
        !['retiro', 'despacho'].includes(entrega.tipo)
    ) {
        throw crearError('Método de entrega no válido', 400);
    }

    if (entrega.tipo === 'despacho') {
        if (
            typeof entrega.direccion !== 'string' ||
            !entrega.direccion.trim() ||
            entrega.direccion.trim().length > 300 ||
            typeof entrega.comuna !== 'string' ||
            !entrega.comuna.trim() ||
            entrega.comuna.trim().length > 100
        ) {
            throw crearError(
                'Dirección y comuna obligatorias',
                400
            );
        }
    }

    if (
        entrega.region !== undefined &&
        entrega.region !== null &&
        (
            typeof entrega.region !== 'string' ||
            entrega.region.trim().length > 100
        )
    ) {
        throw crearError('Región no válida', 400);
    }
}

// ==========================================
// OBTENER ID DE ESTADO
// ==========================================

async function obtenerIdEstado(cliente, nombreEstado) {
    const resultado = await cliente.query(
        `SELECT id_estado_pedido
         FROM public.estados_pedido
         WHERE nombre = $1`,
        [nombreEstado]
    );

    if (resultado.rows.length === 0) {
        throw crearError(
            'Estado no encontrado: ' + nombreEstado,
            500
        );
    }

    return resultado.rows[0].id_estado_pedido;
}

// ==========================================
// OBTENER ID DE TIPO DE ENTREGA
// ==========================================

async function obtenerIdTipoEntrega(cliente, tipo) {
    const nombre = tipo === 'retiro'
        ? 'RETIRO_EN_TIENDA'
        : 'DESPACHO';

    const resultado = await cliente.query(
        `SELECT id_tipo_entrega
         FROM public.tipos_entrega
         WHERE nombre = $1`,
        [nombre]
    );

    if (resultado.rows.length === 0) {
        throw crearError(
            'Tipo de entrega no encontrado: ' + nombre,
            500
        );
    }

    return resultado.rows[0].id_tipo_entrega;
}

// ==========================================
// RESOLVER COMUNA Y REGIÓN
// ==========================================

async function resolverComuna(cliente, entrega) {
    if (entrega.tipo !== 'despacho') {
        return null;
    }

    let consulta = `
        SELECT
            c.id_comuna,
            c.nombre AS comuna,
            r.nombre AS region
        FROM public.comunas c
        INNER JOIN public.regiones r
            ON r.id_region = c.id_region
        WHERE LOWER(TRIM(c.nombre)) =
              LOWER(TRIM($1))
    `;

    const parametros = [entrega.comuna];

    if (entrega.region && entrega.region.trim()) {
        consulta += `
            AND LOWER(TRIM(r.nombre)) =
                LOWER(TRIM($2))
        `;

        parametros.push(entrega.region.trim());
    }

    const resultado = await cliente.query(
        consulta,
        parametros
    );

    if (resultado.rows.length === 0) {
        throw crearError(
            'La comuna indicada no existe en el catálogo',
            400
        );
    }

    if (resultado.rows.length > 1) {
        throw crearError(
            'Debes indicar la región de la comuna',
            400
        );
    }

    return resultado.rows[0];
}

// ==========================================
// 1. CREAR PEDIDO
// ==========================================

async function crearPedido(datosPedido, idUsuario) {

    if (
        !Number.isSafeInteger(Number(idUsuario)) ||
        Number(idUsuario) <= 0
    ) {
        throw crearError('Usuario no válido', 401);
    }

    if (!datosPedido || typeof datosPedido !== 'object') {
        throw crearError('Datos del pedido no válidos', 400);
    }

    validarProductos(datosPedido.productos);
    validarEntrega(datosPedido.entrega);

    const entrega = datosPedido.entrega;

    // Ordenar productos para bloquearlos siempre
    // en el mismo orden y reducir interbloqueos.
    const productos = [...datosPedido.productos].sort(
        (a, b) => a.id - b.id
    );

    const cliente = await pool.connect();
    let transaccionIniciada = false;

    try {
        await cliente.query('BEGIN');
        transaccionIniciada = true;

        const detalles = [];
        let totalPedido = 0;

        // Consultar productos y bloquear filas
        for (const producto of productos) {

            const resultado = await cliente.query(
                `SELECT
                    id,
                    nombre,
                    sku,
                    precio_clp,
                    stock,
                    activo
                 FROM public.productos
                 WHERE id = $1
                 FOR UPDATE`,
                [producto.id]
            );

            if (resultado.rows.length === 0) {
                throw crearError(
                    'Producto no encontrado',
                    404
                );
            }

            const productoBD = resultado.rows[0];

            if (Number(productoBD.activo) !== 1) {
                throw crearError(
                    'Producto no disponible',
                    409
                );
            }

            if (
                Number(productoBD.stock) <
                producto.cantidad
            ) {
                throw crearError(
                    'Stock insuficiente para ' +
                    productoBD.nombre,
                    409
                );
            }

            // El precio siempre se obtiene de PostgreSQL
            const precio = Number(productoBD.precio_clp);

            const subtotal = precio * producto.cantidad;

            if (
                !Number.isSafeInteger(precio) ||
                precio <= 0 ||
                !Number.isSafeInteger(subtotal) ||
                subtotal <= 0 ||
                !Number.isSafeInteger(totalPedido + subtotal)
            ) {
                throw crearError(
                    'Error al calcular el total del pedido',
                    400
                );
            }

            detalles.push({
                id_producto: Number(productoBD.id),
                nombre: productoBD.nombre,
                sku: productoBD.sku,
                cantidad: producto.cantidad,
                precio_unitario_clp: precio,
                subtotal_clp: subtotal
            });

            totalPedido += subtotal;
        }

        if (totalPedido <= 0) {
            throw crearError(
                'Total del pedido no válido',
                400
            );
        }

        // Resolver identificadores de catálogos
        const idEstadoPedido = await obtenerIdEstado(
            cliente,
            'Pendiente'
        );

        const idTipoEntrega = await obtenerIdTipoEntrega(
            cliente,
            entrega.tipo
        );

        const comunaBD = await resolverComuna(
            cliente,
            entrega
        );

        // Preparar información de entrega
        const direccion = entrega.tipo === 'despacho'
            ? entrega.direccion.trim()
            : null;

        const comuna = comunaBD
            ? comunaBD.comuna
            : null;

        const region = comunaBD
            ? comunaBD.region
            : null;

        const idComuna = comunaBD
            ? comunaBD.id_comuna
            : null;

        const codigo = 'SV-' + crypto.randomUUID();

        // Crear pedido principal
        const resultadoPedido = await cliente.query(
            `INSERT INTO public.pedidos (
                id_usuario,
                codigo_pedido,
                estado,
                tipo_entrega,
                direccion_entrega,
                comuna_entrega,
                region_entrega,
                total_clp,
                id_tipo_entrega,
                id_estado_pedido,
                id_comuna_entrega,
                comuna_entrega_snapshot,
                region_entrega_snapshot
            )
            VALUES (
                $1, $2, $3, $4, $5, $6, $7,
                $8, $9, $10, $11, $12, $13
            )
            RETURNING
                id_pedido,
                codigo_pedido,
                fecha_pedido,
                estado,
                total_clp`,
            [
                Number(idUsuario),
                codigo,
                'Pendiente',
                entrega.tipo,
                direccion,
                comuna,
                region,
                totalPedido,
                idTipoEntrega,
                idEstadoPedido,
                idComuna,
                comuna,
                region
            ]
        );

        const pedido = resultadoPedido.rows[0];

        // Registrar el estado inicial del pedido.
        await cliente.query(
            `INSERT INTO public.historial_estados_pedido (
                id_pedido,
                estado_anterior,
                estado_nuevo,
                id_usuario_responsable
            )
            VALUES ($1, NULL, $2, $3)`,
            [
                pedido.id_pedido,
                'Pendiente',
                Number(idUsuario)
            ]
        );

        // Guardar detalles históricos y descontar stock
        for (const detalle of detalles) {

            await cliente.query(
                `INSERT INTO public.detalle_pedido (
                    id_pedido,
                    id_producto,
                    cantidad,
                    precio_unitario_clp,
                    subtotal_clp,
                    nombre_producto_snapshot,
                    sku_producto_snapshot
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    pedido.id_pedido,
                    detalle.id_producto,
                    detalle.cantidad,
                    detalle.precio_unitario_clp,
                    detalle.subtotal_clp,
                    detalle.nombre,
                    detalle.sku
                ]
            );

            const resultadoStock = await cliente.query(
                `UPDATE public.productos
                 SET stock = stock - $1
                 WHERE id = $2
                   AND activo = 1
                   AND stock >= $1
                 RETURNING stock`,
                [
                    detalle.cantidad,
                    detalle.id_producto
                ]
            );

            if (resultadoStock.rows.length === 0) {
                throw crearError(
                    'Stock insuficiente',
                    409
                );
            }

            detalle.stock_restante = Number(
                resultadoStock.rows[0].stock
            );
        }

        // Confirmar transacción
        await cliente.query('COMMIT');
        transaccionIniciada = false;

        return {
            id: Number(pedido.id_pedido),
            codigo_pedido: pedido.codigo_pedido,
            fecha: pedido.fecha_pedido,
            estado: pedido.estado,
            entrega: {
                tipo: entrega.tipo,
                direccion,
                comuna,
                region
            },
            productos: detalles,
            totalProductos: Number(pedido.total_clp)
        };

    } catch (error) {

        if (transaccionIniciada) {
            try {
                await cliente.query('ROLLBACK');
            } catch (errorRollback) {
                console.error(
                    'Error al revertir transacción:',
                    errorRollback.message
                );
            }
        }

        throw error;

    } finally {
        cliente.release();
    }
}

// ==========================================
// 2. LISTAR PEDIDOS
// ==========================================

async function listarPedidos(idUsuario, rolUsuario) {

    let consulta = `
        SELECT
            p.id_pedido,
            p.id_usuario,
            p.codigo_pedido,
            p.fecha_pedido,
            COALESCE(ep.nombre, p.estado) AS estado,
            CASE
                WHEN te.nombre = 'RETIRO_EN_TIENDA'
                    THEN 'retiro'
                WHEN te.nombre = 'DESPACHO'
                    THEN 'despacho'
                ELSE p.tipo_entrega
            END AS tipo_entrega,
            p.direccion_entrega,
            COALESCE(
                p.comuna_entrega_snapshot,
                p.comuna_entrega
            ) AS comuna_entrega,
            COALESCE(
                p.region_entrega_snapshot,
                p.region_entrega
            ) AS region_entrega,
            p.total_clp
        FROM public.pedidos p
        LEFT JOIN public.estados_pedido ep
            ON ep.id_estado_pedido = p.id_estado_pedido
        LEFT JOIN public.tipos_entrega te
            ON te.id_tipo_entrega = p.id_tipo_entrega
    `;

    const parametros = [];

    if (rolUsuario === 'CLIENTE') {

        consulta += ' WHERE p.id_usuario = $1';
        parametros.push(idUsuario);

    } else if (
        rolUsuario !== 'VENDEDOR' &&
        rolUsuario !== 'ADMINISTRADOR'
    ) {
        throw crearError('Acceso no autorizado', 403);
    }

    consulta += `
        ORDER BY p.fecha_pedido DESC, p.id_pedido DESC
    `;

    const resultado = await pool.query(
        consulta,
        parametros
    );

    return resultado.rows;
}

// ==========================================
// 3. CONSULTAR PEDIDO POR ID
// ==========================================

async function obtenerPedidoPorId(
    idPedido,
    idUsuario,
    rolUsuario
) {

    if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        throw crearError('ID de pedido no válido', 400);
    }

    if (
        !['CLIENTE', 'VENDEDOR', 'ADMINISTRADOR'].includes(
            rolUsuario
        )
    ) {
        throw crearError('No tienes permisos', 403);
    }

    let consulta = `
        SELECT
            p.id_pedido,
            p.id_usuario,
            p.codigo_pedido,
            p.fecha_pedido,
            COALESCE(ep.nombre, p.estado) AS estado,
            CASE
                WHEN te.nombre = 'RETIRO_EN_TIENDA'
                    THEN 'retiro'
                WHEN te.nombre = 'DESPACHO'
                    THEN 'despacho'
                ELSE p.tipo_entrega
            END AS tipo_entrega,
            p.direccion_entrega,
            COALESCE(
                p.comuna_entrega_snapshot,
                p.comuna_entrega,
                c.nombre
            ) AS comuna_entrega,
            COALESCE(
                p.region_entrega_snapshot,
                p.region_entrega,
                r.nombre
            ) AS region_entrega,
            p.total_clp
        FROM public.pedidos p
        LEFT JOIN public.estados_pedido ep
            ON ep.id_estado_pedido = p.id_estado_pedido
        LEFT JOIN public.tipos_entrega te
            ON te.id_tipo_entrega = p.id_tipo_entrega
        LEFT JOIN public.comunas c
            ON c.id_comuna = p.id_comuna_entrega
        LEFT JOIN public.regiones r
            ON r.id_region = c.id_region
        WHERE p.id_pedido = $1
    `;

    const parametros = [idPedido];

    if (rolUsuario === 'CLIENTE') {
        consulta += ' AND p.id_usuario = $2';
        parametros.push(idUsuario);
    }

    const resultado = await pool.query(
        consulta,
        parametros
    );

    if (resultado.rows.length === 0) {
        throw crearError('Pedido no encontrado', 404);
    }

    const pedido = resultado.rows[0];

    // Consultar detalles históricos
    const resultadoDetalles = await pool.query(
        `SELECT
            d.id_producto,
            COALESCE(
                d.nombre_producto_snapshot,
                p.nombre
            ) AS nombre,
            d.sku_producto_snapshot AS sku,
            d.cantidad,
            d.precio_unitario_clp,
            d.subtotal_clp
         FROM public.detalle_pedido d
         LEFT JOIN public.productos p
            ON p.id = d.id_producto
         WHERE d.id_pedido = $1
         ORDER BY d.id_detalle`,
        [idPedido]
    );

    const productos = resultadoDetalles.rows.map(
        function(detalle) {
            return {
                id: Number(detalle.id_producto),
                nombre: detalle.nombre,
                sku: detalle.sku,
                cantidad: Number(detalle.cantidad),
                precio: Number(detalle.precio_unitario_clp),
                subtotal: Number(detalle.subtotal_clp)
            };
        }
    );

    // Consultar historial de cambios de estado.
    const resultadoHistorial = await pool.query(
        `SELECT
            id_historial,
            estado_anterior,
            estado_nuevo,
            id_usuario_responsable,
            fecha_cambio
         FROM public.historial_estados_pedido
         WHERE id_pedido = $1
         ORDER BY fecha_cambio ASC, id_historial ASC`,
        [idPedido]
    );

    const historial = resultadoHistorial.rows.map(
        function(registro) {
            return {
                id: Number(registro.id_historial),
                estadoAnterior: registro.estado_anterior,
                estadoNuevo: registro.estado_nuevo,
                idUsuarioResponsable:
                    registro.id_usuario_responsable === null
                        ? null
                        : Number(registro.id_usuario_responsable),
                fechaCambio: registro.fecha_cambio
            };
        }
    );

    return {
        id: Number(pedido.id_pedido),
        codigo_pedido: pedido.codigo_pedido,
        fecha: pedido.fecha_pedido,
        estado: pedido.estado,
        entrega: {
            tipo: pedido.tipo_entrega,
            direccion: pedido.direccion_entrega,
            comuna: pedido.comuna_entrega,
            region: pedido.region_entrega
        },
        productos,
        historial,
        totalProductos: Number(pedido.total_clp)
    };
}

// ==========================================
// 4. ACTUALIZAR ESTADO DEL PEDIDO
// ==========================================

async function actualizarEstadoPedido(idPedido, estado, idUsuarioResponsable) {

    if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        throw crearError('ID de pedido no válido', 400);
    }

    if (!validaciones.validarEstado(estado)) {
        throw crearError(
            'El estado del pedido no es válido',
            400
        );
    }

    const cliente = await pool.connect();
    let transaccionIniciada = false;

    try {
        await cliente.query('BEGIN');
        transaccionIniciada = true;

        // Consultar y bloquear el pedido actual.
        const pedidoActual = await cliente.query(
            `SELECT estado
             FROM public.pedidos
             WHERE id_pedido = $1
             FOR UPDATE`,
            [idPedido]
        );

        if (pedidoActual.rows.length === 0) {
            throw crearError('Pedido no encontrado', 404);
        }

        const estadoAnterior = pedidoActual.rows[0].estado;

        // Evitar cambios repetidos.
        if (estadoAnterior === estado) {
            throw crearError(
                'El pedido ya tiene ese estado',
                409
            );
        }

        // Transiciones permitidas del ciclo de pedidos.
        const transicionesPermitidas = {
            'Pendiente': ['Cancelado'],
            'Confirmado': ['En preparación', 'Cancelado'],
            'En preparación': ['Enviado', 'Cancelado'],
            'Enviado': ['Entregado'],
            'Entregado': [],
            'Cancelado': []
        };

        const siguientesEstados =
            transicionesPermitidas[estadoAnterior];

        if (
            !siguientesEstados ||
            !siguientesEstados.includes(estado)
        ) {
            throw crearError(
                `No se permite cambiar de ${estadoAnterior} a ${estado}`,
                409
            );
        }


        const idEstado = await obtenerIdEstado(
            cliente,
            estado
        );

        const resultado = await cliente.query(
            `UPDATE public.pedidos
             SET
                estado = $1,
                id_estado_pedido = $2
             WHERE id_pedido = $3
             RETURNING
                id_pedido,
                codigo_pedido,
                estado,
                id_estado_pedido`,
            [
                estado,
                idEstado,
                idPedido
            ]
        );

        if (resultado.rows.length === 0) {
            throw crearError('Pedido no encontrado', 404);
        }

        // Registrar el cambio de estado en el historial.
        await cliente.query(
            `INSERT INTO public.historial_estados_pedido (
                id_pedido,
                estado_anterior,
                estado_nuevo,
                id_usuario_responsable
            )
            VALUES ($1, $2, $3, $4)`,
            [
                idPedido,
                estadoAnterior,
                estado,
                idUsuarioResponsable
            ]
        );


        await cliente.query('COMMIT');
        transaccionIniciada = false;

        return resultado.rows[0];

    } catch (error) {

        if (transaccionIniciada) {
            try {
                await cliente.query('ROLLBACK');
            } catch (errorRollback) {
                console.error(
                    'Error al revertir actualización:',
                    errorRollback.message
                );
            }
        }

        throw error;

    } finally {
        cliente.release();
    }
}

// ==========================================
// EXPORTAR FUNCIONES
// ==========================================

module.exports = {
    crearPedido,
    listarPedidos,
    obtenerPedidoPorId,
    actualizarEstadoPedido
};
