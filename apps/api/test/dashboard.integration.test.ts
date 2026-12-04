import { randomUUID } from "node:crypto";
import type { ApiErrorPayload, AuthTokenResponse, DashboardSummary } from "@orbis/shared";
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

describeWithDatabase("dashboard summary", () => {
  let owner: RegisteredUser;
  let employeeToken: string;
  let otherOwner: RegisteredUser;
  let lowStockSku: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    owner = await registerUser("dashboard-owner");
    const employee = await registerUser("dashboard-employee");
    otherOwner = await registerUser("dashboard-other");
    const organizationId = owner.body.organization.id;
    const employeeRole = await prisma.role.findUniqueOrThrow({
      where: { slug: "EMPLOYEE" },
      select: { id: true },
    });

    await prisma.membership.create({
      data: {
        organizationId,
        userId: employee.body.user.id,
        roleId: employeeRole.id,
      },
    });

    const suffix = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
    lowStockSku = `LOW-${suffix}`;
    const customer = await prisma.customer.create({
      data: {
        organizationId,
        name: "Cliente Dashboard",
        taxId: `TAX-${suffix}`,
      },
    });

    await prisma.product.createMany({
      data: [
        {
          organizationId,
          name: "Producto crítico",
          sku: lowStockSku,
          stock: 1,
          minStock: 5,
        },
        {
          organizationId,
          name: "Producto disponible",
          sku: `OK-${suffix}`,
          stock: 20,
          minStock: 5,
        },
      ],
    });

    await prisma.order.create({
      data: {
        organizationId,
        customerId: customer.id,
        number: `DASH-${suffix}`,
        status: "COMPLETED",
        total: "119.00",
        subtotal: "100.00",
        taxTotal: "19.00",
        placedAt: new Date(),
      },
    });

    await prisma.expense.create({
      data: {
        organizationId,
        category: "Operación",
        amount: "40.00",
        status: "PAID",
        incurredAt: new Date(),
      },
    });

    const employeeLogin = await loginToOrganization(employee, organizationId);
    employeeToken = employeeLogin.accessToken;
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

  it("returns organization metrics, financials and recent activity for an owner", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/dashboard/summary",
      headers: authHeaders(owner.body.accessToken),
    });

    expect(response.statusCode).toBe(200);
    const summary = response.json<DashboardSummary>();

    expect(summary.metrics.customers).toBe(1);
    expect(summary.metrics.activeProducts).toBe(2);
    expect(summary.metrics.lowStockProducts).toBe(1);
    expect(summary.metrics.ordersThisMonth).toBe(1);
    expect(summary.metrics.teamMembers).toBe(2);
    expect(summary.financials?.revenueThisMonth).toBe("119.00");
    expect(summary.financials?.expensesThisMonth).toBe("40.00");
    expect(summary.financials?.netThisMonth).toBe("79.00");
    expect(summary.financials?.series).toHaveLength(6);
    expect(summary.lowStockProducts).toHaveLength(1);
    expect(summary.lowStockProducts[0]?.sku).toBe(lowStockSku);
    expect(summary.recentOrders).toHaveLength(1);
    expect(summary.recentOrders[0]?.customerName).toBe("Cliente Dashboard");
  });

  it("hides financials and team metrics when the role lacks permissions", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/dashboard/summary",
      headers: authHeaders(employeeToken),
    });

    expect(response.statusCode).toBe(200);
    const summary = response.json<DashboardSummary>();
    expect(summary.metrics.customers).toBe(1);
    expect(summary.metrics.teamMembers).toBeNull();
    expect(summary.financials).toBeNull();
  });

  it("filters dashboard data by the active organization", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/dashboard/summary",
      headers: authHeaders(otherOwner.body.accessToken),
    });

    expect(response.statusCode).toBe(200);
    const summary = response.json<DashboardSummary>();
    expect(summary.metrics.customers).toBe(0);
    expect(summary.metrics.activeProducts).toBe(0);
    expect(summary.metrics.ordersThisMonth).toBe(0);
    expect(summary.recentOrders).toHaveLength(0);
  });

  it("requires authentication", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/dashboard/summary",
    });

    expect(response.statusCode).toBe(401);
    expect(response.json<ApiErrorPayload>().error.code).toBe("MISSING_ACCESS_TOKEN");
  });
});
