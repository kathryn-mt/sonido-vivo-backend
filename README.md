cd ~/sonido-vivo-backend

python3 - <<'PY'
from pathlib import Path

ruta = Path("README.md")
codigo = ruta.read_text()

def reemplazar(anterior, nuevo):
    global codigo
    if codigo.count(anterior) != 1:
        raise SystemExit("Texto no encontrado o duplicado. No se guardaron cambios.")
    codigo = codigo.replace(anterior, nuevo, 1)

reemplazar(
    "Contrato OpenAPI de autenticación y usuarios",
    "Contrato OpenAPI de autenticación, usuarios y productos"
)

reemplazar(
    """Los endpoints de productos existen en la API, pero aún no están incluidos en
esta documentación. Los endpoints de pedidos tampoco se documentan aquí.
OpenAPI está organizado para que se puedan agregar después nuevos tags y
paths en `docs/openapi.json`.""",
    """- Productos: listado, consulta por ID, registro, modificación y eliminación.
  Incluye validaciones, ofertas, inventario y permisos por roles.

OpenAPI permite incorporar nuevos módulos mediante tags y paths
en `docs/openapi.json`."""
)

reemplazar(
    "## Frontend",
    """| Productos | GET | `/api/v1/productos` | Público |
| Productos | GET | `/api/v1/productos/{id}` | Público |
| Productos | POST | `/api/v1/productos` | JWT, VENDEDOR o ADMINISTRADOR |
| Productos | PUT | `/api/v1/productos/{id}` | JWT, VENDEDOR o ADMINISTRADOR |
| Productos | DELETE | `/api/v1/productos/{id}` | JWT, ADMINISTRADOR |

## Frontend"""
)

reemplazar(
    "## Estado general",
    """| Modificar productos | Listo | Actualización de productos en PostgreSQL. |
| Eliminar productos | Listo | Operación exclusiva del administrador. |
| Ofertas y descuentos | Listo | Precio actual y precio anterior almacenados en PostgreSQL. |
| Swagger de productos | Listo | Cinco operaciones documentadas y verificadas. |
| Validaciones de productos | Listo | Validación de campos, precios, stock y categorías. |
| Testing de productos | Listo | 19 pruebas automatizadas aprobadas. |

## Estado general"""
)

if "## Módulo de productos - Kathryn Mora" in codigo:
    raise SystemExit("El modulo ya esta documentado.")

codigo += """

## Módulo de productos - Kathryn Mora

### Funcionalidades

- CRUD de productos mediante Express y PostgreSQL.
- Consulta pública del catálogo.
- Gestión de productos e inventario por vendedores y administradores.
- Eliminación exclusiva del administrador.
- Validaciones de campos obligatorios y longitud de textos.
- Control de códigos SKU duplicados.
- Validación de categorías existentes.
- Precios positivos expresados en pesos chilenos.
- Stock entero no negativo.
- Precio anterior opcional y superior al precio actual.
- Manejo de errores HTTP 400, 401, 403, 404, 409 y 503.

### Archivos principales

- `controllers/productos.controller.js`
- `routes/productos.routes.js`
- `docs/openapi.json`
- `tests/productos.test.js`
- `database/migrations/20261121_productos_ofertas_catalogo.sql`

### Migración de productos y ofertas

Antes de ejecutar la versión actualizada del backend, aplicar la migración
sobre una base de datos que ya tenga el esquema principal de Sonido Vivo.

La migración incorpora el campo de precio anterior, su restricción
de validación y los datos iniciales del catálogo y categorías.

Archivo:

`database/migrations/20261121_productos_ofertas_catalogo.sql`

Ejecutar desde la raíz del backend, con la conexión configurada en `.env`:

```bash
node - <<'JS'
const fs = require('node:fs');
const pool = require('./db');

async function aplicarMigracion() {
    try {
        const sql = fs.readFileSync(
            'database/migrations/20261121_productos_ofertas_catalogo.sql',
            'utf8'
        );

        await pool.query(sql);
        console.log('Migracion aplicada correctamente');

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

aplicarMigracion();
JS