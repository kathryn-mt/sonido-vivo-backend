
const jwt = require('jsonwebtoken');
const pool = require('../db');

// Verificar JWT y comprobar que el usuario siga activo
async function verificarToken(req, res, next) {
    const authorizationHeader = req.headers.authorization;

    if (typeof authorizationHeader !== 'string') {
        return res.status(401).json({
            mensaje: 'Debes proporcionar un token de autenticación'
        });
    }

    const partesToken = authorizationHeader.split(' ');

    if (
        partesToken.length !== 2 ||
        partesToken[0] !== 'Bearer' ||
        !partesToken[1]
    ) {
        return res.status(401).json({
            mensaje: 'Formato de token inválido'
        });
    }

    if (!process.env.JWT_SECRET) {
        console.error('JWT_SECRET no está configurada');

        return res.status(500).json({
            mensaje: 'Error de configuración del servidor'
        });
    }

    try {
        // Comprobar firma y expiración del JWT
        const datosToken = jwt.verify(
            partesToken[1],
            process.env.JWT_SECRET
        );

        // Consultar el estado y rol actual en PostgreSQL
        const consulta = await pool.query(
            `SELECT
                u.id_usuario,
                u.activo,
                r.nombre AS rol
             FROM usuarios u
             INNER JOIN roles r
                ON u.id_rol = r.id_rol
             WHERE u.id_usuario = $1`,
            [datosToken.sub]
        );

        // Comprobar que el usuario exista y esté activo
        if (
            consulta.rows.length === 0 ||
            !consulta.rows[0].activo
        ) {
            return res.status(401).json({
                mensaje: 'Tu cuenta está inactiva o ya no existe. Inicia sesión nuevamente.'
            });
        }

        const usuarioActual = consulta.rows[0];

        // Utilizar el rol actual de la base de datos
        req.usuario = {
            id: usuarioActual.id_usuario,
            rol: usuarioActual.rol
        };

        return next();

    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                mensaje: 'El token ha expirado'
            });
        }

        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                mensaje: 'Token inválido'
            });
        }

        console.error('Error al verificar sesión:', error.message);

        return res.status(500).json({
            mensaje: 'Error al verificar la sesión'
        });
    }
}

// Verificar permisos según el rol
function verificarRol(rolesPermitidos) {
    return function(req, res, next) {

        if (!req.usuario) {
            return res.status(401).json({
                mensaje: 'Debes autenticarte primero'
            });
        }

        if (
            !Array.isArray(rolesPermitidos) ||
            !rolesPermitidos.includes(req.usuario.rol)
        ) {
            return res.status(403).json({
                mensaje: 'No tienes permisos para acceder a este recurso'
            });
        }

        return next();
    };
}

module.exports = {
    verificarToken,
    verificarRol
};
