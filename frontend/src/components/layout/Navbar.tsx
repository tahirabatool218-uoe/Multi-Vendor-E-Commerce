import { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import Brand from "./Brand";
import HeaderSearch from "./HeaderSearch";
import AccountMenu from "./AccountMenu";
import RefundBell from "./RefundBell";
import MobileMenu from "./MobileMenu";
import ThemeToggle from "../ui/ThemeToggle";
import { CartIcon, MenuIcon } from "../ui/Icons";
import { useAuth } from "../../context/AuthContext";
import { useCartContext } from "../../context/CartContext";
import useProducts from "../../hooks/useProducts";
import { deriveCategories } from "../../utils/products";

const STRIP_CATEGORY_LIMIT = 8;

/**
 * Marketplace header: brand, search, cart and account on one bar, with a
 * category strip below on desktop. On phones the bar collapses to menu +
 * brand + actions, search drops to its own row, and the drawer carries the
 * categories and account links.
 */
export default function Navbar() {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, role } = useAuth();
  const { itemCount } = useCartContext();
  const { products, status } = useProducts();

  const categories = useMemo(() => deriveCategories(products), [products]);
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const menuOpen = openedOn === pathname;

  const onProducts = pathname === "/products";
  const query = onProducts ? searchParams.get("q") ?? "" : "";
  const activeCategory = onProducts ? (searchParams.get("category") ?? "").toLowerCase() : "";
  const showCart = role !== "admin";
  const cartLabel = itemCount > 0 ? `Cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}` : "Cart";
  const stripCategories = categories.slice(0, STRIP_CATEGORY_LIMIT);

  return (
    <header className="site-header">
      <div className="container store-header">
        <button
          type="button"
          className="icon-btn store-header__menu"
          onClick={() => setOpenedOn(pathname)}
          aria-label="Open menu"
          aria-haspopup="dialog"
        >
          <MenuIcon size={22} />
        </button>

        <div className="store-header__brand">
          <Brand />
        </div>

        <div className="store-header__search">
          <HeaderSearch
            key={`${query}|${activeCategory}`}
            categories={categories.map((category) => category.name)}
            initialQuery={query}
            initialCategory={categories.find((c) => c.name.toLowerCase() === activeCategory)?.name ?? ""}
          />
        </div>

        <div className="store-header__actions">
          <ThemeToggle />
          {showCart && (
            <Link to="/cart" className="icon-btn" aria-label={cartLabel}>
              <CartIcon size={22} />
              {itemCount > 0 && (
                <span className="icon-btn__badge num" aria-hidden="true">
                  {itemCount > 99 ? "99+" : itemCount}
                </span>
              )}
            </Link>
          )}
          <div className="store-header__account">
            {isAuthenticated ? (
              <>
              <RefundBell />
              <AccountMenu />
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost btn--sm">
                  Log in
                </Link>
                <Link to="/register" className="btn btn--primary btn--sm">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {status === "success" && stripCategories.length > 0 && (
        <nav className="category-strip" aria-label="Product categories">
          <ul className="container category-strip__list">
            <li>
              <Link
                to="/products"
                className="category-strip__link"
                aria-current={onProducts && !activeCategory && !query ? "page" : undefined}
              >
                All products
              </Link>
            </li>
            {stripCategories.map(({ name }) => (
              <li key={name}>
                <Link
                  to={`/products?category=${encodeURIComponent(name)}`}
                  className="category-strip__link"
                  aria-current={activeCategory === name.toLowerCase() ? "page" : undefined}
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <MobileMenu open={menuOpen} onClose={() => setOpenedOn(null)} categories={categories} />
    </header>
  );
}
