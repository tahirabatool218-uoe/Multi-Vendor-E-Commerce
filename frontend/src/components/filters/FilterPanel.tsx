import type { FormEvent } from "react";
import { CURRENCY } from "../../config";
import type { ProductCategorySummary } from "../../types";
import type { ProductFilters } from "../../utils/productFilters";
import Button from "../ui/Button";

interface FilterPanelProps {
  categories: ProductCategorySummary[];
  /** Products in the whole catalog, shown beside "All categories". */
  totalCount: number;
  filters: ProductFilters;
  priceBounds: { min: number; max: number };
  onChange: (patch: Partial<ProductFilters>) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  /** Keeps element ids unique when the panel renders twice (sidebar + drawer). */
  idPrefix: string;
}

function toNumberOrNull(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

/** Category, price and availability filters. Shared by the sidebar and the mobile drawer. */
export default function FilterPanel({
  categories,
  totalCount,
  filters,
  priceBounds,
  onChange,
  onClear,
  hasActiveFilters,
  idPrefix,
}: FilterPanelProps) {
  const activeCategory = filters.category.toLowerCase();

  function handlePriceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    let min = toNumberOrNull(data.get("min"));
    let max = toNumberOrNull(data.get("max"));
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    onChange({ minPrice: min, maxPrice: max });
  }

  return (
    <div className="filters">
      <fieldset className="filter-group">
        <legend className="filter-group__title">Category</legend>
        <ul className="filter-list">
          <li>
            <label className="filter-option">
              <input
                type="radio"
                className="radio"
                name={`${idPrefix}-category`}
                checked={activeCategory === ""}
                onChange={() => onChange({ category: "" })}
              />
              <span>All categories</span>
              <span className="filter-option__count num">{totalCount}</span>
            </label>
          </li>
          {categories.map(({ name, count }) => (
            <li key={name}>
              <label className="filter-option">
                <input
                  type="radio"
                  className="radio"
                  name={`${idPrefix}-category`}
                  checked={activeCategory === name.toLowerCase()}
                  onChange={() => onChange({ category: name })}
                />
                <span>{name}</span>
                <span className="filter-option__count num">{count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="filter-group">
        <legend className="filter-group__title">Price ({CURRENCY})</legend>
        {/* Re-keyed so the inputs reset when a chip or "Clear all" removes the range. */}
        <form
          className="filter-price"
          onSubmit={handlePriceSubmit}
          key={`${filters.minPrice ?? ""}-${filters.maxPrice ?? ""}`}
        >
          <div className="filter-price__fields">
            <input
              name="min"
              type="number"
              inputMode="numeric"
              min={0}
              className="input"
              aria-label="Minimum price"
              placeholder={String(priceBounds.min)}
              defaultValue={filters.minPrice ?? ""}
            />
            <span aria-hidden="true">to</span>
            <input
              name="max"
              type="number"
              inputMode="numeric"
              min={0}
              className="input"
              aria-label="Maximum price"
              placeholder={String(priceBounds.max)}
              defaultValue={filters.maxPrice ?? ""}
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" block>
            Apply price
          </Button>
        </form>
      </fieldset>

      <fieldset className="filter-group">
        <legend className="filter-group__title">Availability</legend>
        <label className="filter-option">
          <input
            type="checkbox"
            className="checkbox"
            checked={filters.inStockOnly}
            onChange={(event) => onChange({ inStockOnly: event.target.checked })}
          />
          <span>In stock only</span>
        </label>
      </fieldset>

      {hasActiveFilters && (
        <Button variant="ghost" size="sm" block onClick={onClear}>
          Clear all filters
        </Button>
      )}
    </div>
  );
}
