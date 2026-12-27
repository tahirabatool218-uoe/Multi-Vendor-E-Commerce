import type { Product } from "../types";

export type SortKey = "newest" | "price-asc" | "price-desc" | "name-asc" | "rating";

export const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "newest", label: "Newest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "rating", label: "Top rated" },
];

export const PAGE_SIZE = 12;

/** Everything the products page lets a shopper narrow or reorder by. */
export interface ProductFilters {
  q: string;
  category: string;
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  sort: SortKey;
  page: number;
}

const SORT_KEYS = new Set<string>(SORT_OPTIONS.map((option) => option.value));

function parsePrice(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

/** Reads filters from the URL, so every view is linkable and survives refresh. */
export function parseFilters(params: URLSearchParams): ProductFilters {
  const sort = params.get("sort") ?? "";
  const page = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    q: (params.get("q") ?? "").trim(),
    category: (params.get("category") ?? "").trim(),
    minPrice: parsePrice(params.get("min")),
    maxPrice: parsePrice(params.get("max")),
    inStockOnly: params.get("instock") === "1",
    sort: SORT_KEYS.has(sort) ? (sort as SortKey) : "newest",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** Writes filters back to the URL, leaving out anything that is at its default. */
export function filtersToParams(filters: ProductFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice !== null) params.set("min", String(filters.minPrice));
  if (filters.maxPrice !== null) params.set("max", String(filters.maxPrice));
  if (filters.inStockOnly) params.set("instock", "1");
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}

/** Number of narrowing filters applied (sorting and paging do not count). */
export function countActiveFilters(filters: ProductFilters): number {
  return (
    (filters.q ? 1 : 0) +
    (filters.category ? 1 : 0) +
    (filters.minPrice !== null || filters.maxPrice !== null ? 1 : 0) +
    (filters.inStockOnly ? 1 : 0)
  );
}

/** Every word typed must appear somewhere in the name, description or category. */
function matchesQuery(product: Product, query: string): boolean {
  const haystack = `${product.name} ${product.description} ${product.category}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

export function applyFilters(products: Product[], filters: ProductFilters): Product[] {
  const category = filters.category.toLowerCase();
  return products.filter((product) => {
    if (category && product.category?.trim().toLowerCase() !== category) return false;
    if (filters.q && !matchesQuery(product, filters.q)) return false;
    const price = Number(product.price);
    if (filters.minPrice !== null && !(price >= filters.minPrice)) return false;
    if (filters.maxPrice !== null && !(price <= filters.maxPrice)) return false;
    if (filters.inStockOnly && !(Number(product.stock) > 0)) return false;
    return true;
  });
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const sorted = [...products];
  switch (sort) {
    case "price-asc":
      return sorted.sort((a, b) => Number(a.price) - Number(b.price));
    case "price-desc":
      return sorted.sort((a, b) => Number(b.price) - Number(a.price));
    case "name-asc":
      return sorted.sort((a, b) => a.name.localeCompare(b.name));
    case "rating":
      return sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviewCount ?? 0) - (a.reviewCount ?? 0));
    default:
      return sorted.sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      );
  }
}

export function getPriceBounds(products: Product[]): { min: number; max: number } {
  const prices = products.map((p) => Number(p.price)).filter((n) => Number.isFinite(n));
  if (prices.length === 0) return { min: 0, max: 0 };
  return { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) };
}

export function paginate<T>(items: T[], page: number, pageSize = PAGE_SIZE): { items: T[]; page: number; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(page, 1), pageCount);
  return { items: items.slice((current - 1) * pageSize, current * pageSize), page: current, pageCount };
}
