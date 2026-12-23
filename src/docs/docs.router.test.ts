import { readFileSync } from "node:fs";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../app.ts";

describe("GET /docs", () => {
  it("opens without a session and loads only files from this server", async () => {
    const page = await request(app).get("/docs");

    expect(page.status).toBe(200);
    expect(page.type).toBe("text/html");

    const links = [...page.text.matchAll(/(?:src|href)="([^"]*)"/g)].map(
      (match) => match[1] ?? "",
    );
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toMatch(/^\/docs\//);
      expect((await request(app).get(link)).status, link).toBe(200);
    }
  });

  it("shows the served description and does not use an external validator", async () => {
    const res = await request(app).get("/docs/assets/init.js").buffer(true);

    expect(res.text).toContain('url: "/docs/openapi.yaml"');
    expect(res.text).toContain("validatorUrl: null");
  });
});

describe("GET /docs/openapi.yaml", () => {
  it("returns the description file as YAML without a session", async () => {
    const res = await request(app)
      .get("/docs/openapi.yaml")
      .buffer(true)
      .parse((stream, done) => {
        const chunks: Buffer[] = [];
        stream.on("data", (chunk: Buffer) => chunks.push(chunk));
        stream.on("end", () => done(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.type).toBe("application/yaml");
    expect(res.body).toEqual(readFileSync("docs/openapi.yaml"));
  });
});
