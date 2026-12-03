import type { FastifyReply, FastifyRequest } from "fastify";
import { cookieSecure, env } from "../config/env";

const cookieOptions = {
  path: env.REFRESH_COOKIE_PATH,
  httpOnly: true,
  secure: cookieSecure,
  sameSite: "lax" as const,
};

export function getRefreshCookie(request: FastifyRequest): string | undefined {
  return request.cookies[env.REFRESH_COOKIE_NAME];
}

export function setRefreshCookie(reply: FastifyReply, token: string, expiresAt: Date) {
  reply.setCookie(env.REFRESH_COOKIE_NAME, token, {
    ...cookieOptions,
    expires: expiresAt,
    maxAge: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  });
}

export function clearRefreshCookie(reply: FastifyReply) {
  reply.clearCookie(env.REFRESH_COOKIE_NAME, cookieOptions);
}
