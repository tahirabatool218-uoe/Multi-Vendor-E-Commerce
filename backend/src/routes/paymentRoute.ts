import { Router } from "express";
import {
  createSafepaySession,
  getPaymentConfig,
  verifyOrderPayment
} from "../controllers/paymentController";
import protect from "../middleware/authMiddleware";

const router = Router();

// The webhook is mounted in server.ts, ahead of the JSON body parser.
router.get("/config", getPaymentConfig);
router.post("/safepay/orders/:id/session", protect, createSafepaySession);
router.post("/safepay/orders/:id/verify", protect, verifyOrderPayment);

export default router;
