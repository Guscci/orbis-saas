import path from "node:path";
import { config } from "dotenv";

config({
  path: path.resolve(import.meta.dirname, "../../../.env"),
  quiet: true,
});

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = "orbis-test-jwt-secret-not-for-production-use";
}
