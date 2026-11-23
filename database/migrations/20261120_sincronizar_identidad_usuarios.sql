-- PROPUESTA PENDIENTE DE REVISION Y AUTORIZACION.
-- No ejecutar contra AWS antes de verificar la secuencia asociada a
-- public.usuarios.id_usuario y aprobar esta migracion.
-- Comprobacion previa de solo lectura:
-- SELECT pg_get_serial_sequence(
--     'public.usuarios',
--     'id_usuario'
-- ) AS secuencia,
-- (SELECT MAX(id_usuario) FROM public.usuarios) AS id_maximo,
-- secuencia_info.last_value AS valor_secuencia
-- FROM pg_sequences AS secuencia_info
-- WHERE to_regclass(
--     format('%I.%I', secuencia_info.schemaname, secuencia_info.sequencename)
-- ) = pg_get_serial_sequence(
--     'public.usuarios',
--     'id_usuario'
-- )::REGCLASS;
--
-- Conserva el valor actual de la secuencia si ya es superior al mayor ID.
-- En caso contrario, la alinea para que el proximo ID generado no colisione.
-- No modifica ni elimina filas de usuarios.
BEGIN;

LOCK TABLE public.usuarios IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    secuencia_id REGCLASS;
    id_maximo BIGINT;
    valor_secuencia BIGINT;
BEGIN
    secuencia_id := pg_get_serial_sequence(
        'public.usuarios',
        'id_usuario'
    )::REGCLASS;

    IF secuencia_id IS NULL THEN
        RAISE EXCEPTION
            'No se encontro una secuencia asociada a public.usuarios.id_usuario';
    END IF;

    SELECT MAX(id_usuario)
    INTO id_maximo
    FROM public.usuarios;

    IF id_maximo IS NOT NULL THEN
        EXECUTE format(
            'SELECT last_value FROM %s',
            secuencia_id
        )
        INTO valor_secuencia;

        PERFORM setval(
            secuencia_id,
            GREATEST(id_maximo, valor_secuencia),
            TRUE
        );
    END IF;
END
$$;

COMMIT;
