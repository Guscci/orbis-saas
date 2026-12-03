import { MEMBERSHIP_STATUSES } from "@orbis/shared";
import { z } from "zod";
import { authRoleSchema, authUserSchema } from "../auth/auth.schemas";

export const permissionSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  module: z.string(),
  description: z.string().nullable(),
});

export const roleDetailsSchema = authRoleSchema.extend({
  description: z.string().nullable(),
  isSystem: z.boolean(),
  isAssignable: z.boolean(),
  permissions: z.array(permissionSummarySchema),
});

export const teamMemberSchema = z.object({
  id: z.uuid(),
  user: authUserSchema,
  role: authRoleSchema,
  status: z.enum(MEMBERSHIP_STATUSES),
  joinedAt: z.iso.datetime(),
  isSelf: z.boolean(),
});

export const permissionListResponseSchema = z.object({
  items: z.array(permissionSummarySchema),
});

export const roleListResponseSchema = z.object({
  items: z.array(roleDetailsSchema),
});

export const teamMemberListResponseSchema = z.object({
  items: z.array(teamMemberSchema),
});

export const membershipParamsSchema = z.object({
  membershipId: z.uuid(),
});

export const updateMemberRoleBodySchema = z.object({
  roleId: z.uuid(),
});
