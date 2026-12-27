import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import type { ProductCategorySummary } from "../../types";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import { ADMIN_LINKS, USER_LINKS } from "./AccountMenu";

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  categories: ProductCategorySummary[];
}

/** Phone navigation: a drawer holding the pages, categories and account links. */
export default function MobileMenu({ open, onClose, categories }: MobileMenuProps) {
  const { isAuthenticated, user, role, logout } = useAuth();
  const navigate = useNavigate();
  const accountLinks = role === "admin" ? ADMIN_LINKS : USER_LINKS;

  function handleLogout() {
    onClose();
    logout();
    navigate("/login");
  }

  return (
    <Dialog open={open} onClose={onClose} title="Menu" variant="drawer">
      <nav className="mobile-nav" aria-label="Main">
        <ul>
          <li>
            <Link to="/" onClick={onClose}>
              Home
            </Link>
          </li>
          <li>
            <Link to="/products" onClick={onClose}>
              All products
            </Link>
          </li>
        </ul>

        {categories.length > 0 && (
          <>
            <h3 className="mobile-nav__heading">Categories</h3>
            <ul>
              {categories.map(({ name, count }) => (
                <li key={name}>
                  <Link to={`/products?category=${encodeURIComponent(name)}`} onClick={onClose}>
                    {name}
                    <span className="mobile-nav__count num">{count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="mobile-nav__heading">{isAuthenticated ? user?.name ?? "Account" : "Account"}</h3>
        {isAuthenticated ? (
          <ul>
            {accountLinks.map(({ to, label }) => (
              <li key={to}>
                <Link to={to} onClick={onClose}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={handleLogout}>
                Log out
              </button>
            </li>
          </ul>
        ) : (
          <div className="mobile-nav__auth">
            <Button to="/login" variant="secondary" block onClick={onClose}>
              Log in
            </Button>
            <Button to="/register" block onClick={onClose}>
              Create account
            </Button>
          </div>
        )}
      </nav>
    </Dialog>
  );
}
