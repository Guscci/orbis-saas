import { z } from "zod";

export const registerBodySchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.email().max(255),
  password: z.string().min(12).max(128),
  organizationName: z.string().trim().min(2).max(150),
});

export const loginBodySchema = z.object({
  email: z.email().max(255),
  password: z.string().min(1).max(128),
  organizationId: z.uuid().optional(),
});

export const switchOrganizationBodySchema = z.object({
  organizationId: z.uuid(),
});

export const authUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  emailVerifiedAt: z.iso.datetime().nullable(),
});

export const authOrganizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  currency: z.string(),
  timezone: z.string(),
  taxRate: z.string(),
});

export const authRoleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
});

export const authSessionSchema = z.object({
  user: authUserSchema,
  organization: authOrganizationSchema,
  role: authRoleSchema,
  permissions: z.array(z.string()),
  organizations: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      slug: z.string(),
      role: authRoleSchema,
    }),
  ),
});

export const authTokenResponseSchema = authSessionSchema.extend({
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
});
