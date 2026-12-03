import type { AuthSession, AuthTokenResponse } from "@orbis/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { AppError } from "../../lib/errors";
import { clearRefreshCookie, getRefreshCookie, setRefreshCookie } from "../../lib/cookies";
import { errorResponseSchema, errorResponses } from "../../lib/schemas";
import { signAccessToken } from "../../lib/tokens";
import { authenticate, getAuthContext } from "./auth.guard";
import {
  authTokenResponseSchema,
  loginBodySchema,
  registerBodySchema,
  switchOrganizationBodySchema,
} from "./auth.schemas";
import {
  getSession,
  login,
  logout,
  register,
  rotateRefreshToken,
  switchOrganization,
} from "./auth.service";

function requestMetadata(request: FastifyRequest) {
  const userAgent = request.headers["user-agent"];

  return {
    userAgent: typeof userAgent === "string" ? userAgent : undefined,
    ipAddress: request.ip,
  };
}

async function createTokenResponse(input: {
  session: AuthSession;
  familyId: string;
}): Promise<AuthTokenResponse> {
  const accessToken = await signAccessToken({
    userId: input.session.user.id,
    organizationId: input.session.organization.id,
    familyId: input.familyId,
  });

  return {
    ...input.session,
    accessToken: accessToken.token,
    accessTokenExpiresAt: accessToken.expiresAt,
  };
}

export async function authRoutes(app: FastifyInstance) {
  const server = app.withTypeProvider<ZodTypeProvider>();

  server.post(
    "/register",
    {
      config: {
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["auth"],
        summary: "Register a user and create an organization",
        body: registerBodySchema,
        response: {
          201: authTokenResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request, reply) => {
      const result = await register(request.body, requestMetadata(request));
      const response = await createTokenResponse(result);

      setRefreshCookie(reply, result.refreshToken, result.refreshTokenExpiresAt);
      reply.code(201);
      return response;
    },
  );

  server.post(
    "/login",
    {
      config: {
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["auth"],
        summary: "Authenticate with email and password",
        body: loginBodySchema,
        response: {
          200: authTokenResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request, reply) => {
      const result = await login(request.body, requestMetadata(request));
      const response = await createTokenResponse(result);

      setRefreshCookie(reply, result.refreshToken, result.refreshTokenExpiresAt);
      return response;
    },
  );

  server.post(
    "/refresh",
    {
      config: {
        rateLimit: { max: 30, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["auth"],
        summary: "Rotate the refresh token and issue a new access token",
        response: {
          200: authTokenResponseSchema,
          ...errorResponses,
        },
      },
    },
    async (request, reply) => {
      const refreshToken = getRefreshCookie(request);

      if (!refreshToken) {
        throw new AppError(401, "MISSING_REFRESH_TOKEN", "No hay una sesión activa.");
      }

      try {
        const result = await rotateRefreshToken(refreshToken, requestMetadata(request));
        const response = await createTokenResponse(result);

        setRefreshCookie(reply, result.refreshToken, result.refreshTokenExpiresAt);
        return response;
      } catch (error) {
        if (error instanceof AppError && error.statusCode < 500) {
          clearRefreshCookie(reply);
        }

        throw error;
      }
    },
  );

  server.post(
    "/logout",
    {
      config: {
        rateLimit: { max: 30, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["auth"],
        summary: "Revoke the current session",
        response: {
          204: z.void(),
          401: errorResponseSchema,
          429: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await logout(getRefreshCookie(request));
      clearRefreshCookie(reply);
      return reply.code(204).send();
    },
  );

  server.get(
    "/me",
    {
      preHandler: authenticate,
      schema: {
        tags: ["auth"],
        summary: "Get the authenticated user and organization context",
        security: [{ bearerAuth: [] }],
        response: {
          200: authTokenResponseSchema.omit({ accessToken: true, accessTokenExpiresAt: true }),
          401: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const auth = getAuthContext(request);
      return getSession(auth.userId, auth.organizationId);
    },
  );

  server.post(
    "/switch-organization",
    {
      preHandler: authenticate,
      config: {
        rateLimit: { max: 20, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["auth"],
        summary: "Switch the active organization for the current session",
        security: [{ bearerAuth: [] }],
        body: switchOrganizationBodySchema,
        response: {
          200: authTokenResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          429: errorResponseSchema,
          500: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const auth = getAuthContext(request);
      const result = await switchOrganization({
        userId: auth.userId,
        familyId: auth.familyId,
        organizationId: request.body.organizationId,
      });

      return createTokenResponse(result);
    },
  );
}
