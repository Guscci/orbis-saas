import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../lib/authz";
import { errorResponses } from "../../lib/schemas";
import { authenticate, getAuthContext } from "../auth/auth.guard";
import {
  createCustomerBodySchema,
  customerListQuerySchema,
  customerListResponseSchema,
  customerParamsSchema,
  customerSchema,
  updateCustomerBodySchema,
} from "./customers.schemas";
import {
  createCustomer,
  deactivateCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from "./customers.service";

export async function customerRoutes(app: FastifyInstance) {
  const server = app.withTypeProvider<ZodTypeProvider>();

  server.get(
    "/customers",
    {
      preHandler: [authenticate, requirePermission("customers.read")],
      schema: {
        tags: ["customers"],
        summary: "List customers in the active organization",
        security: [{ bearerAuth: [] }],
        querystring: customerListQuerySchema,
        response: {
          200: customerListResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request) => listCustomers(getAuthContext(request), request.query),
  );

  server.get(
    "/customers/:customerId",
    {
      preHandler: [authenticate, requirePermission("customers.read")],
      schema: {
        tags: ["customers"],
        summary: "Get a customer",
        security: [{ bearerAuth: [] }],
        params: customerParamsSchema,
        response: {
          200: customerSchema,
          ...errorResponses,
        },
      },
    },
    async (request) => getCustomer(getAuthContext(request), request.params.customerId),
  );

  server.post(
    "/customers",
    {
      preHandler: [authenticate, requirePermission("customers.write")],
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["customers"],
        summary: "Create a customer",
        security: [{ bearerAuth: [] }],
        body: createCustomerBodySchema,
        response: {
          201: customerSchema,
          ...errorResponses,
        },
      },
    },
    async (request, reply) => {
      const customer = await createCustomer(getAuthContext(request), request.body);
      reply.code(201);
      return customer;
    },
  );

  server.patch(
    "/customers/:customerId",
    {
      preHandler: [authenticate, requirePermission("customers.write")],
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["customers"],
        summary: "Update a customer",
        security: [{ bearerAuth: [] }],
        params: customerParamsSchema,
        body: updateCustomerBodySchema,
        response: {
          200: customerSchema,
          ...errorResponses,
        },
      },
    },
    async (request) =>
      updateCustomer(getAuthContext(request), request.params.customerId, request.body),
  );

  server.delete(
    "/customers/:customerId",
    {
      preHandler: [authenticate, requirePermission("customers.delete")],
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["customers"],
        summary: "Deactivate a customer",
        security: [{ bearerAuth: [] }],
        params: customerParamsSchema,
        response: {
          204: z.void(),
          ...errorResponses,
        },
      },
    },
    async (request, reply) => {
      await deactivateCustomer(getAuthContext(request), request.params.customerId);
      return reply.code(204).send();
    },
  );
}
