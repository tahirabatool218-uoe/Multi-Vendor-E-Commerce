import { useState } from "react";
import { useNavigate } from "react-router-dom";
import SearchBar from "../ui/SearchBar";

interface HeaderSearchProps {
  categories: string[];
  initialQuery?: string;
  initialCategory?: string;
}

/**
 * Header search: sends the shopper to the products page with q/category in
 * the URL, where the listing filters on them. The parent re-keys this
 * component when the URL changes, so the fields always mirror the page.
 */
export default function HeaderSearch({ categories, initialQuery = "", initialCategory = "" }: HeaderSearchProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);

  function handleSubmit(value: string, selectedCategory: string) {
    const params = new URLSearchParams();
    if (value) params.set("q", value);
    if (selectedCategory) params.set("category", selectedCategory);
    const search = params.toString();
    navigate(search ? `/products?${search}` : "/products");
  }

  return (
    <SearchBar
      value={query}
      onChange={setQuery}
      onSubmit={handleSubmit}
      categories={categories}
      category={category}
      onCategoryChange={setCategory}
      placeholder="Search products, brands and categories"
    />
  );
}
