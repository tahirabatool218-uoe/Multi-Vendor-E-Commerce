import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { fetchMyReviews, reviewDate, type Review } from "../../services/reviewService";
import { getApiErrorMessage } from "../../utils/errors";
import RatingStars from "../ui/RatingStars";

export default function MyReviews() {
  const [items, setItems] = useState<Review[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetchMyReviews().then(setItems, (e) => setError(getApiErrorMessage(e, "Could not load your reviews."))); }, []);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#my-reviews") document.getElementById("my-reviews")?.scrollIntoView();
  }, [hash, items]);
  return (
    <section id="my-reviews" className="reviews" aria-labelledby="my-reviews-title">
      <h2 id="my-reviews-title">My reviews</h2>
      {error && <p className="review-error" role="alert">{error}</p>}
      {items?.length === 0 && <p>You have not reviewed any products yet.</p>}
      {items?.map((r) => (
        <article key={r._id} className="review">
          {r.product ? <Link to={`/products/${r.product._id}`}>{r.product.name}</Link> : <span>Removed product</span>}
          <RatingStars value={r.rating} />
          <p>{r.comment}</p>
          <small>{reviewDate(r.createdAt)} · {r.status === "rejected" ? "hidden by admin" : "published"}</small>
        </article>
      ))}
    </section>
  );
}
