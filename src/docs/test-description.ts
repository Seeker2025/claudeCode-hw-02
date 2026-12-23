// Reads docs/openapi.yaml for the tests and compares responses with it.
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";

export type Schema = Record<string, unknown>;
type Content = { "application/json": { schema: Schema; example?: unknown } };
type ResponseObject = { $ref?: string; content?: Content };
type Operation = { responses: Record<string, ResponseObject> };
type Description = {
  paths: Record<string, Record<string, Operation>>;
  components: {
    responses: Record<string, ResponseObject>;
    schemas: Record<string, Schema>;
  };
};

const METHODS = ["get", "put", "post", "delete", "patch", "head", "options"];

// Errors that any request can return. The introduction describes them once.
const GENERAL_ERROR_STATUSES = [413, 415, 500];
export const ERROR_SCHEMA = { $ref: "#/components/schemas/Error" };
export const VALIDATION_ERROR_SCHEMA = {
  $ref: "#/components/schemas/ValidationError",
};

export const descriptionText = readFileSync("docs/openapi.yaml", "utf8");
export const description = parse(descriptionText) as Description;

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats.default(ajv);
ajv.addSchema(description, "openapi", undefined, false);

export const operations = Object.entries(description.paths).flatMap(
  ([path, item]) =>
    Object.entries(item)
      .filter(([method]) => METHODS.includes(method))
      .map(([method, operation]) => ({
        name: `${method.toUpperCase()} ${path}`,
        pattern: new RegExp(
          `^${method.toUpperCase()} ${path.replace(/\{\w+\}/g, "[^/]+")}/?$`,
        ),
        operation,
      })),
);

function resolveResponse(response: ResponseObject): ResponseObject {
  if (response.$ref === undefined) {
    return response;
  }
  const name = response.$ref.replace("#/components/responses/", "");
  const target = description.components.responses[name];
  if (target === undefined) {
    throw new Error(`Unknown response ${response.$ref}`);
  }
  return target;
}

// Keyed by operation and status, for example "GET /media 200".
export const describedResponses = new Map(
  operations.flatMap(({ name, operation }) =>
    Object.entries(operation.responses).map(
      ([status, response]) =>
        [`${name} ${status}`, resolveResponse(response)] as const,
    ),
  ),
);

// Local references start with "#" and must point into the description.
function withAbsoluteRefs(schema: Schema): Schema {
  return JSON.parse(
    JSON.stringify(schema).replaceAll('"$ref":"#', '"$ref":"openapi#'),
  ) as Schema;
}

export function schemaErrors(schema: Schema, value: unknown): string {
  const validate = ajv.compile(withAbsoluteRefs(schema));
  return validate(value) ? "" : ajv.errorsText(validate.errors);
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// The 400 for malformed JSON names only the body as a whole.
function isMalformedBodyError(status: number, body: unknown): boolean {
  return (
    status === 400 &&
    schemaErrors(VALIDATION_ERROR_SCHEMA, body) === "" &&
    Object.keys((body as { errors: object }).errors).join() === "body"
  );
}

// Returns what is wrong with a real response, or "" if it is described.
export function responseMismatch(
  method: string,
  path: string,
  status: number,
  text: string,
): string {
  const body = parseBody(text);
  const operation = operations.find(({ pattern }) =>
    pattern.test(`${method} ${path}`),
  );
  const name = operation?.name ?? `${method} ${path}`;
  const response = describedResponses.get(`${name} ${status}`);

  if (response !== undefined) {
    if (response.content === undefined) {
      return text === "" ? "" : `${name} ${status}: unexpected body`;
    }
    const errors = schemaErrors(
      response.content["application/json"].schema,
      body,
    );
    return errors === "" ? "" : `${name} ${status}: ${errors}`;
  }

  const isGeneralError =
    isMalformedBodyError(status, body) ||
    (GENERAL_ERROR_STATUSES.includes(status) &&
      schemaErrors(ERROR_SCHEMA, body) === "") ||
    (operation === undefined && status === 404);
  return isGeneralError ? "" : `${name} ${status}: not in docs/openapi.yaml`;
}
