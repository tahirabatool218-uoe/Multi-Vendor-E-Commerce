import { isValidObjectId, Types } from "mongoose";
import Order, {
  CANCELLABLE_STATUSES,
  isAwaitingPayment,
  isOrderStatus,
  OrderDocument,
  RESTOCKABLE_STATUSES
} from "../models/Order";
import Cart from "../models/Cart";
import Refund from "../models/Refund";
import { Commission } from "../models/Finance";
import Product from "../models/Product";
import User, { MAX_ADDRESSES } from "../models/User";
import type { ApiHandler } from "../types/api";
import type {
  CreateOrderBody,
  IdParams,
  UpdateOrderStatusBody
} from "../types/requests";
import { isVisible } from "../utils/visibility";
import { restockable } from "../utils/restock";
import { AddressFields, formatAddress, parseAddress } from "../utils/address";
import { CART_POPULATE, sellerOf, toPricingLine } from "../utils/cartPricing";
import { getErrorMessage } from "../utils/errors";
import { summarizeLines } from "../utils/pricing";
import { safepayConfig } from "../services/safepay";

const ORDER_POPULATE = {
  path: "items.product",
  populate: { path: "createdBy", select: "name storeName" }
};

type StockLine = { product: Types.ObjectId; quantity: number };

const restoreStock = async (items: StockLine[]): Promise<void> => {
  for (const item of items) {
    await Product.updateOne(
      { _id: item.product },
      { $inc: { stock: item.quantity } }
    );
  }
};

type Shipping =
  | { text: string; details?: AddressFields; error?: never }
  | { error: string };

// Accepts a saved address id, a new structured address, or (the original API)
// a plain `shippingAddress` string.
const resolveShipping = async (
  userId: string,
  body: CreateOrderBody
): Promise<Shipping> => {
  if (body.addressId !== undefined) {
    const user = await User.findById(userId);
    const saved = isValidObjectId(body.addressId)
      ? user?.addresses.id(body.addressId)
      : null;
    if (!saved) return { error: "Saved address not found" };
    return { text: formatAddress(saved) };
  }

  if (body.shipping !== undefined) {
    const parsed = parseAddress(body.shipping);
    if (!parsed.value) return { error: parsed.error };
    return { text: formatAddress(parsed.value), details: parsed.value };
  }

  const text =
    typeof body.shippingAddress === "string" ? body.shippingAddress.trim() : "";
  if (!text) return { error: "Shipping address is required" };
  if (text.length > 600) return { error: "Shipping address is too long" };
  return { text };
};

// Best effort: a failure here must not fail an order that already exists.
const saveNewAddress = async (
  userId: string,
  details: AddressFields
): Promise<void> => {
  try {
    const user = await User.findById(userId);
    if (!user || user.addresses.length >= MAX_ADDRESSES) return;
    const known = user.addresses.some(
      (saved) => formatAddress(saved) === formatAddress(details)
    );
    if (known) return;
    user.addresses.push({ ...details, isDefault: user.addresses.length === 0 });
    await user.save();
  } catch (error) {
    console.error("Could not save address:", getErrorMessage(error));
  }
};

// Create order from cart
export const createOrder: ApiHandler<
  { order: OrderDocument },
  CreateOrderBody
> = async (req, res) => {
  try {
    const body = req.body ?? {};
    const userId = req.user!.id;
    const { idempotencyKey, expectedTotal, paymentMethod = "cod" } = body;

    if (
      idempotencyKey !== undefined &&
      (typeof idempotencyKey !== "string" ||
        idempotencyKey.length < 8 ||
        idempotencyKey.length > 100)
    ) {
      res.status(400).json({ message: "Invalid idempotency key" });
      return;
    }

    const findPlaced = () =>
      idempotencyKey
        ? Order.findOne({ user: userId, idempotencyKey }).populate(ORDER_POPULATE)
        : Promise.resolve(null);

    const replayed = await findPlaced();
    if (replayed) {
      res.status(200).json({ message: "Order already placed", order: replayed });
      return;
    }

    const online = paymentMethod === "safepay" && safepayConfig().enabled;
    if (paymentMethod !== "cod" && !online) {
      res.status(400).json({ message: "That payment method is not available" });
      return;
    }

    const shipping = await resolveShipping(userId, body);
    if ("error" in shipping && shipping.error !== undefined) {
      res.status(400).json({ message: shipping.error });
      return;
    }
    const { text, details } = shipping as { text: string; details?: AddressFields };

    const cart = await Cart.findOne({ user: userId });
    if (!cart || cart.items.length === 0) {
      res.status(400).json({
        message: "Cart is empty"
      });
      return;
    }

    const originalItems = cart.items.map((item) => ({
      product: item.product,
      quantity: item.quantity
    }));
    const seenUpdatedAt = cart.updatedAt;

    await cart.populate(CART_POPULATE);
    const lines = cart.items as unknown as Array<{
      product: {
        _id: Types.ObjectId;
        name: string;
        price: number;
        stock: number;
        image: string;
        createdBy: unknown;
      } | null;
      quantity: number;
    }>;

    for (const item of lines) {
      if (!item.product) {
        res.status(404).json({
          message: "Product not found"
        });
        return;
      }

      if (!(await isVisible(item.product._id))) {
        res.status(400).json({
          message: `${item.product.name} is no longer available. Remove it from your cart.`
        });
        return;
      }

      if (item.quantity > item.product.stock) {
        res.status(400).json({
          message: `Insufficient stock for ${item.product.name}`
        });
        return;
      }
    }

    // Prices, names and sellers all come from the database, never the request.
    const orderItems = lines.map((item) => {
      const product = item.product!;
      const { sellerId, sellerName } = sellerOf(product.createdBy);
      return {
        product: product._id,
        name: product.name,
        price: product.price,
        quantity: item.quantity,
        image: product.image,
        seller: sellerId === "unknown" ? undefined : new Types.ObjectId(sellerId),
        sellerName
      };
    });

    const summary = summarizeLines(
      lines.map((item) => toPricingLine(item.product!, item.quantity))
    );

    if (expectedTotal !== undefined && expectedTotal !== summary.total) {
      res.status(409).json({
        message: "Prices have changed. Review the new total and try again."
      });
      return;
    }

    if (online && summary.total <= 0) {
      res.status(400).json({ message: "There is nothing to pay online for this order" });
      return;
    }

    // Claim the cart atomically so that only one of several simultaneous
    // requests can turn it into an order.
    const claim = await Cart.updateOne(
      { _id: cart._id, updatedAt: seenUpdatedAt, "items.0": { $exists: true } },
      { $set: { items: [] } }
    );
    if (claim.modifiedCount === 0) {
      res.status(409).json({
        message: "Your cart changed or is already being ordered. Please check your orders."
      });
      return;
    }

    const reserved: StockLine[] = [];
    const rollBack = async (): Promise<void> => {
      await restoreStock(reserved);
      await Cart.updateOne(
        { _id: cart._id },
        { $push: { items: { $each: originalItems } } }
      );
    };

    let order: OrderDocument;

    try {
      // A conditional update so two customers cannot both take the same units.
      for (const item of orderItems) {
        const result = await Product.updateOne(
          { _id: item.product, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } }
        );

        if (result.modifiedCount === 0) {
          await rollBack();
          res.status(400).json({
            message: `Insufficient stock for ${item.name}`
          });
          return;
        }

        reserved.push(item);
      }

      order = await Order.create({
        user: userId,
        items: orderItems,
        sellers: summary.sellers.map((s) => ({
          ...s,
          seller: s.seller === "unknown" ? undefined : s.seller
        })),
        subtotal: summary.subtotal,
        shippingFee: summary.shippingFee,
        totalAmount: summary.total,
        shippingAddress: text,
        paymentMethod: online ? "safepay" : "cod",
        paymentStatus: online ? "pending" : undefined,
        statusHistory: [{ status: "Pending", at: new Date() }],
        idempotencyKey
      });
    } catch (error) {
      await rollBack();
      throw error;
    }

    if (details && body.saveAddress === true) {
      await saveNewAddress(userId, details);
    }

    await order.populate(ORDER_POPULATE);

    res.status(201).json({
      message: "Order created successfully",
      order
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to create order",
      error: getErrorMessage(error)
    });
  }
};

// Cancel an order (its owner only)
export const cancelOrder: ApiHandler<
  { order: OrderDocument },
  unknown,
  IdParams
> = async (req, res) => {
  try {
    const owned = { _id: req.params.id, user: req.user!.id };

    if (!isValidObjectId(req.params.id)) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    // The status condition makes this safe against a second click or an
    // administrator changing the status at the same moment.
    const order = await Order.findOneAndUpdate(
      // A paid order needs a refund, so the customer cannot cancel it alone.
      { ...owned, status: { $in: CANCELLABLE_STATUSES }, paymentStatus: { $ne: "paid" } },
      {
        $set: { status: "Cancelled", stockRestored: true },
        $push: { statusHistory: { status: "Cancelled", at: new Date() } }
      },
      { returnDocument: "after" }
    );

    if (!order) {
      const found = await Order.findOne(owned);
      res.status(found ? 400 : 404).json({
        message: !found
          ? "Order not found"
          : found.paymentStatus === "paid" && found.status !== "Cancelled"
            ? "This order is already paid. Contact the store to cancel it and arrange a refund."
            : "This order can no longer be cancelled"
      });
      return;
    }

    await restoreStock(order.items);
    await order.populate(ORDER_POPULATE);

    res.status(200).json({ message: "Order cancelled", order });
  } catch (error) {
    res.status(500).json({
      message: "Failed to cancel order",
      error: getErrorMessage(error)
    });
  }
};

// Get logged-in user's orders
export const getMyOrders: ApiHandler<{
  count: number;
  orders: OrderDocument[];
}> = async (req, res) => {
  try {
    const orders = await Order.find({
      user: req.user!.id
    })
      .populate(ORDER_POPULATE)
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch orders",
      error: getErrorMessage(error)
    });
  }
};

// Get single order
export const getOrderById: ApiHandler<
  { order: OrderDocument },
  unknown,
  IdParams
> = async (req, res) => {
  try {
    const order = isValidObjectId(req.params.id)
      ? await Order.findById(req.params.id).populate(ORDER_POPULATE)
      : null;

    if (!order) {
      res.status(404).json({
        message: "Order not found"
      });
      return;
    }

    if (
      order.user.toString() !== req.user!.id &&
      req.user!.role !== "admin"
    ) {
      res.status(403).json({
        message: "Access denied"
      });
      return;
    }

    res.status(200).json({
      order
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch order",
      error: getErrorMessage(error)
    });
  }
};

// Get all orders (Admin)
export const getAllOrders: ApiHandler<{
  count: number;
  orders: OrderDocument[];
}> = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email")
      .populate("items.product")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch all orders",
      error: getErrorMessage(error)
    });
  }
};

// Update order status (Admin)
export const updateOrderStatus: ApiHandler<
  { order: OrderDocument },
  UpdateOrderStatusBody,
  IdParams
> = async (req, res) => {
  try {
    const { status } = req.body;

    if (!isOrderStatus(status)) {
      res.status(400).json({
        message: "Invalid order status"
      });
      return;
    }

    const current = isValidObjectId(req.params.id)
      ? await Order.findById(req.params.id)
      : null;

    if (!current) {
      res.status(404).json({
        message: "Order not found"
      });
      return;
    }

    let order: OrderDocument | null = current;

    if (status !== current.status) {
      // Its stock has been released, so reopening it could oversell.
      if (current.status === "Cancelled") {
        res.status(400).json({
          message: "A cancelled order cannot be reopened"
        });
        return;
      }

      const next: Record<string, string[]> = {
        Pending: ["Processing", "Shipped", "Delivered", "Cancelled"],
        Processing: ["Shipped", "Delivered", "Cancelled"],
        Shipped: ["Delivered", "Cancelled"]
      };
      if (!next[current.status]?.includes(status)) {
        res.status(400).json({ message: `An order cannot move from ${current.status} to ${status}` });
        return;
      }

      if (status !== "Cancelled" && isAwaitingPayment(current)) {
        res.status(400).json({ message: "This order has not been paid yet" });
        return;
      }

      const restock =
        status === "Cancelled" && RESTOCKABLE_STATUSES.includes(current.status);

      order = await Order.findOneAndUpdate(
        { _id: current._id, status: current.status },
        {
          $set: { status, ...(restock ? { stockRestored: true } : {}) },
          $push: { statusHistory: { status, at: new Date() } }
        },
        { returnDocument: "after" }
      );

      if (!order) {
        res.status(409).json({
          message: "This order was just updated. Reload and try again."
        });
        return;
      }

      // Seller statuses come from the updated document, so a parcel shipped
      // a moment ago is not put back on the shelf.
      if (restock) await restoreStock(restockable(order, current.status));
    }

    res.status(200).json({
      message: "Order status updated successfully",
      order
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update order status",
      error: getErrorMessage(error)
    });
  }
};

// Delete order (Admin)
export const deleteOrder: ApiHandler<{}, unknown, IdParams> = async (
  req,
  res
) => {
  try {
    // Seller balances and refunds are calculated from the order, so these are kept too.
    const id = req.params.id;
    if (
      isValidObjectId(id) &&
      ((await Commission.exists({ order: id, cashConfirmedAt: { $ne: null } })) || (await Refund.exists({ order: id })))
    ) {
      res.status(409).json({ message: "An order with confirmed cash or a refund request cannot be deleted" });
      return;
    }

    // Deleting first means two requests cannot both restore the stock.
    // Paid orders are kept: they are the record of money received.
    const order = isValidObjectId(req.params.id)
      ? await Order.findOneAndDelete({ _id: req.params.id, paymentStatus: { $ne: "paid" } })
      : null;

    if (!order) {
      const paid = isValidObjectId(req.params.id) && (await Order.exists({ _id: req.params.id }));
      res.status(paid ? 409 : 404).json({
        message: paid ? "A paid order cannot be deleted" : "Order not found"
      });
      return;
    }

    if (!order.stockRestored) {
      await restoreStock(restockable(order, order.status));
    }

    res.status(200).json({
      message: "Order deleted successfully"
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete order",
      error: getErrorMessage(error)
    });
  }
};
