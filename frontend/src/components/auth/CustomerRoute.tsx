import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

/** Nested inside ProtectedRoute: account pages are for customers, not admins. */
export default function CustomerRoute() {
  const { role } = useAuth();
  return role === "admin" ? <Navigate to="/admin/dashboard" replace /> : <Outlet />;
}
