import { useEffect, useState } from "react";
import type { Product } from "../../types";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import usePaged from "../../hooks/usePaged";
import api from "../../services/api";
import { deleteProduct } from "../../services/productService";
import { getApiErrorMessage } from "../../utils/errors";
import { formatPrice, pluralize } from "../../utils/formatters";
import LoadingSpinner from "../../components/ui/LoadingSpinner";
import ErrorMessage from "../../components/ui/ErrorMessage";
import EmptyState from "../../components/ui/EmptyState";
import Dialog from "../../components/ui/Dialog";
import Button from "../../components/ui/Button";
import ProductFormModal from "../../components/admin/ProductFormModal";
import ProductDetailsDrawer from "../../components/admin/ProductDetailsDrawer";
import ProductImage from "../../components/product/ProductImage";
import { BoxIcon } from "../../components/ui/Icons";

type ProductModalState = { mode: "add" | "edit" | null; product: Product | null };

export default function AdminProductsPage() {
  useDocumentTitle("Manage products");
  const { items: products, total, status, reload, field, select, pager } = usePaged<Product>("/admin/products");
  const error = "Unable to load products.";
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    api.get<{ categories: { name: string }[] }>("/categories").then((r) => setCategories(r.data.categories.map((c) => c.name)), () => {});
  }, []);

  // "add" | "edit" | null — which modal (if any) is open, and for edit, which product.
  const [modal, setModal] = useState<ProductModalState>({ mode: null, product: null });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState("");

  function handleSaved(): void {
    reload();
    setModal({ mode: null, product: null });
  }

  const [viewing, setViewing] = useState<Product | null>(null);
  const [pending, setPending] = useState<Product | null>(null);

  async function handleDelete(product: Product): Promise<void> {
    setPending(null);

    setRowError("");
    setDeletingId(product._id);
    try {
      await deleteProduct(product._id);
      reload();
    } catch (err) {
      setRowError(getApiErrorMessage(err, "Couldn't delete this product. Please try again."));
    } finally {
      setDeletingId(null);
    }
  }

  let content;
  if (status === "loading") {
    content = <LoadingSpinner label="Loading products…" />;
  } else if (status === "error") {
    content = <ErrorMessage title="Products unavailable" message={error} onRetry={reload} />;
  } else if (products.length === 0) {
    content = (
      <EmptyState
        icon={<BoxIcon size={22} />}
        title="No products found"
        message="Use the “Add product” button above to get the catalog started."
      />
    );
  } else {
    content = (
      <div className="card admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Image</th>
              <th scope="col">Name</th>
              <th scope="col">Category</th>
              <th scope="col">Price</th>
              <th scope="col">Stock</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product._id}>
                <td>
                  <div className="admin-table__thumb">
                    <ProductImage src={product.image} alt={product.name} />
                  </div>
                </td>
                <td data-label="Name">
                  <span className="admin-table__name">{product.name}</span>
                </td>
                <td data-label="Category">{product.category}</td>
                <td data-label="Price">{formatPrice(product.price)}</td>
                <td data-label="Stock">{product.stock}</td>
                <td data-label="Actions" className="admin-table__actions">
                  <Button variant="secondary" size="sm" onClick={() => setViewing(product)}>
                    Details
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setModal({ mode: "edit", product })}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setPending(product)}
                    disabled={deletingId === product._id}
                    aria-busy={deletingId === product._id}
                  >
                    {deletingId === product._id ? "Deleting…" : "Delete"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="page">
      <div className="container">
        <header className="page__header admin-header">
          <div>
            <h1 className="page__title">Products</h1>
            <p className="page__description">
              {status === "success" ? pluralize(total, "product") : "Manage the catalog."}
            </p>
          </div>
          <Button onClick={() => setModal({ mode: "add", product: null })}>Add product</Button>
        </header>

        {rowError && (
          <p className="feedback feedback--error" role="alert">
            {rowError}
          </p>
        )}

        <div className="admin-filters">
          <label>Search{field("q", "Search by name")}</label>
          <label>Category{select("category", "All categories", categories)}</label>
          <label>Stock{select("stock", "Any stock", ["in", "low", "out"])}</label>
          <label>Min price{field("min", "Min price", "number")}</label>
          <label>Max price{field("max", "Max price", "number")}</label>
        </div>
        {content}
        {pager}
      </div>

      <Dialog open={pending !== null} onClose={() => setPending(null)} title="Delete this product?" size="sm"
        description={`“${pending?.name}” will be removed permanently.`}
        footer={<>
          <Button variant="secondary" onClick={() => setPending(null)}>Keep product</Button>
          <Button onClick={() => pending && handleDelete(pending)}>Delete product</Button>
        </>}>
        {null}
      </Dialog>

      {viewing && <ProductDetailsDrawer product={viewing} onClose={() => setViewing(null)} />}

      {modal.mode && (
        <ProductFormModal
          product={modal.product}
          onClose={() => setModal({ mode: null, product: null })}
          onSaved={handleSaved}
        />
      )}
    </section>
  );
}