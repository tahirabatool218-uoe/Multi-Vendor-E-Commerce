import { formatPrice } from "../../utils/formatters";
import type { Product } from "../../types";

export default function Was({ product }: { product: Product }) {
  if (!product.discount || product.listPrice === undefined) return null;
  return <small> <s>{formatPrice(product.listPrice)}</s> {product.discount}% off</small>;
}
