import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { z } from "zod";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
let currentDir = moduleDir;
let envPath: string | undefined;

while (true) {
  const candidate = path.join(currentDir, ".env");

  if (existsSync(candidate)) {
    envPath = candidate;
    break;
  }

  const parent = path.dirname(currentDir);

  if (parent === currentDir) {
    break;
  }

  currentDir = parent;
}

if (envPath) {
  loadEnv({ path: envPath, quiet: true });
}

const DEVELOPMENT_JWT_SECRET = "orbis-development-jwt-secret-change-me-please";
const DEVELOPMENT_DATABASE_URL =
  "postgresql://orbis:orbis_dev_password@localhost:5432/orbis?schema=public";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_ISSUER: z.string().min(1).default("orbis-api"),
  JWT_AUDIENCE: z.string().min(1).default("orbis-web"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(365).default(30),
  REFRESH_COOKIE_NAME: z.string().min(1).default("orbis_refresh"),
  REFRESH_COOKIE_PATH: z.string().min(1).default("/"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  throw new Error(`Invalid environment configuration: ${result.error.message}`);
}

if (result.data.NODE_ENV === "production") {
  if (!result.data.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production");
  }

  if (!result.data.JWT_SECRET || result.data.JWT_SECRET === DEVELOPMENT_JWT_SECRET) {
    throw new Error("JWT_SECRET must be set to a unique value in production");
  }
}

export const env = result.data;
export const isProduction = env.NODE_ENV === "production";
export const allowedOrigins = env.CORS_ORIGIN.split(",").map((origin) => origin.trim());
export const databaseUrl = env.DATABASE_URL ?? DEVELOPMENT_DATABASE_URL;
export const jwtSecret = env.JWT_SECRET ?? DEVELOPMENT_JWT_SECRET;
export const trustProxy = env.TRUST_PROXY === "true";
export const accessTokenTtlMs = env.ACCESS_TOKEN_TTL_SECONDS * 1000;
export const refreshTokenTtlMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
export const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : isProduction;
