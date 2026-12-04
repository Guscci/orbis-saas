# Arquitectura

## Decisión principal: monolito modular

ORBIS se construye como un monolito modular. La aplicación se despliega como una sola API y una sola web, pero el código se organiza por dominios con límites explícitos.

No usamos microservicios en esta etapa porque agregarían complejidad operativa sin resolver un problema real del producto. Los módulos pueden separarse más adelante si una necesidad concreta lo justifica.

## Componentes

```text
Navegador
   │
   ├── React (apps/web) ── Vite / Nginx
   │
   └── /api ── Fastify (apps/api)
                    │
                    ├── PostgreSQL
                    └── Servicios externos (correo, almacenamiento)
```

- `apps/web`: aplicación React, enrutamiento de interfaz y consumo de la API.
- `apps/api`: API REST, autenticación, autorización, reglas de negocio y acceso a datos.
- `packages/shared`: tipos, constantes y contratos usados por ambos lados.
- `packages/config`: configuración TypeScript común.
- PostgreSQL: fuente de verdad. Las migraciones se gestionan con Prisma Migrate.

## Persistencia

- Prisma 7 con driver adapter `@prisma/adapter-pg`.
- Schema en `apps/api/prisma/schema.prisma`.
- Cliente generado en `apps/api/generated/prisma`, fuera del repositorio.
- Migraciones versionadas en `apps/api/prisma/migrations`.
- Tablas y columnas en `snake_case`; modelos y campos TypeScript en `PascalCase` y `camelCase`.
- El cliente Prisma se encapsula en `apps/api/src/lib/prisma.ts` para evitar instancias múltiples en desarrollo.

## Autenticación y sesiones

- `@node-rs/argon2` con Argon2id para contraseñas.
- `jose` para firmar y verificar access tokens JWT HS256.
- Refresh tokens opacos almacenados como hash SHA-256 en `refresh_tokens`.
- Cookie `HttpOnly` para el refresh token con `Path` configurable.
- Rotación de refresh tokens por familia y detección de reutilización.
- Guard reutilizable que resuelve usuario, organización, membresía, rol y permisos en cada petición.
- El cambio de organización actualiza la sesión y emite un nuevo access token.

## Autorización

- RBAC con permisos granulares cargados desde `role_permissions`.
- `requirePermission` se declara como `preHandler` en cada ruta protegida.
- Los permisos se recargan en cada petición; un cambio de rol no espera a que expire el access token.
- El módulo `access` expone el catálogo de permisos, roles y gestión controlada del equipo.
- El módulo `dashboard` compone métricas operativas y financieras en una sola lectura filtrada por organización.
- El módulo `customers` implementa el CRM con listado paginado, búsqueda, CRUD y desactivación lógica, siempre filtrado por organización.
- Las reglas de negocio impiden autoelevación, autodegradación y modificación de `OWNER` por roles inferiores.

## Módulos del backend

La API se organizará por dominio, no por tipo de archivo:

```text
src/
├── config/
├── modules/
│   ├── auth/
│   ├── access/
│   ├── dashboard/
│   ├── organizations/
│   ├── memberships/
│   ├── customers/
│   ├── inventory/
│   ├── orders/
│   ├── finance/
│   ├── audit/
│   └── notifications/
├── plugins/
├── lib/
├── app.ts
└── index.ts
```

Cada módulo podrá contener rutas, esquemas de validación, servicios y repositorios. Un módulo no accede directamente a las tablas de otro: usa su servicio o un contrato compartido.

## Aislamiento multi-tenant

Toda entidad de negocio tendrá `organization_id`. El aislamiento se aplica en capas:

1. El access token identifica al usuario, la familia de sesión y la organización activa.
2. El guard verifica que la sesión siga activa en la base de datos.
3. La membresía activa determina el rol actual y el acceso a la organización.
4. El backend comprueba el permiso requerido en cada endpoint.
5. Toda consulta filtra por `organization_id`.
6. Row Level Security de PostgreSQL se añadirá como segunda capa de protección.

El cliente nunca elige libremente el tenant. La organización se deriva del contexto autenticado o de una membresía verificada.

## Flujo de una petición

```text
Petición HTTP
  → CORS / headers / rate limit
  → Autenticación
  → Resolución de organización y membresía
  → Autorización por permiso
  → Validación con Zod
  → Servicio de dominio
  → Repositorio / transacción
  → Evento de auditoría
  → Respuesta JSON
```

Las operaciones que afectan varias tablas, como una venta con descuento de inventario y registro de pago, se ejecutan dentro de una transacción.

## Contratos compartidos

`packages/shared` contiene solo código sin dependencias de Node ni del navegador:

- Roles y permisos.
- Enumeraciones de dominio.
- Tipos de respuesta de autenticación y errores.
- Esquemas de validación reutilizables.

Los tipos de Prisma no se exportan al frontend. La API define sus propios DTOs para no acoplar el cliente al esquema de la base de datos.

## Decisiones iniciales

- Identificadores UUID.
- Fechas en UTC y formato ISO 8601 en la API.
- JSON en camelCase.
- API versionada bajo `/v1`; `/health` y `/docs` quedan fuera del prefijo.
- Variables de entorno validadas al arrancar.
- Errores con estructura uniforme y sin filtrar detalles internos.

## Fuera del alcance inicial

- Microservicios.
- Facturación electrónica certificada.
- Mensajería cifrada de extremo a extremo.
- Aplicaciones móviles nativas.

Cualquier módulo de mensajería E2EE requiere un análisis de amenazas, gestión de claves por dispositivo y una librería criptográfica auditada. No se implementará con criptografía propia.
