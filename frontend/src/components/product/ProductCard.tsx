import Was from "./Was";
import { Link } from "react-router-dom";
import type { Product } from "../../types";
import { formatPrice, getAvailability } from "../../utils/formatters";
import Badge from "../ui/Badge";
import RatingStars from "../ui/RatingStars";
import ProductImage from "./ProductImage";
import QuickAddButton from "./QuickAddButton";

/**
 * Marketplace product card. The whole card is one link (via the name's
 * stretched hit area); the quick-add button sits above it. Rating and vendor
 * lines render only when the API provides them.
 */
export default function ProductCard({ product, eager = false }: { product: Product; eager?: boolean }) {
  const availability = getAvailability(product.stock);
  const hasRating = typeof product.rating === "number" && product.rating > 0;

  return (
    <article className="product-card">
      <div className="product-card__media">
        <ProductImage src={product.image} alt="" priority={eager ? "eager" : "lazy"} />
        {availability.key !== "in" && (
          <Badge
            tone={availability.key === "out" ? "danger" : "warning"}
            dot={false}
            className="product-card__flag"
          >
            {availability.key === "out" ? "Sold out" : availability.label}
          </Badge>
        )}
        <QuickAddButton product={product} />
      </div>

      <div className="product-card__body">
        {product.category && <p className="product-card__category">{product.category}</p>}
        <h3 className="product-card__name">
          <Link to={`/products/${product._id}`} className="product-card__link">
            {product.name}
          </Link>
        </h3>
        {product.vendorName && <p className="product-card__vendor">Sold by {product.vendorName}</p>}
        {hasRating
          ? <RatingStars value={product.rating ?? 0} count={product.reviewCount} size={14} />
          : <p className="product-card__vendor">No reviews yet</p>}
        <p className="product-card__price num">{formatPrice(product.price)}<Was product={product} /></p>
      </div>
    </article>
  );
}
