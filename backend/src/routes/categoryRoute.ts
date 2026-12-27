import { Router, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import protect from "../middleware/authMiddleware";
import admin from "../middleware/adminMiddleware";
import { publicRevalidate } from "../middleware/httpCache";
import Category, { keyOf, syncCategories } from "../models/Category";
import Product from "../models/Product";

const router = Router();
const exact = { locale: "en", strength: 2 };
const read = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const load = (id: unknown) => (isValidObjectId(id) ? Category.findById(String(id)) : null);
const valid = (name: string) => name.length >= 1 && name.length <= 60;

router.get("/", publicRevalidate, async (_req: Request, res: Response) => {
  await syncCategories();
  res.json({ categories: await Category.find().sort({ name: 1 }).select("name") });
});

router.post("/", protect, admin, async (req: Request, res: Response) => {
  const name = read(req.body?.name);
  await syncCategories();
  if (!valid(name)) return void res.status(400).json({ message: "Enter a name of up to 60 characters" });
  if (await Category.exists({ key: keyOf(name) })) return void res.status(409).json({ message: "That category already exists" });
  res.status(201).json({ category: await Category.create({ name, key: keyOf(name) }) });
});

router.put("/:id", protect, admin, async (req: Request, res: Response) => {
  const name = read(req.body?.name);
  const category = await load(req.params.id);
  if (!category) return void res.status(404).json({ message: "Category not found" });
  if (!valid(name)) return void res.status(400).json({ message: "Enter a name of up to 60 characters" });
  if (await Category.exists({ key: keyOf(name), _id: { $ne: category._id } })) {
    return void res.status(409).json({ message: "That category already exists" });
  }
  await Product.updateMany({ category: category.name }, { category: name }).collation(exact);
  category.set({ name, key: keyOf(name) });
  await category.save();
  res.json({ category });
});

router.delete("/:id", protect, admin, async (req: Request, res: Response) => {
  const category = await load(req.params.id);
  if (!category) return void res.status(404).json({ message: "Category not found" });
  const used = await Product.countDocuments({ category: category.name }).collation(exact);
  if (used) return void res.status(409).json({ message: `${used} product(s) use this category. Move them first.` });
  await category.deleteOne();
  res.json({ message: "Category deleted" });
});

export default router;
