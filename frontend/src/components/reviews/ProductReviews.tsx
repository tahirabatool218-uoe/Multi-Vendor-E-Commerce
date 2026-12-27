import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { fetchMyReview, deleteReview, fetchReviews, reviewDate, submitReview, updateReview, type MyProductReview, type ReviewPage } from "../../services/reviewService";
import { getApiErrorMessage } from "../../utils/errors";
import Button from "../ui/Button";
import RatingStars from "../ui/RatingStars";
import { StarIcon } from "../ui/Icons";

/** Native radio buttons, so arrow keys and screen readers work. */
function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <fieldset className="star-input" onMouseLeave={() => setHover(0)}>
      <legend>Your rating</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= (hover || value) ? "is-on" : ""} onMouseEnter={() => setHover(n)}>
          <input className="visually-hidden-radio" type="radio" name="rating" value={n} checked={value === n}
            onChange={() => onChange(n)} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} />
          <StarIcon size={30} />
        </label>
      ))}
    </fieldset>
  );
}

export default function ProductReviews({ productId, rating = 0, count = 0, onPublished }: { productId: string; rating?: number; count?: number; onPublished?: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ReviewPage | null>(null);
  const [mine, setMine] = useState<MyProductReview | null>(null);
  const [error, setError] = useState("");
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const signedIn = Boolean(user);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let live = true;
    setError("");
    fetchReviews(productId, page).then((d) => live && setData(d), (e) => live && setError(getApiErrorMessage(e, "Could not load reviews.")));
    return () => { live = false; };
  }, [productId, page]);

  const loadMine = () => fetchMyReview(productId).then(setMine, (e) => setFormError(getApiErrorMessage(e, "Could not check your review.")));
  useEffect(() => { if (signedIn) void loadMine(); else setMine(null); }, [productId, signedIn]);

  // Arriving from "Write or view your review" on an order scrolls straight here.
  useEffect(() => {
    if (window.location.hash === "#reviews") document.getElementById("reviews")?.scrollIntoView();
  }, [mine]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!stars) return setFormError("Choose a star rating.");
    if (comment.trim().length < 3) return setFormError("Write a comment of at least 3 characters.");
    setSending(true);
    setFormError("");
    try {
      const message = editing && mine?.review
        ? await updateReview(mine.review._id, stars, comment)
        : await submitReview(productId, stars, comment);
      toast({ tone: "success", title: message });
      setEditing(false);
      await loadMine();
      onPublished?.();
    } catch (e) {
      setFormError(getApiErrorMessage(e, "Could not submit your review."));
    } finally {
      setSending(false);
    }
  };

  const startEdit = () => {
    setStars(mine!.review!.rating);
    setComment(mine!.review!.comment);
    setEditing(true);
  };
  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    try {
      toast({ tone: "success", title: await deleteReview(mine!.review!._id) });
      setStars(0);
      setComment("");
      await loadMine();
      onPublished?.();
    } catch (e) {
      setFormError(getApiErrorMessage(e, "Could not delete your review."));
    }
  };

  return (
    <section id="reviews" className="reviews details__panel" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="details__panel-title">Customer reviews</h2>
      {count > 0 ? <RatingStars value={rating} count={count} showValue size={20} /> : <p>No reviews yet.</p>}

      {count > 0 && data?.breakdown?.map((b) => (
        <div key={b.stars} className="review-bar">
          <span>{b.stars}★</span>
          <meter min={0} max={count} value={b.count} aria-label={`${b.stars} star reviews`} />
          <span>{b.count}</span>
        </div>
      ))}

      {!signedIn && <p><Link to="/login">Sign in</Link> to review a product you have received.</p>}
      {mine?.review && !editing ? (
        <div className="review card">
          <strong>Your review ({mine.review.status === "rejected" ? "hidden by admin" : "published"})</strong>
          <RatingStars value={mine.review.rating} />
          <p>{mine.review.comment}</p>
          <div className="admin-header__actions">
            <Button size="sm" variant="secondary" onClick={startEdit}>Edit</Button>
            {mine.review.status !== "rejected" && (
              <Button size="sm" variant="secondary" onClick={() => void remove()}>{confirmDelete ? "Confirm delete" : "Delete"}</Button>
            )}
          </div>
        </div>
      ) : mine?.canReview || editing ? (
        <form className="review-form card" onSubmit={submit} noValidate>
          <StarInput value={stars} onChange={setStars} />
          <label htmlFor="review-comment">Your review</label>
          <textarea id="review-comment" className="input" rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
          <Button type="submit" disabled={sending}>{sending ? "Saving…" : editing ? "Save changes" : "Submit review"}</Button>
          {editing && <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>}
        </form>
      ) : mine && <p>{mine.reason}</p>}
      {formError && <p className="review-error" role="alert">{formError}</p>}

      {error && <p className="review-error" role="alert">{error}</p>}
      {data?.items.map((r) => (
        <article key={r._id} className="review">
          <RatingStars value={r.rating} />
          <p>{r.comment}</p>
          <small>{r.user?.name ?? "Former customer"} · <time dateTime={r.createdAt}>{reviewDate(r.createdAt)}</time></small>
        </article>
      ))}
      {data && data.pages > 1 && (
        <div className="admin-pager">
          <button type="button" className="input" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {data.pages}</span>
          <button type="button" className="input" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
