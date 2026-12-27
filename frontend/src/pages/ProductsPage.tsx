import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import useProducts from "../hooks/useProducts";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { deriveCategories } from "../utils/products";
import { formatPrice, pluralize } from "../utils/formatters";
import {
  PAGE_SIZE,
  SORT_OPTIONS,
  applyFilters,
  countActiveFilters,
  filtersToParams,
  getPriceBounds,
  paginate,
  parseFilters,
  sortProducts,
  type ProductFilters,
  type SortKey,
} from "../utils/productFilters";
import ProductGrid, { ProductGridSkeleton } from "../components/product/ProductGrid";
import FilterPanel from "../components/filters/FilterPanel";
import ActiveFilters, { type ActiveFilterChip } from "../components/filters/ActiveFilters";
import Button from "../components/ui/Button";
import Dialog from "../components/ui/Dialog";
import EmptyState from "../components/ui/EmptyState";
import ErrorMessage from "../components/ui/ErrorMessage";
import { FilterIcon } from "../components/ui/Icons";
import PageHeader from "../components/ui/PageHeader";
import Pagination from "../components/ui/Pagination";

/**
 * Catalog listing. Filtering, sorting and paging all run in the browser on the
 * already-loaded product list (the API has no query support), and every choice
 * is mirrored in the URL so views can be linked and survive a refresh.
 */
export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, status, error, reload } = useProducts();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const categories = useMemo(() => deriveCategories(products), [products]);
  const priceBounds = useMemo(() => getPriceBounds(products), [products]);

  const parsed = useMemo(() => parseFilters(searchParams), [searchParams]);
  // Resolve the URL value to a real category so casing always matches the data.
  const activeCategory = categories.find((c) => c.name.toLowerCase() === parsed.category.toLowerCase());
  const filters: ProductFilters = { ...parsed, category: activeCategory?.name ?? parsed.category };
  const activeCount = countActiveFilters(filters);

  const matches = useMemo(
    () => sortProducts(applyFilters(products, filters), filters.sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filters` is rebuilt each render from `parsed` and `activeCategory`
    [products, parsed, activeCategory],
  );
  const paged = paginate(matches, filters.page);

  const heading = filters.q ? `Results for “${filters.q}”` : (activeCategory?.name ?? "All products");
  useDocumentTitle(filters.q ? `Results for ${filters.q}` : (activeCategory?.name ?? "Products"));

  function update(patch: Partial<ProductFilters>) {
    setSearchParams(filtersToParams({ ...filters, page: 1, ...patch }));
  }

  function clearAll() {
    update({ q: "", category: "", minPrice: null, maxPrice: null, inStockOnly: false });
  }

  function changePage(page: number) {
    update({ page });
    window.scrollTo({ top: 0 });
  }

  const chips: ActiveFilterChip[] = [];
  if (filters.q) chips.push({ key: "q", label: `Search: “${filters.q}”`, onRemove: () => update({ q: "" }) });
  if (filters.category) {
    chips.push({ key: "category", label: `Category: ${filters.category}`, onRemove: () => update({ category: "" }) });
  }
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    let label = `${formatPrice(filters.minPrice ?? 0)} – ${formatPrice(filters.maxPrice ?? priceBounds.max)}`;
    if (filters.maxPrice === null) label = `From ${formatPrice(filters.minPrice ?? 0)}`;
    else if (filters.minPrice === null) label = `Up to ${formatPrice(filters.maxPrice)}`;
    chips.push({ key: "price", label, onRemove: () => update({ minPrice: null, maxPrice: null }) });
  }
  if (filters.inStockOnly) chips.push({ key: "stock", label: "In stock", onRemove: () => update({ inStockOnly: false }) });

  const breadcrumbs = [
    { label: "Home", to: "/" },
    { label: "Products", to: filters.q || filters.category ? "/products" : undefined },
    ...(filters.q ? [{ label: "Search" }] : filters.category ? [{ label: filters.category }] : []),
  ];

  const panelProps = {
    categories,
    totalCount: products.length,
    filters,
    priceBounds,
    onChange: update,
    onClear: clearAll,
    hasActiveFilters: activeCount > 0,
  };

  let results;
  if (matches.length === 0) {
    results = (
      <EmptyState
        title="No products match your filters"
        message="Try a different search, or remove some filters to see more of the catalog."
        actionLabel="Clear all filters"
        actionTo="/products"
      />
    );
  } else {
    const from = (paged.page - 1) * PAGE_SIZE + 1;
    const to = from + paged.items.length - 1;
    results = (
      <>
        <ProductGrid products={paged.items} eagerCount={4} />
        <div className="catalog__pager">
          <p className="catalog__range num">
            Showing {from}–{to} of {matches.length}
          </p>
          <Pagination page={paged.page} pageCount={paged.pageCount} onChange={changePage} />
        </div>
      </>
    );
  }

  let body;
  if (status === "loading") {
    body = <ProductGridSkeleton count={8} />;
  } else if (status === "error") {
    body = <ErrorMessage title="Products unavailable" message={error} onRetry={reload} />;
  } else if (products.length === 0) {
    body = (
      <EmptyState
        title="No products yet"
        message="The catalog is empty right now. Check back soon."
        actionLabel="Back to home"
        actionTo="/"
      />
    );
  } else {
    body = (
      <div className="catalog">
        <aside className="catalog__sidebar" aria-label="Filters">
          <FilterPanel {...panelProps} idPrefix="side" />
        </aside>

        <div className="catalog__main">
          <div className="catalog__toolbar">
            <p className="catalog__count" aria-live="polite">
              {pluralize(matches.length, "product")}
            </p>
            <div className="catalog__controls">
              <Button
                variant="secondary"
                size="sm"
                className="catalog__filter-btn"
                onClick={() => setDrawerOpen(true)}
                aria-haspopup="dialog"
              >
                <FilterIcon size={16} />
                Filters{activeCount > 0 ? ` (${activeCount})` : ""}
              </Button>
              <label className="catalog__sort">
                <span className="sr-only">Sort by</span>
                <select
                  className="select select--compact"
                  value={filters.sort}
                  onChange={(event) => update({ sort: event.target.value as SortKey })}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <ActiveFilters chips={chips} onClear={clearAll} />
          {results}
        </div>

        <Dialog
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Filters"
          variant="drawer"
          footer={
            <>
              <Button variant="ghost" onClick={clearAll} disabled={activeCount === 0}>
                Clear all
              </Button>
              <Button onClick={() => setDrawerOpen(false)}>Show {pluralize(matches.length, "result")}</Button>
            </>
          }
        >
          <FilterPanel {...panelProps} idPrefix="drawer" hasActiveFilters={false} />
        </Dialog>
      </div>
    );
  }

  return (
    <section className="page">
      <div className="container">
        <PageHeader
          title={heading}
          description={
            filters.q || activeCategory ? undefined : "Browse everything currently in the catalog."
          }
          breadcrumbs={breadcrumbs}
        />
        {body}
      </div>
    </section>
  );
}
