import { z } from "zod";

function nullableText(maxLength: number) {
  return z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(maxLength).nullable().optional(),
  );
}

const nullableEmail = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().email().max(255).nullable().optional(),
);

export const createCustomerBodySchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: nullableEmail,
  phone: nullableText(30),
  taxId: nullableText(30),
  address: nullableText(255),
  city: nullableText(100),
  notes: nullableText(2000),
  isActive: z.boolean().optional(),
});

export const updateCustomerBodySchema = createCustomerBodySchema.partial();

export const customerParamsSchema = z.object({
  customerId: z.uuid(),
});

export const customerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  sort: z.enum(["name", "createdAt", "updatedAt"]).default("updatedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export const customerSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  taxId: z.string().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  notes: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const customerListResponseSchema = z.object({
  items: z.array(customerSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});

export type CreateCustomerBody = z.infer<typeof createCustomerBodySchema>;
export type UpdateCustomerBody = z.infer<typeof updateCustomerBodySchema>;
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
