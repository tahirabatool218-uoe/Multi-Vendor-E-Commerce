import { useMemo } from "react";
import { Link } from "react-router-dom";
import { APP_NAME } from "../../config";
import { useAuth } from "../../context/AuthContext";
import useProducts from "../../hooks/useProducts";
import { deriveCategories } from "../../utils/products";
import Brand from "./Brand";

type FooterLink = {
  to: string;
  label: string;
};

function FooterLinks({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title}>
      <h2 className="footer__title">{title}</h2>
      <ul className="footer__list">
        {links.map(({ to, label }) => (
          <li key={to}>
            <Link to={to}>{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function Footer() {
  const { isAuthenticated, role } = useAuth();
  const { products } = useProducts();
  const categories = useMemo(() => deriveCategories(products).slice(0, 5), [products]);

  const shopLinks: FooterLink[] = [
    { to: "/products", label: "All products" },
    ...categories.map(({ name }) => ({ to: `/products?category=${encodeURIComponent(name)}`, label: name })),
  ];

  let accountLinks: FooterLink[];
  if (!isAuthenticated) {
    accountLinks = [
      { to: "/login", label: "Log in" },
      { to: "/register", label: "Create account" },
    ];
  } else if (role === "admin") {
    accountLinks = [
      { to: "/admin/dashboard", label: "Admin dashboard" },
      { to: "/admin/orders", label: "Manage orders" },
      { to: "/admin/reviews", label: "Manage reviews" },
      { to: "/admin/refunds", label: "Manage refunds" },
    ];
  } else {
    accountLinks = [
      { to: "/dashboard", label: "Dashboard" },
      { to: "/cart", label: "Cart" },
      { to: "/orders", label: "My orders" },
      { to: "/account", label: "My account" },
    ];
  }

  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__about">
          <Brand />
          <p>
            Discover products, build your cart and follow every order from one account. Stock is
            checked at every step, so what you see is what you can buy.
          </p>
        </div>
        <FooterLinks title="Shop" links={shopLinks} />
        <FooterLinks title="Account" links={accountLinks} />
      </div>
      <div className="container">
        <div className="footer__bottom">
          <p>
            &copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
          
        </div>
      </div>
    </footer>
  );
}
