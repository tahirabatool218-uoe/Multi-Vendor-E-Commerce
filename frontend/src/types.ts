import type { Dispatch, MouseEventHandler, ReactNode, SetStateAction } from "react";

export type ThemeName = "light" | "dark";
export type UserRole = "admin" | "user";

export const ORDER_STATUS_OPTIONS = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUS_OPTIONS)[number];

/** Standard shape for successful API responses that include a payload. */
export type ApiResponse<T extends object> = { message?: string } & T;

export interface ApiErrorPayload {
  message: string;
  error?: string;
}

export interface User {
  /** The auth API serializes MongoDB IDs as `id`. */
  id: string;
  /** Some populated Mongoose responses may expose `_id` instead. */
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface Product {
  published?: boolean;
  listPrice?: number;
  discount?: number;
  _id: string;
  name: string;
  description: string;
  price: number | string;
  category: string;
  stock: number | string;
  image?: string;
  createdAt?: string;
  /** Not returned by the API yet; cards and details render them only when present. */
  rating?: number;
  reviewCount?: number;
  /** Seller account that created the product (populated with a name). */
  createdBy?: { _id: string; name: string } | string | null;
  vendorName?: string;
}

export interface CartItem {
  _id?: string;
  name?: string;
  quantity: number;
  product?: Product | null;
  price?: number | string;
}

export interface SellerTotal {
  seller: string;
  sellerName: string;
  subtotal: number;
  shippingFee: number;
}

/** Totals calculated by the server for the current cart. */
export interface PriceSummary {
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  sellers: SellerTotal[];
}

export interface Cart {
  _id?: string;
  items?: CartItem[];
  summary?: PriceSummary;
  /** Lines the server dropped because the product no longer exists. */
  removedCount?: number;
}

export interface Address extends CheckoutFormState {
  _id: string;
  label: string;
  isDefault: boolean;
}

export type AddressInput = CheckoutFormState & { label?: string; isDefault?: boolean };

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  addresses: Address[];
}

export interface OrderItem {
  _id?: string;
  product?: Product | null;
  name: string;
  quantity: number;
  price?: number | string;
  seller?: string;
  sellerName?: string;
  image?: string;
}

export interface Order {
  _id: string;
  status: OrderStatus;
  createdAt?: string;
  totalAmount: number | string;
  items?: OrderItem[];
  shippingAddress?: string;
  subtotal?: number;
  shippingFee?: number;
  sellers?: SellerTotal[];
  paymentMethod?: "cod" | "safepay";
  paymentStatus?: "pending" | "paid" | "failed";
  paidAt?: string;
  paymentTracker?: string;
  refundRequired?: boolean;
  statusHistory?: { status: OrderStatus; at: string }[];
  user?: {
    name?: string;
    email?: string;
  };
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials extends AuthCredentials {
  name: string;
}

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (credentials: AuthCredentials) => Promise<User>;
  register: (credentials: RegisterCredentials) => Promise<User>;
  logout: () => void;
  updateUser: (changes: Pick<User, "name" | "email">) => void;
}

export interface ThemeContextValue {
  theme: ThemeName;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: Dispatch<SetStateAction<ThemeName>>;
}

export interface ProductFormState {
  name: string;
  description: string;
  price: string;
  category: string;
  stock: string;
}

export type ProductMutationInput = Omit<ProductFormState, "price" | "stock"> & {
  price: number;
  stock: number;
  image?: string;
};

export interface CheckoutFormState {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
}

export type CheckoutFormErrors = Partial<Record<keyof CheckoutFormState, string>>;

export interface LoginFormState {
  email: string;
  password: string;
}

export type LoginFormErrors = Partial<Record<keyof LoginFormState, string>>;

export interface RegisterFormState extends LoginFormState {
  name: string;
  confirmPassword: string;
}

export type RegisterFormErrors = Partial<Record<keyof RegisterFormState, string>>;

export interface ProductCategorySummary {
  name: string;
  count: number;
}

export interface CartSummaryResult {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  sellers: SellerGroup[];
  issueCount: number;
  isEmpty: boolean;
  canCheckout: boolean;
}

export interface SellerGroup {
  id: string;
  name: string;
  subtotal: number;
  items: CartItem[];
}

export interface ButtonProps {
  to?: string;
  variant?: "primary" | "secondary" | "ghost" | "light" | "danger";
  size?: "sm" | "md" | "lg";
  block?: boolean;
  className?: string;
  children: ReactNode;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  "aria-busy"?: boolean;
  form?: string;
  [key: string]: unknown;
}

export interface EmptyStateProps {
  title: string;
  message?: string;
  actionLabel?: string;
  actionTo?: string;
  icon?: ReactNode;
  compact?: boolean;
}

export interface ErrorMessageProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export interface SectionHeadingProps {
  id?: string;
  title: string;
  description?: string;
  actionLabel?: string;
  actionTo?: string;
  align?: "start" | "center";
}

export interface BrandProps {
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

export interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  label?: string;
}

export interface PasswordInputProps {
  id: string;
  name: string;
  value: string;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  autoComplete?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

export interface ThemeToggleProps {
  className?: string;
}

export interface CartItemProps {
  item: CartItem;
  disabled?: boolean;
  onQuantityChange: (productId: string, nextQuantity: number) => void;
  onRemove: (productId: string) => void;
}

export interface HeroProps {
  products: Product[];
  categoryCount: number;
  status: "loading" | "success" | "error";
}

export interface HeroShowcaseProps {
  products: Product[];
  status: "loading" | "success" | "error";
}
