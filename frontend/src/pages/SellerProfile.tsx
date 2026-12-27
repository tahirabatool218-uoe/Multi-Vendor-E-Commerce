import { useEffect, useState, type FormEvent } from "react";
import api from "../services/api";
import Button from "../components/ui/Button";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../context/ToastContext";
import { uploadProductImage } from "../services/uploadService";
import { responsiveImage } from "../utils/images";
import { getApiErrorMessage } from "../utils/errors";

const EMPTY = { storeName: "", storeDescription: "", storePhone: "", storeLogo: "" };

export default function SellerProfile() {
  const { toast } = useToast();
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => toast({ tone: "error", title: getApiErrorMessage(e, "Something went wrong") });
  useEffect(() => {
    api.get("/seller/me").then(({ data }) => setForm({
      storeName: data.storeName ?? "", storeDescription: data.storeDescription ?? "",
      storePhone: data.storePhone ?? "", storeLogo: data.storeLogo ?? "",
    }), fail);
  }, []);
  if (!form) return <Skeleton />;
  const save = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    api.put("/seller/profile", form).then(() => toast({ tone: "success", title: "Store saved" }), fail).finally(() => setBusy(false));
  };
  const upload = (file?: File) => {
    if (!file) return;
    setBusy(true);
    uploadProductImage(file).then((url) => url && setForm((f) => f && { ...f, storeLogo: url }), () => toast({ tone: "error", title: "Image upload failed", message: "Check the Cloudinary keys in backend/.env." })).finally(() => setBusy(false));
  };
  return (
    <form className="sc-panel" onSubmit={save} style={{ maxWidth: "36rem" }}>
      <h2>Store settings</h2>
      <label>Store name<input className="input" required minLength={2} maxLength={60} value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} /></label>
      <label>Description<textarea className="input" maxLength={500} value={form.storeDescription} onChange={(e) => setForm({ ...form, storeDescription: e.target.value })} /></label>
      <label>Contact phone (shown to customers)<input className="input" maxLength={20} value={form.storePhone} onChange={(e) => setForm({ ...form, storePhone: e.target.value })} /></label>
      {form.storeLogo && <img src={responsiveImage(form.storeLogo, "thumb").src} alt="Store logo" className="sc-logo" width={72} height={72} decoding="async" />}
      <label>Logo<input type="file" style={{ maxWidth: "100%" }} accept="image/*" onChange={(e) => upload(e.target.files?.[0])} /></label>
      <Button type="submit" size="sm" disabled={busy}>Save store</Button>
    </form>
  );
}
