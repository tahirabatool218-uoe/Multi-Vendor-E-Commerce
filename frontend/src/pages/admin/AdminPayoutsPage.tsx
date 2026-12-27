import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import StatCard from "../../components/ui/StatCard";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import "../../styles/seller.css";
import Facts, { DetailCard } from "../../components/ui/Facts";
import { Pager, PayoutDetails, PayoutStatus, rs, useFinance, usePages, type Payout } from "../financeShared";

interface Data {
  settings: { rateBps: number; minPayout: number; maxPayout: number; clearanceDays: number };
  sellers: { _id: string; name: string; rateBps: number | null; net: number; commission: number; available: number; email: string; held: number; cashPending: number; clearing: number; advanced: number; liability: number; upcoming: number; requested: number; approved: number; paid: number; outstanding: number }[];
  payouts: Payout[];
  stats: Record<"earnings" | "commission" | "pending" | "approved" | "paid" | "outstanding" | "held" | "upcoming" | "available" | "cashPending" | "clearing" | "liability", number>;
}
const NEXT: Record<string, string[]> = { Requested: ["Under Review", "Approved", "Rejected"], "Under Review": ["Approved", "Rejected"], Approved: ["Processing", "Rejected"], Processing: ["Paid", "Failed"], Failed: ["Processing", "Rejected"] };
const LABEL: Record<string, string> = { "Under Review": "Review", Approved: "Approve", Rejected: "Reject", Processing: "Process", Paid: "Mark paid", Failed: "Mark failed" };
const CARDS = [["Total seller earnings (net)", "earnings"], ["Platform commission", "commission"], ["On refund hold", "held"], ["Awaiting delivery or payment", "upcoming"], ["Awaiting COD cash", "cashPending"], ["In clearance period", "clearing"], ["Available for payout", "available"], ["Owed by sellers", "liability"], ["Pending payout requests", "pending"], ["Approved, unpaid", "approved"], ["Already paid", "paid"], ["Outstanding balance", "outstanding"]] as const;

export default function AdminPayoutsPage() {
  useDocumentTitle("Payouts");
  const [filter, setFilter] = useState({ q: "", status: "" });
  const { data, error, run } = useFinance<Data>("/finance/admin", filter);
  const [action, setAction] = useState<{ p: Payout; to: string } | null>(null);
  const [form, setForm] = useState({ note: "", method: "", reference: "" });

  const payouts = usePages(data?.payouts ?? []);
  const [view, setView] = useState<Payout | null>(null);
  const [range, setRange] = useState({ from: "", to: "", page: "1" });
  const ledger = useFinance<{ items: { key: string; seller: string; order: string; date: string; products: string; sellerId: string; stage: string; canConfirm: boolean; paidBefore: number; awaiting: number; clearsAt: string; held: number; paymentMethod: string; gross: number; refunded: number; rateBps: number; commission: number; net: number }[]; pages: number; page: number }>("/finance/admin/commissions", range);
  const [cash, setCash] = useState<{ order: string; seller: string; name: string; net: number } | null>(null);
  const confirmCash = () => {
    if (!cash) return;
    void run(api.post(`/finance/admin/commissions/${cash.order}/${cash.seller}/confirm-cash`), "Cash confirmed").then(ledger.reload);
    setCash(null);
  };
  const [who, setWho] = useState("");
  const seller = data?.sellers.find((s) => s._id === who);
  const saveSettings = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, x]) => [k, Number(x)]));
    void run(api.put("/finance/admin/settings", v), "Settings saved");
  };
  const saveRate = (id: string, value: string) => void run(api.put(`/finance/admin/sellers/${id}/rate`, { rate: value === "" ? null : Number(value) }), "Seller rate saved");
  const confirm = () => {
    if (action) void run(api.patch(`/finance/admin/payouts/${action.p._id}`, { status: action.to, ...form }), "Payout updated");
    setAction(null);
  };

  return (
    <section className="page sc"><div className="container">
      <h1 className="page__title">Commission and payouts</h1>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p className="sc-empty">Loading…</p>}
      {data && <>
        <div className="sc-stats">{CARDS.map(([label, k]) => <StatCard key={k} label={label} value={rs(data.stats[k])} />)}</div>
        <p>Earnings = available + COD awaiting cash + in clearance + refund hold + pending requests + approved unpaid + already paid. Outstanding is earnings not yet paid. Orders awaiting delivery or payment are not in earnings yet.</p>
        <form className="rf-form" key={JSON.stringify(data.settings)} onSubmit={saveSettings}>
          <h2>Commission settings</h2>
          {([["rate", "Default commission (%)", data.settings.rateBps], ["minPayout", "Minimum payout (Rs, 0 for none)", data.settings.minPayout], ["maxPayout", "Maximum payout (Rs, 0 for none)", data.settings.maxPayout]] as const).map(([name, label, v]) => (
            <label key={name}>{label}<input className="input" name={name} type="number" min={0} step="0.01" required defaultValue={v / 100} /></label>
          ))}
          <label>Clearance period after delivery (days)<input className="input" name="clearanceDays" type="number" min={0} max={90} step={1} required defaultValue={data.settings.clearanceDays} /></label>
          <p>A new period applies to earnings recorded from now on.</p>
          <Button size="sm" type="submit">Save settings</Button>
        </form>
        <h2>Sellers</h2>
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr>{["Seller", "Own rate (%)", "Net earnings", "Commission", "On hold", "COD cash", "Clearing", "Requested", "Approved", "Paid", "Available"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{data.sellers.map((s) => (
            <tr key={s._id}>
              <td data-label="Seller"><button type="button" className="rf-link" onClick={() => setWho(s._id)}>{s.name}</button></td>
              <td data-label="Own rate"><input key={String(s.rateBps)} className="input" type="number" min={0} max={100} step="0.01" aria-label={`Rate for ${s.name}`} placeholder={`Default (${data.settings.rateBps / 100})`} defaultValue={s.rateBps === null ? "" : s.rateBps / 100}
                onBlur={(e) => e.target.value !== e.target.defaultValue && saveRate(s._id, e.target.value)} />
                <small>Effective: {(s.rateBps ?? data.settings.rateBps) / 100}%{s.rateBps === null && " (default)"}</small></td>
              {([["Net", s.net], ["Commission", s.commission], ["On hold", s.held], ["COD cash", s.cashPending], ["Clearing", s.clearing], ["Requested", s.requested], ["Approved", s.approved], ["Paid", s.paid], ["Available", Math.max(0, s.available)]] as const).map(([l, v]) => <td key={l} data-label={l}>{rs(v)}{l === "Available" && s.liability > 0 && <small>Owes {rs(s.liability)}</small>}</td>)}
            </tr>
          ))}</tbody>
        </table></div>
        <h2>Payout requests</h2>
        <div className="admin-filters">
          <label>Search<input className="input" type="search" aria-label="Search" placeholder="Seller ID, name or payout ID" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} /></label>
          <label>Status<select className="input" aria-label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
            <option value="">All statuses</option>
            {["Requested", "Under Review", "Approved", "Processing", "Paid", "Rejected", "Failed"].map((s) => <option key={s}>{s}</option>)}
          </select></label>
        </div>
        {!data.payouts.length && <div className="rf-empty">{filter.q || filter.status
          ? <><p>No payout requests match these filters.</p><Button size="sm" variant="secondary" onClick={() => setFilter({ q: "", status: "" })}>Clear filters</Button></>
          : <p>No payout requests yet. A request appears here when a seller submits one from their Earnings page.</p>}</div>}
        <div className="rf-list">{payouts.shown.map((p) => (
          <article className="rf-form" key={p._id}>
            <div className="rf-row"><strong>{p.payoutId}: {rs(p.amount)}</strong><PayoutStatus status={p.status} /></div>
            <p>{p.sellerInfo?.name} ({p.sellerInfo?.email}). Balance after open requests: {rs(p.sellerInfo?.available ?? 0)}</p>
            <Button size="sm" variant="secondary" onClick={() => setView(p)}>View details</Button>
            <div className="admin-header__actions">{NEXT[p.status]?.map((to) => (
              <Button key={to} size="sm" variant="secondary" onClick={() => { setForm({ note: "", method: "", reference: "" }); setAction({ p, to }); }}>{LABEL[to]}</Button>
            ))}</div>
          </article>
        ))}</div>
        {payouts.pager}
        <h2>Commission by order</h2>
        <div className="admin-filters">
          {(["from", "to"] as const).map((k) => <label key={k}>{k === "from" ? "From" : "To"} <input className="input" type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value, page: "1" })} /></label>)}
        </div>
        {ledger.error && <p role="alert">{ledger.error}</p>}
        {ledger.data && !ledger.data.items.length && <p className="admin-empty">No commission records found.</p>}
        {Boolean(ledger.data?.items.length) && <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr>{["Order", "Seller", "Products", "Date", "Gross", "Refunded", "Rate", "Commission", "Seller net", "Release"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{ledger.data?.items.map((r) => (
            <tr key={r.key}>
              <td data-label="Order"><Link className="rf-link" to={`/admin/orders/${r.order}`}>#{r.order.slice(-8)}</Link><small>{r.paymentMethod === "safepay" ? "SafePay" : "COD"}</small></td><td data-label="Seller"><button type="button" className="rf-link" onClick={() => setWho(r.sellerId)}>{r.seller}</button></td><td data-label="Products">{r.products}</td>
              <td data-label="Date">{new Date(r.date).toLocaleDateString()}</td><td data-label="Gross">{rs(r.gross)}</td><td data-label="Refunded">{rs(r.refunded)}{r.held > 0 && <small>{rs(r.held)} on hold</small>}</td>
              <td data-label="Rate">{r.rateBps / 100}%</td><td data-label="Commission">{rs(r.commission)}</td><td data-label="Seller net">{rs(r.net)}</td>
              <td data-label="Release">{r.stage}{r.stage === "Clearing" && <small>until {new Date(r.clearsAt).toLocaleDateString()}</small>}
                {r.paidBefore > 0 && <small>{rs(r.paidBefore)} paid before confirmation</small>}
                {r.paidBefore > 0 && r.awaiting > 0 && <small>{rs(r.awaiting)} awaiting cash</small>}
                {r.canConfirm && <Button size="sm" variant="secondary" onClick={() => setCash({ order: r.order, seller: r.sellerId, name: r.seller, net: r.net })}>Confirm cash</Button>}</td>
            </tr>
          ))}</tbody>
        </table></div>}
        <Pager page={ledger.data?.page ?? 1} pages={ledger.data?.pages ?? 1} onPage={(n) => setRange({ ...range, page: String(n) })} />
      </>}
      <Dialog open={Boolean(seller)} onClose={() => setWho("")} title={seller?.name ?? ""} footer={<Button size="sm" onClick={() => setWho("")}>Close</Button>}>
        {seller && <div className="dt">
          <DetailCard title="Seller"><Facts rows={[["Email", seller.email], ["Commission rate", `${(seller.rateBps ?? data!.settings.rateBps) / 100}%${seller.rateBps === null ? " (default)" : ""}`]]} /></DetailCard>
          <DetailCard title="Balances"><Facts rows={([["Available", Math.max(0, seller.available)], ["Net earnings", seller.net], ["On refund hold", seller.held], ["Awaiting COD cash", seller.cashPending], ["In clearance", seller.clearing], ["Awaiting delivery or payment", seller.upcoming], ["Outstanding", seller.outstanding]] as const).map(([l, v]) => [l, rs(v)] as const)} /></DetailCard>
          <DetailCard title="Payouts"><Facts rows={([["Pending requests", seller.requested], ["Approved, unpaid", seller.approved], ["Already paid", seller.paid], ["Paid before cash confirmation", seller.advanced], ["Owed to platform", seller.liability]] as const).map(([l, v]) => [l, rs(v)] as const)} /></DetailCard>
        </div>}
      </Dialog>
      <Dialog open={Boolean(cash)} onClose={() => setCash(null)} title="Confirm cash received" footer={<Button size="sm" onClick={confirmCash}>Cash received</Button>}>
        {cash && <p>Confirm that the cash for {cash.name}’s part of order #{cash.order.slice(-8)} has reached the platform. Seller net: {rs(cash.net)}. This cannot be undone.</p>}
      </Dialog>
      <Dialog open={Boolean(view)} onClose={() => setView(null)} title={view?.payoutId ?? ""} footer={<Button size="sm" onClick={() => setView(null)}>Close</Button>}>
        {view && <PayoutDetails p={view} />}
      </Dialog>
      <Dialog open={Boolean(action)} onClose={() => setAction(null)} title={action ? `${LABEL[action.to]}: ${action.p.payoutId}` : ""}
        footer={<Button size="sm" onClick={confirm}>Confirm</Button>}>
        <div className="dt">
          {action?.to === "Paid" ? <>
            <p>Send {rs(action.p.amount)} first. This app does not move money.</p>
            <select className="input" aria-label="Payment method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              <option value="">Payment method</option>
              {["Bank transfer", "Mobile wallet", "Cash", "Cheque"].map((m) => <option key={m}>{m}</option>)}
            </select>
            <input className="input" aria-label="Transaction reference" placeholder="Transaction reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </> : <input className="input" aria-label="Remarks" placeholder="Remarks (required to reject or fail)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />}
        </div>
      </Dialog>
    </div></section>
  );
}
