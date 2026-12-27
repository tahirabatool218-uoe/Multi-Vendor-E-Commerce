import { QueryClient } from "@tanstack/react-query";

// Only public catalog data goes into this cache. Carts, orders, payments,
// refunds, finance, account and admin data are always requested directly.
export const catalogKeys = {
  all: ["catalog"] as const,
  products: ["catalog", "products"] as const,
  product: (id: string) => ["catalog", "product", id] as const,
  categories: ["catalog", "categories"] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      retry: false,
    },
  },
});

// Writes to these paths can change what the catalog shows: products, stock,
// prices, categories, ratings or which sellers are visible.
const AFFECTS_CATALOG = /^\/(products|categories|orders|payments|refunds|reviews|admin|seller)\b/;

export function invalidateCatalogAfter(method: string | undefined, url: string | undefined, failed: boolean): void {
  if (!method || method.toLowerCase() === "get" || !url) return;
  // A successful cart change alters no catalog data; a rejected one can mean stale stock.
  if (!AFFECTS_CATALOG.test(url) && !(failed && url.startsWith("/cart"))) return;

  // Drop copies nobody is looking at, so they can't flash old values later,
  // and refetch the ones on screen.
  queryClient.removeQueries({ queryKey: catalogKeys.all, type: "inactive" });
  void queryClient.cancelQueries({ queryKey: catalogKeys.all }).then(() =>
    queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  );
}
