import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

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
