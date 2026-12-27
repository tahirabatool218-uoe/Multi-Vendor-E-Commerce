import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BellIcon, CheckCircleIcon, ClockIcon, XCircleIcon } from "../ui/Icons";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import "../../styles/refunds.css";

interface Note { refundId: string; status: string; at: string; kind: "refund" | "payout" }

export default function RefundBell() {
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  const [notes, setNotes] = useState<Note[]>([]);
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem("refundSeen") ?? ""; } catch { return ""; } });
  const [open, setOpen] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, [open]);

  useEffect(() => {
    if (!user) return setNotes([]);
    const load = () => api.get("/refunds/notifications").then((r) => setNotes(r.data), () => {});
    load();
    setOpen(false);
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [user, pathname]);

  if (!user) return null;
  const unread = notes.filter((n) => n.at > seen).length;
  const markRead = () => {
    if (!notes[0]) return;
    setSeen(notes[0].at);
    try { localStorage.setItem("refundSeen", notes[0].at); } catch { /* storage unavailable */ }
  };
  const page = role === "admin" ? "/admin/refunds" : "/refunds";
  const target = (n: Note) => (n.kind === "payout" ? (role === "admin" ? "/admin/payouts" : "/seller/earnings") : page);
  const title = (status: string, kind: string) =>
    kind === "payout" ? (status === "Requested" ? (role === "admin" ? "New payout request" : "Payout requested") : `Payout ${status.toLowerCase()}`) :
    status === "Requested" ? (role === "admin" ? "New refund request" : "Refund request submitted")
      : status === "Under Review" ? "Your refund is under review" : `Refund ${status.toLowerCase()}`;

  return (
    <div className="rf-bell" ref={box}>
      <button type="button" className="icon-btn" aria-expanded={open} aria-label={`Notifications, ${unread} unread`} onClick={() => setOpen(!open)}>
        <BellIcon size={22} />
        {unread > 0 && <span className="icon-btn__badge num" aria-hidden="true">{unread}</span>}
      </button>
      {open && (
        <div className="rf-pop">
          <div className="rf-pop__head">
            <strong>Notifications</strong>
            {unread > 0 && <button type="button" onClick={markRead}>Mark all as read</button>}
          </div>
          {!notes.length && <p className="rf-pop__empty">You have no updates yet.</p>}
          <ul>
            {notes.map((n) => {
              const Icon = n.status === "Rejected" || n.status === "Failed" ? XCircleIcon : n.status === "Refunded" || n.status === "Paid" || n.status === "Approved" ? CheckCircleIcon : ClockIcon;
              return (
                <li key={n.refundId + n.at + n.status}>
                  <Link to={target(n)} onClick={() => setOpen(false)} className={n.at > seen ? "is-unread" : ""}>
                    <span className={`rf-pop__icon rs-${n.status.split(" ")[0]}`}><Icon size={18} /></span>
                    <span><strong>{title(n.status, n.kind)}</strong><small>{n.refundId}, {new Date(n.at).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}</small></span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link className="rf-pop__all" to={page} onClick={() => setOpen(false)}>View all refunds</Link>
        </div>
      )}
    </div>
  );
}
