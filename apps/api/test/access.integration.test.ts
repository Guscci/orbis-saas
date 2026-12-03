import { randomUUID } from "node:crypto";
import type {
  ApiErrorPayload,
  AuthSession,
  AuthTokenResponse,
  PermissionListResponse,
  RoleListResponse,
  TeamMember,
  TeamMemberListResponse,
} from "@orbis/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { prisma } from "../src/lib/prisma";

const describeWithDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;

let app: FastifyInstance;
const createdOrganizationIds: string[] = [];
const createdUserIds: string[] = [];

interface RegisteredUser {
  body: AuthTokenResponse;
  email: string;
  password: string;
}

interface TeamFixture {
  ownerUserId: string;
  ownerToken: string;
  adminToken: string;
  managerToken: string;
  employeeToken: string;
  ownerMembershipId: string;
  adminMembershipId: string;
  managerMembershipId: string;
  employeeMembershipId: string;
  roleIds: Record<string, string>;
}

let fixture: TeamFixture;

function authHeaders(accessToken: string) {
  return { authorization: `Bearer ${accessToken}` };
}

async function registerUser(label: string): Promise<RegisteredUser> {
  const suffix = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
  const email = `${label}-${suffix}@orbis.test`;
  const password = "CorrectHorseBatteryStaple!";
  const response = await app.inject({
    method: "POST",
    url: "/v1/auth/register",
    payload: {
      name: `Test ${label}`,
      email,
      password,
      organizationName: `Test Org ${suffix}`,
    },
  });

  expect(response.statusCode).toBe(201);
  const body = response.json<AuthTokenResponse>();
  createdOrganizationIds.push(body.organization.id);
  createdUserIds.push(body.user.id);

  return { body, email, password };
}

async function loginToOrganization(
  user: RegisteredUser,
  organizationId: string,
): Promise<AuthTokenResponse> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/auth/login",
    payload: {
      email: user.email,
      password: user.password,
      organizationId,
    },
  });

  expect(response.statusCode).toBe(200);
  return response.json<AuthTokenResponse>();
}

async function createMembership(input: {
  organizationId: string;
  userId: string;
  roleId: string;
}): Promise<string> {
  const membership = await prisma.membership.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId,
      roleId: input.roleId,
    },
    select: { id: true },
  });

  return membership.id;
}

describeWithDatabase("roles, permissions and team access", () => {
  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    const [owner, admin, manager, employee] = await Promise.all([
      registerUser("access-owner"),
      registerUser("access-admin"),
      registerUser("access-manager"),
      registerUser("access-employee"),
    ]);

    const roles = await prisma.role.findMany({
      where: { slug: { in: ["OWNER", "ADMIN", "MANAGER", "EMPLOYEE"] } },
      select: { id: true, slug: true },
    });
    const roleIds = Object.fromEntries(roles.map((role) => [role.slug, role.id]));

    const organizationId = owner.body.organization.id;
    const ownerMembership = await prisma.membership.findFirstOrThrow({
      where: { organizationId, userId: owner.body.user.id },
      select: { id: true },
    });
    const adminMembershipId = await createMembership({
      organizationId,
      userId: admin.body.user.id,
      roleId: roleIds.ADMIN!,
    });
    const managerMembershipId = await createMembership({
      organizationId,
      userId: manager.body.user.id,
      roleId: roleIds.MANAGER!,
    });
    const employeeMembershipId = await createMembership({
      organizationId,
      userId: employee.body.user.id,
      roleId: roleIds.EMPLOYEE!,
    });

    const [adminLogin, managerLogin, employeeLogin] = await Promise.all([
      loginToOrganization(admin, organizationId),
      loginToOrganization(manager, organizationId),
      loginToOrganization(employee, organizationId),
    ]);

    fixture = {
      ownerUserId: owner.body.user.id,
      ownerToken: owner.body.accessToken,
      adminToken: adminLogin.accessToken,
      managerToken: managerLogin.accessToken,
      employeeToken: employeeLogin.accessToken,
      ownerMembershipId: ownerMembership.id,
      adminMembershipId,
      managerMembershipId,
      employeeMembershipId,
      roleIds,
    };
  });

  afterAll(async () => {
    if (createdOrganizationIds.length > 0) {
      await prisma.organization.deleteMany({
        where: { id: { in: createdOrganizationIds } },
      });
    }

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }

    await app?.close();
    await prisma.$disconnect();
  });

  it("lists the permission catalog and roles with assignability", async () => {
    const permissionsResponse = await app.inject({
      method: "GET",
      url: "/v1/permissions",
      headers: authHeaders(fixture.ownerToken),
    });

    expect(permissionsResponse.statusCode).toBe(200);
    const permissions = permissionsResponse.json<PermissionListResponse>();
    expect(permissions.items).toHaveLength(30);
    expect(permissions.items.some((permission) => permission.slug === "users.manage")).toBe(true);

    const ownerRolesResponse = await app.inject({
      method: "GET",
      url: "/v1/roles",
      headers: authHeaders(fixture.ownerToken),
    });

    expect(ownerRolesResponse.statusCode).toBe(200);
    const ownerRoles = ownerRolesResponse.json<RoleListResponse>();
    expect(ownerRoles.items.map((role) => role.slug)).toEqual([
      "OWNER",
      "ADMIN",
      "MANAGER",
      "EMPLOYEE",
    ]);
    expect(ownerRoles.items.find((role) => role.slug === "OWNER")?.permissions).toHaveLength(30);
    expect(ownerRoles.items.find((role) => role.slug === "OWNER")?.isAssignable).toBe(true);

    const adminRolesResponse = await app.inject({
      method: "GET",
      url: "/v1/roles",
      headers: authHeaders(fixture.adminToken),
    });

    expect(adminRolesResponse.statusCode).toBe(200);
    const adminRoles = adminRolesResponse.json<RoleListResponse>();
    expect(adminRoles.items.find((role) => role.slug === "OWNER")?.isAssignable).toBe(false);
    expect(adminRoles.items.find((role) => role.slug === "MANAGER")?.isAssignable).toBe(true);
  });

  it("enforces read permissions for the team and role catalog", async () => {
    const ownerTeamResponse = await app.inject({
      method: "GET",
      url: "/v1/team",
      headers: authHeaders(fixture.ownerToken),
    });

    expect(ownerTeamResponse.statusCode).toBe(200);
    const team = ownerTeamResponse.json<TeamMemberListResponse>();
    expect(team.items).toHaveLength(4);
    expect(team.items.find((member) => member.isSelf)?.user.id).toBe(fixture.ownerUserId);

    const managerTeamResponse = await app.inject({
      method: "GET",
      url: "/v1/team",
      headers: authHeaders(fixture.managerToken),
    });
    expect(managerTeamResponse.statusCode).toBe(200);

    const employeeTeamResponse = await app.inject({
      method: "GET",
      url: "/v1/team",
      headers: authHeaders(fixture.employeeToken),
    });
    expect(employeeTeamResponse.statusCode).toBe(403);
    expect(employeeTeamResponse.json<ApiErrorPayload>().error.code).toBe("PERMISSION_DENIED");

    const managerRolesResponse = await app.inject({
      method: "GET",
      url: "/v1/roles",
      headers: authHeaders(fixture.managerToken),
    });
    expect(managerRolesResponse.statusCode).toBe(403);
    expect(managerRolesResponse.json<ApiErrorPayload>().error.code).toBe("PERMISSION_DENIED");

    const employeeSession = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(fixture.employeeToken),
    });
    expect(employeeSession.statusCode).toBe(200);
    expect(employeeSession.json<AuthSession>().role.slug).toBe("EMPLOYEE");
  });

  it("updates a member role and applies permissions without reissuing the access token", async () => {
    const updateResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.employeeMembershipId}/role`,
      headers: authHeaders(fixture.adminToken),
      payload: { roleId: fixture.roleIds.MANAGER },
    });

    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.json<TeamMember>().role.slug).toBe("MANAGER");

    const promotedSession = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(fixture.employeeToken),
    });

    expect(promotedSession.statusCode).toBe(200);
    const promoted = promotedSession.json<AuthSession>();
    expect(promoted.role.slug).toBe("MANAGER");
    expect(promoted.permissions).toContain("users.read");
    expect(promoted.permissions).not.toContain("users.manage");

    const promotedTeamResponse = await app.inject({
      method: "GET",
      url: "/v1/team",
      headers: authHeaders(fixture.employeeToken),
    });
    expect(promotedTeamResponse.statusCode).toBe(200);

    const demoteResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.employeeMembershipId}/role`,
      headers: authHeaders(fixture.ownerToken),
      payload: { roleId: fixture.roleIds.EMPLOYEE },
    });
    expect(demoteResponse.statusCode).toBe(200);

    const demotedTeamResponse = await app.inject({
      method: "GET",
      url: "/v1/team",
      headers: authHeaders(fixture.employeeToken),
    });
    expect(demotedTeamResponse.statusCode).toBe(403);
    expect(demotedTeamResponse.json<ApiErrorPayload>().error.code).toBe("PERMISSION_DENIED");
  });

  it("blocks privilege escalation, OWNER changes and self role changes", async () => {
    const assignOwnerResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.managerMembershipId}/role`,
      headers: authHeaders(fixture.adminToken),
      payload: { roleId: fixture.roleIds.OWNER },
    });

    expect(assignOwnerResponse.statusCode).toBe(403);
    expect(assignOwnerResponse.json<ApiErrorPayload>().error.code).toBe("ROLE_ASSIGNMENT_DENIED");

    const modifyOwnerResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.ownerMembershipId}/role`,
      headers: authHeaders(fixture.adminToken),
      payload: { roleId: fixture.roleIds.MANAGER },
    });

    expect(modifyOwnerResponse.statusCode).toBe(403);
    expect(modifyOwnerResponse.json<ApiErrorPayload>().error.code).toBe("ROLE_ASSIGNMENT_DENIED");

    const selfChangeResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.ownerMembershipId}/role`,
      headers: authHeaders(fixture.ownerToken),
      payload: { roleId: fixture.roleIds.ADMIN },
    });

    expect(selfChangeResponse.statusCode).toBe(409);
    expect(selfChangeResponse.json<ApiErrorPayload>().error.code).toBe("CANNOT_CHANGE_OWN_ROLE");

    const managerChangeResponse = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.employeeMembershipId}/role`,
      headers: authHeaders(fixture.managerToken),
      payload: { roleId: fixture.roleIds.EMPLOYEE },
    });

    expect(managerChangeResponse.statusCode).toBe(403);
    expect(managerChangeResponse.json<ApiErrorPayload>().error.code).toBe("PERMISSION_DENIED");
  });

  it("does not allow changing memberships from another organization", async () => {
    const otherOwner = await registerUser("access-other");
    const otherMembership = await prisma.membership.findFirstOrThrow({
      where: {
        organizationId: otherOwner.body.organization.id,
        userId: otherOwner.body.user.id,
      },
      select: { id: true },
    });

    const response = await app.inject({
      method: "PATCH",
      url: `/v1/team/${otherMembership.id}/role`,
      headers: authHeaders(fixture.ownerToken),
      payload: { roleId: fixture.roleIds.EMPLOYEE },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json<ApiErrorPayload>().error.code).toBe("MEMBERSHIP_NOT_FOUND");
  });

  it("returns a clear error for an unknown role", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/v1/team/${fixture.managerMembershipId}/role`,
      headers: authHeaders(fixture.ownerToken),
      payload: { roleId: randomUUID() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json<ApiErrorPayload>().error.code).toBe("ROLE_NOT_FOUND");
  });
});
