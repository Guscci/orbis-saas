import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { requirePermission } from "../../lib/authz";
import { errorResponses } from "../../lib/schemas";
import { authenticate, getAuthContext } from "../auth/auth.guard";
import {
  membershipParamsSchema,
  permissionListResponseSchema,
  roleListResponseSchema,
  teamMemberListResponseSchema,
  teamMemberSchema,
  updateMemberRoleBodySchema,
} from "./access.schemas";
import { listPermissions, listRoles, listTeamMembers, updateMemberRole } from "./access.service";

export async function accessRoutes(app: FastifyInstance) {
  const server = app.withTypeProvider<ZodTypeProvider>();

  server.get(
    "/permissions",
    {
      preHandler: [authenticate, requirePermission("roles.read")],
      schema: {
        tags: ["access"],
        summary: "List the permission catalog",
        security: [{ bearerAuth: [] }],
        response: {
          200: permissionListResponseSchema,
          ...errorResponses,
        },
      },
    },
    async () => listPermissions(),
  );

  server.get(
    "/roles",
    {
      preHandler: [authenticate, requirePermission("roles.read")],
      schema: {
        tags: ["access"],
        summary: "List roles and their permissions",
        security: [{ bearerAuth: [] }],
        response: {
          200: roleListResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request) => listRoles(getAuthContext(request)),
  );

  server.get(
    "/team",
    {
      preHandler: [authenticate, requirePermission("users.read")],
      schema: {
        tags: ["access"],
        summary: "List memberships in the active organization",
        security: [{ bearerAuth: [] }],
        response: {
          200: teamMemberListResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request) => listTeamMembers(getAuthContext(request)),
  );

  server.patch(
    "/team/:membershipId/role",
    {
      preHandler: [authenticate, requirePermission("users.manage")],
      config: {
        rateLimit: { max: 30, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["access"],
        summary: "Change the role of an organization member",
        security: [{ bearerAuth: [] }],
        params: membershipParamsSchema,
        body: updateMemberRoleBodySchema,
        response: {
          200: teamMemberSchema,
          ...errorResponses,
        },
      },
    },
    async (request) =>
      updateMemberRole({
        actor: getAuthContext(request),
        membershipId: request.params.membershipId,
        roleId: request.body.roleId,
      }),
  );
}
