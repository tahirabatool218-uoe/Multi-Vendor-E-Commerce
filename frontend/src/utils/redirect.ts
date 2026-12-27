import type { Location } from "react-router-dom";

/** Where to go after signing in: the page that sent the visitor here, if any. */
export function returnPath(state: unknown, fallback: string): string {
  const from = (state as { from?: Partial<Location> } | null)?.from;
  return from?.pathname ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}` : fallback;
}
