import { NavLink, Outlet } from "react-router-dom";
import "../../styles/seller.css";
import { useAuth } from "../../context/AuthContext";
import { BoxIcon, ClipboardListIcon, ReceiptIcon, TagIcon } from "../ui/Icons";

const LINKS = [
  { to: "/dashboard", label: "Overview", Icon: BoxIcon },
  { to: "/orders", label: "My orders", Icon: ReceiptIcon },
  { to: "/refunds", label: "Refunds", Icon: TagIcon },
  { to: "/account", label: "Account & reviews", Icon: ClipboardListIcon },
];

export default function CustomerShell() {
  const { role, user } = useAuth();
  if (role === "admin") return <Outlet />;
  return (
    <div className="customer-shell">
      <nav className="side-nav" aria-label="My account">
        {user?.email && <p className="side-nav__who">Signed in as<strong>{user.email}</strong></p>}
        {LINKS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to}><Icon size={18} />{label}</NavLink>
        ))}
      </nav>
      <div className="admin-main"><Outlet /></div>
    </div>
  );
}
