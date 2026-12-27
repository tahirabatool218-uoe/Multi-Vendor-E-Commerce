import { IOrder, OrderStatus, RESTOCKABLE_STATUSES } from "../models/Order";

// Units still on the shelf side: never anything shipped or delivered.
export const restockable = (order: IOrder, statusBefore: OrderStatus) => {
  if (!RESTOCKABLE_STATUSES.includes(statusBefore)) return [];
  const gone = new Set(
    order.sellers.filter((s) => s.status === "Shipped" || s.status === "Delivered").map((s) => String(s.seller))
  );
  return order.items.filter((item) => !gone.has(String(item.seller)));
};
