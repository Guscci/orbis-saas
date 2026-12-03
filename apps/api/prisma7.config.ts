import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

loadEnv({
  path: path.resolve(import.meta.dirname, "../../.env"),
  quiet: true,
});

const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://orbis:orbis_dev_password@localhost:5432/orbis?schema=public";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: databaseUrl,
  },
});
