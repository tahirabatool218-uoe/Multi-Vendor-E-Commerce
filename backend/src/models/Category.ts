import mongoose, { Schema } from "mongoose";
import Product from "./Product";

export interface ICategory { name: string; key: string }
const schema = new Schema<ICategory>({
  name: { type: String, required: true },
  key: { type: String, required: true, unique: true }
}, { timestamps: true });
const Category = mongoose.model<ICategory>("Category", schema);

export const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

// Registers text categories already on products. Never edits products.
export async function syncCategories() {
  const names: string[] = await Product.distinct("category");
  for (const name of names) {
    await Category.updateOne({ key: keyOf(name) }, { $setOnInsert: { name } }, { upsert: true });
  }
}

export async function findCategory(name: unknown) {
  if (typeof name !== "string") return null;
  await syncCategories();
  return Category.findOne({ key: keyOf(name) });
}
export default Category;
