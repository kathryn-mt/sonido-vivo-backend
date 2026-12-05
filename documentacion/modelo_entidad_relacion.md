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

    PEDIDOS ||--o| PAGOS_MERCADOPAGO : registra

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
        bigint id_producto PK
        bigint id UK
        int id_categoria FK
        int id_modelo FK
        varchar sku UK
        varchar nombre
        varchar marca
        varchar modelo
        varchar descripcion
        numeric precio
        numeric precio_clp
        numeric precio_anterior_clp
        int stock
        varchar origen
        varchar imagen_url
        smallint activo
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

    PAGOS_MERCADOPAGO {
        bigint id_pago PK
        bigint id_pedido FK,UK
        varchar mp_order_id UK
        uuid idempotency_key UK
        numeric monto_clp
        varchar moneda
        varchar estado_pago
        text checkout_url
        timestamptz fecha_creacion
        timestamptz fecha_actualizacion
        timestamptz fecha_confirmacion
    }
