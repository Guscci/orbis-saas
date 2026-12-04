# Base de datos

## Stack

- PostgreSQL 17 o superior.
- Prisma ORM 7.10.
- Driver adapter `@prisma/adapter-pg` sobre `pg`.
- Migraciones versionadas con Prisma Migrate.

Archivos relevantes:

```text
apps/api/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── prisma7.config.ts
└── generated/prisma/       # cliente generado, no versionado
```

## Convenciones

- Modelos Prisma en `PascalCase`.
- Campos TypeScript en `camelCase`.
- Tablas PostgreSQL en `snake_case` plural mediante `@@map`.
- Columnas PostgreSQL en `snake_case` mediante `@map`.
- Claves primarias UUID con `gen_random_uuid()`.
- Fechas `TIMESTAMPTZ` almacenadas en UTC.
- Dinero con `DECIMAL(14,2)`, nunca `FLOAT`.
- Impuestos con `DECIMAL(5,4)`.
- `JSONB` solo para datos flexibles, no para relaciones.

## Entidades implementadas

### Organización y seguridad

- `organizations`
- `users`
- `memberships`
- `roles`
- `permissions`
- `role_permissions`
- `invitations`
- `refresh_tokens`
- `user_tokens`

### Operaciones

- `customers`
- `categories`
- `products`
- `inventory_movements`
- `orders`
- `order_items`
- `payments`

### Administración

- `expenses`
- `audit_logs`
- `notifications`
- `subscriptions`

## Relaciones principales

```mermaid
erDiagram
  organizations ||--o{ memberships : has
  users ||--o{ memberships : belongs
  roles ||--o{ memberships : assigned
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : included

  organizations ||--o{ customers : owns
  organizations ||--o{ categories : owns
  categories ||--o{ products : groups
  organizations ||--o{ products : owns
  products ||--o{ inventory_movements : moves

  organizations ||--o{ orders : owns
  customers ||--o{ orders : places
  orders ||--o{ order_items : contains
  products ||--o{ order_items : referenced
  orders ||--o{ payments : paid_by

  organizations ||--o{ expenses : owns
  organizations ||--o{ audit_logs : records
  organizations ||--o{ notifications : sends
  organizations ||--o| subscriptions : has
```

## Multi-tenancy

Todas las tablas de negocio incluyen `organization_id` con clave foránea a `organizations`.

Las tablas globales del sistema son:

- `users`: una persona puede pertenecer a varias organizaciones.
- `roles` y `permissions`: catálogo RBAC compartido.
- `role_permissions`: relación entre roles y permisos.

La pertenencia se representa con `memberships`, que conecta usuario, organización y rol. La combinación `(organization_id, user_id)` es única.

La API deberá:

1. Resolver el usuario autenticado.
2. Verificar su membresía activa.
3. Comprobar el permiso requerido.
4. Filtrar toda consulta por `organization_id`.
5. Usar transacciones cuando la operación afecte varias tablas.

El `organization_id` enviado por el cliente nunca es suficiente para autorizar una operación.

RLS de PostgreSQL se añadirá como segunda capa después de estabilizar la autenticación.

## Inventario como libro de movimientos

`products.stock` es una existencia derivada para consultas rápidas. La fuente de auditoría es `inventory_movements`, que registra:

- Organización.
- Producto.
- Tipo: inicial, compra, venta, devolución o ajuste.
- Cantidad con signo.
- Existencia antes y después.
- Pedido relacionado, si aplica.
- Usuario responsable.
- Fecha.

Una venta o ajuste no debe actualizar `stock` sin crear el movimiento correspondiente.

## Ventas y pagos

`orders` guarda totales y estado del pedido. `order_items` conserva el nombre y SKU del producto al momento de la venta para que el historial no cambie si el catálogo se edita.

`payments` registra cada pago con método y estado. La creación de una orden, sus ítems, pagos y movimientos de inventario deberá ejecutarse en una transacción.

## Autenticación en el modelo

- `users.password_hash` almacena Argon2id, nunca texto plano.
- `refresh_tokens` implementa familias, rotación, revocación, reemplazo, IP, agente de usuario y organización activa.
- `user_tokens` cubre verificación de correo y recuperación de contraseña mediante hash del token.
- `invitations` también almacena solo el hash del token.
- La API normaliza los correos a minúsculas antes de registrar o iniciar sesión.

## Roles y permisos iniciales

El seed es idempotente y crea 30 permisos agrupados por módulo y cuatro roles del sistema:

| Rol        | Permisos |
| ---------- | -------- |
| `OWNER`    | 30       |
| `ADMIN`    | 28       |
| `MANAGER`  | 19       |
| `EMPLOYEE` | 7        |

```bash
pnpm db:seed
```

El seed actualiza roles y permisos existentes por `slug`. Con `SEED_DEMO_DATA=true` también crea de forma idempotente:

- Usuario `demo@orbis.test` con rol `OWNER`.
- Organización `ORBIS Demo`.
- Clientes, categorías, productos, pedidos, pagos y gastos de muestra.

Los datos demo están pensados solo para desarrollo y demostraciones controladas.

En esta etapa `roles` no tiene `organization_id`: es un catálogo del sistema compartido entre organizaciones. La asignación ocurre en `memberships.role_id`. Si se incorporan roles personalizados por organización, el modelo necesitará una relación explícita con `organizations` y una migración de datos.

La API recarga el rol y sus permisos desde `memberships` y `role_permissions` en cada petición autenticada. Cambiar `memberships.role_id` modifica la autorización efectiva de inmediato, sin esperar a que expire el access token.

## Migraciones

```bash
pnpm db:migrate          # desarrollo: crea y aplica una migración
pnpm db:migrate:deploy   # aplica migraciones pendientes
pnpm db:reset            # reinicia y vuelve a aplicar todo
pnpm db:seed             # carga roles, permisos y datos demo opcionales
pnpm db:studio           # interfaz de Prisma Studio
```

- Las migraciones se versionan en `apps/api/prisma/migrations`.
- Producción no usa `db push`.
- `prisma migrate dev` usa una base shadow para detectar diferencias.
- Los cambios destructivos requieren estrategia de migración y respaldo.
- El cliente Prisma se regenera con `pnpm db:generate`; también se ejecuta antes de `dev`, `build`, `typecheck` y `test`.

## Índices relevantes

- `memberships (organization_id, user_id)` único.
- `customers (organization_id, email)`.
- `customers (organization_id, tax_id)` único cuando existe.
- `products (organization_id, sku)` único.
- `products (organization_id, stock)`.
- `orders (organization_id, created_at)`.
- `orders (organization_id, number)` único.
- `inventory_movements (organization_id, product_id, created_at)`.
- `audit_logs (organization_id, created_at)`.
- `notifications (organization_id, user_id, read_at)`.

## Decisiones pendientes

- Unicidad case-insensitive de correo a nivel de base de datos.
- Políticas RLS por organización.
- Numeración secuencial de pedidos por organización sin condiciones de carrera.
- Retención y protección de `audit_logs`.
- Estrategia de borrado lógico para organizaciones. Los clientes usan desactivación lógica mediante `is_active`.
