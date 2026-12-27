import ChangePassword from "../components/account/ChangePassword";
import MyReviews from "../components/reviews/MyReviews";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import useProfile from "../hooks/useProfile";
import useDocumentTitle from "../hooks/useDocumentTitle";
import { updateProfile } from "../services/userService";
import { isValidPhone } from "../utils/address";
import { getApiErrorMessage } from "../utils/errors";
import AddressBook from "../components/account/AddressBook";
import TextField from "../components/ui/TextField";
import Button from "../components/ui/Button";
import PageSkeleton from "../components/ui/PageSkeleton";
import ErrorMessage from "../components/ui/ErrorMessage";
import type { Profile } from "../types";

type Errors = Partial<Record<"name" | "email" | "phone" | "currentPassword", string>>;

function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: (next: Profile) => void }) {
  const { updateUser } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({ name: profile.name, email: profile.email, phone: profile.phone, currentPassword: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const emailChanged = form.email.trim().toLowerCase() !== profile.email;

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    if (form.name.trim().length < 2) next.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.phone.trim() && !isValidPhone(form.phone.trim())) next.phone = "Enter a valid phone number.";
    if (emailChanged && !form.currentPassword) next.currentPassword = "Required to change your email.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    setFormError("");
    try {
      const saved = await updateProfile({ ...form, currentPassword: emailChanged ? form.currentPassword : undefined });
      onSaved(saved);
      updateUser(saved);
      setForm({ name: saved.name, email: saved.email, phone: saved.phone, currentPassword: "" });
      toast({ tone: "success", title: "Profile updated" });
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Couldn't update your profile. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="checkout-form card" onSubmit={handleSubmit} noValidate>
      <fieldset className="checkout-form__fieldset" disabled={saving}>
        <legend className="checkout-form__legend">Your details</legend>
        {formError && (
          <p className="feedback feedback--error" role="alert">
            {formError}
          </p>
        )}
        <TextField id="profile-name" name="name" label="Name" autoComplete="name" maxLength={80} value={form.name} onChange={handleChange} error={errors.name} />
        <TextField id="profile-email" name="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={handleChange} error={errors.email} />
        <TextField id="profile-phone" name="phone" label="Phone (optional)" type="tel" autoComplete="tel" maxLength={20} value={form.phone} onChange={handleChange} error={errors.phone} />
        {emailChanged && (
          <TextField id="profile-password" name="currentPassword" label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={handleChange} error={errors.currentPassword} />
        )}
        <div>
          <Button type="submit" aria-busy={saving} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export default function AccountPage() {
  useDocumentTitle("My account");
  const { profile, status, error, reload, setProfile } = useProfile();

  return (
    <section className="page sc">
      <div className="container">
        <header className="page__header">
          <h1 className="page__title">My account</h1>
          <p className="page__description">Manage your details and shipping addresses.</p>
        </header>
        {status === "loading" && <PageSkeleton label="Loading your account…" />}
        {status === "error" && <ErrorMessage title="Account unavailable" message={error} onRetry={reload} />}
        {status === "success" && profile && (
          <div className="account-grid">
            <ProfileForm profile={profile} onSaved={setProfile} />
            <AddressBook profile={profile} onChange={setProfile} />
          </div>
        )}
        {profile && <ChangePassword />}
        <MyReviews />
      </div>
    </section>
  );
}
