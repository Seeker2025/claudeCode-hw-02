import { resolve } from "node:path";
import { Router } from "express";
import getSwaggerUiPath from "swagger-ui-dist/absolute-path.js";

const PAGE_DIR = import.meta.dirname;
const DESCRIPTION_DIR = resolve(import.meta.dirname, "../../docs");

// Listed one by one because the package also has a demo page that loads a
// description from another site.
const SWAGGER_UI_FILES = [
  "swagger-ui.css",
  "index.css",
  "favicon-32x32.png",
  "swagger-ui-bundle.js",
  "swagger-ui-standalone-preset.js",
];

export const docsRouter = Router();

docsRouter.get("/", (_req, res) => {
  res.sendFile("index.html", { root: PAGE_DIR });
});

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("application/yaml");
  res.sendFile("openapi.yaml", { root: DESCRIPTION_DIR });
});

docsRouter.get("/assets/init.js", (_req, res) => {
  res.sendFile("init.js", { root: PAGE_DIR });
});

for (const file of SWAGGER_UI_FILES) {
  docsRouter.get(`/assets/${file}`, (_req, res) => {
    res.sendFile(file, { root: getSwaggerUiPath() });
  });
}
