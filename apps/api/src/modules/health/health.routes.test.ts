import type { ApiHealth } from "@orbis/shared";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("GET /health", () => {
  it("returns the service status", async () => {
    app = await buildApp();

    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    const body = response.json<ApiHealth>();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("orbis-api");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });
});
