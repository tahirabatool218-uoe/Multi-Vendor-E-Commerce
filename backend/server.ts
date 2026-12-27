import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cors from "cors";
import connectDB from "./src/config/db";
import authRoutes from "./src/routes/authRoute";
import productRoutes from "./src/routes/productRoute";
import cartRoutes from "./src/routes/cartRoute";
import orderRoutes from "./src/routes/orderRoute";
import uploadRoutes from "./src/routes/uploadRoute";
import adminRoutes from "./src/routes/adminRoute";
import categoryRoutes from "./src/routes/categoryRoute";
import sellerRoutes from "./src/routes/sellerRoute";
import userRoutes from "./src/routes/userRoute";
import { publishPending } from "./src/controllers/reviewController";
import reviewRoutes from "./src/routes/reviewRoute";
import paymentRoutes from "./src/routes/paymentRoute";
import refundRoutes from "./src/routes/refundRoute";
import financeRoutes from "./src/routes/financeRoute";
import { safepayWebhook } from "./src/controllers/paymentController";
import { checkSafepayEnv } from "./src/services/safepay";
import { noStore } from "./src/middleware/httpCache";

dotenv.config();



const missingEnv = ["MONGO_URI", "JWT_SECRET"].filter(
  (name) => !process.env[name]
);

if (missingEnv.length > 0) {
  console.error(
    `Missing required environment variables: ${missingEnv.join(", ")}. ` +
      "Copy backend/.env.example to backend/.env and fill in the values."
  );
  process.exit(1);
}

const safepayEnv = checkSafepayEnv();
safepayEnv.warnings.forEach((warning) => console.warn(`Safepay: ${warning}`));
if (safepayEnv.errors.length > 0) {
  console.error(`Invalid Safepay configuration: ${safepayEnv.errors.join("; ")}.`);
  process.exit(1);
}

const app = express();

app.use(cors());
// Public catalog routes override this; see src/middleware/httpCache.ts.
app.use("/api", noStore);
// Signature verification needs the exact bytes, so this comes before express.json().
app.post("/api/payments/safepay/webhook", express.raw({ type: "*/*", limit: "100kb" }), safepayWebhook);
app.use(express.json());

connectDB().then(publishPending).catch((error) => console.error("Could not publish older reviews:", error));

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/seller", sellerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/refunds", refundRoutes);
app.use("/api/finance", financeRoutes);

app.get("/", (req: Request, res: Response) => {
  res.json({
    message: "E-commerce API is running"
  });
});

const PORT = process.env.PORT || 5000;

// Express 5 passes startup errors to this callback. Without the check, a busy
// port still prints "Server running" while another process answers requests.
app.listen(PORT, (error?: NodeJS.ErrnoException) => {
  if (error) {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${PORT} is already in use, so this backend did not start. Stop the other process (often an older copy of this backend) and try again.`
        : `Server failed to start: ${error.message}`
    );
    process.exit(1);
  }
  console.log(`Server running on port ${PORT}`);
});
