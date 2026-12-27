// The only place money is calculated. Cart responses and order creation both use
// it, so the total a customer sees is the total the server charges.
// A "seller" is the account that created the product (Product.createdBy).

export interface PricingLine {
  price: number;
  quantity: number;
  sellerId: string;
  sellerName: string;
}

export interface SellerTotal {
  seller: string;
  sellerName: string;
  subtotal: number;
  shippingFee: number;
}

export interface PriceSummary {
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  sellers: SellerTotal[];
}

export const roundMoney = (value: number): number => Math.round(value * 100) / 100;

const readAmount = (value: string | undefined): number => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

// Read per call: dotenv loads after the route modules are imported.
const shippingFor = (sellerSubtotal: number): number => {
  const fee = readAmount(process.env.SHIPPING_FEE_PER_SELLER);
  const freeFrom = readAmount(process.env.FREE_SHIPPING_THRESHOLD);
  return freeFrom > 0 && sellerSubtotal >= freeFrom ? 0 : fee;
};

export const summarizeLines = (lines: PricingLine[]): PriceSummary => {
  const bySeller = new Map<string, SellerTotal>();
  let itemCount = 0;

  for (const line of lines) {
    const entry = bySeller.get(line.sellerId) ?? {
      seller: line.sellerId,
      sellerName: line.sellerName,
      subtotal: 0,
      shippingFee: 0
    };
    entry.subtotal = roundMoney(entry.subtotal + line.price * line.quantity);
    bySeller.set(line.sellerId, entry);
    itemCount += line.quantity;
  }

  const sellers = [...bySeller.values()].map((s) => ({ ...s, shippingFee: shippingFor(s.subtotal) }));
  const subtotal = roundMoney(sellers.reduce((sum, s) => sum + s.subtotal, 0));
  const shippingFee = roundMoney(sellers.reduce((sum, s) => sum + s.shippingFee, 0));

  return { itemCount, subtotal, shippingFee, total: roundMoney(subtotal + shippingFee), sellers };
};
