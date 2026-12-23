import cookieParser from "cookie-parser";
import express from "express";
import { pinoHttp } from "pino-http";
import { authRouter } from "./auth/auth.router.ts";
import { docsRouter } from "./docs/docs.router.ts";
import { logger } from "./logger.ts";
import { mediaRouter } from "./media/media.router.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { notFound } from "./middleware/not-found.ts";

// The description in docs/openapi.yaml must cover every route of these routers.
export const apiRouters = {
  "/auth": authRouter,
  "/media": mediaRouter,
};

export const app = express();

app.use(
  pinoHttp({
    logger,
    customLogLevel: (_req, res, err) =>
      err !== undefined || res.statusCode >= 500 ? "error" : "info",
    serializers: {
      req: (req: { method: string; url: string }) => ({
        method: req.method,
        url: req.url,
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  }),
);
app.use(express.json());
app.use(cookieParser());

app.use("/docs", docsRouter);
for (const [path, router] of Object.entries(apiRouters)) {
  app.use(path, router);
}

app.use(notFound);
app.use(errorHandler);
