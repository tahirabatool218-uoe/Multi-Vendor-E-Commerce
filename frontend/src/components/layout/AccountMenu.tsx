import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { BoxIcon, ChevronDownIcon, ReceiptIcon, ShieldIcon, TagIcon } from "../ui/Icons";

export const USER_LINKS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/orders", label: "My orders" },
  { to: "/account", label: "My account" },
  { to: "/account#my-reviews", label: "My reviews" },
  { to: "/refunds", label: "My refunds" },
  { to: "/seller", label: "Sell on the store" },
] as const;

export const ADMIN_LINKS = [
  { to: "/admin/dashboard", label: "Admin dashboard" },
  { to: "/admin/products", label: "Manage products" },
  { to: "/admin/orders", label: "Manage orders" },
  { to: "/admin/reviews", label: "Manage reviews" },
  { to: "/admin/refunds", label: "Manage refunds" },
] as const;

/**
 * Signed-in menu in the header. A disclosure (button + list of links) rather
 * than an ARIA menu, so it works with plain Tab and screen readers. Closes on
 * outside click, Escape (returning focus to the button) and link activation.
 */
export default function AccountMenu() {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);
  const name = user?.name ?? "Account";
  const initial = name.trim().charAt(0).toUpperCase() || "A";

  function handleLogout() {
    setOpen(false);
    logout();
    navigate("/login");
  }

  return (
    <div className="account-menu" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="account-menu__button"
        aria-expanded={open}
        aria-controls="account-menu-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account-menu__avatar" aria-hidden="true">
          {initial}
        </span>
        <span className="account-menu__name">{name}</span>
        <ChevronDownIcon size={16} className="account-menu__chevron" />
      </button>

      {open && (
        <div id="account-menu-panel" className="account-menu__panel">
          <div className="account-menu__who">
            <strong>{name}</strong>
            {user?.email && <span>{user.email}</span>}
          </div>
          <ul>
            {(role === "admin"
              ? [{ to: "/admin/dashboard", label: "Admin dashboard", Icon: BoxIcon }]
              : [
                  { to: "/account", label: "My account", Icon: ShieldIcon },
                  { to: "/orders", label: "My orders", Icon: ReceiptIcon },
                  { to: "/seller", label: "Sell on the store", Icon: TagIcon },
                ]
            ).map(({ to, label, Icon }) => (
              <li key={to}>
                <Link to={to} onClick={() => setOpen(false)}>
                  <Icon size={18} />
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
        </div>
      )}
    </div>
  );
}
