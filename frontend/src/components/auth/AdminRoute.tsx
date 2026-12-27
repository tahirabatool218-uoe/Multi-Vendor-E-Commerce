import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { BoxIcon, ClipboardListIcon, ClockIcon, ReceiptIcon, ShoppingCartIcon, StarIcon, TruckIcon } from "../ui/Icons";

const LINKS = [
  ["dashboard", ClockIcon], ["products", BoxIcon], ["categories", ClipboardListIcon], ["orders", ReceiptIcon],
  ["reviews", StarIcon], ["refunds", StarIcon], ["payouts", ReceiptIcon], ["customers", ShoppingCartIcon], ["sellers", TruckIcon],
] as const;

/**
 * Gates nested routes behind an authenticated admin session.
 * - Not logged in -> /login (with the attempted location, like ProtectedRoute).
 * - Logged in but not an admin -> /dashboard (normal users never see admin UI).
 */
export default function AdminRoute() {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (role !== "admin") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="admin-shell">
      <nav className="admin-nav side-nav side-nav--dark" aria-label="Admin">
        {LINKS.map(([p, Icon]) => (
          <NavLink key={p} to={`/admin/${p}`}><Icon size={18} />{p[0].toUpperCase() + p.slice(1)}</NavLink>
        ))}
      </nav>
      <div className="admin-main"><Outlet /></div>
    </div>
  );
}
