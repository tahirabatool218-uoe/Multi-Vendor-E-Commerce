import { Route, Routes } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import HomePage from "./pages/HomePage";
import ProductsPage from "./pages/ProductsPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import PaymentReturnPage from "./pages/PaymentReturnPage";
import OrdersPage from "./pages/OrdersPage";
import SellerEarningsPage from "./pages/SellerEarningsPage";
import AdminPayoutsPage from "./pages/admin/AdminPayoutsPage";
import RefundsPage from "./pages/RefundsPage";
import AdminRefundsPage from "./pages/admin/AdminRefundsPage";
import OrderDetailsPage from "./pages/OrderDetailsPage";
import SellerPage from "./pages/SellerPage";
import AdminReviewsPage from "./pages/admin/AdminReviewsPage";
import AdminSellersPage from "./pages/admin/AdminSellersPage";
import { SellerOrderPage } from "./pages/SellerTools";
import NotFoundPage from "./pages/NotFoundPage";
import DesignSystemPage from "./pages/DesignSystemPage";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AdminRoute from "./components/auth/AdminRoute";
import CustomerShell from "./components/layout/CustomerShell";
import CustomerRoute from "./components/auth/CustomerRoute";
import AccountPage from "./pages/AccountPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminOrderDetailsPage from "./pages/admin/AdminOrderDetailsPage";
import AdminOrdersPage from "./pages/admin/AdminOrdersPage";

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:id" element={<ProductDetailsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<CustomerShell />}><Route path="dashboard" element={<DashboardPage />} /></Route>
          <Route path="seller" element={<SellerPage />} />
          <Route path="seller/earnings" element={<SellerEarningsPage />} />
          <Route path="seller/orders/:id" element={<SellerOrderPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="payment/return/:orderId" element={<PaymentReturnPage key="return" />} />
          <Route path="payment/cancel/:orderId" element={<PaymentReturnPage key="cancel" cancelled />} />
          <Route element={<CustomerShell />}>
            <Route path="orders" element={<OrdersPage />} />
            <Route path="refunds" element={<RefundsPage />} />
          <Route path="orders/:id" element={<OrderDetailsPage />} />
          <Route element={<CustomerRoute />}>
            <Route path="account" element={<AccountPage />} />
          </Route>
          </Route>
        </Route>

        <Route path="admin" element={<AdminRoute />}>
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="orders/:id" element={<AdminOrderDetailsPage />} />
          <Route path="sellers" element={<AdminSellersPage />} />
          <Route path="customers" element={<AdminCustomersPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="refunds" element={<AdminRefundsPage />} />
          <Route path="payouts" element={<AdminPayoutsPage />} />
        </Route>

        <Route path="design-system" element={<DesignSystemPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
