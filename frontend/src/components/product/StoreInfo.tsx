import type { Product } from "../../types";
import { responsiveImage } from "../../utils/images";

export default function StoreInfo({ product }: { product: Product }) {
  const store = product.createdBy as unknown as { storeName?: string; storeDescription?: string; storePhone?: string; storeLogo?: string } | undefined;
  if (!store?.storeName) return null;
  return (
    <aside className="card admin-header">
      {store.storeLogo && <img src={responsiveImage(store.storeLogo, "thumb").src} alt="" width={48} height={48} loading="lazy" decoding="async" style={{ borderRadius: 8, objectFit: "cover" }} />}
      <div>
        <strong>{store.storeName}</strong>
        {store.storeDescription && <p>{store.storeDescription}</p>}
        {store.storePhone && <p>Contact: {store.storePhone}</p>}
      </div>
    </aside>
  );
}
