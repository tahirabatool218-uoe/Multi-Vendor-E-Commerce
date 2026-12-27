import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

export default function usePaged<T>(path: string) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<{ items: T[]; total: number; pages: number }>({ items: [], total: 0, pages: 1 });
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    api.get(path, { params: { ...filters, page }, signal: controller.signal }).then(
      (r) => {
        if (page > r.data.pages) return setPage(r.data.pages);
        setData(r.data);
        setStatus("success");
      },
      () => !controller.signal.aborted && setStatus("error"),
    );
    return () => controller.abort();
  }, [path, filters, page, tick]);

  const set = (name: string, value: string) => {
    setFilters((f) => ({ ...f, [name]: value }));
    setPage(1);
  };
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const field = (name: string, label: string, type = "search") => {
    const input = <input className="input" type={type} aria-label={label} placeholder={label} title={label} value={filters[name] ?? ""} onChange={(e) => set(name, e.target.value)} />;
    return type === "date" ? <label>{label}{input}</label> : input;
  };
  const select = (name: string, label: string, options: string[]) => (
    <select className="input" aria-label={label} value={filters[name] ?? ""} onChange={(e) => set(name, e.target.value)}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
  const pager = (
    <div className="admin-pager">
      <button type="button" className="input" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {data.pages} ({data.total})</span>
      <button type="button" className="input" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  );
  return { ...data, status, reload, field, select, pager };
}
