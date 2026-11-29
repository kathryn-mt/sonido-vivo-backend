
# Modelo Entidad-Relación - Sonido Vivo

Este documento conserva las 12 entidades del modelo documentado. Las columnas
y relaciones representan el diseño disponible en el repositorio; no certifican
por sí solas la estructura actual de Amazon RDS. La verificación del esquema
desplegado está pendiente.

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : asigna
    REGIONES ||--o{ COMUNAS : contiene
    COMUNAS o|--o{ USUARIOS : residencia
    MARCAS ||--o{ MODELOS : posee
    MODELOS o|--o{ PRODUCTOS : identifica
    CATEGORIAS ||--o{ PRODUCTOS : clasifica
    USUARIOS o|--o{ PEDIDOS : realiza
    TIPOS_ENTREGA ||--o{ PEDIDOS : utiliza
    ESTADOS_PEDIDO ||--o{ PEDIDOS : tiene
    COMUNAS o|--o{ PEDIDOS : destino
    PEDIDOS ||--|{ DETALLE_PEDIDO : contiene
    PRODUCTOS ||--o{ DETALLE_PEDIDO : incluye

    ROLES {
        int id_rol PK
        varchar nombre UK
        varchar descripcion
    }
    USUARIOS {
        bigint id_usuario PK
        int id_rol FK
        int id_comuna FK
        varchar nombre
        varchar apellido
        varchar correo UK
        varchar password_hash
        varchar run UK
        varchar telefono
        varchar direccion
        boolean activo
    }
    REGIONES {
        int id_region PK
        varchar nombre UK
    }
    COMUNAS {
        int id_comuna PK
        int id_region FK
        varchar nombre
    }
    MARCAS {
        int id_marca PK
        varchar nombre UK
    }
    MODELOS {
        int id_modelo PK
        int id_marca FK
        varchar nombre
    }
    CATEGORIAS {
        int id_categoria PK
        varchar nombre UK
        text descripcion
    }
    PRODUCTOS {
        bigint id PK
        int id_categoria FK
        int id_modelo FK
        varchar sku UK
        varchar nombre
        text descripcion
        numeric precio_clp
        numeric precio_anterior_clp
        int stock
        text imagen_url
        boolean activo
        varchar origen
        timestamp creado_en
    }
    TIPOS_ENTREGA {
        int id_tipo_entrega PK
        varchar nombre UK
        text descripcion
    }
    ESTADOS_PEDIDO {
        int id_estado_pedido PK
        varchar nombre UK
        text descripcion
    }
    PEDIDOS {
        bigint id_pedido PK
        bigint id_usuario FK
        int id_tipo_entrega FK
        int id_estado_pedido FK
        int id_comuna_entrega FK
        varchar codigo_pedido UK
        varchar nombre_contacto
        varchar correo_contacto
        varchar telefono_contacto
        varchar direccion_entrega
        varchar comuna_entrega_snapshot
        varchar region_entrega_snapshot
        timestamp fecha_pedido
        numeric total_clp
    }
    DETALLE_PEDIDO {
        bigint id_detalle PK
        bigint id_pedido FK
        bigint id_producto FK
        varchar nombre_producto_snapshot
        varchar sku_producto_snapshot
        int cantidad
        numeric precio_unitario_clp
        numeric subtotal_clp
    }
```

## Descripción de las tablas

Las claves indicadas en esta sección corresponden al diagrama anterior.
Las diferencias observadas en migraciones y código se detallan más adelante.

| Tabla | Descripción y claves documentadas |
|---|---|
| `ROLES` | Catálogo de roles. PK: `id_rol`; `nombre` es único. |
| `USUARIOS` | Cuentas y datos de perfil. PK: `id_usuario`; FK: `id_rol`, `id_comuna`; `correo` y `run` son únicos en el modelo. |
| `REGIONES` | Catálogo de regiones. PK: `id_region`; `nombre` es único. |
| `COMUNAS` | Comunas asociadas a regiones. PK: `id_comuna`; FK: `id_region`. |
| `MARCAS` | Catálogo de marcas. PK: `id_marca`; `nombre` es único. |
| `MODELOS` | Modelos asociados a marcas. PK: `id_modelo`; FK: `id_marca`. |
| `CATEGORIAS` | Catálogo de categorías. PK: `id_categoria`; `nombre` es único. |
| `PRODUCTOS` | Información del catálogo, precio, stock e imagen. El diagrama documenta PK `id`, FK `id_categoria` e `id_modelo`, y `sku` único. La PK debe contrastarse con el código y RDS. |
| `TIPOS_ENTREGA` | Catálogo de tipos de entrega. PK: `id_tipo_entrega`; `nombre` es único. |
| `ESTADOS_PEDIDO` | Catálogo de estados de pedidos. PK: `id_estado_pedido`; `nombre` es único. |
| `PEDIDOS` | Cabecera del pedido con usuario, entrega, estado y total. PK: `id_pedido`; FK documentadas: `id_usuario`, `id_tipo_entrega`, `id_estado_pedido`, `id_comuna_entrega`; `codigo_pedido` es único. |
| `DETALLE_PEDIDO` | Productos, cantidades y valores históricos asociados a un pedido. PK: `id_detalle`; FK documentadas: `id_pedido`, `id_producto`. |

## Relaciones documentadas

- Un rol puede estar asociado a varios usuarios.
- Una región puede contener varias comunas; una comuna puede asociarse a usuarios y pedidos.
- Una marca puede tener varios modelos; un modelo puede identificar productos.
- Una categoría puede clasificar varios productos.
- Un usuario puede realizar pedidos.
- Cada pedido referencia un tipo de entrega y un estado; también puede indicar una comuna de destino.
- Un pedido contiene detalles y un producto puede aparecer en varios detalles.

Estas cardinalidades reproducen el diagrama. No todas quedan demostradas por
las migraciones disponibles. En particular, una FK desde el detalle al pedido
no impone por sí sola que cada pedido tenga al menos un detalle.

## Diferencias y verificación pendiente

Las migraciones del repositorio no incluyen el DDL completo de las 12 tablas.
La estructura real de Amazon RDS, sus restricciones y la correspondencia
completa con este modelo están pendientes de verificación.

- **Pedidos y detalle:** `database/migrations/20261124_crear_pedidos_detalle.sql`
  crea `pedidos` y `detalle_pedido`, pero no incluye todas las columnas
  normalizadas y snapshots documentadas en este ERD y utilizadas por
  `services/pedidos.service.js`. La migración declara `pedidos.id_usuario`
  como `NOT NULL`, mientras el diagrama representa esa relación como opcional.
- **Identificador de productos:** el ERD documenta `PRODUCTOS.id` como PK.
  El controlador de productos utiliza `id_producto`, y la migración de pedidos
  referencia `productos(id_producto)`. No se cambia el nombre del diagrama
  sin verificar antes cuál es la PK en RDS.
- **Datos de producto:** el ERD modela `id_modelo` y la entidad `MODELOS`;
  el código y los SQL de catálogo también utilizan campos directos `marca`
  y `modelo`. La estructura desplegada debe confirmarse.
- **Usuarios:** `20261119_agregar_datos_registro_usuarios.sql` agrega los
  campos de texto `region` y `comuna`; `20261120_fecha_actualizacion_usuarios.sql`
  agrega `fecha_actualizacion`. Estos campos no aparecen en el diagrama actual.
- **Imagen de producto:** el ERD y el código usan `imagen_url`. La migración
  de productos presupone ese campo, pero no demuestra por sí sola su presencia
  actual en RDS.
- **Estados:** el servicio y la migración local no usan el mismo conjunto de
  valores (`Enviado` y `Despachado`). Los valores y restricciones efectivos
  deben verificarse en RDS.

## Integración de imágenes de productos

### Situación actual en el repositorio

El controlador de productos expone la propiedad `imagen` en la API y la
guarda en la columna PostgreSQL `productos.imagen_url`. Al consultar productos,
el controlador convierte el valor de `imagen_url` en la propiedad `imagen`
de la respuesta.

El código acepta una cadena de hasta 500 caracteres para la imagen. Las rutas
de registro y modificación de productos requieren autenticación y los roles
`VENDEDOR` o `ADMINISTRADOR`. Esta capacidad registra una referencia de texto;
no representa una subida de archivos ni valida tipo MIME o tamaño de archivo.
La existencia de `imagen_url` en el esquema desplegado sigue pendiente de
verificación.

### Alternativa inicial: URLs estables ya alojadas

Katy puede proporcionar una URL estable de una imagen alojada en un servicio
ya disponible. Mediante las operaciones autorizadas existentes de registro
o modificación, el backend recibe esa referencia en `imagen`, la persiste en
`productos.imagen_url` y la devuelve como `imagen` al consultar el producto.
No se requiere que PostgreSQL almacene el archivo binario.

El código actual limita la longitud de la cadena, pero no comprueba que la URL
sea válida, segura o accesible. Estas comprobaciones y la disponibilidad real
del alojamiento deben resolverse antes de usarlo en producción.

### Alternativa futura: Amazon S3 y subida autorizada

La integración con S3 es una propuesta; el repositorio no demuestra que S3,
la subida de archivos ni la conexión real con RDS estén configurados o
funcionando.

Flujo propuesto:

1. Katy inicia la carga de una imagen desde el flujo de gestión de productos.
2. El backend autentica al usuario y autoriza la operación antes de permitir
   la subida. La escritura a S3 debe quedar restringida a usuarios y permisos
   aprobados; no se deben incluir credenciales AWS en el frontend.
3. El backend recibe y almacena el archivo, o autoriza una subida directa
   mediante una URL prefirmada de duración limitada.
4. Se validan el tamaño máximo y los formatos permitidos, comprobando el
   contenido real del archivo y no solo su extensión.
5. Tras una subida correcta, el backend registra en `productos.imagen_url`
   una URL estable o una referencia estable al objeto, asociada al registro
   del producto mediante la operación autorizada de creación o modificación.
6. La API devuelve la propiedad `imagen`; Noemí la consume en el frontend
   para mostrar la imagen.

La política de lectura debe decidirse explícitamente. Para imágenes públicas
de catálogo, una URL de lectura pública o una CDN puede servir el contenido
sin habilitar escrituras públicas. Para objetos privados, conviene almacenar
una referencia estable y generar URLs de lectura temporales al servirlos;
no persistir una URL prefirmada que vaya a expirar.
