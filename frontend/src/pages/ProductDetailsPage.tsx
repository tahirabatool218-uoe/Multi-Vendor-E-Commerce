import StoreInfo from "../components/product/StoreInfo";
import Was from "../components/product/Was";
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import useProduct from "../hooks/useProduct";
import useProducts from "../hooks/useProducts";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { formatPrice, getAvailability, pluralize } from "../utils/formatters";
import ProductImage from "../components/product/ProductImage";
import ProductGrid from "../components/product/ProductGrid";
import AvailabilityBadge from "../components/product/AvailabilityBadge";
import AddToCartForm from "../components/product/AddToCartForm";
import Breadcrumbs, { type Crumb } from "../components/ui/Breadcrumbs";
import LoadingSpinner from "../components/ui/LoadingSpinner";
import ErrorMessage from "../components/ui/ErrorMessage";
import EmptyState from "../components/ui/EmptyState";
import RatingStars from "../components/ui/RatingStars";
import SectionHeading from "../components/ui/SectionHeading";
import { CheckCircleIcon, ReceiptIcon, SearchIcon } from "../components/ui/Icons";

import ProductReviews from "../components/reviews/ProductReviews";

const RELATED_COUNT = 4;

function formatAddedDate(value?: string): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function PageShell({ crumbs, children }: { crumbs: Crumb[]; children: React.ReactNode }) {
  return (
    <section className="page">
      <div className="container">
        <Breadcrumbs items={crumbs} />
        {children}
      </div>
    </section>
  );
}

const BASE_CRUMBS: Crumb[] = [{ label: "Home", to: "/" }, { label: "Products", to: "/products" }];

function NotFound() {
  return (
    <EmptyState
      icon={<SearchIcon size={22} />}
      title="Product not found"
      message="This product doesn't exist or is no longer available."
      actionLabel="Browse products"
      actionTo="/products"
    />
  );
}

export default function ProductDetailsPage() {
  const { id } = useParams();
  const { product, status, error, reload } = useProduct(id);
  const { products: catalog } = useProducts();

  useDocumentTitle(product?.name ?? "Product");

  const related = useMemo(() => {
    if (!product) return [];
    const category = product.category?.trim().toLowerCase();
    return catalog
      .filter((item) => item._id !== product._id && item.category?.trim().toLowerCase() === category)
      .slice(0, RELATED_COUNT);
  }, [catalog, product]);

  if (status === "loading") {
    return (
      <PageShell crumbs={BASE_CRUMBS}>
        <LoadingSpinner label="Loading product…" />
      </PageShell>
    );
  }

  if (status === "error") {
    return (
      <PageShell crumbs={BASE_CRUMBS}>
        <ErrorMessage title="Product unavailable" message={error} onRetry={reload} />
      </PageShell>
    );
  }

  if (status === "not-found" || !product) {
    return (
      <PageShell crumbs={BASE_CRUMBS}>
        <NotFound />
      </PageShell>
    );
  }

  const { name, description, category, price, stock, image, rating, reviewCount, vendorName, createdAt } = product;
  const availability = getAvailability(stock);
  const isOutOfStock = availability.key === "out";
  const addedOn = formatAddedDate(createdAt);
  const crumbs: Crumb[] = [
    ...BASE_CRUMBS,
    ...(category ? [{ label: category, to: `/products?category=${encodeURIComponent(category)}` }] : []),
    { label: name },
  ];

  return (
    <PageShell crumbs={crumbs}>
      <article className="details">
        <div className="details__media">
          <ProductImage src={image} alt={name} variant="detail" priority="high" />
        </div>

        <div className="details__info">
          {category && (
            <Link to={`/products?category=${encodeURIComponent(category)}`} className="details__category">
              {category}
            </Link>
          )}
          <h1 className="details__name">{name}</h1>
          {vendorName && <p className="details__vendor">Sold by {vendorName}</p>}
          {typeof rating === "number" && rating > 0 && (
            <RatingStars value={rating} count={reviewCount} showValue size={18} />
          )}

          <div className="details__buybox" id="buy-box">
            <p className="details__price num">{formatPrice(price)}<Was product={product} /></p>
            <StoreInfo product={product} />

            <div className="details__availability">
              <AvailabilityBadge stock={stock} />
              {!isOutOfStock && (
                <span className="details__stock">{pluralize(Number(stock), "unit")} available</span>
              )}
            </div>

            <div className="details__actions">
              <AddToCartForm key={product._id} product={product} />
            </div>

            <ul className="details__assurances">
              <li>
                <CheckCircleIcon size={18} />
                Stock is checked when you add to your cart
              </li>
              <li>
                <ReceiptIcon size={18} />
                Follow your order&rsquo;s status from your account
              </li>
            </ul>
          </div>
        </div>
      </article>

      <div className="details__sections">
        <section aria-labelledby="description-title" className="details__panel">
          <h2 id="description-title" className="details__panel-title">
            Description
          </h2>
          <p className="details__description">{description}</p>
        </section>

        <section aria-labelledby="specs-title" className="details__panel">
          <h2 id="specs-title" className="details__panel-title">
            Product details
          </h2>
          <dl className="details__specs">
            {category && (
              <div>
                <dt>Category</dt>
                <dd>{category}</dd>
              </div>
            )}
            <div>
              <dt>Availability</dt>
              <dd>{availability.label}</dd>
            </div>
            {addedOn && (
              <div>
                <dt>Added</dt>
                <dd>{addedOn}</dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <ProductReviews key={product._id} productId={product._id} rating={rating} count={reviewCount} onPublished={reload} />

      {related.length > 0 && (
        <section className="details__related" aria-labelledby="related-title">
          <SectionHeading
            id="related-title"
            title={`More in ${category}`}
            actionLabel="View all"
            actionTo={`/products?category=${encodeURIComponent(category)}`}
          />
          <ProductGrid products={related} />
        </section>
      )}
    </PageShell>
  );
}
