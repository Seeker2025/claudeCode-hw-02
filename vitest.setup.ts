// Compares every API response in every test with docs/openapi.yaml.
import type { NextFunction, Request, Response } from "express";
import { afterEach, expect } from "vitest";
import { app } from "./src/app.ts";
import { responseMismatch } from "./src/docs/test-description.ts";

type Handle = (req: Request, res: Response, next: NextFunction) => void;

const mismatches: string[] = [];

const target = app as unknown as { handle: Handle };
const handle = target.handle.bind(app);
target.handle = (req, res, next) => {
  const path = req.url.split("?")[0] ?? "";
  // The addresses of the documentation itself are not in the description.
  if (!/^\/docs(\/|$)/.test(path)) {
    const end = res.end.bind(res) as (...args: unknown[]) => Response;
    res.end = ((...args: unknown[]) => {
      const [chunk] = args;
      const text =
        typeof chunk === "string" || Buffer.isBuffer(chunk)
          ? chunk.toString()
          : "";
      const mismatch = responseMismatch(req.method, path, res.statusCode, text);
      if (mismatch !== "") {
        mismatches.push(mismatch);
      }
      return end(...args);
    }) as Response["end"];
  }
  handle(req, res, next);
};

afterEach(() => {
  expect(
    mismatches.splice(0),
    "responses that differ from docs/openapi.yaml",
  ).toEqual([]);
});
