import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Product } from "../types";
import { fetchProducts } from "../services/productService";
import { getErrorMessage } from "../utils/errors";

type ProductsState = {
  products: Product[];
  status: "loading" | "success" | "error";
  error: string;
};

/**
 * The catalog is read by the header (category strip), footer, home page,
 * products page and product details (related items). A small module-level
 * store lets them share one request instead of each fetching the full list.
 *
 * - Data is reused for STALE_MS, then silently refreshed in the background
 *   the next time a component mounts, so a page never flashes back to a
 *   loading state when data is already on screen.
 * - A failed background refresh keeps the products that are already loaded.
 */
const STALE_MS = 20_000;

let snapshot: ProductsState = { products: [], status: "loading", error: "" };
let fetchedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: ProductsState) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function load({ force = false }: { force?: boolean } = {}): Promise<void> {
  if (inflight) return inflight;
  const isFresh = snapshot.status === "success" && Date.now() - fetchedAt < STALE_MS;
  if (isFresh && !force) return Promise.resolve();

  // Only show the loading state when there is nothing on screen to keep.
  if (snapshot.status !== "success" && snapshot.status !== "loading") {
    publish({ products: [], status: "loading", error: "" });
  }

  inflight = fetchProducts()
    .then((products) => {
      fetchedAt = Date.now();
      publish({ products, status: "success", error: "" });
    })
    .catch((error: unknown) => {
      if (snapshot.status === "success") return; // keep showing the last good list
      publish({
        products: [],
        status: "error",
        error: getErrorMessage(error, "Unable to load products. Please try again."),
      });
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => snapshot;

/** Loads the product list. Returns { products, status, error, reload }. */
export default function useProducts() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    void load();
  }, []);

  const reload = useCallback(() => {
    if (snapshot.status === "error") publish({ products: [], status: "loading", error: "" });
    void load({ force: true });
  }, []);

  return { ...state, reload };
}
