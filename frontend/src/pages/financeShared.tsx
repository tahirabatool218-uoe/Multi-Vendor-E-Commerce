import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api";
import { getApiErrorMessage } from "../utils/errors";
import { useToast } from "../context/ToastContext";
import "../styles/refunds.css";
import Facts, { DetailCard } from "../components/ui/Facts";

export const rs = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
export interface Payout {
  account?: { provider: string; title: string; number: string } | null;
  _id: string; payoutId: string; amount: number; status: string; method?: string; reference?: string; createdAt: string;
  history: { status: string; note?: string; at: string }[];
  sellerInfo?: { name: string; email: string; available: number };
}
const TONE: Record<string, string> = { Paid: "Refunded", "Under Review": "Under" };
export const PayoutStatus = ({ status }: { status: string }) => <span className={`rf-status rs-${TONE[status] ?? status}`}>{status}</span>;
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  if (pages < 2) return null;
  return (
    <div className="admin-pager">
      <button type="button" className="input" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="input" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}
export function usePages<T>(list: T[]) {
  const [wanted, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(list.length / 10));
  const page = Math.min(wanted, pages);
  return { shown: list.slice((page - 1) * 10, page * 10), pager: <Pager page={page} pages={pages} onPage={setPage} /> };
}
export const PayoutDetails = ({ p }: { p: Payout }) => (
  <div className="dt">
    <PayoutStatus status={p.status} />
    <DetailCard title="Payout">
      <Facts rows={[["Amount", rs(p.amount)], ["Requested", new Date(p.createdAt).toLocaleString()], ["Seller", p.sellerInfo && `${p.sellerInfo.name} (${p.sellerInfo.email})`], ["Method", p.method], ["Reference", p.reference]]} />
    </DetailCard>
    <DetailCard title="Send to">
      {p.account?.number ? <Facts rows={[["Bank or wallet", p.account.provider], ["Account title", p.account.title], ["Account number", p.account.number]]} /> : <p>No account saved</p>}
    </DetailCard>
    <DetailCard><History p={p} /></DetailCard>
  </div>
);
export const History = ({ p }: { p: Payout }) => (
  <details>
    <summary>History</summary>
    {p.reference && <p>{p.method}, reference {p.reference}</p>}
    <ol>{p.history.map((h, n) => <li key={n}>{h.status}, {new Date(h.at).toLocaleString()}{h.note ? `: ${h.note}` : ""}</li>)}</ol>
  </details>
);

export function useFinance<T>(path: string, params: Record<string, string>) {
  const { toast } = useToast();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const key = JSON.stringify(params);
  const latest = useRef(0);
  const load = useCallback(() => {
    // Ignore a slow response for an older filter or page.
    const id = ++latest.current;
    api.get(path, { params: JSON.parse(key) }).then(
      (r) => { if (id === latest.current) { setData(r.data); setError(""); } },
      (e) => { if (id === latest.current) setError(getApiErrorMessage(e, "Could not load financial data")); },
    );
  }, [path, key]);
  useEffect(load, [load]);
  const run = (request: Promise<unknown>, done: string) => request.then(
    () => { toast({ tone: "success", title: done }); load(); },
    (e) => toast({ tone: "error", title: getApiErrorMessage(e, "Something went wrong") }),
  );
  return { data, error, run, reload: load };
}
