import type { FastifyRequest } from "fastify";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { verifyAccessToken } from "../../lib/tokens";
import type { AuthContext } from "./auth.types";

export async function authenticate(request: FastifyRequest): Promise<void> {
  const authorization = request.headers.authorization;

  if (!authorization) {
    throw new AppError(401, "MISSING_ACCESS_TOKEN", "Debes iniciar sesión.");
  }

  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new AppError(401, "INVALID_ACCESS_TOKEN", "Sesión inválida o expirada.");
  }

  const claims = await verifyAccessToken(token);

  const [session, membership] = await Promise.all([
    prisma.refreshToken.findFirst({
      where: {
        userId: claims.sub,
        familyId: claims.fid,
        organizationId: claims.org,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    }),
    prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: claims.org,
          userId: claims.sub,
        },
      },
      select: {
        id: true,
        status: true,
        role: {
          select: {
            slug: true,
            permissions: {
              select: {
                permission: { select: { slug: true } },
              },
            },
          },
        },
        user: { select: { status: true } },
        organization: { select: { status: true } },
      },
    }),
  ]);

  if (!session) {
    throw new AppError(401, "SESSION_REVOKED", "Sesión inválida o expirada.");
  }

  if (!membership) {
    throw new AppError(403, "ORGANIZATION_ACCESS_DENIED", "No tienes acceso a esta organización.");
  }

  if (membership.user.status !== "ACTIVE") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "La cuenta no está activa.");
  }

  if (membership.organization.status !== "ACTIVE") {
    throw new AppError(403, "ORGANIZATION_INACTIVE", "La organización no está activa.");
  }

  if (membership.status !== "ACTIVE") {
    throw new AppError(403, "MEMBERSHIP_INACTIVE", "Tu acceso a esta organización no está activo.");
  }

  request.auth = {
    userId: claims.sub,
    organizationId: claims.org,
    membershipId: membership.id,
    familyId: claims.fid,
    roleSlug: membership.role.slug,
    permissions: membership.role.permissions.map(({ permission }) => permission.slug).sort(),
  };
}

export function getAuthContext(request: FastifyRequest): AuthContext {
  if (!request.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Debes iniciar sesión.");
  }

  return request.auth;
}
