import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import walletsRouter from "./wallets";
import transactionsRouter from "./transactions";
import kycRouter from "./kyc";
import conciergeRouter from "./concierge";
import investRouter from "./invest";
import transfersRouter from "./transfers";
import cardsRouter from "./cards";
import depositsRouter from "./deposits";
import withdrawalsRouter from "./withdrawals";
import assistantRouter from "./assistant";
import dashboardRouter from "./dashboard";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/wallets", walletsRouter);
router.use("/transactions", transactionsRouter);
router.use("/kyc", kycRouter);
router.use("/concierge", conciergeRouter);
router.use("/invest", investRouter);
router.use("/transfers", transfersRouter);
router.use("/cards", cardsRouter);
router.use("/deposits", depositsRouter);
router.use("/withdrawals", withdrawalsRouter);
router.use("/assistant", assistantRouter);
router.use("/dashboard", dashboardRouter);
router.use("/admin", adminRouter);

export default router;
