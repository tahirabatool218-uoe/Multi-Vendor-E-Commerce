import { useState, type ReactNode } from "react";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { formatPrice } from "../utils/formatters";
import { useToast } from "../context/ToastContext";
import AvailabilityBadge from "../components/product/AvailabilityBadge";
import Badge, { type BadgeTone } from "../components/ui/Badge";
import Button from "../components/ui/Button";
import DataTable, { type DataColumn } from "../components/ui/DataTable";
import Dialog from "../components/ui/Dialog";
import { BagIcon, BoxIcon, CartIcon, FilterIcon, HeartIcon, ReceiptIcon } from "../components/ui/Icons";
import PageHeader from "../components/ui/PageHeader";
import Pagination from "../components/ui/Pagination";
import RatingStars from "../components/ui/RatingStars";
import SearchBar from "../components/ui/SearchBar";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import Tabs from "../components/ui/Tabs";

/**
 * Internal preview of the Phase 1 design system. Not linked from the site
 * navigation; open it at /design-system. Remove together with
 * styles/design-system.css when the system is signed off.
 */

interface SampleOrder {
  id: string;
  buyer: string;
  store: string;
  total: number;
  status: "Pending" | "Processing" | "Shipped" | "Delivered" | "Cancelled";
}

const SAMPLE_ORDERS: SampleOrder[] = [
  { id: "#4F2A9C", buyer: "Ayesha Khan", store: "Greenleaf Home", total: 8450, status: "Delivered" },
  { id: "#71B3E0", buyer: "Hamza Raza", store: "Karachi Tech Hub", total: 32900, status: "Shipped" },
  { id: "#0C58AD", buyer: "Sana Malik", store: "Lahore Looms", total: 4200, status: "Processing" },
  { id: "#9E21F4", buyer: "Bilal Ahmed", store: "Greenleaf Home", total: 1850, status: "Pending" },
  { id: "#3D7A60", buyer: "Maria Noor", store: "Karachi Tech Hub", total: 15600, status: "Cancelled" },
];

const STATUS_TONE: Record<SampleOrder["status"], BadgeTone> = {
  Pending: "warning",
  Processing: "info",
  Shipped: "primary",
  Delivered: "success",
  Cancelled: "danger",
};

const ORDER_COLUMNS: DataColumn<SampleOrder>[] = [
  { key: "id", header: "Order", cell: (row) => <strong className="num">{row.id}</strong> },
  { key: "buyer", header: "Buyer", cell: (row) => row.buyer },
  { key: "store", header: "Store", cell: (row) => row.store, hideOnMobile: true },
  { key: "status", header: "Status", cell: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge> },
  { key: "total", header: "Total", align: "end", cell: (row) => formatPrice(row.total) },
];

const SWATCHES: Array<{ name: string; token: string }> = [
  { name: "Primary", token: "--color-primary" },
  { name: "Primary hover", token: "--color-primary-hover" },
  { name: "Primary soft", token: "--color-primary-soft" },
  { name: "Primary strong", token: "--color-primary-strong" },
  { name: "Accent", token: "--color-accent" },
  { name: "Success", token: "--color-success" },
  { name: "Warning", token: "--color-warning" },
  { name: "Info", token: "--color-info" },
  { name: "Danger", token: "--color-danger" },
  { name: "Background", token: "--color-bg" },
  { name: "Surface", token: "--color-surface" },
  { name: "Border", token: "--color-border" },
];

const EMERALD_RAMP = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];

const TAB_ITEMS = [
  { id: "all", label: "All orders", count: 48 },
  { id: "pending", label: "Pending", count: 6 },
  { id: "shipped", label: "Shipped", count: 14 },
  { id: "delivered", label: "Delivered", count: 28 },
];

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="ds__section">
      <div className="ds__section-head">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  useDocumentTitle("Design system");
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(4);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="container ds">
      <PageHeader
        title="Design system"
        description="Emerald and white marketplace foundation: tokens, controls and dashboard components. Toggle the theme in the header to check dark mode."
        breadcrumbs={[{ label: "Home", to: "/" }, { label: "Design system" }]}
        actions={<Button variant="secondary" size="sm">Export tokens</Button>}
      />

      <Section title="Colour" description="Emerald 700 is the action colour because it carries white text at AA contrast. Bright emerald is decorative only.">
        <div className="ds__panel ds__panel--stack">
          <div className="ds__swatches ds__swatches--ramp" aria-label="Emerald ramp">
            {EMERALD_RAMP.map((step) => (
              <div className="ds__swatch" key={step}>
                <div className="ds__swatch-color" style={{ background: `var(--emerald-${step})` }} />
                <div className="ds__swatch-meta">
                  <strong>{step}</strong>
                </div>
              </div>
            ))}
          </div>
          <div className="ds__swatches" aria-label="Semantic colours">
            {SWATCHES.map(({ name, token }) => (
              <div className="ds__swatch" key={token}>
                <div className="ds__swatch-color" style={{ background: `var(${token})` }} />
                <div className="ds__swatch-meta">
                  <strong>{name}</strong>
                  <span>{token}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Typography">
        <div className="ds__panel ds__panel--stack ds__type">
          <h1 style={{ fontSize: "var(--text-3xl)" }}>Everything you need, from sellers you can trust</h1>
          <h2 style={{ fontSize: "var(--text-2xl)" }}>Fresh arrivals this week</h2>
          <h3 style={{ fontSize: "var(--text-xl)" }}>Handwoven cotton throw</h3>
          <p>Body text is set in DM Sans at 16px with a 1.6 line height, so descriptions stay easy to read at marketplace density.</p>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>Secondary text for captions, hints and metadata.</p>
          <p className="num" style={{ fontFamily: "var(--font-display)", fontSize: "var(--text-2xl)", fontWeight: 650 }}>
            {formatPrice(128400)}
          </p>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="ds__panel">
          <Button>Add to cart</Button>
          <Button variant="secondary">View details</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Delete product</Button>
          <Button disabled>Out of stock</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">
            <BagIcon size={18} /> Checkout
          </Button>
        </div>
        <div className="ds__panel ds__panel--deep">
          <Button variant="light">Start selling</Button>
          <Button variant="light" size="lg">Browse the marketplace</Button>
        </div>
      </Section>

      <Section title="Form controls and search">
        <div className="ds__panel">
          <div className="field ds__field">
            <label className="field__label" htmlFor="ds-name">Product name</label>
            <input id="ds-name" className="input" placeholder="Handwoven cotton throw" />
          </div>
          <div className="field ds__field">
            <label className="field__label" htmlFor="ds-category">Category</label>
            <select id="ds-category" className="select" defaultValue="home">
              <option value="home">Home and living</option>
              <option value="electronics">Electronics</option>
              <option value="fashion">Fashion</option>
            </select>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem" }}>
            <input type="checkbox" className="checkbox" defaultChecked /> In stock only
          </label>
        </div>
        <div className="ds__panel">
          <div className="ds__wide">
            <SearchBar
              size="lg"
              value={query}
              onChange={setQuery}
              category={category}
              onCategoryChange={setCategory}
              categories={["Home and living", "Electronics", "Fashion"]}
              placeholder="Search for products, stores or categories"
              onSubmit={(value) => toast({ tone: "info", title: "Search submitted", message: value || "Empty query" })}
            />
          </div>
        </div>
      </Section>

      <Section title="Badges and ratings">
        <div className="ds__panel">
          <Badge tone="success">Delivered</Badge>
          <Badge tone="warning">Pending</Badge>
          <Badge tone="info">Processing</Badge>
          <Badge tone="primary">Shipped</Badge>
          <Badge tone="danger">Cancelled</Badge>
          <Badge tone="neutral" dot={false}>Draft</Badge>
          <AvailabilityBadge stock={24} />
          <AvailabilityBadge stock={3} />
          <AvailabilityBadge stock={0} />
        </div>
        <div className="ds__panel">
          <RatingStars value={0} count={0} />
          <RatingStars value={3.5} count={12} />
          <RatingStars value={4.7} count={218} showValue />
          <RatingStars value={5} count={1} size={20} />
          <button type="button" className="btn btn--secondary btn--sm" aria-label="Add to wishlist">
            <HeartIcon size={16} /> Save
          </button>
        </div>
      </Section>

      <Section title="Dashboard metrics" description="Pre-formatted values keep the card agnostic to currency and locale.">
        <div className="ds__grid">
          <StatCard label="Revenue" value={formatPrice(128400)} icon={<ReceiptIcon size={20} />} delta={{ value: "12.4%", trend: "up", label: "vs last 30 days" }} />
          <StatCard label="Orders" value="48" icon={<CartIcon size={20} />} delta={{ value: "3.1%", trend: "down", label: "vs last 30 days" }} />
          <StatCard label="Active products" value="36" icon={<BoxIcon size={20} />} hint="4 low on stock" />
          <StatCard label="Payout balance" value="Loading" loading />
        </div>
      </Section>

      <Section title="Tabs, table and pagination">
        <div className="ds__panel ds__panel--stack">
          <Tabs tabs={TAB_ITEMS} value={tab} onChange={setTab} ariaLabel="Order status" idPrefix="ds-orders" />
          <div role="tabpanel" id={`ds-orders-panel-${tab}`} aria-labelledby={`ds-orders-tab-${tab}`}>
            <DataTable
              caption="Recent orders"
              columns={ORDER_COLUMNS}
              rows={SAMPLE_ORDERS}
              rowKey={(row) => row.id}
            />
          </div>
          <Pagination page={page} pageCount={12} onChange={setPage} />
        </div>
      </Section>

      <Section title="Loading states">
        <div className="ds__panel ds__panel--stack">
          <DataTable caption="Orders loading" columns={ORDER_COLUMNS} rows={[]} rowKey={(row) => row.id} loading loadingRows={3} />
          <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
            <Skeleton width="4rem" height="4rem" radius="var(--radius-md)" />
            <div style={{ flex: 1, display: "grid", gap: "0.5rem" }}>
              <Skeleton width="60%" />
              <Skeleton width="35%" />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Overlays and feedback">
        <div className="ds__panel">
          <Button variant="secondary" onClick={() => setModalOpen(true)}>Open dialog</Button>
          <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
            <FilterIcon size={16} /> Open filter drawer
          </Button>
          <Button variant="ghost" onClick={() => toast({ tone: "success", title: "Product published", message: "Handwoven cotton throw is now live." })}>
            Success toast
          </Button>
          <Button variant="ghost" onClick={() => toast({ tone: "error", title: "Couldn't save changes", message: "Check your connection and try again." })}>
            Error toast
          </Button>
        </div>
      </Section>

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Delete this product?"
        description="Buyers will no longer see it in the marketplace. Existing orders are not affected."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Keep product</Button>
            <Button
              variant="danger"
              onClick={() => {
                setModalOpen(false);
                toast({ tone: "success", title: "Product deleted" });
              }}
            >
              Delete product
            </Button>
          </>
        }
      >
        <p>Handwoven cotton throw from Greenleaf Home will be removed permanently.</p>
      </Dialog>

      <Dialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Filters"
        variant="drawer"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawerOpen(false)}>Clear all</Button>
            <Button onClick={() => setDrawerOpen(false)}>Show 128 results</Button>
          </>
        }
      >
        <div className="field">
          <label className="field__label" htmlFor="ds-drawer-category">Category</label>
          <select id="ds-drawer-category" className="select" defaultValue="">
            <option value="">All categories</option>
            <option value="home">Home and living</option>
            <option value="electronics">Electronics</option>
          </select>
        </div>
      </Dialog>
    </div>
  );
}
