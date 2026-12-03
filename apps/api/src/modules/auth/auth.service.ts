import { randomBytes } from "node:crypto";
import type { AuthOrganization, AuthRole, AuthSession, AuthUser } from "@orbis/shared";
import type { Prisma, User } from "../../../generated/prisma/client";
import { refreshTokenTtlMs } from "../../config/env";
import { AppError } from "../../lib/errors";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { createRefreshFamilyId, createRefreshTokenValue, hashRefreshToken } from "../../lib/tokens";

interface RequestMetadata {
  userAgent?: string;
  ipAddress?: string;
}

interface SessionResult {
  session: AuthSession;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  familyId: string;
}

interface SwitchResult {
  session: AuthSession;
  familyId: string;
}

const membershipInclude = {
  organization: true,
  role: {
    include: {
      permissions: {
        include: {
          permission: true,
        },
      },
    },
  },
} satisfies Prisma.MembershipInclude;

type MembershipDetails = Prisma.MembershipGetPayload<{ include: typeof membershipInclude }>;

class RefreshRotationRaceError extends Error {}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  organizationName: string;
}

export interface LoginInput {
  email: string;
  password: string;
  organizationId?: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function slugify(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);

  return slug || "organizacion";
}

function truncate(value: string | undefined, maxLength: number): string | null {
  return value ? value.slice(0, maxLength) : null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
  };
}

function toAuthOrganization(organization: MembershipDetails["organization"]): AuthOrganization {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    currency: organization.currency,
    timezone: organization.timezone,
    taxRate: organization.taxRate.toString(),
  };
}

function toAuthRole(role: MembershipDetails["role"]): AuthRole {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
  };
}

function buildSession(
  user: User,
  memberships: MembershipDetails[],
  organizationId: string,
): AuthSession {
  const current = memberships.find((membership) => membership.organizationId === organizationId);

  if (!current) {
    throw new AppError(403, "ORGANIZATION_ACCESS_DENIED", "No tienes acceso a esta organización.");
  }

  return {
    user: toAuthUser(user),
    organization: toAuthOrganization(current.organization),
    role: toAuthRole(current.role),
    permissions: current.role.permissions
      .map((rolePermission) => rolePermission.permission.slug)
      .sort(),
    organizations: memberships.map((membership) => ({
      id: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      role: toAuthRole(membership.role),
    })),
  };
}

function findActiveMemberships(userId: string): Promise<MembershipDetails[]> {
  return prisma.membership.findMany({
    where: {
      userId,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    },
    include: membershipInclude,
    orderBy: { joinedAt: "asc" },
  });
}

async function uniqueOrganizationSlug(name: string): Promise<string> {
  const base = slugify(name);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${randomBytes(3).toString("hex")}`;
    const existing = await prisma.organization.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }
  }

  return `${base}-${randomBytes(4).toString("hex")}`;
}

async function persistRefreshToken(input: {
  userId: string;
  organizationId: string;
  familyId?: string;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ rawToken: string; familyId: string; expiresAt: Date }> {
  const rawToken = createRefreshTokenValue();
  const familyId = input.familyId ?? createRefreshFamilyId();
  const expiresAt = new Date(Date.now() + refreshTokenTtlMs);

  await prisma.refreshToken.create({
    data: {
      userId: input.userId,
      organizationId: input.organizationId,
      tokenHash: hashRefreshToken(rawToken),
      familyId,
      expiresAt,
      userAgent: truncate(input.userAgent, 255),
      ipAddress: truncate(input.ipAddress, 45),
    },
  });

  return { rawToken, familyId, expiresAt };
}

async function revokeRefreshFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function register(
  input: RegisterInput,
  metadata: RequestMetadata,
): Promise<SessionResult> {
  const email = normalizeEmail(input.email);
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "Ya existe una cuenta con este correo.");
  }

  const ownerRole = await prisma.role.findUnique({
    where: { slug: "OWNER" },
    select: { id: true },
  });

  if (!ownerRole) {
    throw new AppError(
      503,
      "SYSTEM_NOT_READY",
      "La plataforma no está configurada. Contacta al administrador.",
    );
  }

  const passwordHash = await hashPassword(input.password);
  const slug = await uniqueOrganizationSlug(input.organizationName);
  const organizationName = input.organizationName.trim();
  const now = new Date();

  let createdUser: User;
  let organizationId: string;

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          name: input.name.trim(),
          email,
          passwordHash,
          lastLoginAt: now,
        },
      });

      const organization = await transaction.organization.create({
        data: {
          name: organizationName,
          slug,
        },
      });

      await transaction.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          roleId: ownerRole.id,
        },
      });

      return { user, organization };
    });

    createdUser = result.user;
    organizationId = result.organization.id;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "REGISTRATION_CONFLICT",
        "El correo o el nombre de la organización ya están en uso.",
      );
    }

    throw error;
  }

  const memberships = await findActiveMemberships(createdUser.id);
  const session = buildSession(createdUser, memberships, organizationId);
  const refresh = await persistRefreshToken({
    userId: createdUser.id,
    organizationId,
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
  });

  return {
    session,
    refreshToken: refresh.rawToken,
    refreshTokenExpiresAt: refresh.expiresAt,
    familyId: refresh.familyId,
  };
}

export async function login(input: LoginInput, metadata: RequestMetadata): Promise<SessionResult> {
  const email = normalizeEmail(input.email);
  const user = await prisma.user.findUnique({ where: { email } });
  const passwordMatches = await verifyPassword(
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    input.password,
  );

  if (!user || !passwordMatches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
  }

  if (user.status !== "ACTIVE") {
    throw new AppError(403, "ACCOUNT_INACTIVE", "La cuenta no está activa.");
  }

  const memberships = await findActiveMemberships(user.id);

  if (memberships.length === 0) {
    throw new AppError(
      403,
      "NO_ACTIVE_ORGANIZATION",
      "No tienes acceso a ninguna organización activa.",
    );
  }

  const selected = input.organizationId
    ? memberships.find((membership) => membership.organizationId === input.organizationId)
    : memberships[0];

  if (!selected) {
    throw new AppError(403, "ORGANIZATION_ACCESS_DENIED", "No tienes acceso a esta organización.");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const session = buildSession(user, memberships, selected.organizationId);
  const refresh = await persistRefreshToken({
    userId: user.id,
    organizationId: selected.organizationId,
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
  });

  return {
    session,
    refreshToken: refresh.rawToken,
    refreshTokenExpiresAt: refresh.expiresAt,
    familyId: refresh.familyId,
  };
}

export async function rotateRefreshToken(
  rawToken: string,
  metadata: RequestMetadata,
): Promise<SessionResult> {
  const tokenHash = hashRefreshToken(rawToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Sesión inválida o expirada.");
  }

  if (existing.revokedAt) {
    await revokeRefreshFamily(existing.familyId);
    throw new AppError(401, "REFRESH_TOKEN_REUSED", "La sesión fue invalidada por seguridad.");
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    await revokeRefreshFamily(existing.familyId);
    throw new AppError(401, "REFRESH_TOKEN_EXPIRED", "La sesión expiró. Inicia sesión de nuevo.");
  }

  if (existing.user.status !== "ACTIVE") {
    await revokeRefreshFamily(existing.familyId);
    throw new AppError(403, "ACCOUNT_INACTIVE", "La cuenta no está activa.");
  }

  if (!existing.organizationId) {
    await revokeRefreshFamily(existing.familyId);
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Sesión inválida o expirada.");
  }

  const memberships = await findActiveMemberships(existing.userId);
  const currentMembership = memberships.find(
    (membership) => membership.organizationId === existing.organizationId,
  );

  if (!currentMembership) {
    await revokeRefreshFamily(existing.familyId);
    throw new AppError(403, "ORGANIZATION_ACCESS_DENIED", "No tienes acceso a esta organización.");
  }

  const newRawToken = createRefreshTokenValue();
  const expiresAt = new Date(Date.now() + refreshTokenTtlMs);

  try {
    await prisma.$transaction(async (transaction) => {
      const revoked = await transaction.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (revoked.count !== 1) {
        throw new RefreshRotationRaceError();
      }

      const replacement = await transaction.refreshToken.create({
        data: {
          userId: existing.userId,
          organizationId: existing.organizationId,
          tokenHash: hashRefreshToken(newRawToken),
          familyId: existing.familyId,
          expiresAt,
          userAgent: truncate(metadata.userAgent, 255),
          ipAddress: truncate(metadata.ipAddress, 45),
        },
      });

      await transaction.refreshToken.update({
        where: { id: existing.id },
        data: { replacedByTokenId: replacement.id },
      });
    });
  } catch (error) {
    if (error instanceof RefreshRotationRaceError) {
      await revokeRefreshFamily(existing.familyId);
      throw new AppError(401, "REFRESH_TOKEN_REUSED", "La sesión fue invalidada por seguridad.");
    }

    throw error;
  }

  return {
    session: buildSession(existing.user, memberships, existing.organizationId),
    refreshToken: newRawToken,
    refreshTokenExpiresAt: expiresAt,
    familyId: existing.familyId,
  };
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return;
  }

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    select: { familyId: true },
  });

  if (existing) {
    await revokeRefreshFamily(existing.familyId);
  }
}

export async function getSession(userId: string, organizationId: string): Promise<AuthSession> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    throw new AppError(401, "SESSION_REVOKED", "Sesión inválida o expirada.");
  }

  const memberships = await findActiveMemberships(user.id);
  return buildSession(user, memberships, organizationId);
}

export async function switchOrganization(input: {
  userId: string;
  familyId: string;
  organizationId: string;
}): Promise<SwitchResult> {
  const user = await prisma.user.findUnique({ where: { id: input.userId } });

  if (!user) {
    throw new AppError(401, "SESSION_REVOKED", "Sesión inválida o expirada.");
  }

  const memberships = await findActiveMemberships(user.id);
  const target = memberships.find(
    (membership) => membership.organizationId === input.organizationId,
  );

  if (!target) {
    throw new AppError(403, "ORGANIZATION_ACCESS_DENIED", "No tienes acceso a esta organización.");
  }

  const updated = await prisma.refreshToken.updateMany({
    where: {
      familyId: input.familyId,
      userId: input.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { organizationId: input.organizationId },
  });

  if (updated.count === 0) {
    throw new AppError(401, "SESSION_REVOKED", "Sesión inválida o expirada.");
  }

  return {
    session: buildSession(user, memberships, input.organizationId),
    familyId: input.familyId,
  };
}
