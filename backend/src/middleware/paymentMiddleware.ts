import type { NextFunction, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import Order from "../models/Order";
import { safepayConfig } from "../services/safepay";
import { reconcileOrder } from "../services/payments";
import { getErrorMessage } from "../utils/errors";

// Before a customer cancels an online order, ask Safepay whether it was paid
// after all. Runs outside the cancellation transaction. If Safepay cannot be
// reached the cancellation continues; a late payment is then flagged for refund.
export const checkPaymentFirst = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (
      safepayConfig().enabled &&
      isValidObjectId(id) &&
      (await Order.exists({ _id: id, user: req.user!.id, paymentMethod: "safepay" }))
    ) {
      await reconcileOrder(id);
    }
  } catch (error) {
    console.error("Payment check before cancelling failed:", getErrorMessage(error));
  }
  next();
};
