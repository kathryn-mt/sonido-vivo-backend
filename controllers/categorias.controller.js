'use strict';

const pool = require('../db');

function idValido(valor) {
    const id = Number(valor);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validarDatos(datos) {
    const nombre = datos?.nombre;
    const descripcion = datos?.descripcion ?? '';

    if (
        typeof nombre !== 'string' ||
        !nombre.trim() ||
        nombre.trim().length > 100
    ) {
        return 'El nombre debe tener entre 1 y 100 caracteres';
    }

    if (
        typeof descripcion !== 'string' ||
        descripcion.length > 1000
    ) {
        return 'La descripción no es válida';
    }

    return null;
}

async function listarCategorias(req, res) {
    try {
        const resultado = await pool.query(
            `SELECT id_categoria, nombre, descripcion
             FROM public.categorias
             ORDER BY nombre`
        );

        return res.status(200).json(resultado.rows);
    } catch (error) {
        console.error('Error al listar categorías:', error.message);
        return res.status(500).json({
            mensaje: 'No fue posible consultar las categorías'
        });
    }
}

async function crearCategoria(req, res) {
    const error = validarDatos(req.body);

    if (error) {
        return res.status(400).json({ mensaje: error });
    }

    try {
        const resultado = await pool.query(
            `INSERT INTO public.categorias
                (nombre, descripcion)
             VALUES ($1, $2)
             RETURNING id_categoria, nombre, descripcion`,
            [
                req.body.nombre.trim(),
                req.body.descripcion?.trim() || null
            ]
        );

        return res.status(201).json(resultado.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                mensaje: 'La categoría ya existe'
            });
        }

        console.error('Error al crear categoría:', error.message);
        return res.status(500).json({
            mensaje: 'No fue posible crear la categoría'
        });
    }
}

async function actualizarCategoria(req, res) {
    const id = idValido(req.params.id);

    if (!id) {
        return res.status(400).json({
            mensaje: 'ID de categoría inválido'
        });
    }

    const error = validarDatos(req.body);

    if (error) {
        return res.status(400).json({ mensaje: error });
    }

    try {
        const resultado = await pool.query(
            `UPDATE public.categorias
             SET nombre = $1, descripcion = $2
             WHERE id_categoria = $3
             RETURNING id_categoria, nombre, descripcion`,
            [
                req.body.nombre.trim(),
                req.body.descripcion?.trim() || null,
                id
            ]
        );

        if (!resultado.rows.length) {
            return res.status(404).json({
                mensaje: 'Categoría no encontrada'
            });
        }

        return res.status(200).json(resultado.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                mensaje: 'Ya existe una categoría con ese nombre'
            });
        }

        console.error('Error al actualizar categoría:', error.message);
        return res.status(500).json({
            mensaje: 'No fue posible actualizar la categoría'
        });
    }
}

async function eliminarCategoria(req, res) {
    const id = idValido(req.params.id);

    if (!id) {
        return res.status(400).json({
            mensaje: 'ID de categoría inválido'
        });
    }

    try {
        const resultado = await pool.query(
            `DELETE FROM public.categorias
             WHERE id_categoria = $1
             RETURNING id_categoria`,
            [id]
        );

        if (!resultado.rows.length) {
            return res.status(404).json({
                mensaje: 'Categoría no encontrada'
            });
        }

        return res.status(200).json({
            mensaje: 'Categoría eliminada correctamente'
        });
    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                mensaje: 'No se puede eliminar una categoría que tiene productos asociados'
            });
        }

        console.error('Error al eliminar categoría:', error.message);
        return res.status(500).json({
            mensaje: 'No fue posible eliminar la categoría'
        });
    }
}

module.exports = {
    listarCategorias,
    crearCategoria,
    actualizarCategoria,
    eliminarCategoria
};
