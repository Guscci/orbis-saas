export interface AuthContext {
  userId: string;
  organizationId: string;
  membershipId: string;
  familyId: string;
  roleSlug: string;
  permissions: string[];
}

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}
