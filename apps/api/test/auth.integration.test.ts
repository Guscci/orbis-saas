import { randomUUID } from "node:crypto";
import type { OutgoingHttpHeaders } from "node:http";
import type { ApiErrorPayload, AuthSession, AuthTokenResponse } from "@orbis/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { signAccessToken } from "../src/lib/tokens";

const describeWithDatabase = process.env.TEST_DATABASE_URL ? describe : describe.skip;

let app: FastifyInstance;
const createdOrganizationIds: string[] = [];
const createdUserIds: string[] = [];

function getSetCookie(headers: OutgoingHttpHeaders): string {
  const setCookie = headers["set-cookie"];
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie;

  if (typeof first !== "string") {
    throw new Error("Expected a Set-Cookie header");
  }

  return first;
}

function extractCookie(headers: OutgoingHttpHeaders): string {
  const pair = getSetCookie(headers).split(";")[0];

  if (!pair) {
    throw new Error("Expected a cookie pair");
  }

  return pair;
}

function authHeaders(accessToken: string) {
  return { authorization: `Bearer ${accessToken}` };
}

async function registerUser(label: string) {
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

  return {
    body,
    email,
    password,
    refreshCookie: extractCookie(response.headers),
    setCookie: getSetCookie(response.headers),
  };
}

describeWithDatabase("authentication and tenancy", () => {
  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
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

  it("registers a user with an OWNER organization and issues a secure refresh cookie", async () => {
    const registration = await registerUser("register");
    const { body, setCookie } = registration;

    expect(body.user.email).toBe(registration.email);
    expect(body.role.slug).toBe("OWNER");
    expect(body.permissions).toContain("organization.read");
    expect(body.permissions).toContain("organization.delete");
    expect(body.organizations).toHaveLength(1);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
    expect(setCookie.toLowerCase()).toContain("path=/");

    const meResponse = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(body.accessToken),
    });

    expect(meResponse.statusCode).toBe(200);
    const session = meResponse.json<AuthSession>();
    expect(session.organization.id).toBe(body.organization.id);
    expect(session.user.id).toBe(body.user.id);
    expect(session.organizations).toHaveLength(1);
  });

  it("returns a validation error for malformed input", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: {
        name: "A",
        email: "not-an-email",
        password: "short",
        organizationName: "X",
      },
    });

    expect(response.statusCode).toBe(400);
    const body = response.json<ApiErrorPayload>();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.requestId).toBeTruthy();
  });

  it("rejects requests without an access token", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
    });

    expect(response.statusCode).toBe(401);
    expect(response.json<ApiErrorPayload>().error.code).toBe("MISSING_ACCESS_TOKEN");
  });

  it("rejects duplicate email registration", async () => {
    const registration = await registerUser("duplicate");
    const duplicate = await app.inject({
      method: "POST",
      url: "/v1/auth/register",
      payload: {
        name: "Duplicate",
        email: registration.email,
        password: "AnotherStrongPassword!",
        organizationName: `Duplicate Org ${randomUUID()}`,
      },
    });

    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json<ApiErrorPayload>().error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("rejects invalid credentials without revealing whether the email exists", async () => {
    const registration = await registerUser("login");

    const wrongPassword = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: {
        email: registration.email,
        password: "WrongPassword123!",
      },
    });
    const unknownEmail = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: {
        email: `unknown-${randomUUID()}@orbis.test`,
        password: "WrongPassword123!",
      },
    });

    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json<ApiErrorPayload>().error.code).toBe("INVALID_CREDENTIALS");
    expect(unknownEmail.json<ApiErrorPayload>().error.code).toBe("INVALID_CREDENTIALS");

    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: {
        email: registration.email,
        password: registration.password,
        organizationId: registration.body.organization.id,
      },
    });

    expect(login.statusCode).toBe(200);
    const body = login.json<AuthTokenResponse>();
    expect(body.organization.id).toBe(registration.body.organization.id);
    expect(body.accessToken).not.toBe(registration.body.accessToken);
  });

  it("rotates refresh tokens and revokes the family when a token is reused", async () => {
    const registration = await registerUser("refresh");

    const refresh = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      headers: { cookie: registration.refreshCookie },
    });

    expect(refresh.statusCode).toBe(200);
    const refreshed = refresh.json<AuthTokenResponse>();
    const rotatedCookie = extractCookie(refresh.headers);
    expect(rotatedCookie).not.toBe(registration.refreshCookie);

    const meResponse = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(refreshed.accessToken),
    });
    expect(meResponse.statusCode).toBe(200);

    const replay = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      headers: { cookie: registration.refreshCookie },
    });
    expect(replay.statusCode).toBe(401);
    expect(replay.json<ApiErrorPayload>().error.code).toBe("REFRESH_TOKEN_REUSED");

    const rotatedAfterReplay = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      headers: { cookie: rotatedCookie },
    });
    expect(rotatedAfterReplay.statusCode).toBe(401);
  });

  it("invalidates access and refresh tokens on logout", async () => {
    const registration = await registerUser("logout");

    const logout = await app.inject({
      method: "POST",
      url: "/v1/auth/logout",
      headers: { cookie: registration.refreshCookie },
    });
    expect(logout.statusCode).toBe(204);

    const meResponse = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(registration.body.accessToken),
    });
    expect(meResponse.statusCode).toBe(401);
    expect(meResponse.json<ApiErrorPayload>().error.code).toBe("SESSION_REVOKED");

    const refresh = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      headers: { cookie: registration.refreshCookie },
    });
    expect(refresh.statusCode).toBe(401);
  });

  it("switches organizations only when a membership exists", async () => {
    const registration = await registerUser("switch");
    const suffix = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
    const employeeRole = await prisma.role.findUniqueOrThrow({
      where: { slug: "EMPLOYEE" },
      select: { id: true },
    });
    const secondOrganization = await prisma.organization.create({
      data: {
        name: `Second Org ${suffix}`,
        slug: `second-org-${suffix}`,
      },
    });
    createdOrganizationIds.push(secondOrganization.id);

    await prisma.membership.create({
      data: {
        organizationId: secondOrganization.id,
        userId: registration.body.user.id,
        roleId: employeeRole.id,
      },
    });

    const switchResponse = await app.inject({
      method: "POST",
      url: "/v1/auth/switch-organization",
      headers: authHeaders(registration.body.accessToken),
      payload: { organizationId: secondOrganization.id },
    });

    expect(switchResponse.statusCode).toBe(200);
    const switched = switchResponse.json<AuthTokenResponse>();
    expect(switched.organization.id).toBe(secondOrganization.id);
    expect(switched.role.slug).toBe("EMPLOYEE");
    expect(switched.permissions).toContain("orders.write");

    const meResponse = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(switched.accessToken),
    });
    expect(meResponse.statusCode).toBe(200);
    expect(meResponse.json<AuthSession>().organization.id).toBe(secondOrganization.id);

    const oldContext = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(registration.body.accessToken),
    });
    expect(oldContext.statusCode).toBe(401);

    const denied = await app.inject({
      method: "POST",
      url: "/v1/auth/switch-organization",
      headers: authHeaders(switched.accessToken),
      payload: { organizationId: randomUUID() },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json<ApiErrorPayload>().error.code).toBe("ORGANIZATION_ACCESS_DENIED");

    const activeSession = await prisma.refreshToken.findFirst({
      where: {
        userId: registration.body.user.id,
        revokedAt: null,
      },
      select: { familyId: true },
    });

    if (!activeSession) {
      throw new Error("Expected an active refresh session");
    }

    const forgedToken = await signAccessToken({
      userId: registration.body.user.id,
      organizationId: randomUUID(),
      familyId: activeSession.familyId,
    });
    const forgedContext = await app.inject({
      method: "GET",
      url: "/v1/auth/me",
      headers: authHeaders(forgedToken.token),
    });
    expect(forgedContext.statusCode).toBe(401);
  });
});
