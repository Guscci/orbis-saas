# ORBIS

Plataforma de gestión empresarial para pequeñas y medianas empresas. Un solo lugar para clientes, inventario, ventas, finanzas, equipo y auditoría.

El proyecto se construye como un monolito modular con frontend y backend separados, contratos compartidos y aislamiento multi-tenant desde la base de datos.

## Estado

Etapa 4 de 12: autenticación, roles, permisos por endpoint y gestión de equipo.

## Stack

| Área          | Tecnología                     |
| ------------- | ------------------------------ |
| Frontend      | React + TypeScript + Vite      |
| Estilos       | Tailwind CSS                   |
| Backend       | Node.js + TypeScript + Fastify |
| API           | REST + OpenAPI                 |
| Base de datos | PostgreSQL                     |
| ORM           | Prisma 7 + driver adapter pg   |
| Autenticación | JWT + refresh tokens rotativos |
| Validación    | Zod                            |
| Contenedores  | Docker + Docker Compose        |
| Pruebas       | Vitest + Playwright            |
| Monorepo      | pnpm workspaces                |

## Estructura

```text
orbis-saas/
├── apps/
│   ├── api/                  # API REST (Fastify)
│   │   ├── prisma/           # Schema, migraciones y seed
│   │   ├── src/              # Código de la API
│   │   └── test/             # Pruebas de integración
│   └── web/                  # Aplicación React
├── packages/
│   ├── config/               # Configuración TypeScript compartida
│   └── shared/               # Tipos, constantes y contratos
├── docs/                     # Arquitectura, base de datos, API y seguridad
├── docker/
├── docker-compose.yml
├── .env.example
└── README.md
```

## Requisitos

- Node.js 24 LTS o superior
- pnpm 12
- Git
- PostgreSQL 17 o superior
- Docker y Docker Compose (para el entorno contenerizado)

## Inicio rápido

```bash
pnpm install
cp .env.example .env
docker compose up -d db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Si ya tienes PostgreSQL local, omite `docker compose up -d db` y ajusta `DATABASE_URL` en `.env`.

- Web: http://localhost:5173
- API: http://localhost:3000
- Health: http://localhost:3000/health
- Swagger UI: http://localhost:3000/docs

La web consume `/api/health` a través del proxy de Vite. En producción, Nginx realiza la misma función.

## Scripts

| Comando                  | Descripción                             |
| ------------------------ | --------------------------------------- |
| `pnpm dev`               | Ejecuta web y API en modo desarrollo    |
| `pnpm dev:web`           | Ejecuta solo la aplicación web          |
| `pnpm dev:api`           | Ejecuta solo la API                     |
| `pnpm build`             | Compila las aplicaciones                |
| `pnpm typecheck`         | Verifica tipos en todo el workspace     |
| `pnpm lint`              | Ejecuta ESLint                          |
| `pnpm test`              | Ejecuta las pruebas disponibles         |
| `pnpm format`            | Formatea el código con Prettier         |
| `pnpm db:migrate`        | Crea y aplica migraciones en desarrollo |
| `pnpm db:migrate:deploy` | Aplica migraciones pendientes           |
| `pnpm db:seed`           | Carga roles y permisos iniciales        |
| `pnpm db:studio`         | Abre Prisma Studio                      |
| `pnpm db:reset`          | Reinicia la base de datos               |

## Docker

```bash
docker compose up -d db
pnpm db:migrate:deploy
pnpm db:seed
docker compose up --build
```

- Web: http://localhost:8080
- API: http://localhost:3000
- PostgreSQL: localhost:5432

Las credenciales locales tienen valores por defecto en `docker-compose.yml`. Para cambiarlas, copia `.env.example` a `.env` y ajusta los valores. En local, `COOKIE_SECURE=false` permite la cookie de refresh sobre HTTP; en producción debe ser `true`.

## Base de datos

El esquema vive en `apps/api/prisma/schema.prisma`. Prisma 7 usa `prisma7.config.ts`, el driver adapter `@prisma/adapter-pg` y un cliente generado en `apps/api/generated/prisma`.

Las tablas y columnas usan `snake_case` en PostgreSQL mediante `@@map` y `@map`, mientras el código TypeScript conserva `PascalCase` y `camelCase`.

La migración inicial crea organizaciones, usuarios, membresías, roles, permisos, invitaciones, tokens, clientes, categorías, productos, movimientos de inventario, pedidos, pagos, gastos, auditoría, notificaciones y suscripciones. Todas las tablas de negocio incluyen `organization_id`.

## Autenticación y autorización

Endpoints disponibles bajo `/v1/auth`:

| Método | Ruta                   | Descripción                                    |
| ------ | ---------------------- | ---------------------------------------------- |
| POST   | `/register`            | Crea usuario, organización y membresía `OWNER` |
| POST   | `/login`               | Inicia sesión y selecciona una organización    |
| POST   | `/refresh`             | Rota el refresh token y emite un access token  |
| POST   | `/logout`              | Revoca la sesión actual                        |
| GET    | `/me`                  | Devuelve usuario, organización y permisos      |
| POST   | `/switch-organization` | Cambia la organización activa de la sesión     |

- Contraseñas con Argon2id.
- Access token JWT de 15 minutos.
- Refresh token opaco, almacenado como hash y enviado en cookie `HttpOnly` con `Path` configurable (por defecto `/`).
- Rotación con detección de reutilización y revocación de toda la familia.
- El guard verifica sesión, usuario, organización y membresía en cada petición.
- El cambio de organización invalida el contexto anterior e inicia uno nuevo.
- `JWT_SECRET` debe ser único y de al menos 32 caracteres en producción.

RBAC y equipo:

| Método | Ruta                          | Permiso requerido | Descripción                         |
| ------ | ----------------------------- | ----------------- | ----------------------------------- |
| GET    | `/v1/permissions`             | `roles.read`      | Catálogo de permisos                |
| GET    | `/v1/roles`                   | `roles.read`      | Roles, permisos y si son asignables |
| GET    | `/v1/team`                    | `users.read`      | Miembros de la organización activa  |
| PATCH  | `/v1/team/:membershipId/role` | `users.manage`    | Cambia el rol de un miembro         |

- El guard recarga el rol y sus permisos desde la base de datos en cada petición.
- Un `ADMIN` no puede asignar `OWNER` ni modificar a un `OWNER`.
- Nadie puede cambiar su propio rol y no se puede asignar un rol con permisos que el actor no tiene.
- El cambio de rol aplica de inmediato, incluso con un access token ya emitido.
- Los roles actuales son un catálogo del sistema compartido entre organizaciones.

### Pruebas de integración

Las pruebas de integración de autenticación, roles y equipo requieren una base separada:

```bash
createdb orbis_test
DATABASE_URL=postgresql://orbis:orbis_dev_password@localhost:5432/orbis_test?schema=public pnpm db:migrate:deploy
DATABASE_URL=postgresql://orbis:orbis_dev_password@localhost:5432/orbis_test?schema=public pnpm db:seed
TEST_DATABASE_URL=postgresql://orbis:orbis_dev_password@localhost:5432/orbis_test?schema=public pnpm test
```

Sin `TEST_DATABASE_URL`, las pruebas de integración se omiten y solo se ejecutan las pruebas unitarias.

## Documentación

- [Arquitectura](docs/architecture.md)
- [Base de datos](docs/database.md)
- [API](docs/api.md)
- [Seguridad](docs/security.md)

## Hoja de ruta

- [x] 1. Preparación del repositorio
- [x] 2. Base de datos y arquitectura
- [x] 3. Autenticación y multi-tenancy
- [x] 4. Roles y permisos
- [ ] 5. Dashboard
- [ ] 6. CRM
- [ ] 7. Productos e inventario
- [ ] 8. Ventas y pedidos
- [ ] 9. Finanzas
- [ ] 10. Auditoría y notificaciones
- [ ] 11. Pruebas y seguridad
- [ ] 12. Despliegue y portfolio

## Licencia

MIT. Consulta [LICENSE](LICENSE).
