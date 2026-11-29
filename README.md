# Sonido Vivo - Backend

API REST del proyecto **Sonido Vivo**, desarrollada con Node.js, Express y PostgreSQL.

El backend centraliza los servicios de autenticación, administración de usuarios, gestión de productos y procesamiento de pedidos.

## 1. Tecnologías utilizadas

- Node.js
- Express 5
- PostgreSQL
- pg (node-postgres)
- JSON Web Token (JWT)
- bcrypt
- Swagger / OpenAPI 3.0.3
- Node.js Test Runner

## 2. Arquitectura del proyecto

El backend utiliza una organización por módulos:

| Carpeta o archivo | Responsabilidad |
|---|---|
| controllers/ | Controladores de las solicitudes HTTP |
| routes/ | Definición de endpoints |
| services/ | Lógica de negocio de pedidos |
| middlewares/ | Autenticación y autorización |
| utils/ | Validaciones |
| docs/ | Documentación OpenAPI y Swagger |
| tests/ | Pruebas automatizadas |
| documentacion/ | Modelo entidad-relación |
| db.js | Conexión con PostgreSQL |
| server.js | Configuración e inicio de Express |

## 3. Instalación

Requisitos:
- Node.js
- npm
- PostgreSQL accesible desde el servidor

Clonar el repositorio:

```bash
git clone https://github.com/kathryn-mt/sonido-vivo-backend.git
cd sonido-vivo-backend
```

Instalar dependencias:

```bash
npm ci
```

## 4. Variables de entorno

Crear el archivo de configuración:

```bash
cp .env.example .env
```

Configurar las siguientes variables:

| Variable | Descripción |
|---|---|
| PORT | Puerto del servidor |
| DB_HOST | Endpoint de PostgreSQL |
| DB_PORT | Puerto de PostgreSQL |
| DB_NAME | Nombre de la base de datos |
| DB_USER | Usuario de PostgreSQL |
| DB_PASSWORD | Contraseña de PostgreSQL |
| DB_SSL_CA | Ruta del certificado SSL |

El archivo `.env` contiene información privada y no debe subirse a GitHub.

El repositorio incluye `.env.example` como plantilla de configuración.

## 5. Conexión con PostgreSQL

La conexión se implementa mediante `pg` y un pool de conexiones.

Archivo principal:

`db.js`

La configuración utiliza las variables de entorno y el certificado de la autoridad certificadora de AWS.

Se habilita la validación del certificado mediante `rejectUnauthorized: true`.

## 6. Ejecución del servidor

Iniciar el backend:

```bash
npm start
```

El servidor utiliza el puerto configurado mediante `PORT`, con 3000 como valor predeterminado.

La aplicación escucha en `0.0.0.0` para permitir conexiones a través de la red.

Ruta de comprobación:

`GET /api/saludo`

## 7. Módulos del sistema

### 7.1 Autenticación y usuarios

Responsable: Noemí.

Incluye:
- Registro e inicio de sesión.
- Autenticación mediante JWT.
- Inicio de sesión para personal.
- Cambio de contraseña.
- Consulta de perfil.
- Administración y gestión de usuarios.
- Reactivación de cuentas.
- Validación de permisos mediante middleware.

Las contraseñas se gestionan mediante bcrypt.

### 7.2 Productos

Responsable: Katy.

Incluye:
- Consulta del catálogo.
- Consulta de productos por ID.
- Registro de productos.
- Modificación de productos.
- Eliminación de productos.
- Validaciones de datos e inventario.
- Gestión de precios y ofertas.
- Control de permisos según rol.

### 7.3 Pedidos

Responsable: Matías.

Archivos principales:

- `controllers/pedidos.controller.js`
- `routes/pedidos.routes.js`
- `services/pedidos.service.js`
- `utils/pedidos.validation.js`
- `tests/pedidos.test.js`

Funcionalidades:

- Creación de pedidos por clientes autenticados.
- Consulta de pedidos.
- Consulta de pedidos por identificador.
- Actualización del estado por vendedores y administradores.
- Validación de productos y cantidades.
- Verificación de disponibilidad de stock.
- Cálculo de subtotales y total del pedido.
- Registro de detalles históricos de productos.
- Descuento de inventario.
- Control transaccional mediante BEGIN, COMMIT y ROLLBACK.

**Control de stock insuficiente:**

Cuando un producto no tiene existencias suficientes para completar el pedido, la API responde con HTTP 409 Conflict.

La creación del pedido utiliza transacciones para evitar guardar operaciones incompletas.

## 8. Endpoints de la API

Base de rutas: `/api/v1`

| Módulo | Método | Endpoint |
|---|---|---|
| Autenticación | POST | /auth/registro |
| Autenticación | POST | /auth/login |
| Autenticación | POST | /auth/login-personal |
| Autenticación | PATCH | /auth/cambiar-password |
| Autenticación | GET | /auth/perfil |
| Autenticación | GET | /auth/administracion |
| Usuarios | GET | /usuarios |
| Usuarios | POST | /usuarios |
| Usuarios | GET | /usuarios/{id} |
| Usuarios | PUT | /usuarios/{id} |
| Usuarios | DELETE | /usuarios/{id} |
| Usuarios | PATCH | /usuarios/{id}/reactivar |
| Productos | GET | /productos |
| Productos | POST | /productos |
| Productos | GET | /productos/{id} |
| Productos | PUT | /productos/{id} |
| Productos | DELETE | /productos/{id} |
| Pedidos | POST | /pedidos |
| Pedidos | GET | /pedidos |
| Pedidos | GET | /pedidos/{id} |
| Pedidos | PATCH | /pedidos/{id}/estado |

Las operaciones protegidas requieren autenticación y los permisos correspondientes al rol del usuario.

## 9. Documentación Swagger

La documentación interactiva utiliza Swagger UI y el contrato OpenAPI 3.0.3.

Con el servidor iniciado, acceder a:

`http://localhost:3000/api/docs`

Archivo de especificación:

`docs/openapi.json`

## 10. Modelo entidad-relación

El modelo de datos se encuentra en:

`documentacion/modelo_entidad_relacion.md`

Incluye las entidades y relaciones de:

- Roles y usuarios.
- Regiones y comunas.
- Marcas y modelos.
- Categorías y productos.
- Tipos y estados de entrega.
- Pedidos y detalles de pedidos.

El diagrama está desarrollado utilizando Mermaid ER Diagram.

## 11. Pruebas automatizadas

Ejecutar todas las pruebas:

```bash
npm test
```

Las pruebas utilizan el ejecutor integrado de Node.js.

Se verifican funcionalidades de autenticación, usuarios, productos, pedidos y documentación Swagger.

Resultado de referencia del equipo: 74 pruebas aprobadas.

## 12. Seguridad

- Autenticación mediante JWT.
- Contraseñas protegidas mediante bcrypt.
- Autorización basada en roles.
- Validación de datos de entrada.
- Variables de entorno para credenciales.
- Conexión PostgreSQL con validación SSL.
- Manejo de errores HTTP.
- Protección de información sensible.

## 13. Repositorio

Backend:

https://github.com/kathryn-mt/sonido-vivo-backend

Frontend:

https://github.com/kathryn-mt/Sonido-Vivo-Proyecto

Los enlaces de acceso público a las aplicaciones desplegadas se incorporarán cuando se complete y verifique el despliegue.
