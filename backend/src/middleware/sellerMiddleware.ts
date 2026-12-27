import type { NextFunction, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import User from "../models/User";
import Product from "../models/Product";

// Checked in the database on every request, so suspension takes effect at once.
export const seller = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  if (await User.exists({ _id: req.user!.id, sellerStatus: "approved" })) return next();
  res.status(403).json({ message: "Approved seller account required" });
};

export const adminOrSeller = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  if (req.user!.role === "admin") return next();
  await seller(req, res, async () => {
    const id = req.params.id === undefined ? null : String(req.params.id);
    if (id && !(isValidObjectId(id) && (await Product.exists({ _id: id, createdBy: req.user!.id })))) {
      res.status(404).json({ message: "Product not found" });
      return;
    }
    next();
  });
};
