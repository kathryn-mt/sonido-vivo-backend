-- SONIDO VIVO
-- Migracion de productos, categorias y ofertas
-- Kathryn Mora

BEGIN;

-- AGREGAR PRECIO ANTERIOR

ALTER TABLE public.productos
ADD COLUMN IF NOT EXISTS precio_anterior_clp NUMERIC;

-- VALIDAR PRECIO ANTERIOR

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_productos_precio_anterior'
          AND conrelid = 'public.productos'::regclass
    ) THEN

        ALTER TABLE public.productos
        ADD CONSTRAINT chk_productos_precio_anterior
        CHECK (
            precio_anterior_clp IS NULL
            OR precio_anterior_clp > precio_clp
        );

    END IF;
END $$;


-- REGISTRAR CATEGORIAS

INSERT INTO public.categorias (nombre, descripcion)
VALUES
    ('Audio', 'Equipos y accesorios de sonido'),
    ('Guitarras Acústicas', 'Instrumentos acústicos'),
    ('Guitarras Eléctricas', 'Guitarras eléctricas'),
    ('Bajos Eléctricos', 'Bajos eléctricos'),
    ('Baterías', 'Instrumentos de percusión'),
    ('Teclados y Pianos', 'Instrumentos de teclado'),
    ('Micrófonos', 'Equipos de captación de sonido'),
    ('Amplificadores', 'Equipos de amplificación'),
    ('Pedales de Efectos', 'Efectos para instrumentos'),
    ('Accesorios', 'Accesorios musicales'),
    ('Estudio y Grabación', 'Equipos de grabación')
ON CONFLICT (nombre) DO NOTHING;


-- CARGAR PRODUCTOS ORIGINALES

INSERT INTO public.productos (
    id_categoria,
    sku,
    nombre,
    marca,
    modelo,
    descripcion,
    precio_clp,
    stock,
    imagen_url,
    activo
)
SELECT
    c.id_categoria,
    p.sku,
    p.nombre,
    p.marca,
    p.modelo,
    p.descripcion,
    p.precio,
    p.stock,
    p.imagen,
    1
FROM (
    VALUES
    (
        'Guitarras Acústicas',
        'GA001',
        'Guitarra Acústica Folk Yamaha F310',
        'Yamaha',
        'F310',
        'Tapa de abeto, aros y fondo de meranti. Ideal para iniciantes.',
        129990,
        8,
        '/assets/yamaha-f310.jpg'
    ),
    (
        'Guitarras Eléctricas',
        'GE001',
        'Guitarra Eléctrica Stratocaster Squier',
        'Squier',
        'Affinity Strat',
        'Cuerpo de álamo, mástil de arce, pastillas SSS.',
        249990,
        5,
        '/assets/squier-strat.jpg'
    ),
    (
        'Baterías',
        'BT001',
        'Batería Acústica 5 piezas Pearl Roadshow',
        'Pearl',
        'Roadshow',
        'Incluye stands, platillos y pedal de bombo.',
        599990,
        2,
        '/assets/bateria-pearl-roadshow.jpg'
    ),
    (
        'Teclados y Pianos',
        'TC001',
        'Teclado Digital 61 teclas Yamaha PSR-E373',
        'Yamaha',
        'PSR-E373',
        '61 teclas sensibles al tacto, 622 voces.',
        249990,
        4,
        '/assets/teclado-yamaha.jpg'
    ),
    (
        'Micrófonos',
        'MI001',
        'Micrófono Dinámico Cardioide Shure SM58',
        'Shure',
        'SM58',
        'Estándar industria para voz en vivo.',
        149990,
        8,
        '/assets/shure-sm58.jpg'
    ),
    (
        'Amplificadores',
        'AM002',
        'Amplificador Guitarra 50W Marshall MG50GFX',
        'Marshall',
        'MG50GFX',
        '50W, 4 canales, efectos digitales integrados.',
        299990,
        3,
        '/assets/marshall-mg40.jpg'
    ),
    (
        'Pedales de Efectos',
        'PE001',
        'Pedal Distorsión Boss DS-1',
        'Boss',
        'DS-1',
        'Clásico pedal de distorsión, 3 controles.',
        79990,
        7,
        '/assets/boss-ds1.jpg'
    ),
    (
        'Accesorios',
        'AC001',
        'Cuerdas Guitarra Eléctrica Ernie Ball 09-42',
        'Ernie Ball',
        'Super Slinky',
        'Juego 6 cuerdas, calibre ligero.',
        8990,
        25,
        '/assets/cuerdas-ernieball.jpg'
    ),
    (
        'Estudio y Grabación',
        'ES001',
        'Interfaz de Audio Focusrite Scarlett Solo',
        'Focusrite',
        'Scarlett Solo',
        '1 entrada XLR+instrumento, 2 salidas, 24bit/192kHz.',
        149990,
        4,
        '/assets/focusrite-solo.jpg'
    ),
    (
        'Bajos Eléctricos',
        'BA001',
        'Bajo Eléctrico 4 Cuerdas Squier Affinity PJ',
        'Squier',
        'Affinity PJ',
        'Pickup PJ, cuerpo álamo, mástil arce.',
        299990,
        5,
        '/assets/bajo-squier.jpg'
    )
) AS p (
    categoria,
    sku,
    nombre,
    marca,
    modelo,
    descripcion,
    precio,
    stock,
    imagen
)
INNER JOIN public.categorias c
    ON c.nombre = p.categoria
ON CONFLICT (sku) DO NOTHING;

COMMIT;
