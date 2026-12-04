import type { CustomerListResponse, CustomerSummary } from "@orbis/shared";
import type { Customer, Prisma } from "../../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { AuthContext } from "../auth/auth.types";
import type {
  CreateCustomerBody,
  CustomerListQuery,
  UpdateCustomerBody,
} from "./customers.schemas";

function toCustomerSummary(customer: Customer): CustomerSummary {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    taxId: customer.taxId,
    address: customer.address,
    city: customer.city,
    notes: customer.notes,
    isActive: customer.isActive,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

async function findCustomer(organizationId: string, customerId: string): Promise<Customer> {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, organizationId },
  });

  if (!customer) {
    throw new AppError(404, "CUSTOMER_NOT_FOUND", "Cliente no encontrado.");
  }

  return customer;
}

function customerWhere(
  organizationId: string,
  query: CustomerListQuery,
): Prisma.CustomerWhereInput {
  const where: Prisma.CustomerWhereInput = { organizationId };

  if (query.status === "active") {
    where.isActive = true;
  } else if (query.status === "inactive") {
    where.isActive = false;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
      { phone: { contains: query.search, mode: "insensitive" } },
      { taxId: { contains: query.search, mode: "insensitive" } },
      { city: { contains: query.search, mode: "insensitive" } },
    ];
  }

  return where;
}

export async function listCustomers(
  actor: AuthContext,
  query: CustomerListQuery,
): Promise<CustomerListResponse> {
  const where = customerWhere(actor.organizationId, query);
  const orderBy: Prisma.CustomerOrderByWithRelationInput =
    query.sort === "name"
      ? { name: query.order }
      : query.sort === "createdAt"
        ? { createdAt: query.order }
        : { updatedAt: query.order };

  const [total, customers] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);

  return {
    items: customers.map(toCustomerSummary),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

export async function getCustomer(
  actor: AuthContext,
  customerId: string,
): Promise<CustomerSummary> {
  const customer = await findCustomer(actor.organizationId, customerId);

  return toCustomerSummary(customer);
}

export async function createCustomer(
  actor: AuthContext,
  input: CreateCustomerBody,
): Promise<CustomerSummary> {
  try {
    const customer = await prisma.customer.create({
      data: {
        organizationId: actor.organizationId,
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        taxId: input.taxId ?? null,
        address: input.address ?? null,
        city: input.city ?? null,
        notes: input.notes ?? null,
        isActive: input.isActive ?? true,
      },
    });

    return toCustomerSummary(customer);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "CUSTOMER_TAX_ID_EXISTS",
        "Ya existe un cliente con esa identificación tributaria.",
      );
    }

    throw error;
  }
}

export async function updateCustomer(
  actor: AuthContext,
  customerId: string,
  input: UpdateCustomerBody,
): Promise<CustomerSummary> {
  const existing = await findCustomer(actor.organizationId, customerId);

  try {
    const customer = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    return toCustomerSummary(customer);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        409,
        "CUSTOMER_TAX_ID_EXISTS",
        "Ya existe un cliente con esa identificación tributaria.",
      );
    }

    throw error;
  }
}

export async function deactivateCustomer(actor: AuthContext, customerId: string): Promise<void> {
  const existing = await findCustomer(actor.organizationId, customerId);

  await prisma.customer.update({
    where: { id: existing.id },
    data: { isActive: false },
  });
}
