import type { FastifyRequest } from "fastify";
import { getAuthContext } from "../modules/auth/auth.guard";
import { AppError } from "./errors";

export function requirePermission(permission: string) {
  return async function permissionGuard(request: FastifyRequest): Promise<void> {
    const auth = getAuthContext(request);

    if (!auth.permissions.includes(permission)) {
      throw new AppError(403, "PERMISSION_DENIED", "No tienes permiso para realizar esta acción.");
    }
  };
}
