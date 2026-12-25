import app from "./app";
import { logger } from "./lib/logger";
import { bootstrapAdmin } from "./lib/bootstrap-admin";
import { startSavingsScheduler } from "./lib/savings";
import { isEncryptionConfigured } from "@workspace/kyc-crypto";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  if (!isEncryptionConfigured()) {
    logger.error("KYC_ENCRYPTION_KEY is not set: users cannot save a tax ID, so nobody can finish KYC. Add it in Railway → Variables.");
  }
  if (!process.env["VORTA_STORAGE_ROOT"]) {
    logger.warn("VORTA_STORAGE_ROOT is not set: KYC uploads are kept inside the container and are lost on every redeploy. Mount a Railway volume and point VORTA_STORAGE_ROOT at it.");
  }
});

bootstrapAdmin().catch((err) => logger.error({ err }, "Admin bootstrap failed"));
startSavingsScheduler();
