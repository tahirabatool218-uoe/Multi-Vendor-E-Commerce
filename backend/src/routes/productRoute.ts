import { Router } from "express";
import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct
} from "../controllers/productController";
import protect from "../middleware/authMiddleware";
import { adminOrSeller } from "../middleware/sellerMiddleware";
import { publicRevalidate } from "../middleware/httpCache";

const router = Router();

// Public routes
router.get("/", publicRevalidate, getProducts);
router.get("/:id", publicRevalidate, getProductById);

// Admins, or approved sellers on their own products
router.post("/", protect, adminOrSeller, createProduct);
router.put("/:id", protect, adminOrSeller, updateProduct);
router.delete("/:id", protect, adminOrSeller, deleteProduct);

export default router;
