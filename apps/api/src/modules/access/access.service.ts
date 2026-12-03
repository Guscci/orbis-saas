import type {
  PermissionListResponse,
  PermissionSummary,
  RoleDetails,
  RoleListResponse,
  TeamMember,
  TeamMemberListResponse,
  UserRole,
} from "@orbis/shared";
import type { Prisma } from "../../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { AuthContext } from "../auth/auth.types";

const roleOrder = new Map<string, number>(
  (["OWNER", "ADMIN", "MANAGER", "EMPLOYEE"] satisfies UserRole[]).map((slug, index) => [
    slug,
    index,
  ]),
);

const roleWithPermissions = {
  permissions: {
    include: {
      permission: true,
    },
  },
} satisfies Prisma.RoleInclude;

const membershipWithUser = {
  user: true,
  role: true,
} satisfies Prisma.MembershipInclude;

type RoleWithPermissions = Prisma.RoleGetPayload<{ include: typeof roleWithPermissions }>;
type MembershipWithUser = Prisma.MembershipGetPayload<{ include: typeof membershipWithUser }>;

function toPermissionSummary(
  permission: RoleWithPermissions["permissions"][number]["permission"],
): PermissionSummary {
  return {
    id: permission.id,
    name: permission.name,
    slug: permission.slug,
    module: permission.module,
    description: permission.description,
  };
}

function isRoleAssignable(role: RoleWithPermissions, actor: AuthContext): boolean {
  if (role.slug === "OWNER" && actor.roleSlug !== "OWNER") {
    return false;
  }

  const actorPermissions = new Set(actor.permissions);

  return role.permissions.every(({ permission }) => actorPermissions.has(permission.slug));
}

function toRoleDetails(role: RoleWithPermissions, actor: AuthContext): RoleDetails {
  return {
    id: role.id,
    name: role.name,
    slug: role.slug,
    description: role.description,
    isSystem: role.isSystem,
    isAssignable: isRoleAssignable(role, actor),
    permissions: role.permissions
      .map(({ permission }) => toPermissionSummary(permission))
      .sort(
        (left, right) =>
          left.module.localeCompare(right.module) || left.slug.localeCompare(right.slug),
      ),
  };
}

function toTeamMember(membership: MembershipWithUser, currentUserId: string): TeamMember {
  return {
    id: membership.id,
    user: {
      id: membership.user.id,
      email: membership.user.email,
      name: membership.user.name,
      emailVerifiedAt: membership.user.emailVerifiedAt?.toISOString() ?? null,
    },
    role: {
      id: membership.role.id,
      name: membership.role.name,
      slug: membership.role.slug,
    },
    status: membership.status,
    joinedAt: membership.joinedAt.toISOString(),
    isSelf: membership.userId === currentUserId,
  };
}

export async function listPermissions(): Promise<PermissionListResponse> {
  const permissions = await prisma.permission.findMany({
    orderBy: [{ module: "asc" }, { slug: "asc" }],
  });

  return {
    items: permissions.map(toPermissionSummary),
  };
}

export async function listRoles(actor: AuthContext): Promise<RoleListResponse> {
  const roles = await prisma.role.findMany({
    include: roleWithPermissions,
  });

  roles.sort(
    (left, right) =>
      (roleOrder.get(left.slug) ?? Number.MAX_SAFE_INTEGER) -
        (roleOrder.get(right.slug) ?? Number.MAX_SAFE_INTEGER) ||
      left.name.localeCompare(right.name),
  );

  return {
    items: roles.map((role) => toRoleDetails(role, actor)),
  };
}

export async function listTeamMembers(actor: AuthContext): Promise<TeamMemberListResponse> {
  const memberships = await prisma.membership.findMany({
    where: { organizationId: actor.organizationId },
    include: membershipWithUser,
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
  });

  return {
    items: memberships.map((membership) => toTeamMember(membership, actor.userId)),
  };
}

export async function updateMemberRole(input: {
  actor: AuthContext;
  membershipId: string;
  roleId: string;
}): Promise<TeamMember> {
  const membership = await prisma.membership.findFirst({
    where: {
      id: input.membershipId,
      organizationId: input.actor.organizationId,
    },
    include: membershipWithUser,
  });

  if (!membership) {
    throw new AppError(404, "MEMBERSHIP_NOT_FOUND", "Miembro no encontrado.");
  }

  const role = await prisma.role.findUnique({
    where: { id: input.roleId },
    include: roleWithPermissions,
  });

  if (!role) {
    throw new AppError(404, "ROLE_NOT_FOUND", "Rol no encontrado.");
  }

  if (membership.userId === input.actor.userId) {
    throw new AppError(409, "CANNOT_CHANGE_OWN_ROLE", "No puedes cambiar tu propio rol.");
  }

  if (membership.role.slug === "OWNER" && input.actor.roleSlug !== "OWNER") {
    throw new AppError(
      403,
      "ROLE_ASSIGNMENT_DENIED",
      "Solo un OWNER puede modificar a otro OWNER.",
    );
  }

  if (role.slug === "OWNER" && input.actor.roleSlug !== "OWNER") {
    throw new AppError(403, "ROLE_ASSIGNMENT_DENIED", "Solo un OWNER puede asignar el rol OWNER.");
  }

  const actorPermissions = new Set(input.actor.permissions);
  const hasExcessPermissions = role.permissions.some(
    ({ permission }) => !actorPermissions.has(permission.slug),
  );

  if (hasExcessPermissions) {
    throw new AppError(
      403,
      "ROLE_ESCALATION_DENIED",
      "No puedes asignar un rol con permisos que no tienes.",
    );
  }

  if (membership.roleId === role.id) {
    return toTeamMember(membership, input.actor.userId);
  }

  const updated = await prisma.membership.update({
    where: { id: membership.id },
    data: { roleId: role.id },
    include: membershipWithUser,
  });

  return toTeamMember(updated, input.actor.userId);
}
