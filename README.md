# Sonido Vivo - Backend

## 1. Identificación del proyecto

**Proyecto:** Sonido Vivo
**Asignatura:** Desarrollo Fullstack II (DSY1104)
**Institución:** Duoc UC

## 2. Requisitos de configuración

Para ejecutar el backend se requiere:

- Node.js.
- npm.
- Git.
- PostgreSQL.
- Acceso a una base de datos PostgreSQL.

**Tecnologías utilizadas:**

- Node.js.
- Express.
- PostgreSQL.
- JWT para autenticación.
- bcrypt para protección de contraseñas.
- Swagger para documentación de la API.

## 3. Instrucciones de instalación y ejecución

Clonar el repositorio:

```bash
git clone https://github.com/kathryn-mt/sonido-vivo-backend.git
```

Ingresar a la carpeta del proyecto:

```bash
cd sonido-vivo-backend
```

Instalar las dependencias:

```bash
npm ci
```

Crear el archivo de configuración:

```bash
cp .env.example .env
```

Editar el archivo `.env` y configurar los datos correspondientes a la conexión con PostgreSQL:

- `PORT`: puerto del servidor.
- `DB_HOST`: dirección del servidor de base de datos.
- `DB_PORT`: puerto de PostgreSQL.
- `DB_NAME`: nombre de la base de datos.
- `DB_USER`: usuario de PostgreSQL.
- `DB_PASSWORD`: contraseña de PostgreSQL.
- `DB_SSL_CA`: ruta del certificado SSL, cuando corresponda.

También se debe configurar la clave secreta de JWT cuando corresponda.

Iniciar el servidor:

```bash
npm start
```

El servidor utilizará el puerto configurado en el archivo `.env`. Si no se especifica, utilizará el puerto 3000.

## 4. Referencia al frontend

El backend proporciona los servicios API utilizados por la aplicación frontend de Sonido Vivo.

**Repositorio frontend:**

[https://github.com/kathryn-mt/Sonido-Vivo-Proyecto](https://github.com/kathryn-mt/Sonido-Vivo-Proyecto)

## 5. Despliegue del backend

El backend se encuentra desplegado en una instancia Amazon EC2.

**IP pública del servidor backend:**

[http://52.6.249.43](http://52.6.249.43)

**Tecnología de servidor:** Node.js y Express.

## 6. Documentación Swagger

La API cuenta con documentación interactiva mediante Swagger UI.

**Swagger del entorno desplegado:**

[http://52.6.249.43/api/docs](http://52.6.249.43/api/docs)


Desde esta documentación se pueden consultar las rutas disponibles y probar las operaciones de la API.
