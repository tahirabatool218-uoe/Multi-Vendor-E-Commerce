import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogKeys } from "../lib/queryClient";
import { fetchProductById } from "../services/productService";
import { getErrorMessage, isNotFoundError } from "../utils/errors";
import { isValidProductId } from "../utils/products";
import type { Product } from "../types";

type ProductHookResult = {
  product: Product | null;
  status: "loading" | "success" | "not-found" | "error";
  error: string;
  reload: () => void;
};

/**
 * Loads a single product.
 * status: "loading" | "success" | "not-found" | "error"
 *
 * A previously viewed product is shown at once and re-checked with the server
 * on every visit (staleTime 0), because price and stock matter here.
 */
export default function useProduct(id: string | undefined): ProductHookResult {
  const valid = Boolean(id) && isValidProductId(id as string);
  const { data, error, isError, refetch } = useQuery({
    queryKey: catalogKeys.product(id ?? ""),
    queryFn: ({ signal }) => fetchProductById(id as string, { signal }),
    enabled: valid,
    staleTime: 0,
  });

  const reload = useCallback(() => void refetch(), [refetch]);
  const result = (status: ProductHookResult["status"], product: Product | null = null, message = "") => ({
    product,
    status,
    error: message,
    reload,
  });

  // A 404 wins over cached data: the product was deleted or unpublished.
  if (!valid || (isError && isNotFoundError(error)) || data === null) return result("not-found");
  if (data) return result("success", data);
  if (isError) return result("error", null, getErrorMessage(error, "Unable to load this product. Please try again."));
  return result("loading");
}
