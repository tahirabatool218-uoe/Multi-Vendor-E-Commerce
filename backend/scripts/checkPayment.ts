// Read-only: shows what the database holds for one order's online payment.
//   npx tsx scripts/checkPayment.ts AC3012   (the last characters of the order id, or all of it)
import dotenv from "dotenv";
import mongoose from "mongoose";
import Order from "../src/models/Order";
import Payment from "../src/models/Payment";

dotenv.config();

const main = async (): Promise<void> => {
  const wanted = (process.argv[2] ?? "").replace("#", "").toLowerCase();
  if (!/^[0-9a-f]{6,24}$/.test(wanted)) throw new Error("Give at least the last 6 characters of the order id");
  await mongoose.connect(process.env.MONGO_URI!, { autoIndex: false });
  const ids = (await Order.find().select("_id").lean()).map((o) => o._id).filter((id) => String(id).endsWith(wanted));
  if (ids.length === 0) console.log("No matching order in this database");
  for (const id of ids) {
    const order = (await Order.findById(id).lean())!;
    console.log(`Order ${id}: ${order.paymentMethod}, payment ${order.paymentStatus ?? "-"}, status ${order.status}, total ${order.totalAmount}, refundRequired ${Boolean(order.refundRequired)}`);
    for (const p of await Payment.find({ order: id }).sort({ createdAt: 1 }).lean()) {
      console.log(`  ${p.tracker}: ${p.status}, ${p.currency} ${p.amount / 100}${p.failureReason ? `, reason: ${p.failureReason}` : ""}`);
      console.log(`    webhook events processed: ${p.eventIds.length ? p.eventIds.join(", ") : "NONE"}`);
    }
  }
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
