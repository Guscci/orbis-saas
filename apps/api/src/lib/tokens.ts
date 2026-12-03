import { createHash, randomBytes, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { accessTokenTtlMs, env, jwtSecret } from "../config/env";
import { AppError } from "./errors";

const secret = new TextEncoder().encode(jwtSecret);

const accessTokenClaimsSchema = z.object({
  sub: z.string().uuid(),
  org: z.string().uuid(),
  fid: z.string().uuid(),
  typ: z.literal("access"),
});

export type AccessTokenClaims = z.infer<typeof accessTokenClaimsSchema>;

export function createRefreshTokenValue(): string {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createRefreshFamilyId(): string {
  return randomUUID();
}

export async function signAccessToken(input: {
  userId: string;
  organizationId: string;
  familyId: string;
}): Promise<{ token: string; expiresAt: string }> {
  const expiresAt = new Date(Date.now() + accessTokenTtlMs);

  const token = await new SignJWT({
    org: input.organizationId,
    fid: input.familyId,
    typ: "access",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secret);

  return { token, expiresAt: expiresAt.toISOString() };
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      clockTolerance: "5s",
    });

    return accessTokenClaimsSchema.parse(payload);
  } catch {
    throw new AppError(401, "INVALID_ACCESS_TOKEN", "Sesión inválida o expirada.");
  }
}
