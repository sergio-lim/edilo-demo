# @edilo/api

API REST de EDILO (NestJS + Prisma). Prefijo global: `/api`. Health: `GET /api/health`.

La base PostgreSQL sale del `docker-compose` de la raíz del repo:

```bash
docker compose up -d db
```

Comandos (desde la raíz del monorepo):

```bash
npm run start:dev --workspace @edilo/api
npm run prisma:generate --workspace @edilo/api
npm run prisma:migrate --workspace @edilo/api
npm run prisma:validate --workspace @edilo/api
```

`PORT` (default 3000) y `CORS_ORIGINS` (default `http://localhost:3001`, separados por coma) se leen del entorno. `ConfigModule` carga `.env` local y `../../.env`.

## Variables de entorno

El `.env` vive en la raíz del repo (copiar `.env.example`). Los scripts de Prisma lo cargan con `dotenv-cli`; Nest lo carga con `ConfigModule` desde `../../.env`.
