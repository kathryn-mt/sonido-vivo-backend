
## 2. Diagrama Entidad-Relación

El siguiente diagrama representa el modelo relacional de Sonido Vivo, mostrando las 14 entidades y sus relaciones mediante claves primarias y foráneas.

```mermaid
erDiagram
    regiones {
        BIGINT id_region PK
        VARCHAR nombre
    }

    roles {
        BIGINT id_rol PK
        VARCHAR nombre
        TEXT descripcion
    }

    categorias {
        BIGINT id_categoria PK
        VARCHAR nombre
        TEXT descripcion
    }

    estados_pedido {
        BIGINT id_estado_pedido PK
        VARCHAR nombre
        TEXT descripcion
    }

    tipos_entrega {
        BIGINT id_tipo_entrega PK
        VARCHAR nombre
        TEXT descripcion
    }

    marcas {
        BIGINT id_marca PK
        VARCHAR nombre
    }

    comunas {
        BIGINT id_comuna PK
        BIGINT id_region FK
        VARCHAR nombre
    }

    modelos {
        BIGINT id_modelo PK
        BIGINT id_marca FK
        VARCHAR nombre
    }

    usuarios {
        BIGINT id_usuario PK
        BIGINT id_rol FK
        BIGINT id_comuna FK
        VARCHAR nombre
        VARCHAR apellido
        VARCHAR correo
        VARCHAR password_hash
    }

    productos {
        BIGINT id_producto PK
        BIGINT id_categoria FK
        BIGINT id_modelo FK
        VARCHAR sku
        VARCHAR nombre
        NUMERIC precio
        INTEGER stock
        BOOLEAN activo
    }

    pedidos {
        BIGINT id_pedido PK
        BIGINT id_usuario FK
        BIGINT id_tipo_entrega FK
        BIGINT id_estado_pedido FK
        BIGINT id_comuna_entrega FK
        VARCHAR codigo_pedido
        NUMERIC total_clp
    }

    detalle_pedido {
        BIGINT id_detalle PK
        BIGINT id_pedido FK
        BIGINT id_producto FK
        INTEGER cantidad
        NUMERIC precio_unitario_clp
        NUMERIC subtotal_clp
    }

    historial_estados_pedido {
        BIGINT id_historial PK
        BIGINT id_pedido FK
        BIGINT id_usuario_responsable FK
        VARCHAR estado_anterior
        VARCHAR estado_nuevo
        TIMESTAMP fecha_cambio
    }

    pagos_mercadopago {
        BIGINT id_pago PK
        BIGINT id_pedido FK
        VARCHAR mp_order_id
        VARCHAR idempotency_key
        NUMERIC monto_clp
        VARCHAR estado_pago
    }

    regiones ||--o{ comunas : contiene
    marcas ||--o{ modelos : posee
    roles ||--o{ usuarios : asigna
    comunas ||--o{ usuarios : registra
    categorias ||--o{ productos : clasifica
    modelos ||--o{ productos : identifica
    usuarios ||--o{ pedidos : realiza
    tipos_entrega ||--o{ pedidos : utiliza
    estados_pedido ||--o{ pedidos : determina
    comunas ||--o{ pedidos : recibe
    pedidos ||--o{ detalle_pedido : contiene
    productos ||--o{ detalle_pedido : incluye
    pedidos ||--o{ historial_estados_pedido : registra
    usuarios ||--o{ historial_estados_pedido : modifica
    pedidos ||--o| pagos_mercadopago : tiene
```
