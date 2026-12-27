import { formatOrderDate } from "../../utils/orders";
import type { Order } from "../../types";

/** Recorded status changes. Orders placed before history was kept show only the current status. */
export default function OrderTimeline({ order }: { order: Order }) {
  const history = order.statusHistory?.length
    ? order.statusHistory
    : [{ status: order.status, at: "" }];

  return (
    <section className="card order-items" aria-labelledby="order-progress-title">
      <h2 id="order-progress-title" className="order-panel__title">
        Order progress
      </h2>
      <ol className="timeline">
        {history.map((entry, index) => (
          <li
            key={`${entry.status}-${entry.at}`}
            className={`timeline__step${entry.status === "Cancelled" ? " timeline__step--cancelled" : ""}`}
            aria-current={index === history.length - 1 ? "step" : undefined}
          >
            <strong>{entry.status === "Pending" ? "Order placed" : entry.status}</strong>
            {entry.at && <span>{formatOrderDate(entry.at, { withTime: true })}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}
