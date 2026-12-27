import { Router } from "express";
import protect from "../middleware/authMiddleware";
import { publicRevalidate } from "../middleware/httpCache";
import { createReview, myProductReview, myReviews, productReviews, updateMyReview, deleteMyReview } from "../controllers/reviewController";

const router = Router();
router.get("/mine", protect, myReviews);
router.get("/product/:id", publicRevalidate, productReviews);
router.get("/product/:id/me", protect, myProductReview);
router.post("/product/:id", protect, createReview);
router.put("/:id", protect, updateMyReview);
router.delete("/:id", protect, deleteMyReview);

export default router;
