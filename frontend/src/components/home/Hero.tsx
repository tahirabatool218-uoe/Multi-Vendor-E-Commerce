import { Link } from "react-router-dom";
import Button from "../ui/Button";
import HeroShowcase from "./HeroShowcase";
import { useAuth } from "../../context/AuthContext";
import { deriveCategories } from "../../utils/products";
import { pluralize } from "../../utils/formatters";
import type { HeroProps } from "../../types";

const QUICK_CATEGORY_COUNT = 5;

export default function Hero({ products, categoryCount, status }: HeroProps) {
  const { isAuthenticated } = useAuth();
  const hasCatalog = status === "success" && products.length > 0;
  const quickCategories = hasCatalog ? deriveCategories(products).slice(0, QUICK_CATEGORY_COUNT) : [];

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero__inner">
        <div className="hero__content">
          <h1 id="hero-title" className="hero__title">
            Computer gear and accessories from local sellers
          </h1>
          <p className="hero__description">
            Browse the full catalog, see what&rsquo;s in stock and check out from your own account,
            with every order tracked from placement to delivery.
          </p>
          <div className="hero__actions">
            <Button to="/products" variant="light" size="lg">
              Shop all products
            </Button>
            {!isAuthenticated && (
              <Button to="/register" variant="ghost" size="lg" className="hero__outline">
                Create an account
              </Button>
            )}
          </div>

          {quickCategories.length > 0 && (
            <nav className="hero__quick" aria-label="Popular categories">
              <span className="hero__quick-label">Popular:</span>
              {quickCategories.map(({ name }) => (
                <Link key={name} to={`/products?category=${encodeURIComponent(name)}`} className="hero__quick-link">
                  {name}
                </Link>
              ))}
            </nav>
          )}

          {hasCatalog && (
            <p className="hero__note">
              {pluralize(products.length, "product")} available across{" "}
              {pluralize(categoryCount, "category", "categories")}.
            </p>
          )}
        </div>

        <HeroShowcase products={products} status={status} />
      </div>
    </section>
  );
}
