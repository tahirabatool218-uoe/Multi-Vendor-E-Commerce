import { formatPrice } from "../../utils/formatters";
import { getLineTotal } from "../../utils/cart";
import type { CartSummaryResult } from "../../types";

/**
 * Totals card shared by Cart and Checkout. Pass `showItems` to list the
 * lines (Checkout); `children` renders the primary action below the totals.
 */
export default function CartSummary({
  summary,
  showItems = false,
  children,
}: {
  summary: CartSummaryResult;
  showItems?: boolean;
  children?: React.ReactNode;
}) {
  const { sellers, itemCount, subtotal, shippingFee, total } = summary;

  return (
    <aside className="summary card" aria-labelledby="order-summary-title">
      <h2 id="order-summary-title" className="summary__title">
        Order summary
      </h2>

      {showItems && (
        <div className="summary__items">
          {sellers.map((seller) => (
            <div key={seller.id} className="summary__group">
              <p className="summary__seller">Sold by {seller.name}</p>
              <ul>
                {seller.items
                  .filter((item) => item.product)
                  .map((item) => (
                    <li key={item.product?._id} className="summary__item">
                      <span className="summary__item-name">
                        {item.product?.name}
                        <span className="summary__item-qty">
                          {" "}
                          &times; {item.quantity} @ {formatPrice(item.product?.price)}
                        </span>
                      </span>
                      <span>{formatPrice(getLineTotal(item.product?.price, item.quantity))}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <dl className="summary__rows">
        <div className="summary__row">
          <dt>Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})</dt>
          <dd>{formatPrice(subtotal)}</dd>
        </div>
        <div className="summary__row">
          <dt>Shipping</dt>
          <dd>{shippingFee > 0 ? formatPrice(shippingFee) : "Free"}</dd>
        </div>
        <div className="summary__row summary__row--total">
          <dt>Total</dt>
          <dd>{formatPrice(total)}</dd>
        </div>
      </dl>

      {children}
    </aside>
  );
}
