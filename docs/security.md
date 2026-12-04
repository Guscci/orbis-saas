# Seguridad

## Principios

- La seguridad se aplica en el servidor.
- El cliente no es confiable.
- El tenant se deriva del contexto autenticado, no de un valor enviado libremente.
- Los secretos viven fuera del repositorio.
- Los errores no revelan datos internos.
- Las decisiones sensibles se registran en auditoría.

## Autenticación

Implementado en la etapa 3:

- Contraseñas con Argon2id (`m=19456`, `t=2`, `p=1`).
- Access tokens JWT HS256 de 15 minutos con emisor y audiencia validados.
- Refresh tokens opacos de 48 bytes, almacenados como hash SHA-256.
- Rotación de refresh tokens con detección de reutilización.
- Revocación de toda la familia de sesión al detectar reutilización.
- Cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción (configurable con `COOKIE_SECURE` para desarrollo local) y `Path` configurable (por defecto `/`).
- Logout con revocación inmediata de la sesión.
- Rate limiting específico para registro, login, refresh y cambio de organización.
- Respuestas genéricas para credenciales inválidas.

Pendiente para etapas posteriores:

- Verificación de correo.
- Recuperación de contraseña con tokens de un solo uso.
- Cierre de sesión de todos los dispositivos desde la interfaz.
- Protección adicional contra credential stuffing y listas de contraseñas filtradas.

## Multi-tenancy

Cada petición autenticada resuelve:

1. Firma y claims del access token.
2. Sesión de refresh activa para la familia y organización.
3. Usuario activo.
4. Organización activa.
5. Membresía activa y rol actual desde la base de datos.

Toda consulta de negocio filtra por `organization_id`. Las pruebas de integración verifican que un token de una organización no pueda usarse para acceder a otra y que el cambio de organización invalide el contexto anterior.

No se confía en un `organizationId` enviado por el cliente. Si se envía, debe coincidir con una membresía válida. El rol incluido en el token no se usa para autorizar; se recarga desde la membresía.

## Autorización

Implementado en la etapa 4 con RBAC y permisos granulares:

- `Owner`: control total, incluido asignar o modificar otros `OWNER`.
- `Admin`: administración general, sin eliminar la organización ni gestionar la suscripción.
- `Manager`: operaciones y lectura del equipo.
- `Employee`: funciones operativas autorizadas.

El guard de autenticación recarga el rol y sus permisos desde la base de datos en cada petición. Cada endpoint declara el permiso requerido con `requirePermission`; el cliente y el access token no se usan como fuente de autorización.

Reglas de gestión de equipo:

- `GET /v1/team` requiere `users.read`.
- `PATCH /v1/team/:membershipId/role` requiere `users.manage`.
- Solo un `OWNER` puede asignar `OWNER` o modificar a otro `OWNER`.
- Un actor no puede asignar un rol con permisos que él mismo no posee.
- Nadie puede cambiar su propio rol.
- Un miembro de otra organización devuelve `404 MEMBERSHIP_NOT_FOUND` para no filtrar su existencia.
- El cambio de rol se aplica en la siguiente petición aunque el access token siga vigente.

Ocultar un botón en React no es una medida de seguridad. Las pruebas cubren accesos denegados, escalada de privilegios, cambios de rol inmediatos y aislamiento entre organizaciones.

El dashboard aplica permisos en el servidor: `organization.read` para el resumen, `reports.read` para métricas financieras y `users.read` para el conteo del equipo. El frontend oculta las secciones sin permiso, pero la API también devuelve `null` en lugar de datos restringidos.

El CRM aplica `customers.read`, `customers.write` y `customers.delete`. Un `EMPLOYEE` puede consultar clientes, pero no crearlos, editarlos ni desactivarlos. `DELETE` es una desactivación lógica: conserva el registro y sus pedidos, y la API comprueba la organización antes de modificar cualquier cliente.

La cuenta `demo@orbis.test` solo se crea cuando `SEED_DEMO_DATA=true`. No debe habilitarse en producción ni reutilizarse su contraseña en entornos reales.

## Validación y entrada

- Zod valida cuerpo, parámetros y consultas, con integración en OpenAPI.
- Límites de tamaño en solicitudes y archivos.
- Listas permitidas de tipos MIME.
- Consultas parametrizadas mediante Prisma.
- Sin concatenación de SQL con datos del usuario.

## Protección de la API

- Helmet para cabeceras HTTP.
- CORS restringido a orígenes configurados.
- Rate limiting global y específico.
- Límite de tiempo y tamaño de peticiones.
- Manejo centralizado de errores.
- Logs estructurados sin contraseñas, tokens ni datos sensibles.

## Secretos y configuración

- `.env` no se versiona.
- `.env.example` solo contiene valores de desarrollo.
- Producción usa un gestor de secretos.
- Los secretos se validan al arrancar.
- `JWT_SECRET` es obligatorio y debe ser único en producción.
- Las claves se rotan sin recompilar la aplicación.

## Registro y auditoría

Se registra la acción, el actor, la organización, la entidad y el resultado. No se registra:

- Contraseñas.
- Tokens de acceso o refresh.
- Cabeceras de autorización.
- Contenido de documentos privados.
- Datos completos de tarjetas o pagos.

## Mensajería E2EE

No forma parte del alcance inicial. Si se incorpora:

- No se diseñará un protocolo criptográfico propio.
- Se evaluará una librería auditada y su licencia.
- El servidor almacenará ciphertext, no contenido legible.
- La gestión de claves por dispositivo, verificación de identidad y recuperación serán requisitos de primer nivel.
- Los metadatos seguirán siendo visibles para el servidor salvo que se diseñe explícitamente lo contrario.
- El propietario de la organización no podrá auditar el contenido, solo los metadatos.

## Pruebas de seguridad

- Aislamiento entre organizaciones.
- Escalada de privilegios.
- Acceso a recursos ajenos.
- Tokens expirados, revocados o reutilizados.
- Validación de entradas malformadas.
- Rate limiting.
- Filtración de datos en respuestas de error.
