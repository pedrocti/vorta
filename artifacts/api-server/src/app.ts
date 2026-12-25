import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import router from "./routes";
import { logger } from "./lib/logger";
import { HttpError } from "./lib/money";

const app: Express = express();

// Railway puts one proxy in front of the app. Trusting exactly that one hop makes
// req.ip the visitor's real address (used in audit logs) while a visitor can't fake
// it: only the address Railway's proxy adds to X-Forwarded-For is believed.
// TRUST_PROXY can override the hop count if the setup ever changes (e.g. Cloudflare in front).
const hops = Number(process.env["TRUST_PROXY"] ?? 1);
app.set("trust proxy", Number.isInteger(hops) && hops >= 0 ? hops : 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

const httpErrors: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  next(err);
};
app.use(httpErrors);

// The built frontend: static pages first, then app.html for the app's own routes.
const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../vorta/dist/public",
);
app.use(express.static(webRoot));
app.get(/^\/(?!api(\/|$))/, (_req, res) => {
  res.sendFile(path.join(webRoot, "app.html"));
});

export default app;
