import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User";
import {
  addAddress,
  deleteAddress,
  getProfile,
  updateAddress,
  updateProfile
} from "../controllers/userController";
import protect from "../middleware/authMiddleware";

const router = Router();

router.get("/me", protect, getProfile);
router.put("/me", protect, updateProfile);
router.put("/me/password", protect, async (req, res) => {
  const { current, next } = req.body ?? {};
  if (typeof current !== "string" || typeof next !== "string" || next.length < 6 || next.length > 72)
    return void res.status(400).json({ message: "New password must be 6 to 72 characters" });
  const user = await User.findById(req.user!.id).select("+password");
  if (!user || !(await bcrypt.compare(current, user.password)))
    return void res.status(400).json({ message: "Current password is wrong" });
  user.password = await bcrypt.hash(next, 10);
  await user.save();
  res.json({ message: "Password changed" });
});
router.post("/me/addresses", protect, addAddress);
router.put("/me/addresses/:addressId", protect, updateAddress);
router.delete("/me/addresses/:addressId", protect, deleteAddress);

export default router;
