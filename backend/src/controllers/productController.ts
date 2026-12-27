import Review from "../models/Review";
import Product, { ProductDocument } from "../models/Product";
import { findCategory } from "../models/Category";
import { salePrice, validDiscount } from "../utils/discount";
import { visibleFilter } from "../utils/visibility";
import type { ApiHandler } from "../types/api";
import type { IdParams, ProductBody } from "../types/requests";
import { getErrorMessage } from "../utils/errors";

const invalid = (b: ProductBody): string | null => {
  if (!validDiscount(b.discount)) return "Discount must be a whole number from 0 to 90";
  const text = (v: unknown, max: number) => v === undefined || (typeof v === "string" && v.trim().length > 0 && v.length <= max);
  if (!text(b.name, 120) || !text(b.description, 2000)) return "Name (up to 120) and description (up to 2000) cannot be empty";
  if (b.price !== undefined && !(Number.isFinite(Number(b.price)) && Number(b.price) >= 0)) return "Price must be zero or more";
  if (b.stock !== undefined && !(Number.isInteger(Number(b.stock)) && Number(b.stock) >= 0)) return "Stock must be a whole number";
  return null;
};

export const createProduct: ApiHandler<
  { product: ProductDocument },
  ProductBody
> = async (req, res) => {
  try {
    const { name, description, price, category, stock, image } = req.body;

    if (
      !name ||
      !description ||
      price === undefined ||
      !category ||
      stock === undefined
    ) {
      res.status(400).json({
        message: "Name, description, price, category and stock are required"
      });
      return;
    }

    const problem = invalid(req.body);
    if (problem) {
      res.status(400).json({ message: problem });
      return;
    }
    const known = await findCategory(category);
    if (!known) {
      res.status(400).json({ message: "Choose an existing category" });
      return;
    }

    const product = await Product.create({
      name,
      description,
      price: salePrice(Number(price), req.body.discount ?? 0),
      listPrice: Number(price),
      discount: req.body.discount ?? 0,
      category: known.name,
      stock,
      image,
      createdBy: req.user!.id
    });

    res.status(201).json({
      message: "Product created successfully",
      product
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to create product",
      error: getErrorMessage(error)
    });
  }
};

export const getProducts: ApiHandler<{
  count: number;
  products: ProductDocument[];
}> = async (req, res) => {
  try {
    const products = await Product.find(await visibleFilter()).populate("createdBy", "name storeName storeDescription storePhone storeLogo");

    res.status(200).json({
      count: products.length,
      products
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch products",
      error: getErrorMessage(error)
    });
  }
};

export const getProductById: ApiHandler<
  { product: ProductDocument },
  unknown,
  IdParams
> = async (req, res) => {
  try {
    const product = await Product.findOne({ ...(await visibleFilter()), _id: req.params.id }).populate(
      "createdBy",
      "name storeName storeDescription storePhone storeLogo"
    );

    if (!product) {
      res.status(404).json({
        message: "Product not found"
      });
      return;
    }

    res.status(200).json({
      product
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch product",
      error: getErrorMessage(error)
    });
  }
};

export const updateProduct: ApiHandler<
  { product: ProductDocument },
  ProductBody,
  IdParams
> = async (req, res) => {
  try {
    const { name, description, price, category, stock, image } = req.body;

    const product = await Product.findById(req.params.id);

    if (!product) {
      res.status(404).json({
        message: "Product not found"
      });
      return;
    }

    const problem = invalid(req.body);
    if (problem) {
      res.status(400).json({ message: problem });
      return;
    }
    const known = category === undefined ? null : await findCategory(category);
    if (category !== undefined && !known) {
      res.status(400).json({ message: "Choose an existing category" });
      return;
    }

    product.name = name ?? product.name;
    product.description = description ?? product.description;
    // An incoming price is always the list price; the sale price is derived here.
    const list = Number(price ?? product.listPrice ?? product.price);
    product.discount = req.body.discount ?? product.discount ?? 0;
    product.listPrice = list;
    product.price = salePrice(list, product.discount);
    product.category = known?.name ?? product.category;
    product.stock = stock ?? product.stock;
    product.image = image ?? product.image;

    if (typeof req.body.published === "boolean") product.published = req.body.published;

    await product.save();

    res.status(200).json({
      message: "Product updated successfully",
      product
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update product",
      error: getErrorMessage(error)
    });
  }
};

export const deleteProduct: ApiHandler<{}, unknown, IdParams> = async (
  req,
  res
) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      res.status(404).json({
        message: "Product not found"
      });
      return;
    }

    await product.deleteOne();
    await Review.deleteMany({ product: product._id });

    res.status(200).json({
      message: "Product deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete product",
      error: getErrorMessage(error)
    });
  }
};
