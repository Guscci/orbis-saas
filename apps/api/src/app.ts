import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify, { type FastifyInstance } from "fastify";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { allowedOrigins, env, trustProxy } from "./config/env";
import { registerErrorHandling } from "./lib/errors";
import { accessRoutes } from "./modules/access/access.routes";
import { authRoutes } from "./modules/auth/auth.routes";
import { customerRoutes } from "./modules/customers/customers.routes";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes";
import "./modules/auth/auth.types";
import { healthRoutes } from "./modules/health/health.routes";

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : { level: env.LOG_LEVEL },
    trustProxy,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  await app.register(cookie);
  app.decorateRequest("auth", null);

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });

  await app.register(swagger, {
    openapi: {
      info: {
        title: "ORBIS API",
        description: "REST API for the ORBIS business management platform.",
        version: "0.1.0",
      },
      servers: [{ url: "http://localhost:3000", description: "Local development" }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUi, {
    routePrefix: "/docs",
  });

  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: "/v1/auth" });
  await app.register(accessRoutes, { prefix: "/v1" });
  await app.register(dashboardRoutes, { prefix: "/v1" });
  await app.register(customerRoutes, { prefix: "/v1" });

  return app;
}
