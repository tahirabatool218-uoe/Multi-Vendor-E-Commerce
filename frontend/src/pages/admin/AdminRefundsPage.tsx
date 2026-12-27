import { useEffect, useState } from "react";
import api from "../../services/api";
import Button from "../../components/ui/Button";
import StatCard from "../../components/ui/StatCard";
import Dialog from "../../components/ui/Dialog";
import usePaged from "../../hooks/usePaged";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import { useToast } from "../../context/ToastContext";
import { getApiErrorMessage } from "../../utils/errors";
import { RefundDetails, StatusBadge, money, type Refund } from "../refundShared";

// Mirrors TRANSITIONS on the server, which enforces them.
const NEXT: Record<string, string[]> = {
  Requested: ["Under Review", "Approved", "Rejected"], "Under Review": ["Approved", "Rejected"],
  Approved: ["Processing"], Processing: ["Refunded", "Failed"], Failed: ["Processing", "Rejected"],
};
const LABEL: Record<string, string> = { "Under Review": "Review", Approved: "Approve", Rejected: "Reject", Processing: "Start processing", Refunded: "Confirm refunded", Failed: "Mark failed" };

export default function AdminRefundsPage() {
  useDocumentTitle("Refunds");
  const { toast } = useToast();
  const { items, status, field, select, pager, reload } = usePaged<Refund>("/refunds/admin");
  const [action, setAction] = useState<{ r: Refund; to: string } | null>(null);
  const [text, setText] = useState("");

  const [view, setView] = useState<Refund | null>(null);
  const [method, setMethod] = useState("");
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  useEffect(() => { api.get("/refunds/admin/stats").then((r) => setStats(r.data), () => setStats(null)); }, [items]);
  const count = (...keys: string[]) => (stats ? keys.reduce((n, k) => n + (stats[k] ?? 0), 0) : "–");

  const save = () => {
    if (!action) return;
    const body = action.to === "Refunded" ? { status: action.to, reference: text, method } : { status: action.to, note: text };
    api.patch(`/refunds/admin/${action.r._id}`, body).then(
      () => { toast({ tone: "success", title: "Refund updated" }); setAction(null); reload(); },
      (e) => { toast({ tone: "error", title: getApiErrorMessage(e, "Could not update the refund") }); reload(); },
    );
  };

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Refunds</h1>
      <div className="rf-stats">
        <StatCard label="Total requests" value={count(...Object.keys(stats ?? {}))} />
        <StatCard label="Pending" value={count("Requested", "Under Review")} />
        <StatCard label="Approved" value={count("Approved")} />
        <StatCard label="Rejected" value={count("Rejected")} />
        <StatCard label="Refunded" value={count("Refunded")} />
      </div>
      <div className="admin-filters">
        <label>Search{field("q", "Order ID, refund ID or customer")}</label>
        <label>Status{select("status", "All statuses", ["Requested", "Under Review", "Approved", "Rejected", "Processing", "Refunded", "Failed"])}</label>
      </div>
      {status === "loading" && <p>Loading refunds…</p>}
      {status === "error" && <p role="alert">Could not load refunds.</p>}
      {status === "success" && !items.length && <p className="admin-empty">No refund requests found.</p>}
      {items.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Request</th><th>Customer</th><th>Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map((r) => (
            <tr key={r._id}>
              <td data-label="Request"><strong>{r.refundId}</strong><p>{r.reason}</p><Button size="sm" variant="secondary" onClick={() => setView(r)}>View details</Button></td>
              <td data-label="Customer">{r.user?.name}<p className="admin-table__meta">{r.user?.email}</p></td>
              <td data-label="Amount">{money(r.amount)}</td>
              <td data-label="Status"><StatusBadge status={r.status} /></td>
              <td className="admin-table__actions">{NEXT[r.status]?.map((to) => (
                <Button key={to} size="sm" variant="secondary" onClick={() => { setText(""); setMethod(""); setAction({ r, to }); }}>{LABEL[to]}</Button>
              ))}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {pager}
      <Dialog open={Boolean(view)} onClose={() => setView(null)} title={view?.refundId ?? ""}
        footer={<Button size="sm" onClick={() => setView(null)}>Close</Button>}>
        {view && <RefundDetails r={view} />}
      </Dialog>
      <Dialog open={Boolean(action)} onClose={() => setAction(null)} title={action ? `${LABEL[action.to]}: ${action.r.refundId}` : ""}
        footer={<Button size="sm" onClick={save}>Confirm</Button>}>
        <div className="dt">
        {action?.to === "Refunded" && <p>Send {money(action.r.amount)} first (Safepay dashboard or bank transfer). Then enter its real reference. This app does not move money.</p>}
        {action?.to === "Refunded" && (
          <p><label>Refund method{" "}
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">Choose a method</option>
              {(action.r.order?.paymentMethod === "safepay" ? ["Safepay dashboard", "Bank transfer"] : ["Bank transfer", "Cash", "Mobile wallet"]).map((m) => <option key={m}>{m}</option>)}
            </select>
          </label></p>
        )}
        <input className="input" aria-label={action?.to === "Refunded" ? "Transaction reference" : "Note or reason"} placeholder={action?.to === "Refunded" ? "Transaction reference" : "Admin remarks (required to reject or fail)"} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </Dialog>
    </div></section>
  );
}
