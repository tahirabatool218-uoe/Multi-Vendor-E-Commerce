import Facts, { DetailCard } from "../ui/Facts";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { reviewDate, type ReviewPage } from "../../services/reviewService";
import type { Product } from "../../types";
import { getApiErrorMessage } from "../../utils/errors";
import { formatPrice } from "../../utils/formatters";
import ProductImage from "../product/ProductImage";
import Dialog from "../ui/Dialog";
import RatingStars from "../ui/RatingStars";

export default function ProductDetailsDrawer({ product, onClose }: { product: Product; onClose: () => void }) {
  const [reviews, setReviews] = useState<ReviewPage | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get<ReviewPage>("/admin/reviews", { params: { product: product._id } }).then(
      (r) => setReviews(r.data),
      (e) => setError(getApiErrorMessage(e, "Could not load reviews.")),
    );
  }, [product._id]);

  return (
    <Dialog open onClose={onClose} title={product.name} variant="drawer">
      <div className="dt">
        <ProductImage src={product.image} alt={product.name} variant="card" priority="eager" />
        <DetailCard title="Details">
          <p>{product.description}</p>
          <Facts rows={[["Category", product.category], ["Price", formatPrice(product.price)], ["Stock", product.stock], ["Status", product.published === false ? "Unpublished" : "Published"]]} />
          {product.reviewCount ? <RatingStars value={product.rating ?? 0} count={product.reviewCount} showValue /> : <p>No rating yet.</p>}
        </DetailCard>
        <h3>Reviews</h3>
        {error && <p role="alert">{error}</p>}
        {reviews?.total === 0 && <p>No reviews yet.</p>}
        {reviews?.items.map((r) => (
          <article key={r._id} className="review dt-card">
            <RatingStars value={r.rating} />
            <p>{r.comment}</p>
            <small>{r.user?.name} · {reviewDate(r.createdAt)} · {r.status === "rejected" ? "hidden" : "published"}</small>
          </article>
        ))}
        <Link to="/admin/reviews">Manage all reviews{reviews && reviews.total > reviews.items.length ? ` (showing latest ${reviews.items.length})` : ""}</Link>
      </div>
    </Dialog>
  );
}
