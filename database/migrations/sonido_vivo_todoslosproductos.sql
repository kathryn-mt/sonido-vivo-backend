-- SONIDO VIVO | Importacion de catalogo del Excel (51 registros)
-- Procedencia: DSY1104 - Forma B - Catalogo Sonido Vivo(1).xlsx, hoja Catálogo de Productos
-- Seguro frente a SKU existentes: NO actualiza, NO borra, NO reemplaza precios ni stock.
-- Adaptado al esquema PostgreSQL vigente (precio y origen NOT NULL), con trigger de sincronizacion ya instalado.
-- Si la API sigue devolviendo 503, resolver conectividad/esquema antes de importar.
BEGIN;

-- Crear categorias faltantes (sin alterar las existentes).
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Guitarras Acústicas', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Guitarras Acústicas'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Guitarras Eléctricas', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Guitarras Eléctricas'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Bajos Eléctricos', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Bajos Eléctricos'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Baterías', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Baterías'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Teclados y Pianos', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Teclados y Pianos'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Amplificadores', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Amplificadores'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Micrófonos', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Micrófonos'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Pedales de Efectos', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Pedales de Efectos'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Accesorios', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Accesorios'));
INSERT INTO public.categorias (nombre, descripcion)
SELECT 'Estudio y Grabación', 'Categoría del catálogo original de Sonido Vivo'
WHERE NOT EXISTS (SELECT 1 FROM public.categorias WHERE lower(nombre)=lower('Estudio y Grabación'));
-- Insertar productos solo si el SKU no esta presente.
-- Incluye precio y origen obligatorios del esquema original.
-- No se cambia el inventario de productos que ya estaban en la base de datos.
INSERT INTO public.productos
(id_categoria, sku, nombre, marca, modelo, descripcion, precio, precio_clp, stock, origen, imagen_url, activo)
SELECT c.id_categoria, src.sku, src.nombre, src.marca, src.modelo,
       src.descripcion, src.precio_clp, src.precio_clp, src.stock, 'CATALOGO', NULL, 1
FROM (VALUES
  ('Guitarras Acústicas', 'GA001', 'Guitarra Acústica Folk', 'Yamaha', 'F310', 'Tapa de abeto, aros y fondo de meranti. Ideal para iniciantes.', 129990, 8),
  ('Guitarras Acústicas', 'GA002', 'Guitarra Acústica Dreadnought', 'Fender', 'CD-60S', 'Tapa de abeto macizo, brazo de caoba. Sonido cálido y proyectado.', 189990, 5),
  ('Guitarras Acústicas', 'GA003', 'Guitarra Acústica Clásica 4/4', 'Yamaha', 'C40', 'Nailon, tapa de abeto. Ideal para estudio y flamenco.', 89990, 10),
  ('Guitarras Acústicas', 'GA004', 'Guitarra Electroacústica', 'Takamine', 'GN20CE', 'Pickup integrado, afinador incorporado.', 349990, 3),
  ('Guitarras Acústicas', 'GA005', 'Guitarra 3/4 Niños', 'Yamaha', 'JR1', 'Tamaño reducido para niños de 6 a 10 años.', 79990, 6),
  ('Guitarras Eléctricas', 'GE001', 'Guitarra Eléctrica Stratocaster', 'Squier', 'Affinity Strat', 'Cuerpo de álamo, mástil de arce, pastillas SSS.', 249990, 5),
  ('Guitarras Eléctricas', 'GE002', 'Guitarra Eléctrica Les Paul', 'Epiphone', 'Les Paul Std', 'Cuerpo caoba, tapa arce, pastillas humbucker.', 329990, 4),
  ('Guitarras Eléctricas', 'GE003', 'Guitarra Eléctrica SG', 'Epiphone', 'SG Standard', 'Cuerpo caoba, mástil caoba, 2 humbuckers.', 319990, 3),
  ('Guitarras Eléctricas', 'GE004', 'Guitarra Eléctrica Telecaster', 'Squier', 'Affinity Tele', 'Cuerpo álamo, clavijero vintage, 2 pastillas single.', 239990, 4),
  ('Guitarras Eléctricas', 'GE005', 'Guitarra Eléctrica Semi-hollow', 'Epiphone', 'ES-335', 'Semi-hueca, 2 humbuckers, ideal para jazz y blues.', 549990, 2),
  ('Bajos Eléctricos', 'BA001', 'Bajo Eléctrico 4 Cuerdas', 'Squier', 'Affinity PJ', 'Pickup PJ, cuerpo álamo, mástil arce.', 299990, 5),
  ('Bajos Eléctricos', 'BA002', 'Bajo Eléctrico Jazz Bass', 'Fender', 'Player Jazz', 'Alder body, 2 Alnico V Jazz single-coil.', 699990, 2),
  ('Bajos Eléctricos', 'BA003', 'Bajo Acústico 4 Cuerdas', 'Yamaha', 'APX700II', 'Electroacústico, afinador incorporado.', 429990, 2),
  ('Baterías', 'BT001', 'Batería Acústica 5 piezas', 'Pearl', 'Roadshow', 'Incluye stands, platillos y pedal de bombo.', 599990, 2),
  ('Baterías', 'BT002', 'Batería Electrónica 8 pads', 'Roland', 'TD-02KV', 'Módulo TD-02, 8 pads de goma, pedal hi-hat.', 799990, 2),
  ('Baterías', 'BT003', 'Caja Snare 14"', 'Pearl', 'STE1450', 'Acero, 14x5", 10 tensores.', 89990, 4),
  ('Baterías', 'BT004', 'Platillo Hi-Hat 14"', 'Zildjian', 'A Series', 'Latón B20, sonido brillante y claro.', 149990, 3),
  ('Baterías', 'BT005', 'Platillo Crash 16"', 'Zildjian', 'A Series', 'Latón B20, ataque rápido.', 129990, 3),
  ('Teclados y Pianos', 'TC001', 'Teclado Digital 61 teclas', 'Yamaha', 'PSR-E373', '61 teclas sensibles al tacto, 622 voces.', 249990, 4),
  ('Teclados y Pianos', 'TC002', 'Piano Digital 88 teclas', 'Yamaha', 'P-45', '88 teclas pesadas, 10 voces, pedal sustain incluido.', 499990, 2),
  ('Teclados y Pianos', 'TC003', 'Sintetizador 49 teclas', 'Arturia', 'MiniLab MKII', 'MIDI controller, 49 mini teclas.', 129990, 5),
  ('Teclados y Pianos', 'TC004', 'Teclado MIDI 88 teclas', 'M-Audio', 'Hammer 88', '88 teclas martillo, sin sonidos propios.', 399990, 2),
  ('Amplificadores', 'AM001', 'Amplificador Guitarra 15W', 'Fender', 'Frontman 15G', '15W, distorsión incorporada, entrada auxiliar.', 99990, 5),
  ('Amplificadores', 'AM002', 'Amplificador Guitarra 40W', 'Marshall', 'MG40GFX', '40W, 4 canales, efectos digitales integrados.', 299990, 3),
  ('Amplificadores', 'AM003', 'Amplificador Bajo 100W', 'Hartke', 'HD100', '100W, tweeter integrado, ecualizador de 4 bandas.', 449990, 2),
  ('Amplificadores', 'AM004', 'Amplificador Acústico 40W', 'Fishman', 'Loudbox Mini', '60W, 2 canales, reverb y chorus incorporados.', 499990, 2),
  ('Micrófonos', 'MI001', 'Micrófono Dinámico Cardioide', 'Shure', 'SM58', 'Estándar industria para voz en vivo.', 149990, 8),
  ('Micrófonos', 'MI002', 'Micrófono Dinámico Instrumento', 'Shure', 'SM57', 'Ideal para captura de instrumentos y amplificadores.', 139990, 6),
  ('Micrófonos', 'MI003', 'Micrófono Condensador', 'Audio-Tech.', 'AT2020', 'Cardioide, XLR, ideal para grabación en estudio.', 199990, 4),
  ('Micrófonos', 'MI004', 'Micrófono USB de Condensador', 'Blue', 'Yeti', 'USB, 4 patrones polares, ideal para streaming y podcast.', 299990, 5),
  ('Pedales de Efectos', 'PE001', 'Pedal Distorsión', 'Boss', 'DS-1', 'Clásico pedal de distorsión, 3 controles.', 79990, 7),
  ('Pedales de Efectos', 'PE002', 'Pedal Reverb', 'Boss', 'RV-6', '8 modos de reverb, control de shimmer.', 179990, 4),
  ('Pedales de Efectos', 'PE003', 'Pedal Multi-efectos', 'Boss', 'ME-80', 'Diseño tipo pedalboard, 8 efectos simultáneos.', 349990, 2),
  ('Pedales de Efectos', 'PE004', 'Pedal Tuner Cromático', 'Boss', 'TU-3', 'Afinador cromático, indicador de tono.', 89990, 8),
  ('Pedales de Efectos', 'PE005', 'Pedal Delay', 'MXR', 'Carbon Copy', 'Delay analógico cálido, tiempo 600ms.', 179990, 4),
  ('Pedales de Efectos', 'PE006', 'Pedal Overdrive', 'Ibanez', 'TS9', 'Tube Screamer clásico, sonido suave y orgánico.', 99990, 6),
  ('Accesorios', 'AC001', 'Cuerdas Guitarra Eléctrica 09-42', 'Ernie Ball', 'Super Slinky', 'Juego 6 cuerdas, calibre ligero.', 8990, 25),
  ('Accesorios', 'AC002', 'Cuerdas Guitarra Acústica 12-53', 'Ernie Ball', 'Earthwood', 'Bronce fósforo, sonido cálido.', 10990, 20),
  ('Accesorios', 'AC003', 'Cuerdas Bajo 45-105', 'Ernie Ball', 'Regular Slinky', 'Cuerdas de níquel enrollado, set 4 cuerdas.', 14990, 12),
  ('Accesorios', 'AC004', 'Púas de Guitarra x10 (0.73mm)', 'Fender', '351', 'Celulosa, grosor medio.', 3990, 50),
  ('Accesorios', 'AC005', 'Capotraste Guitarra', 'Dunlop', 'Trigger', 'Capotraste de resorte, compatible 6 cuerdas.', 12990, 15),
  ('Accesorios', 'AC006', 'Afinador de Clip', 'Snark', 'SN-5', 'Afinador cromático de clip, pantalla giratoria.', 8990, 20),
  ('Accesorios', 'AC007', 'Cable Instrumento 3m', 'Monster', 'S100-I-3', 'Cable trenzado, conectores dorados, 3 metros.', 12990, 15),
  ('Accesorios', 'AC008', 'Cable Instrumento 6m', 'Monster', 'S100-I-6', 'Cable trenzado, conectores dorados, 6 metros.', 17990, 10),
  ('Accesorios', 'AC009', 'Soporte Guitarra de Piso', 'Hercules', 'GS302B', 'Soporte plegable con enganche automático.', 22990, 12),
  ('Accesorios', 'AC010', 'Soporte Guitarra de Pared', 'Hercules', 'WAH-202', 'Montaje a pared, enganche automático.', 18990, 10),
  ('Estudio y Grabación', 'ES001', 'Interfaz de Audio 2x2 USB', 'Focusrite', 'Scarlett Solo', '1 entrada XLR+instrumento, 2 salidas, 24bit/192kHz.', 149990, 4),
  ('Estudio y Grabación', 'ES002', 'Auriculares de Estudio', 'Audio-Tech.', 'ATH-M20x', 'Circumaurales, respuesta 15Hz-20kHz.', 79990, 6),
  ('Estudio y Grabación', 'ES003', 'Auriculares de Estudio Pro', 'Audio-Tech.', 'ATH-M50x', 'Referencia de industria, sonido neutro y detallado.', 219990, 4),
  ('Estudio y Grabación', 'ES004', 'Monitor de Estudio 5"', 'Yamaha', 'HS5', 'Altavoz activo, respuesta plana, ideal mezcla.', 349990, 2),
  ('Estudio y Grabación', 'ES005', 'Pop Filter para Micrófono', 'Sennheiser', 'MZP 40', 'Doble malla, brazo flexible con clip.', 14990, 8)
) AS src(categoria, sku, nombre, marca, modelo, descripcion, precio_clp, stock)
JOIN public.categorias c ON lower(c.nombre)=lower(src.categoria)
WHERE NOT EXISTS (SELECT 1 FROM public.productos p WHERE upper(p.sku)=upper(src.sku))
ON CONFLICT (sku) DO NOTHING;

-- Comprobar que los 51 SKU ya estén presentes después de insertar.
DO $$
DECLARE n integer;
BEGIN
 SELECT COUNT(*) INTO n FROM public.productos
 WHERE sku ~ '^(GA00[1-5]|GE00[1-5]|BA00[1-3]|BT00[1-5]|TC00[1-4]|AM00[1-4]|MI00[1-4]|PE00[1-6]|AC0(0[1-9]|10)|ES00[1-5])$';
 IF n <> 51 THEN
   RAISE EXCEPTION 'Solo % de los 51 SKU de catalogo presentes; deshaciendo transaccion', n;
 END IF;
END $$;
COMMIT;

-- Verificacion de lectura, sin cambios:
SELECT COUNT(*) AS total_productos FROM public.productos;
SELECT sku, nombre, stock, precio_clp FROM public.productos ORDER BY sku LIMIT 60;
