import type { ApiResponse, Product, ProductMutationInput } from "../types";
import api from "./api";
import publicApi from "./publicApi";

export type ProductRequestOptions = { signal?: AbortSignal };

// Cards and details show "Sold by" from the seller's name.
const withSeller = (product: Product): Product =>
  product.createdBy && typeof product.createdBy === "object"
    ? { ...product, vendorName: (product.createdBy as { storeName?: string }).storeName || product.createdBy.name }
    : product;

// GET /products -> { count, products: [...] }
export async function fetchProducts({ signal }: ProductRequestOptions = {}): Promise<Product[]> {
  const { data } = await publicApi.get<ApiResponse<{ count: number; products: Product[] }>>("/products", { signal });
  return Array.isArray(data?.products) ? data.products.map(withSeller) : [];
}

// GET /products/:id -> { product: {...} }
export async function fetchProductById(id: string, { signal }: ProductRequestOptions = {}): Promise<Product | null> {
  const { data } = await publicApi.get<ApiResponse<{ product: Product }>>(`/products/${encodeURIComponent(id)}`, { signal });
  return data?.product ? withSeller(data.product) : null;
}

// POST /products (Admin) -> { message, product }
export async function createProduct(payload: ProductMutationInput): Promise<Product | null> {
  const { data } = await api.post<ApiResponse<{ product: Product }>>("/products", payload);
  return data?.product ?? null;
}

// PUT /products/:id (Admin) -> { message, product }
export async function updateProduct(id: string, payload: ProductMutationInput): Promise<Product | null> {
  const { data } = await api.put<ApiResponse<{ product: Product }>>(`/products/${encodeURIComponent(id)}`, payload);
  return data?.product ?? null;
}

// DELETE /products/:id (Admin) -> { message }
export async function deleteProduct(id: string): Promise<void> {
  await api.delete(`/products/${encodeURIComponent(id)}`);
}

// GET /categories -> { categories: [{ _id, name }] }
export async function fetchCategories({ signal }: ProductRequestOptions = {}): Promise<{ _id: string; name: string }[]> {
  const { data } = await publicApi.get<{ categories: { _id: string; name: string }[] }>("/categories", { signal });
  return data.categories;
}
