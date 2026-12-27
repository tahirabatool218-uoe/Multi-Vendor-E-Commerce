import type { Types } from "mongoose";
import type { PricingLine } from "./pricing";

export const FALLBACK_SELLER_NAME = "Marketplace seller";

// Product.createdBy after `.populate("createdBy", "name")`. It is null when the
// seller account no longer exists.
export type PopulatedSeller = { _id: Types.ObjectId; name: string; storeName?: string } | null;

export const CART_POPULATE = {
  path: "items.product",
  populate: { path: "createdBy", select: "name storeName" }
};

export const sellerOf = (createdBy: unknown): { sellerId: string; sellerName: string } => {
  const seller = createdBy as PopulatedSeller;
  return {
    sellerId: seller?._id?.toString() ?? "unknown",
    sellerName: seller?.storeName || seller?.name || FALLBACK_SELLER_NAME
  };
};

export const toPricingLine = (
  product: { price: number; createdBy: unknown },
  quantity: number
): PricingLine => ({ price: product.price, quantity, ...sellerOf(product.createdBy) });
