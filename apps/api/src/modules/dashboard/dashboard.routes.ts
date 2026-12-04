import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { requirePermission } from "../../lib/authz";
import { errorResponses } from "../../lib/schemas";
import { authenticate, getAuthContext } from "../auth/auth.guard";
import { dashboardSummarySchema } from "./dashboard.schemas";
import { getDashboardSummary } from "./dashboard.service";

export async function dashboardRoutes(app: FastifyInstance) {
  const server = app.withTypeProvider<ZodTypeProvider>();

  server.get(
    "/dashboard/summary",
    {
      preHandler: [authenticate, requirePermission("organization.read")],
      schema: {
        tags: ["dashboard"],
        summary: "Get the organization dashboard summary",
        security: [{ bearerAuth: [] }],
        response: {
          200: dashboardSummarySchema,
          ...errorResponses,
        },
      },
    },
    async (request) => getDashboardSummary(getAuthContext(request)),
  );
}
