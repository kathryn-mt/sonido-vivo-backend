
const ESTADOS_PERMITIDOS = [
    'Pendiente',
    'Confirmado',
    'En preparación',
    'Enviado',
    'Entregado',
    'Cancelado'
];

// ==========================================
// VALIDAR PRODUCTOS
// ==========================================

function validarProductos(productos) {
    if (!Array.isArray(productos) || productos.length === 0) {
        return 'El pedido debe contener al menos un producto';
    }

    const idsEncontrados = new Set();

    for (const producto of productos) {
        if (!producto || typeof producto !== 'object') {
            return 'Los datos de los productos no son válidos';
        }

        if (!Number.isSafeInteger(producto.id) || producto.id <= 0) {
            return 'El identificador del producto no es válido';
        }

        if (
            !Number.isSafeInteger(producto.cantidad) ||
            producto.cantidad <= 0 ||
            producto.cantidad > 2147483647
        ) {
            return 'La cantidad debe ser un entero mayor que cero';
        }

        if (idsEncontrados.has(producto.id)) {
            return 'No puedes repetir un producto en el mismo pedido';
        }

        idsEncontrados.add(producto.id);
    }

    return null;
}

// ==========================================
// VALIDAR ENTREGA
// ==========================================

function validarEntrega(entrega) {
    if (!entrega || typeof entrega !== 'object') {
        return 'Debes seleccionar un método de entrega';
    }

    if (!['retiro', 'despacho'].includes(entrega.tipo)) {
        return 'El método de entrega no es válido';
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
            return 'Debes indicar dirección y comuna para el despacho';
        }

        if (
            entrega.region !== undefined &&
            entrega.region !== null &&
            (
                typeof entrega.region !== 'string' ||
                entrega.region.trim().length > 100
            )
        ) {
            return 'La región no es válida';
        }
    }

    return null;
}

// ==========================================
// VALIDAR ESTADO
// ==========================================

function validarEstado(estado) {
    return ESTADOS_PERMITIDOS.includes(estado);
}

// ==========================================
// EXPORTAR VALIDACIONES
// ==========================================

module.exports = {
    validarProductos,
    validarEntrega,
    validarEstado
};
