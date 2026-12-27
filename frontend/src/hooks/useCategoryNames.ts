import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogKeys } from "../lib/queryClient";
import { fetchCategories } from "../services/productService";

/** Category names for filters and the product form. Empty until loaded. */
export default function useCategoryNames(): string[] {
  const { data } = useQuery({
    queryKey: catalogKeys.categories,
    queryFn: ({ signal }) => fetchCategories({ signal }),
    staleTime: 5 * 60_000,
  });
  return useMemo(() => data?.map((category) => category.name) ?? [], [data]);
}
