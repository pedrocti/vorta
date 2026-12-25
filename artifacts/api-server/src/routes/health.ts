import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { usdAccountingOn } from "../lib/usd";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

// GET /api/config — public switches the app needs before it can render.
router.get("/config", (_req, res) => {
  res.json({ usdAccounting: usdAccountingOn() });
});

export default router;
