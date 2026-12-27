import { randomBytes } from "crypto";
import { Router, type Request, type Response } from "express";
import { isValidObjectId } from "mongoose";
import Order from "../models/Order";
import Refund from "../models/Refund";
import User from "../models/User";
import { Commission, Payout, PayoutAccount, Settings, PAYOUT_METHODS, PAYOUT_NEXT } from "../models/Finance";
import { financial } from "../middleware/financial";
import protect from "../middleware/authMiddleware";
import admin from "../middleware/adminMiddleware";
import { seller } from "../middleware/sellerMiddleware";

const router = Router();
const fail = (res: Response, status: number, message: string) => { res.status(status).json({ message }); };
const paisa = (n: number) => Math.round(n * 100);
const sum = <T>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
const config = () => Settings.findByIdAndUpdate("platform", {}, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });

// Sellers only ever get the last four characters back.
const mask = (a: any) => (a?.number ? { provider: a.provider, title: a.title, number: `•••• ${a.number.slice(-4)}` } : null);

// Same rule the seller order screen uses for a seller's own parcel.
const delivered = (o: any, s: string) => {
  const own = o.sellers.find((x: any) => String(x.seller) === s)?.status;
  return o.status === "Delivered" || (o.status !== "Cancelled" && own === "Delivered");
};
const paid = (o: any) => o.paymentMethod !== "safepay" || o.paymentStatus === "paid";
const sales = (o: any, s: string) => sum(o.items.filter((i: any) => String(i.seller) === s), (i: any) => paisa(i.price) * i.quantity);

// Creates each missing commission once, fixing the rate that applies now.
// Date filters are whole days in Pakistan time, the store's currency region.
const inRange = (d: Date, from?: string, to?: string) =>
  (!from || d >= new Date(`${from}T00:00:00+05:00`)) && (!to || d <= new Date(`${to}T23:59:59.999+05:00`));

export const sync = async (only?: string) => {
  await Commission.init(); // the unique (order, seller) index prevents duplicates
  const cfg = await config();
  const orders = await Order.find(only ? { "items.seller": only } : {}).lean();
  const ops = orders.flatMap((o: any) => [...new Set<string>(o.items.filter((i: any) => i.seller).map((i: any) => String(i.seller)))]
    .filter((s) => delivered(o, s) && paid(o))
    .map((s) => ({ updateOne: {
      timestamps: false,
      filter: { order: o._id, seller: s },
      update: { $setOnInsert: { rateBps: cfg.sellerRates.get(s) ?? cfg.rateBps, gross: sales(o, s), clearanceDays: cfg.clearanceDays, createdAt: new Date(), updatedAt: new Date() } },
      upsert: true
    } })));
  if (ops.length) await Commission.bulkWrite(ops);
};

// Balances are derived from records every time, so a refund can never be deducted twice.
const ledger = async (me: string) => {
  await sync(me);
  const records = await Commission.find({ seller: me }).populate("order").lean();
  const refunds = await Refund.find({ order: { $in: records.map((c: any) => c.order?._id) }, status: { $ne: "Rejected" } }).lean();
  const cfg = await config();
  const now = Date.now();
  const rows = records.filter((c: any) => c.order && delivered(c.order, me) && paid(c.order)).map((c: any) => {
    const mine = c.order.items.filter((i: any) => String(i.seller) === me);
    const ids = new Set(mine.map((i: any) => String(i.product)));
    const amountOf = (list: any[]) => sum(list, (r: any) => sum(r.items.filter((i: any) => ids.has(String(i.product))), (i: any) => paisa(i.price) * i.quantity));
    const own = refunds.filter((r: any) => String(r.order) === String(c.order._id));
    const refunded = amountOf(own.filter((r: any) => r.status === "Refunded"));
    const held = amountOf(own.filter((r: any) => r.status !== "Refunded"));
    const commission = Math.round((c.gross - refunded) * c.rateBps / 10000);
    // Parcels have no delivery time of their own. The record is only created after delivery,
    // so the earlier of its creation and the order's delivery time is never too early.
    const orderDelivered = c.order.statusHistory?.find((h: any) => h.status === "Delivered")?.at;
    const deliveredAt = Math.min(+c.createdAt, orderDelivered ? +orderDelivered : Infinity);
    const clearsAt = new Date(deliveredAt + (c.clearanceDays ?? 0) * 86400000);
    const legacy = c.clearanceDays == null;
    const stage = c.order.paymentMethod === "cod" && !c.cashConfirmedAt ? "Awaiting cash" : +clearsAt > now ? "Clearing" : "Released";
    return {
      stage, clearsAt, legacy, cashConfirmedAt: c.cashConfirmedAt ?? null,
      order: String(c.order._id), date: c.order.createdAt, products: mine.map((i: any) => `${i.name} × ${i.quantity}`).join(", "),
      gross: c.gross, refunded, rateBps: c.rateBps, commission, net: c.gross - refunded - commission,
      held: Math.min(c.gross - refunded - commission, Math.round(held * (10000 - c.rateBps) / 10000)),
      paymentMethod: c.order.paymentMethod,
      status: held ? "On hold" : refunded >= c.gross ? "Refunded" : refunded ? "Partly refunded" : "Earned"
    };
  }).sort((a: any, b: any) => +b.date - +a.date);

  const open = await Order.find({ "items.seller": me, status: { $ne: "Cancelled" } }).lean();
  const rate = cfg.sellerRates.get(me) ?? cfg.rateBps;
  const upcoming = sum(open.filter((o: any) => !delivered(o, me) && paid(o)), (o: any) => Math.round(sales(o, me) * (10000 - rate) / 10000));
  const payouts = await Payout.find({ seller: me }).sort({ createdAt: -1 }).lean();
  const paidOut = sum(payouts.filter((p: any) => p.status === "Paid"), (p: any) => p.amount);
  const reserved = sum(payouts.filter((p: any) => p.open), (p: any) => p.amount);
  const inStatus = (...s: string[]) => sum(payouts.filter((p: any) => s.includes(p.status)), (p: any) => p.amount);
  const net = sum(rows, (r: any) => r.net);
  const held = sum(rows, (r: any) => r.held);
  const inStage = (stage: string) => sum(rows.filter((r: any) => r.stage === stage), (r: any) => r.net - r.held);
  // COD paid out before cash confirmation existed: count it as already paid, not as a new debt.
  const legacyIn = (stage: string) => sum(rows.filter((r: any) => r.legacy && r.stage === stage), (r: any) => r.net - r.held);
  const oldPaid = sum(payouts.filter((p: any) => p.status === "Paid" && !p.balanceChecked), (p: any) => p.amount);
  const advanced = Math.min(legacyIn("Awaiting cash"), Math.max(0, oldPaid - legacyIn("Released")));
  const cashPending = inStage("Awaiting cash") - advanced;
  let left = advanced;
  for (const r of [...rows].reverse() as any[]) {
    r.canConfirm = r.stage === "Awaiting cash";
    r.paidBefore = r.canConfirm && r.legacy ? Math.min(left, r.net - r.held) : 0;
    left -= r.paidBefore;
    r.awaiting = r.canConfirm ? r.net - r.held - r.paidBefore : 0;
    if (r.paidBefore && !r.awaiting) r.stage = "Paid before cash confirmation";
    // Label only: a fully held row adds nothing to any other balance.
    if (r.held > 0 && r.held >= r.net) r.stage = "On refund hold";
  }
  // Paid out beyond what is now releasable, e.g. refunded after payment. Future earnings
  // repay it because the balance is recalculated, so nothing is deducted twice.
  const liability = Math.max(0, paidOut - inStage("Released") - advanced);
  const clearing = inStage("Clearing");
  const totals = {
    sales: sum(rows, (r: any) => r.gross), gross: sum(rows, (r: any) => r.gross - r.refunded), refunded: sum(rows, (r: any) => r.refunded),
    commission: sum(rows, (r: any) => r.commission), net, paid: paidOut, pending: upcoming + held + cashPending + clearing, cashPending, clearing, advanced, liability, held, upcoming, outstanding: net - paidOut,
    requested: inStatus("Requested", "Under Review"), approved: inStatus("Approved", "Processing", "Failed"), available: inStage("Released") + advanced - paidOut - reserved
  };
  return { totals, rows, payouts, limits: { min: cfg.minPayout, max: cfg.maxPayout } };
};

router.use(protect);

router.get("/me", seller, async (req: Request, res: Response) => {
  const data = await ledger(req.user!.id);
  const { from, to, status } = req.query as Record<string, string>;
  data.rows = data.rows.filter((r: any) => (!status || r.status === status) &&
    inRange(r.date, from, to));
  const saved = await PayoutAccount.findOne({ seller: req.user!.id }).lean();
  res.json({ ...data, account: mask(saved), payouts: data.payouts.map((p: any) => ({ ...p, account: mask(p.account) })) });
});

router.put("/account", seller, async (req: Request, res: Response) => {
  const [provider, title, number] = ["provider", "title", "number"].map((k) => String(req.body?.[k] ?? "").trim());
  if (!provider || provider.length > 60 || !title || title.length > 80 || !/^[A-Za-z0-9 -]{8,34}$/.test(number)) return fail(res, 400, "Enter the bank or wallet, account title and a valid account number");
  await PayoutAccount.updateOne({ seller: req.user!.id }, { provider, title, number }, { upsert: true });
  res.json({ ok: true });
});

router.post("/payouts", seller, financial(async (req: Request, res: Response) => {
  const value = Number(req.body?.amount);
  const amount = paisa(value);
  if (!Number.isFinite(value) || amount < 1 || Math.abs(value * 100 - amount) > 1e-6) return fail(res, 400, "Enter a valid amount");
  const { totals, limits } = await ledger(req.user!.id);
  if (limits.min && amount < limits.min) return fail(res, 400, `Minimum payout is Rs ${limits.min / 100}`);
  if (limits.max && amount > limits.max) return fail(res, 400, `Maximum payout is Rs ${limits.max / 100}`);
  if (amount > totals.available) return fail(res, 409, "Amount is more than your available balance");
  if (await Payout.exists({ seller: req.user!.id, open: true })) return fail(res, 409, "You already have a payout in progress");
  const saved = await PayoutAccount.findOne({ seller: req.user!.id }).lean() as any;
  try {
    const created = await Payout.create({
      payoutId: `PO-${randomBytes(5).toString("hex").toUpperCase()}`, seller: req.user!.id, amount, account: saved ? { provider: saved.provider, title: saved.title, number: saved.number } : undefined,
      history: [{ status: "Requested", by: req.user!.id, at: new Date() }]
    });
    res.status(201).json({ ...created.toObject(), account: mask(created.account) });
  } catch (error: any) {
    if (error?.code === 11000) return fail(res, 409, "You already have a payout in progress");
    throw error;
  }
}));

router.get("/admin", admin, async (req: Request, res: Response) => {
  await sync();
  const cfg = await config();
  const ids = await Commission.distinct("seller");
  const users = await User.find({ $or: [{ _id: { $in: ids } }, { sellerStatus: "approved" }] }).select("name email storeName").lean();
  const sellers = await Promise.all(users.map(async (u: any) => {
    const { totals } = await ledger(String(u._id));
    return { _id: String(u._id), name: u.storeName || u.name, email: u.email, rateBps: cfg.sellerRates.get(String(u._id)) ?? null, ...totals };
  }));
  const all = await Payout.find().sort({ createdAt: -1 }).lean();
  const total = (status: string) => sum(all.filter((p: any) => p.status === status), (p: any) => p.amount);
  const q = String(req.query.q ?? "").trim().toLowerCase();
  const payouts = all.map((p: any) => ({ ...p, sellerInfo: sellers.find((s) => s._id === String(p.seller)) }))
    .filter((p: any) => (!req.query.status || p.status === req.query.status) &&
      (!q || [p.payoutId, String(p.seller), p.sellerInfo?.name ?? ""].some((v) => v.toLowerCase().includes(q))));
  res.json({
    settings: { rateBps: cfg.rateBps, minPayout: cfg.minPayout, maxPayout: cfg.maxPayout, clearanceDays: cfg.clearanceDays },
    sellers, payouts,
    stats: {
      earnings: sum(sellers, (s) => s.net), commission: sum(sellers, (s) => s.commission),
      pending: total("Requested") + total("Under Review"), approved: total("Approved") + total("Processing") + total("Failed"), paid: total("Paid"),
      outstanding: sum(sellers, (s) => s.outstanding),
      held: sum(sellers, (s) => s.held), upcoming: sum(sellers, (s) => s.upcoming), available: sum(sellers, (s) => Math.max(0, s.available)), liability: sum(sellers, (s) => s.liability), cashPending: sum(sellers, (s) => s.cashPending), clearing: sum(sellers, (s) => s.clearing)
    }
  });
});

router.get("/admin/commissions", admin, async (req: Request, res: Response) => {
  await sync();
  const { from, to, seller: who } = req.query as Record<string, string>;
  const ids = (who && isValidObjectId(who) ? [who] : await Commission.distinct("seller")).map(String);
  const users = await User.find({ _id: { $in: ids } }).select("name storeName").lean();
  const all = (await Promise.all(users.map(async (u: any) =>
    (await ledger(String(u._id))).rows.map((r: any) => ({ ...r, seller: u.storeName || u.name, sellerId: String(u._id), key: `${r.order}-${u._id}` }))))).flat()
    .filter((r: any) => inRange(r.date, from, to))
    .sort((a: any, b: any) => +b.date - +a.date);
  const pages = Math.max(1, Math.ceil(all.length / 10));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(req.query.page)) || 1));
  res.json({ items: all.slice((page - 1) * 10, page * 10), total: all.length, pages, page });
});

const percent = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 100 ? Math.round(v * 100) : null);

router.post("/admin/commissions/:order/:seller/confirm-cash", admin, financial(async (req: Request, res: Response) => {
  const order = String(req.params.order), who = String(req.params.seller);
  if (!isValidObjectId(order) || !isValidObjectId(who)) return fail(res, 404, "Earning not found");
  await sync(who);
  const found = await Order.findById(order).lean() as any;
  const filter = { order, seller: who };
  if (!found || !(await Commission.exists(filter))) return fail(res, 404, "Earning not found");
  if (found.paymentMethod !== "cod" || !delivered(found, who)) return fail(res, 409, "Only delivered Cash on Delivery earnings can be confirmed");
  // The condition and the write are one operation, so a second confirmation cannot succeed.
  const done = await Commission.updateOne({ ...filter, cashConfirmedAt: null }, { cashConfirmedAt: new Date(), cashConfirmedBy: req.user!.id });
  if (!done.modifiedCount) return fail(res, 409, "Cash was already confirmed");
  res.json({ ok: true });
}));

router.put("/admin/settings", admin, financial(async (req: Request, res: Response) => {
  const { rate, minPayout = 0, maxPayout = 0, clearanceDays } = req.body ?? {};
  if (clearanceDays !== undefined && !(Number.isInteger(clearanceDays) && clearanceDays >= 0 && clearanceDays <= 90)) return fail(res, 400, "Clearance period must be 0 to 90 whole days");
  const rateBps = percent(rate);
  if (rateBps === null || !(minPayout >= 0) || !(maxPayout >= 0) || (maxPayout && maxPayout < minPayout)) return fail(res, 400, "Check the rate and limits");
  await sync(); // already delivered orders keep the old rate
  await Settings.updateOne({ _id: "platform" }, { rateBps, minPayout: paisa(minPayout), maxPayout: paisa(maxPayout), ...(clearanceDays !== undefined && { clearanceDays }) });
  res.json({ ok: true });
}));

router.put("/admin/sellers/:id/rate", admin, financial(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const rateBps = percent(req.body?.rate);
  if (!isValidObjectId(id) || (req.body?.rate !== null && rateBps === null)) return fail(res, 400, "Rate must be between 0 and 100");
  await sync();
  await config();
  await Settings.updateOne({ _id: "platform" }, rateBps === null ? { $unset: { [`sellerRates.${id}`]: 1 } } : { $set: { [`sellerRates.${id}`]: rateBps } });
  res.json({ ok: true });
}));

router.patch("/admin/payouts/:id", admin, financial(async (req: Request, res: Response) => {
  const { status, note = "", method, reference = "" } = req.body ?? {};
  const payout = isValidObjectId(req.params.id) ? await Payout.findById(req.params.id) : null;
  if (!payout) return fail(res, 404, "Payout not found");
  if (!PAYOUT_NEXT[payout.status]?.includes(status)) return fail(res, 409, `Cannot change ${payout.status} to ${status}`);
  const text = String(note).trim().slice(0, 500);
  if ((status === "Rejected" || status === "Failed") && !text) return fail(res, 400, "A reason is required");
  const set: Record<string, unknown> = { status, open: status !== "Paid" && status !== "Rejected" };
  if (status === "Processing" || status === "Paid") {
    const { totals } = await ledger(String(payout.seller));
    if (totals.available < 0) return fail(res, 409, "The released balance no longer covers this request. Check COD confirmations, clearance and refunds, or reject it.");
  }
  if (status === "Paid") {
    const ref = String(reference).trim();
    if (!PAYOUT_METHODS.includes(method) || ref.length < 4) return fail(res, 400, "Payment method and transaction reference are required");
    Object.assign(set, { method, reference: ref, balanceChecked: true });
  }
  try {
    const updated = await Payout.findOneAndUpdate({ _id: payout._id, status: payout.status },
      { $set: set, $push: { history: { status, note: text, by: req.user!.id, at: new Date() } } }, { returnDocument: "after" });
    if (!updated) return fail(res, 409, "This payout was just changed. Reload and try again.");
    res.json(updated);
  } catch (error: any) {
    if (error?.code === 11000) return fail(res, 409, "That reference is already used");
    throw error;
  }
}));

export default router;
