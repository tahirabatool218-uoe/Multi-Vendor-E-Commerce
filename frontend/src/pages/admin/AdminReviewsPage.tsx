import { useState } from "react";
import api from "../../services/api";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import RatingStars from "../../components/ui/RatingStars";
import { useToast } from "../../context/ToastContext";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import usePaged from "../../hooks/usePaged";
import { reviewDate, type Review } from "../../services/reviewService";
import { getApiErrorMessage } from "../../utils/errors";

export default function AdminReviewsPage() {
  useDocumentTitle("Reviews");
  const { toast } = useToast();
  const { items, status, select, pager, reload } = usePaged<Review>("/admin/reviews");
  const [doomed, setDoomed] = useState<Review | null>(null);

  const run = (request: Promise<unknown>, done: string) =>
    request.then(
      () => { toast({ tone: "success", title: done }); reload(); },
      (e) => toast({ tone: "error", title: getApiErrorMessage(e, "Something went wrong") }),
    );
  const moderate = (r: Review, to: "approved" | "rejected") => void run(api.patch(`/admin/reviews/${r._id}`, { status: to }), `Review ${to}`);
  const remove = () => {
    if (doomed) void run(api.delete(`/admin/reviews/${doomed._id}`), "Review deleted");
    setDoomed(null);
  };

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Reviews</h1>
      <div className="admin-filters"><label>Status{select("status", "All statuses", ["approved", "rejected"])}</label></div>
      {status === "loading" && <p>Loading reviews…</p>}
      {status === "error" && <p role="alert">Could not load reviews. <button type="button" className="input" onClick={reload}>Retry</button></p>}
      {status === "success" && items.length === 0 && <p className="admin-empty">No reviews found.</p>}
      {items.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Product</th><th>Review</th><th>Customer</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map((r) => (
            <tr key={r._id}>
              <td data-label="Product" className="admin-table__name">{r.product?.name ?? "Removed product"}</td>
              <td data-label="Review" className="admin-table__comment"><RatingStars value={r.rating} /><p>{r.comment}</p></td>
              <td data-label="Customer">{r.user?.name}<p className="admin-table__meta">{reviewDate(r.createdAt)}</p></td>
              <td data-label="Status"><span className={`pill pill--${r.status}`}>{r.status === "rejected" ? "Hidden" : "Published"}</span></td>
              <td className="admin-table__actions">
                {r.status === "rejected"
                  ? <Button size="sm" onClick={() => moderate(r, "approved")}>Show</Button>
                  : <Button size="sm" variant="secondary" onClick={() => moderate(r, "rejected")}>Hide</Button>}
                <Button size="sm" variant="secondary" onClick={() => setDoomed(r)}>Delete</Button>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {pager}
      <Dialog open={Boolean(doomed)} onClose={() => setDoomed(null)} title="Delete review"
        footer={<Button size="sm" onClick={remove}>Delete</Button>}>
        <p>Delete this review permanently? The customer will be able to submit a new one.</p>
      </Dialog>
    </div></section>
  );
}
