import { useEffect, useState } from "react";
import api from "../../services/api";
import { reviewDate, type Review } from "../../services/reviewService";
import { getApiErrorMessage } from "../../utils/errors";
import RatingStars from "../ui/RatingStars";

export default function SellerReviews() {
  const [items, setItems] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get<{ items: Review[] }>("/seller/reviews").then((r) => setItems(r.data.items), (e) => setError(getApiErrorMessage(e, "Could not load reviews.")));
  }, []);
  return (
    <div className="reviews">
      {error && <p className="review-error" role="alert">{error}</p>}
      {!items && !error && <p className="sc-empty">Loading reviews…</p>}
      {items?.length === 0 && <p className="sc-panel sc-empty">No reviews on your products yet.</p>}
      {items?.map((r) => (
        <article key={r._id} className="review card">
          <strong>{r.product?.name}</strong>
          <RatingStars value={r.rating} />
          <p>{r.comment}</p>
          <small>{r.user?.name} · {reviewDate(r.createdAt)}</small>
        </article>
      ))}
    </div>
  );
}
