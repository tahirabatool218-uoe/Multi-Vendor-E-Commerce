import { useState, type FormEvent } from "react";
import api from "../services/api";
import Dialog from "../components/ui/Dialog";
import Button from "../components/ui/Button";
import { SellerNav } from "../components/seller/SellerUI";
import StatCard from "../components/ui/StatCard";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { PayoutDetails, PayoutStatus, rs, useFinance, usePages, type Payout } from "./financeShared";

interface Data {
  totals: Record<"sales" | "gross" | "refunded" | "commission" | "net" | "paid" | "pending" | "available" | "held" | "upcoming" | "requested" | "approved" | "outstanding" | "cashPending" | "clearing" | "liability", number>;
  rows: { order: string; date: string; products: string; gross: number; refunded: number; rateBps: number; commission: number; net: number; status: string; stage: string; paidBefore: number; awaiting: number; clearsAt: string }[];
  payouts: Payout[];
  account: Payout["account"];
  limits: { min: number; max: number };
}
const GROUPS = [
  ["Balance", [["Available balance", "available"], ["Pending clearance", "pending"], ["On refund hold", "held"], ["COD awaiting cash", "cashPending"], ["In clearance period", "clearing"], ["Outstanding balance", "outstanding"]]],
  ["Payouts", [["Pending payouts", "requested"], ["Approved payouts", "approved"], ["Paid payouts", "paid"]]],
  ["Earnings summary", [["Total sales", "sales"], ["Gross earnings", "gross"], ["Platform commission", "commission"], ["Total earnings (net)", "net"], ["Refunded", "refunded"], ["Owed to platform", "liability"]]],
] as const;

export default function SellerEarningsPage() {
  useDocumentTitle("Earnings");
  const [filter, setFilter] = useState({ from: "", to: "", status: "" });
  const { data, error, run } = useFinance<Data>("/finance/me", filter);
  const [amount, setAmount] = useState("");
  const rows = usePages(data?.rows ?? []);
  const payouts = usePages(data?.payouts ?? []);
  const [view, setView] = useState<Payout | null>(null);
  const saveAccount = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void run(api.put("/finance/account", Object.fromEntries(new FormData(e.currentTarget))), "Payout account saved");
    e.currentTarget.reset();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(api.post("/finance/payouts", { amount: Number(amount) }), "Payout requested");
    setAmount("");
  };
  const { min = 0, max = 0 } = data?.limits ?? {};
  const available = data?.totals.available ?? 0;
  // One open request at a time is a server rule.
  const blocked = data?.payouts.some((p) => !["Paid", "Rejected"].includes(p.status))
    ? "You have a payout request in progress. You can send another once it is paid or rejected."
    : data?.totals.liability ? `Future earnings first repay ${rs(data.totals.liability)} owed to the platform.`
    : available <= 0 ? "You have no balance available to withdraw."
    : available < min ? `Your available balance is below the minimum payout of ${rs(min)}.` : "";
  const set = (name: string, value: string) => setFilter((f) => ({ ...f, [name]: value }));

  return (
    <section className="page sc"><div className="container">
      <header><h1 className="page__title">Earnings and payouts</h1><p className="sc-muted">Your balance, payout requests and transactions.</p></header>
      <SellerNav active="Earnings" />
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p className="sc-empty">Loading earnings…</p>}
      {data && <>
        {GROUPS.map(([title, cards]) => <div key={title} className="sc-panel"><h2>{title}</h2><div className="sc-stats">{cards.map(([label, k]) => <StatCard key={k} label={label} value={rs(k === "available" ? Math.max(0, data.totals[k]) : data.totals[k])} />)}</div></div>)}
        <p>Pending clearance: {rs(data.totals.held)} on refund hold (part of net earnings), {rs(data.totals.cashPending)} COD awaiting cash confirmation, {rs(data.totals.clearing)} in the clearance period, and {rs(data.totals.upcoming)} awaiting delivery or payment (not yet in net earnings).</p>
        <div className="sc-cols">
        <form className="rf-form" onSubmit={submit}>
          <h2>Request a payout</h2>
          <p>{blocked || `You can request up to ${rs(max ? Math.min(max, available) : available)}${min ? `, minimum ${rs(min)}` : ""}.`}</p>
          <label>Withdrawal amount (Rs)
            <input className="input" type="number" step="0.01" required disabled={Boolean(blocked)} value={amount} onChange={(e) => setAmount(e.target.value)}
              min={data.limits.min / 100 || 0.01} max={Math.max(0, data.limits.max ? Math.min(data.limits.max, data.totals.available) : data.totals.available) / 100} />
          </label>
          <Button type="submit" size="sm" disabled={Boolean(blocked)}>Request payout</Button>
        </form>
        <form className="rf-form" onSubmit={saveAccount}>
          <h2>Payout account</h2>
          <p>{data.account ? `${data.account.provider}, ${data.account.title}, ${data.account.number}` : "Add the account where you want to be paid."}</p>
          {([["provider", "Bank or wallet"], ["title", "Account title"], ["number", "Account number or IBAN"]] as const).map(([name, label]) => (
            <label key={name}>{label}<input className="input" name={name} required autoComplete="off" /></label>
          ))}
          <Button type="submit" size="sm">Save account</Button>
        </form>
        </div>
        <h2>Payout history</h2>
        {!data.payouts.length && <p className="sc-panel sc-empty">No payout requests yet.</p>}
        {data.payouts.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr>{["Payout", "Requested", "Amount", "Status", "Action"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{payouts.shown.map((p) => (
            <tr key={p._id}>
              <td data-label="Payout">{p.payoutId}</td>
              <td data-label="Requested">{new Date(p.createdAt).toLocaleDateString()}</td>
              <td data-label="Amount">{rs(p.amount)}</td>
              <td data-label="Status"><PayoutStatus status={p.status} /></td>
              <td data-label="Action"><Button size="sm" variant="secondary" onClick={() => setView(p)}>View details</Button></td>
            </tr>
          ))}</tbody>
        </table></div>}
        {payouts.pager}
        <h2>Transactions</h2>
        <div className="sc-filters" role="search" aria-label="Filter transactions">
          <label>From <input className="input" type="date" value={filter.from} onChange={(e) => set("from", e.target.value)} /></label>
          <label>To <input className="input" type="date" value={filter.to} onChange={(e) => set("to", e.target.value)} /></label>
          <label>Status<select className="input" value={filter.status} onChange={(e) => set("status", e.target.value)}>
            <option value="">All statuses</option>
            {["Earned", "On hold", "Partly refunded", "Refunded"].map((s) => <option key={s}>{s}</option>)}
          </select></label>
        </div>
        {!data.rows.length ? <p>No transactions found.</p> : (
          <div className="admin-table-wrap"><table className="admin-table">
            <thead><tr>{["Order", "Products", "Date", "Gross", "Rate", "Commission", "Net", "Status", "Release"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{rows.shown.map((r) => (
              <tr key={r.order}>
                <td data-label="Order">#{r.order.slice(-8)}</td>
                <td data-label="Products">{r.products}</td>
                <td data-label="Date">{new Date(r.date).toLocaleDateString()}</td>
                <td data-label="Gross">{rs(r.gross)}{r.refunded > 0 && <p>Refunded {rs(r.refunded)}</p>}</td>
                <td data-label="Rate">{r.rateBps / 100}%</td>
                <td data-label="Commission">{rs(r.commission)}</td>
                <td data-label="Net">{rs(r.net)}</td>
                <td data-label="Status">{r.status}</td>
                <td data-label="Release">{r.stage}{r.paidBefore > 0 && r.awaiting > 0 && ` (${rs(r.paidBefore)} paid before confirmation, ${rs(r.awaiting)} awaiting)`}{r.stage === "Clearing" && ` until ${new Date(r.clearsAt).toLocaleDateString()}`}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {rows.pager}
      </>}
      <Dialog open={Boolean(view)} onClose={() => setView(null)} title={view?.payoutId ?? ""} footer={<Button size="sm" onClick={() => setView(null)}>Close</Button>}>
        {view && <PayoutDetails p={view} />}
      </Dialog>
    </div></section>
  );
}
