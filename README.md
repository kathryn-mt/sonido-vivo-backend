# Sonido Vivo Backend

API REST de Sonido Vivo, desarrollada para la asignatura DSY1104 Desarrollo Fullstack II. Proporciona servicios de autenticación, usuarios, productos y pedidos.

## Tecnologías

- Node.js y Express
- PostgreSQL y `pg`
- `dotenv`
- `bcrypt`
- `jsonwebtoken`
- Swagger UI y OpenAPI

## Repositorios

- Backend: [https://github.com/kathryn-mt/sonido-vivo-backend](https://github.com/kathryn-mt/sonido-vivo-backend)
- Frontend: [https://github.com/kathryn-mt/Sonido-Vivo-Proyecto](https://github.com/kathryn-mt/Sonido-Vivo-Proyecto)

## Instalación y ejecución

Requisitos: Node.js, npm y una base de datos PostgreSQL accesible.

```bash
git clone https://github.com/kathryn-mt/sonido-vivo-backend.git
cd sonido-vivo-backend
npm ci
cp .env.example .env
```

Configura en `.env` los datos de conexión a PostgreSQL y `JWT_SECRET`. Inicia el servidor:

```bash
npm start
```

## Swagger

[http://IP-PUBLICA:3000/api/docs/](http://IP-PUBLICA:3000/api/docs/)
