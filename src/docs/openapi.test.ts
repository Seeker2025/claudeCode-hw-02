import { Validator } from "@seriousme/openapi-schema-validator";
import type { Router } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRouters, app } from "../app.ts";
import { prisma } from "../db/prisma.ts";
import { docsRouter } from "./docs.router.ts";
import {
  ERROR_SCHEMA,
  VALIDATION_ERROR_SCHEMA,
  describedResponses,
  description,
  descriptionText,
  operations,
  responseMismatch,
  schemaErrors,
  type Schema,
} from "./test-description.ts";

function routeNames(prefix: string, router: Router): string[] {
  return router.stack.flatMap((layer) => {
    const { route } = layer;
    if (route === undefined) {
      if ("stack" in layer.handle) {
        throw new Error(`Nested router in ${prefix}: add it to apiRouters`);
      }
      return [];
    }
    const path = `${prefix}${route.path}`
      .replace(/\/$/, "")
      .replace(/:(\w+)/g, "{$1}");
    const methods = new Set(route.stack.map(({ method }) => method));
    return [...methods].map((method) => `${method.toUpperCase()} ${path}`);
  });
}

const credentials = { email: "user@example.com", password: "password123" };
const book = { title: "Dune", type: "book" };

let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent.post("/auth/register").send(credentials);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function createItem(): Promise<string> {
  await agent.post("/media").send(book);
  const { id } = await prisma.mediaItem.findFirstOrThrow();
  return `/media/${id}`;
}

// One real request for every response in the description.
const requests: Record<string, () => Promise<request.Response>> = {
  "POST /auth/register 201": async () =>
    request(app)
      .post("/auth/register")
      .send({ ...credentials, email: "new@example.com" }),
  "POST /auth/register 400": async () =>
    request(app).post("/auth/register").send({}),
  "POST /auth/register 409": async () =>
    request(app).post("/auth/register").send(credentials),
  "POST /auth/login 200": async () =>
    request(app).post("/auth/login").send(credentials),
  "POST /auth/login 400": async () => request(app).post("/auth/login").send({}),
  "POST /auth/login 401": async () =>
    request(app)
      .post("/auth/login")
      .send({ ...credentials, password: "wrong-password" }),
  "POST /auth/logout 204": async () => agent.post("/auth/logout"),
  "GET /auth/me 200": async () => agent.get("/auth/me"),
  "GET /auth/me 401": async () => request(app).get("/auth/me"),
  "GET /media 200": async () => {
    await agent
      .post("/media")
      .send({ ...book, status: "completed", rating: 5 });
    await agent.post("/media").send(book);
    return agent.get("/media");
  },
  "GET /media 400": async () => agent.get("/media?page=0"),
  "GET /media 401": async () => request(app).get("/media"),
  "POST /media 201": async () => agent.post("/media").send(book),
  "POST /media 400": async () => agent.post("/media").send({}),
  "POST /media 401": async () => request(app).post("/media").send(book),
  "GET /media/{id} 200": async () => agent.get(await createItem()),
  "GET /media/{id} 400": async () => agent.get("/media/abc"),
  "GET /media/{id} 401": async () => request(app).get("/media/1"),
  "GET /media/{id} 404": async () => agent.get("/media/999999"),
  "PATCH /media/{id} 200": async () =>
    agent.patch(await createItem()).send({ status: "completed", rating: 5 }),
  "PATCH /media/{id} 400": async () => agent.patch(await createItem()).send({}),
  "PATCH /media/{id} 401": async () =>
    request(app).patch("/media/1").send({ title: "Dune" }),
  "PATCH /media/{id} 404": async () =>
    agent.patch("/media/999999").send({ title: "Dune" }),
  "DELETE /media/{id} 204": async () => agent.delete(await createItem()),
  "DELETE /media/{id} 400": async () => agent.delete("/media/abc"),
  "DELETE /media/{id} 401": async () => request(app).delete("/media/1"),
  "DELETE /media/{id} 404": async () => agent.delete("/media/999999"),
};

describe("docs/openapi.yaml", () => {
  it("is valid OpenAPI", async () => {
    const result = await new Validator().validate(descriptionText);

    expect(result.errors ?? []).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("describes exactly the endpoints in the code", () => {
    const inCode = Object.entries(apiRouters).flatMap(([prefix, router]) =>
      routeNames(prefix, router),
    );

    expect(operations.map(({ name }) => name).sort()).toEqual(inCode.sort());
  });

  it("covers every router in the app", () => {
    const known: unknown[] = [docsRouter, ...Object.values(apiRouters)];

    const unknownLayers = app.router.stack.filter(
      ({ route, handle }) =>
        route !== undefined || ("stack" in handle && !known.includes(handle)),
    );

    expect(unknownLayers).toEqual([]);
  });

  it("has a request in this file for every described response", () => {
    expect([...describedResponses.keys()].sort()).toEqual(
      Object.keys(requests).sort(),
    );
  });

  it("lists every field of the response objects as required and closed", () => {
    // Without this, an extra or a missing field would pass unnoticed.
    const { schemas } = description.components;
    const responseSchemas = Object.entries(schemas).filter(
      ([name, { type }]) => type === "object" && !name.endsWith("Input"),
    );

    expect(responseSchemas.length).toBeGreaterThan(0);
    for (const [name, schema] of responseSchemas) {
      const fields = Object.keys(schema["properties"] as Schema);
      expect(schema["additionalProperties"], name).toBe(false);
      expect(schema["required"], name).toEqual(fields);
    }
    for (const [key, { content }] of describedResponses) {
      if (content !== undefined) {
        const { schema, example } = content["application/json"];
        expect(schema["$ref"], key).toMatch(/^#\/components\/schemas\//);
        expect(example, key).toBeDefined();
        expect(schemaErrors(schema, example), key).toBe("");
      }
    }
  });
});

describe("real responses match the description", () => {
  it.each([...describedResponses])("%s", async (key, { content }) => {
    const send = requests[key];
    if (send === undefined) {
      throw new Error(`Add a request for "${key}"`);
    }

    const res = await send();

    expect(res.status).toBe(Number(key.split(" ").at(-1)));
    if (content === undefined) {
      expect(res.text).toBe("");
      return;
    }
    expect(res.type).toBe("application/json");
    expect(schemaErrors(content["application/json"].schema, res.body)).toBe("");
  });
});

describe("errors described in the introduction", () => {
  it.each([
    ["post", "/auth/logout"],
    ["get", "/auth/me"],
    ["get", "/media/1"],
    ["delete", "/media/1"],
  ] as const)("400 for malformed JSON: %s %s", async (method, path) => {
    const send = request(app)[method](path);
    const res = await send.set("Content-Type", "application/json").send("{");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.body");
    expect(schemaErrors(VALIDATION_ERROR_SCHEMA, res.body)).toBe("");
  });

  it("415 for an unsupported charset", async () => {
    const res = await request(app)
      .post("/auth/login")
      .set("Content-Type", "application/json; charset=latin1")
      .send(JSON.stringify(credentials));

    expect(res.status).toBe(415);
    expect(res.body).toEqual({ message: 'unsupported charset "LATIN1"' });
    expect(schemaErrors(ERROR_SCHEMA, res.body)).toBe("");
  });

  it("404 for an unknown address", async () => {
    const res = await request(app).get("/unknown");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Route not found" });
    expect(schemaErrors(ERROR_SCHEMA, res.body)).toBe("");
  });

  it("413 for a request body over 100 KB", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ ...credentials, password: "a".repeat(101 * 1024) });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ message: "request entity too large" });
    expect(schemaErrors(ERROR_SCHEMA, res.body)).toBe("");
  });

  it("500 for a failure on the server", async () => {
    vi.spyOn(prisma.user, "findUnique").mockRejectedValue(new Error("failure"));

    const res = await request(app).post("/auth/login").send(credentials);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: "Internal server error" });
    expect(schemaErrors(ERROR_SCHEMA, res.body)).toBe("");
  });
});

// vitest.setup.ts runs this check on every API response in every test.
describe("responseMismatch", () => {
  const message = JSON.stringify({ message: "Title is already taken" });

  it("accepts described responses and general errors", () => {
    expect(responseMismatch("GET", "/media/1", 404, message)).toBe("");
    expect(responseMismatch("GET", "/media/1", 500, message)).toBe("");
    expect(responseMismatch("GET", "/unknown", 404, message)).toBe("");
  });

  it.each([
    ["an undescribed status", "POST", "/media", 409, message],
    ["an undescribed endpoint", "GET", "/stats", 200, "{}"],
    ["an undescribed 400", "POST", "/auth/logout", 400, message],
    ["an extra body", "POST", "/auth/logout", 204, message],
    ["a missing field", "GET", "/auth/me", 200, '{"id":1}'],
  ] as const)("reports %s", (_case, method, path, status, text) => {
    expect(responseMismatch(method, path, status, text)).not.toBe("");
  });
});
