import { useEffect, useState, type FormEvent } from "react";
import api from "../../services/api";
import Button from "../../components/ui/Button";
import { getApiErrorMessage } from "../../utils/errors";

type Category = { _id: string; name: string };

export default function AdminCategoriesPage() {
  const [items, setItems] = useState<Category[] | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = () => api.get<{ categories: Category[] }>("/categories").then((r) => setItems(r.data.categories));
  const run = async (action: () => Promise<unknown>) => {
    setError("");
    try {
      await action();
      setName("");
      setEditing(null);
      setConfirming(null);
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e, "Something went wrong"));
    }
  };
  useEffect(() => {
    load().catch(() => setError("Could not load categories"));
  }, []);

  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(() => (editing ? api.put(`/categories/${editing}`, { name }) : api.post("/categories", { name })));
  };

  return (
    <section className="page"><div className="container">
      <h1 className="page__title">Categories</h1>
      <form className="admin-toolbar" onSubmit={save}>
        <input className="input" aria-label="Category name" placeholder="New category name" value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="sm">{editing ? "Save name" : "Add category"}</Button>
      </form>
      {error && <p className="field__error" role="alert">{error}</p>}
      {!items && !error && <p>Loading…</p>}
      {items?.length === 0 && <p className="admin-empty">No categories yet.</p>}
      {items && items.length > 0 && (
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Category</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{items.map((c) => (
            <tr key={c._id}>
              <td data-label="Category">{c.name}</td>
              <td className="admin-table__actions">
                <Button size="sm" variant="secondary" onClick={() => { setEditing(c._id); setName(c.name); }}>Edit</Button>
                <Button size="sm" variant="secondary" onClick={() => (confirming === c._id ? void run(() => api.delete(`/categories/${c._id}`)) : setConfirming(c._id))}>
                  {confirming === c._id ? "Confirm delete" : "Delete"}
                </Button>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div></section>
  );
}
