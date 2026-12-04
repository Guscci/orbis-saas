import { randomUUID } from "node:crypto";
import type {
  ApiErrorPayload,
  AuthTokenResponse,
  CustomerListResponse,
  CustomerSummary,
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

function authHeaders(accessToken: string) {
  return { authorization: `Bearer ${accessToken}` };
}

function uniqueSuffix() {
  return `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
}

async function registerUser(label: string): Promise<RegisteredUser> {
  const suffix = uniqueSuffix();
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

describeWithDatabase("customer CRM", () => {
  let owner: RegisteredUser;
  let otherOwner: RegisteredUser;
  let employeeToken: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    owner = await registerUser("customers-owner");
    const employee = await registerUser("customers-employee");
    otherOwner = await registerUser("customers-other");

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

  it("creates, searches, reads and updates customers", async () => {
    const suffix = uniqueSuffix();
    const taxId = `NIT-${suffix}`;

    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload: {
        name: `Acme ${suffix}`,
        email: `acme-${suffix}@example.com`,
        phone: "+57 300 123 4567",
        taxId,
        city: "Bogotá",
        address: "Calle 100 # 10-20",
        notes: "Cliente de prueba",
      },
    });

    expect(createResponse.statusCode).toBe(201);
    const created = createResponse.json<CustomerSummary>();
    expect(created.name).toBe(`Acme ${suffix}`);
    expect(created.email).toBe(`acme-${suffix}@example.com`);
    expect(created.taxId).toBe(taxId);
    expect(created.isActive).toBe(true);
    expect("organizationId" in created).toBe(false);

    const searchResponse = await app.inject({
      method: "GET",
      url: `/v1/customers?search=${encodeURIComponent(taxId)}`,
      headers: authHeaders(owner.body.accessToken),
    });

    expect(searchResponse.statusCode).toBe(200);
    const search = searchResponse.json<CustomerListResponse>();
    expect(search.total).toBe(1);
    expect(search.items[0]?.id).toBe(created.id);

    const getResponse = await app.inject({
      method: "GET",
      url: `/v1/customers/${created.id}`,
      headers: authHeaders(owner.body.accessToken),
    });

    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json<CustomerSummary>().name).toBe(created.name);

    const updateResponse = await app.inject({
      method: "PATCH",
      url: `/v1/customers/${created.id}`,
      headers: authHeaders(owner.body.accessToken),
      payload: {
        name: `Acme Actualizada ${suffix}`,
        city: "Medellín",
        isActive: false,
      },
    });

    expect(updateResponse.statusCode).toBe(200);
    const updated = updateResponse.json<CustomerSummary>();
    expect(updated.name).toBe(`Acme Actualizada ${suffix}`);
    expect(updated.city).toBe("Medellín");
    expect(updated.isActive).toBe(false);
    expect(updated.email).toBe(`acme-${suffix}@example.com`);

    const inactiveResponse = await app.inject({
      method: "GET",
      url: "/v1/customers?status=inactive&pageSize=100",
      headers: authHeaders(owner.body.accessToken),
    });

    expect(inactiveResponse.statusCode).toBe(200);
    expect(
      inactiveResponse
        .json<CustomerListResponse>()
        .items.some((customer) => customer.id === created.id),
    ).toBe(true);
  });

  it("rejects duplicate tax identifiers within the organization", async () => {
    const suffix = uniqueSuffix();
    const payload = {
      name: `Duplicado ${suffix}`,
      taxId: `DUP-${suffix}`,
    };

    const firstResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload,
    });
    expect(firstResponse.statusCode).toBe(201);

    const secondResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload: { ...payload, name: `Duplicado dos ${suffix}` },
    });

    expect(secondResponse.statusCode).toBe(409);
    expect(secondResponse.json<ApiErrorPayload>().error.code).toBe("CUSTOMER_TAX_ID_EXISTS");
  });

  it("deactivates customers without deleting their orders", async () => {
    const suffix = uniqueSuffix();
    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload: { name: `Con pedido ${suffix}` },
    });
    expect(createResponse.statusCode).toBe(201);
    const customer = createResponse.json<CustomerSummary>();

    const order = await prisma.order.create({
      data: {
        organizationId: owner.body.organization.id,
        customerId: customer.id,
        number: `CRM-${suffix}`,
      },
    });

    const deleteResponse = await app.inject({
      method: "DELETE",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(owner.body.accessToken),
    });

    expect(deleteResponse.statusCode).toBe(204);

    const getResponse = await app.inject({
      method: "GET",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(owner.body.accessToken),
    });

    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.json<CustomerSummary>().isActive).toBe(false);
    expect(await prisma.order.findUnique({ where: { id: order.id } })).not.toBeNull();
  });

  it("enforces write and delete permissions", async () => {
    const suffix = uniqueSuffix();
    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload: { name: `Permisos ${suffix}` },
    });
    const customer = createResponse.json<CustomerSummary>();

    const employeeCreate = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(employeeToken),
      payload: { name: `Empleado ${suffix}` },
    });
    expect(employeeCreate.statusCode).toBe(403);
    expect(employeeCreate.json<ApiErrorPayload>().error.code).toBe("PERMISSION_DENIED");

    const employeeRead = await app.inject({
      method: "GET",
      url: "/v1/customers",
      headers: authHeaders(employeeToken),
    });
    expect(employeeRead.statusCode).toBe(200);

    const employeeUpdate = await app.inject({
      method: "PATCH",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(employeeToken),
      payload: { city: "Cali" },
    });
    expect(employeeUpdate.statusCode).toBe(403);

    const employeeDelete = await app.inject({
      method: "DELETE",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(employeeToken),
    });
    expect(employeeDelete.statusCode).toBe(403);
  });

  it("isolates customers by organization", async () => {
    const suffix = uniqueSuffix();
    const createResponse = await app.inject({
      method: "POST",
      url: "/v1/customers",
      headers: authHeaders(owner.body.accessToken),
      payload: { name: `Privado ${suffix}` },
    });
    const customer = createResponse.json<CustomerSummary>();

    const otherList = await app.inject({
      method: "GET",
      url: `/v1/customers?search=${encodeURIComponent(suffix)}`,
      headers: authHeaders(otherOwner.body.accessToken),
    });
    expect(otherList.statusCode).toBe(200);
    expect(otherList.json<CustomerListResponse>().total).toBe(0);

    const otherRead = await app.inject({
      method: "GET",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(otherOwner.body.accessToken),
    });
    expect(otherRead.statusCode).toBe(404);
    expect(otherRead.json<ApiErrorPayload>().error.code).toBe("CUSTOMER_NOT_FOUND");

    const otherUpdate = await app.inject({
      method: "PATCH",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(otherOwner.body.accessToken),
      payload: { city: "Otra ciudad" },
    });
    expect(otherUpdate.statusCode).toBe(404);

    const otherDelete = await app.inject({
      method: "DELETE",
      url: `/v1/customers/${customer.id}`,
      headers: authHeaders(otherOwner.body.accessToken),
    });
    expect(otherDelete.statusCode).toBe(404);
  });
});
