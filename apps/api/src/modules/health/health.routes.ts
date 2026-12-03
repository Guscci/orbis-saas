import type { ApiHealth } from "@orbis/shared";
import { API_VERSION } from "@orbis/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("orbis-api"),
  version: z.string(),
  timestamp: z.iso.datetime(),
});

export async function healthRoutes(app: FastifyInstance) {
  const server = app.withTypeProvider<ZodTypeProvider>();

  server.get(
    "/health",
    {
      schema: {
        tags: ["system"],
        summary: "API health check",
        response: {
          200: healthResponseSchema,
        },
      },
    },
    async (): Promise<ApiHealth> => ({
      status: "ok",
      service: "orbis-api",
      version: API_VERSION,
      timestamp: new Date().toISOString(),
    }),
  );
}
