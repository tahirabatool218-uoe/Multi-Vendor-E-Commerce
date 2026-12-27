import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Product } from "../types";
import { catalogKeys } from "../lib/queryClient";
import { fetchProducts } from "../services/productService";
import { getErrorMessage } from "../utils/errors";

const NO_PRODUCTS: Product[] = [];

/**
 * The catalog is read by the header, footer, home page, products page and
 * product details. They share one cached query. Cached data stays on screen
 * while it is refreshed, and a failed refresh keeps the last good list.
 *
 * Returns { products, status, error, reload }.
 */
export default function useProducts() {
  const { data, error, isError, refetch } = useQuery({
    queryKey: catalogKeys.products,
    queryFn: ({ signal }) => fetchProducts({ signal }),
  });

  const status: "loading" | "success" | "error" = data ? "success" : isError ? "error" : "loading";
  const reload = useCallback(() => void refetch(), [refetch]);

  return {
    products: data ?? NO_PRODUCTS,
    status,
    error: status === "error" ? getErrorMessage(error, "Unable to load products. Please try again.") : "",
    reload,
  };
}
