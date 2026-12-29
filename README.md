# EDILO

Plataforma web multiempresa para pedir, confirmar y cobrar servicios en edificios. La definición funcional está en [`docs/PRODUCTO.md`](docs/PRODUCTO.md).

La aplicación es Next.js en la raíz del repositorio (D-01, D-39). El esqueleto NestJS anterior quedó en [`archivo/apps-api`](archivo/apps-api).

## Instalación local

Hace falta Node.js 20.9 o superior y PostgreSQL 16.

```bash
cp .env.example .env
sudo -u postgres createuser edilo
sudo -u postgres createdb -O edilo edilo
# o, con Docker: docker compose up -d db
npm install
export DATABASE_URL=postgresql://edilo:edilo@127.0.0.1:5432/edilo
npm run migrate
npm run dev
```

Abrí `http://127.0.0.1:5173`.

La primera vez, si todavía no hay superadministrador, la pantalla pide crear esa cuenta. **Probar en Modo Demo** abre los datos de ejemplo.

## Variables de entorno

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL 16 |
| `APP_URL` | URL pública, usada en el enlace de recuperación |
| `SESSION_SECRET` | Reservado para endurecer sesiones; las sesiones actuales usan un token aleatorio hasheado |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Correo. Si `SMTP_HOST` está vacío, el aviso queda solo en la aplicación |
| `CRON_SECRET` | Protege `POST /api/cron/vencimientos` |
| `DEMO_RESET_SECRET` | Opcional |
| `UPLOAD_DIR` | Carpeta de logos. En Railway, montar un volumen |

Los secretos van solo en variables de entorno.

## Pruebas

```bash
npm test
npm run test:e2e
```

Las pruebas de integración usan PostgreSQL real. Creá la base `edilo_test` con el mismo usuario.

## Publicación en Railway

1. Creá un proyecto con un servicio web y PostgreSQL 16.
2. Conectá este repositorio, rama `main`, cuando decidas reemplazar la demo. No cambies el servicio que hoy publica `demo-railway` hasta entonces.
3. Variables: `DATABASE_URL` (la da Railway), `APP_URL`, `SMTP_*` si hay correo, `CRON_SECRET`.
4. El arranque es `node scripts/migrate.mjs && next start --hostname 0.0.0.0 --port ${PORT:-3000}`.
5. Opcional: una tarea programada cada 5 minutos a `POST /api/cron/vencimientos` con `Authorization: Bearer CRON_SECRET`. El servicio también corre los vencimientos al leer solicitudes y con un intervalo interno.

## Copias de seguridad

- En Railway, activá los backups del volumen de PostgreSQL. Dejá retención de al menos 7 días.
- Además, una vez por día: `pg_dump "$DATABASE_URL" > edilo-$(date +%F).sql` y guardá el archivo fuera de Railway.
- Para restaurar: creá una base nueva, `psql "$DATABASE_URL_NUEVA" < archivo.sql`, apuntá el servicio a esa base y comprobá el ingreso antes de darla por buena.
- Probá una restauración al menos una vez antes de usar el sistema con datos reales.

## Demo pública

La demo actual sigue en `https://edilo-web-production.up.railway.app`, publicada desde `demo-railway`. Este trabajo no la reemplaza.
