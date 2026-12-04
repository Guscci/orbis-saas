# API

## Base

- Desarrollo: `http://localhost:3000`
- Documentación OpenAPI: `http://localhost:3000/docs`
- Frontend en desarrollo: `http://localhost:5173`, con proxy `/api` hacia la API.

## Versionado

Los recursos de negocio viven bajo `/v1`. Los endpoints operativos no se versionan:

- `GET /health`
- `GET /docs`

## Endpoints actuales

### `GET /health`

Respuesta `200`:

```json
{
  "status": "ok",
  "service": "orbis-api",
  "version": "0.1.0",
  "timestamp": "2026-12-03T15:00:00.000Z"
}
```

## Autenticación

Las rutas de autenticación viven bajo `/v1/auth`.

| Método | Ruta                   | Autenticación | Descripción                                    |
| ------ | ---------------------- | ------------- | ---------------------------------------------- |
| POST   | `/register`            | No            | Crea usuario, organización y membresía `OWNER` |
| POST   | `/login`               | No            | Inicia sesión                                  |
| POST   | `/refresh`             | Cookie        | Rota el refresh token                          |
| POST   | `/logout`              | Cookie        | Revoca la sesión actual                        |
| GET    | `/me`                  | Bearer        | Devuelve el contexto autenticado               |
| POST   | `/switch-organization` | Bearer        | Cambia la organización activa                  |

### Registro

```http
POST /v1/auth/register
Content-Type: application/json

{
  "name": "Ana Torres",
  "email": "ana@example.com",
  "password": "una-contraseña-larga",
  "organizationName": "Comercial Andina"
}
```

Crea el usuario con contraseña Argon2id, una organización y una membresía con rol `OWNER` dentro de una transacción.

Respuesta `201`:

```json
{
  "user": {
    "id": "uuid",
    "email": "ana@example.com",
    "name": "Ana Torres",
    "emailVerifiedAt": null
  },
  "organization": {
    "id": "uuid",
    "name": "Comercial Andina",
    "slug": "comercial-andina",
    "currency": "COP",
    "timezone": "America/Bogota",
    "taxRate": "0"
  },
  "role": {
    "id": "uuid",
    "name": "Owner",
    "slug": "OWNER"
  },
  "permissions": ["organization.read", "organization.manage"],
  "organizations": [
    {
      "id": "uuid",
      "name": "Comercial Andina",
      "slug": "comercial-andina",
      "role": {
        "id": "uuid",
        "name": "Owner",
        "slug": "OWNER"
      }
    }
  ],
  "accessToken": "eyJ...",
  "accessTokenExpiresAt": "2026-12-03T15:15:00.000Z"
}
```

La respuesta también establece la cookie `orbis_refresh`. La cookie es `HttpOnly`, `SameSite=Lax` y `Secure` en producción (configurable con `COOKIE_SECURE`). Su `Path` es configurable y por defecto es `/` para funcionar tanto con la API directa como con el proxy `/api`.

### Login

```http
POST /v1/auth/login
Content-Type: application/json

{
  "email": "ana@example.com",
  "password": "una-contraseña-larga",
  "organizationId": "uuid-opcional"
}
```

Sin `organizationId`, se usa la membresía activa más antigua. Si el usuario pertenece a varias organizaciones, puede indicar una específica.

Un correo inexistente y una contraseña incorrecta devuelven el mismo error `401 INVALID_CREDENTIALS`.

### Refresh

```http
POST /v1/auth/refresh
Cookie: orbis_refresh=...
```

Rota el refresh token, revoca el anterior y devuelve un nuevo access token junto con una nueva cookie. Si se reutiliza un token ya rotado, se revoca toda la familia de sesión y se devuelve `401 REFRESH_TOKEN_REUSED`.

### Logout

```http
POST /v1/auth/logout
Cookie: orbis_refresh=...
```

Revoca la familia de refresh tokens, invalida los access tokens de esa sesión de inmediato y limpia la cookie. Responde `204`.

### Contexto autenticado

```http
GET /v1/auth/me
Authorization: Bearer <access_token>
```

Devuelve usuario, organización activa, rol, permisos y organizaciones disponibles. El guard verifica en cada petición:

1. Firma, emisor, audiencia y expiración del access token.
2. Sesión de refresh activa para la familia y organización.
3. Usuario activo.
4. Organización activa.
5. Membresía activa.

### Cambio de organización

```http
POST /v1/auth/switch-organization
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "organizationId": "uuid"
}
```

Solo funciona si existe una membresía activa. La sesión actualiza su organización, se emite un nuevo access token y el contexto anterior deja de ser válido.

## Roles, permisos y equipo

Todas las rutas de esta sección requieren `Authorization: Bearer <access_token>`. La organización se toma del contexto autenticado; el cliente no puede elegir otro tenant.

| Método | Ruta                          | Permiso requerido | Descripción                          |
| ------ | ----------------------------- | ----------------- | ------------------------------------ |
| GET    | `/v1/permissions`             | `roles.read`      | Catálogo completo de permisos        |
| GET    | `/v1/roles`                   | `roles.read`      | Roles con permisos y asignabilidad   |
| GET    | `/v1/team`                    | `users.read`      | Membresías de la organización activa |
| PATCH  | `/v1/team/:membershipId/role` | `users.manage`    | Cambia el rol de un miembro          |

En esta etapa los roles son un catálogo del sistema compartido entre organizaciones. La asignación se guarda en `memberships.role_id`.

### Catálogo de permisos

```http
GET /v1/permissions
Authorization: Bearer <access_token>
```

Respuesta `200`:

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Administrar usuarios",
      "slug": "users.manage",
      "module": "users",
      "description": null
    }
  ]
}
```

### Roles

```http
GET /v1/roles
Authorization: Bearer <access_token>
```

`isAssignable` se calcula para el actor: un `ADMIN` no puede asignar `OWNER` ni un rol con permisos que no posee.

Respuesta `200`:

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Owner",
      "slug": "OWNER",
      "description": "Control total de la organización.",
      "isSystem": true,
      "isAssignable": true,
      "permissions": [
        {
          "id": "uuid",
          "name": "Administrar usuarios",
          "slug": "users.manage",
          "module": "users",
          "description": null
        }
      ]
    }
  ]
}
```

### Equipo

```http
GET /v1/team
Authorization: Bearer <access_token>
```

Devuelve todas las membresías de la organización activa, incluidas las invitadas o suspendidas. `isSelf` identifica al usuario autenticado.

Respuesta `200`:

```json
{
  "items": [
    {
      "id": "uuid-membership",
      "user": {
        "id": "uuid",
        "email": "ana@example.com",
        "name": "Ana Torres",
        "emailVerifiedAt": null
      },
      "role": {
        "id": "uuid-role",
        "name": "Owner",
        "slug": "OWNER"
      },
      "status": "ACTIVE",
      "joinedAt": "2026-12-03T15:00:00.000Z",
      "isSelf": true
    }
  ]
}
```

### Cambio de rol

```http
PATCH /v1/team/:membershipId/role
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "roleId": "uuid-role"
}
```

Reglas:

- Solo un `OWNER` puede asignar `OWNER` o modificar a otro `OWNER`.
- Un actor no puede asignar un rol con permisos que él mismo no tiene.
- Nadie puede cambiar su propio rol.
- Una membresía de otra organización responde `404 MEMBERSHIP_NOT_FOUND`.
- El cambio se aplica en la siguiente petición, incluso si el access token ya estaba emitido.

Respuesta `200`: el miembro actualizado con su nuevo rol.

## Dashboard

### `GET /v1/dashboard/summary`

Requiere `Authorization: Bearer <access_token>` y el permiso `organization.read`. La organización se toma del contexto autenticado.

Devuelve:

- Clientes activos, productos activos, pedidos del mes, alertas de stock y miembros activos.
- Ingresos, gastos, utilidad y serie mensual de seis meses cuando el rol tiene `reports.read`.
- Últimos cinco pedidos.
- Productos por debajo del stock mínimo.

`teamMembers` es `null` si el rol no tiene `users.read`; `financials` es `null` si no tiene `reports.read`.

Respuesta `200` resumida:

```json
{
  "generatedAt": "2026-12-03T15:00:00.000Z",
  "period": {
    "from": "2026-12-01T00:00:00.000Z",
    "to": "2027-01-01T00:00:00.000Z"
  },
  "metrics": {
    "customers": 5,
    "activeProducts": 6,
    "lowStockProducts": 2,
    "ordersThisMonth": 2,
    "teamMembers": 1
  },
  "financials": {
    "currency": "COP",
    "revenueThisMonth": "4470830.00",
    "expensesThisMonth": "1040000.00",
    "netThisMonth": "3430830.00",
    "series": [
      {
        "month": "2026-12",
        "label": "dic",
        "revenue": "4470830.00",
        "expenses": "1040000.00"
      }
    ]
  },
  "recentOrders": [
    {
      "id": "uuid",
      "number": "DEMO-0007",
      "status": "COMPLETED",
      "customerName": "Estudio Norte",
      "total": "4163810.00",
      "currency": "COP",
      "placedAt": "2026-12-02T12:00:00.000Z",
      "createdAt": "2026-12-03T15:00:00.000Z"
    }
  ],
  "lowStockProducts": [
    {
      "id": "uuid",
      "name": "Teclado mecánico",
      "sku": "ORB-003",
      "stock": 3,
      "minStock": 5
    }
  ]
}
```

## CRM de clientes

Todas las rutas requieren `Authorization: Bearer <access_token>` y operan sobre la organización activa.

| Método | Ruta                | Permiso requerido  | Descripción                             |
| ------ | ------------------- | ------------------ | --------------------------------------- |
| GET    | `/v1/customers`     | `customers.read`   | Lista paginada con búsqueda y filtro    |
| GET    | `/v1/customers/:id` | `customers.read`   | Consulta un cliente                     |
| POST   | `/v1/customers`     | `customers.write`  | Crea un cliente                         |
| PATCH  | `/v1/customers/:id` | `customers.write`  | Actualiza campos o reactiva un cliente  |
| DELETE | `/v1/customers/:id` | `customers.delete` | Desactiva el cliente (`isActive=false`) |

### Listado

```http
GET /v1/customers?page=1&pageSize=20&search=acme&status=active&sort=updatedAt&order=desc
Authorization: Bearer <access_token>
```

Parámetros:

- `page`: entero mayor o igual a 1; por defecto `1`.
- `pageSize`: entre 1 y 100; por defecto `20`.
- `search`: busca en nombre, correo, teléfono, identificación tributaria y ciudad.
- `status`: `all`, `active` o `inactive`; por defecto `all`.
- `sort`: `name`, `createdAt` o `updatedAt`; por defecto `updatedAt`.
- `order`: `asc` o `desc`; por defecto `desc`.

Respuesta `200`:

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Comercial Andina",
      "email": "contacto@andina.example",
      "phone": "+57 300 123 4567",
      "taxId": "900123456-7",
      "address": "Calle 100 # 10-20",
      "city": "Bogotá",
      "notes": null,
      "isActive": true,
      "createdAt": "2026-12-03T15:00:00.000Z",
      "updatedAt": "2026-12-03T15:00:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 20,
  "totalPages": 1
}
```

### Creación y actualización

`POST /v1/customers` requiere `name`; el resto de campos son opcionales. `PATCH /v1/customers/:id` acepta los mismos campos de forma parcial. Los campos de texto vacíos se almacenan como `null`.

```json
{
  "name": "Comercial Andina",
  "email": "contacto@andina.example",
  "phone": "+57 300 123 4567",
  "taxId": "900123456-7",
  "address": "Calle 100 # 10-20",
  "city": "Bogotá",
  "notes": "Cliente mayorista",
  "isActive": true
}
```

`taxId` es único por organización cuando no es `null`; un duplicado devuelve `409 CUSTOMER_TAX_ID_EXISTS`. Un cliente de otra organización devuelve `404 CUSTOMER_NOT_FOUND`.

### Desactivación

```http
DELETE /v1/customers/:id
Authorization: Bearer <access_token>
```

Responde `204`. No elimina el registro ni sus pedidos: cambia `isActive` a `false`. Se puede reactivar con `PATCH /v1/customers/:id` y `{"isActive": true}`.

## Errores

Formato uniforme:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "No tienes acceso a esta organización.",
    "requestId": "req_01..."
  }
}
```

Códigos habituales:

- `VALIDATION_ERROR`
- `MISSING_ACCESS_TOKEN`
- `INVALID_ACCESS_TOKEN`
- `SESSION_REVOKED`
- `INVALID_CREDENTIALS`
- `REFRESH_TOKEN_REUSED`
- `ORGANIZATION_ACCESS_DENIED`
- `ACCOUNT_INACTIVE`
- `ORGANIZATION_INACTIVE`
- `MEMBERSHIP_INACTIVE`
- `PERMISSION_DENIED`
- `MEMBERSHIP_NOT_FOUND`
- `ROLE_NOT_FOUND`
- `ROLE_ASSIGNMENT_DENIED`
- `ROLE_ESCALATION_DENIED`
- `CANNOT_CHANGE_OWN_ROLE`
- `CUSTOMER_NOT_FOUND`
- `CUSTOMER_TAX_ID_EXISTS`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

Los detalles internos, trazas y consultas SQL no se exponen al cliente.

## Convenciones

- JSON con `Content-Type: application/json`.
- Campos en camelCase.
- Fechas ISO 8601 en UTC.
- Identificadores UUID.
- Paginación por página (`page`, `pageSize`) en los listados.
- Filtros explícitos, nunca concatenados sin validación.

## Límites

- Límite global: 100 solicitudes por minuto.
- Registro: 10 por minuto.
- Login: 10 por minuto.
- Refresh: 30 por minuto.
- Cambio de organización: 20 por minuto.
- Cambio de rol de equipo: 30 por minuto.
- Escritura y desactivación de clientes: 60 por minuto.

## Documentación

Fastify genera OpenAPI automáticamente a partir de esquemas Zod. Swagger UI se publica en `/docs` y debe mantenerse actualizado con cada módulo.
