import { Router } from "express";
import {
  createOrder,
  getMyOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  deleteOrder,
  cancelOrder
} from "../controllers/orderController";
import protect from "../middleware/authMiddleware";
import admin from "../middleware/adminMiddleware";
import { checkPaymentFirst } from "../middleware/paymentMiddleware";

import { transactional } from "../middleware/transaction";

const router = Router();

// User routes
router.post("/", protect, transactional(createOrder));
router.get("/my-orders", protect, getMyOrders);
router.get("/:id", protect, getOrderById);
router.post("/:id/cancel", protect, checkPaymentFirst, transactional(cancelOrder));

// Admin routes
router.get("/", protect, admin, getAllOrders);
router.put("/:id/status", protect, admin, transactional(updateOrderStatus));
router.delete("/:id", protect, admin, transactional(deleteOrder));

export default router;
