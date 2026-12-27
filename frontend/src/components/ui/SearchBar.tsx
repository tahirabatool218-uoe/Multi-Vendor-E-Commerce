import { useId, type ChangeEvent, type FormEvent } from "react";
import { ChevronDownIcon, SearchIcon } from "./Icons";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string, category: string) => void;
  placeholder?: string;
  /** When provided, a category dropdown is shown before the input. */
  categories?: string[];
  category?: string;
  onCategoryChange?: (category: string) => void;
  size?: "md" | "lg";
  className?: string;
}

/** Marketplace search: optional category select, text input and submit button. */
export default function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Search products",
  categories,
  category = "",
  onCategoryChange,
  size = "md",
  className = "",
}: SearchBarProps) {
  const inputId = useId();
  const selectId = useId();
  const hasCategories = Boolean(categories && categories.length > 0 && onCategoryChange);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(value.trim(), category);
  }

  return (
    <form
      role="search"
      className={["searchbar", size === "lg" && "searchbar--lg", className].filter(Boolean).join(" ")}
      onSubmit={handleSubmit}
    >
      {hasCategories && (
        <div className="searchbar__category">
          <label htmlFor={selectId} className="sr-only">
            Search category
          </label>
          <select
            id={selectId}
            className="searchbar__select"
            value={category}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => onCategoryChange?.(event.target.value)}
          >
            <option value="">All</option>
            {categories!.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDownIcon size={16} className="searchbar__chevron" />
        </div>
      )}

      <label htmlFor={inputId} className="sr-only">
        Search
      </label>
      <input
        id={inputId}
        type="search"
        className="searchbar__input"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
      />

      <button type="submit" className="searchbar__submit" aria-label="Search">
        <SearchIcon size={18} />
      </button>
    </form>
  );
}
