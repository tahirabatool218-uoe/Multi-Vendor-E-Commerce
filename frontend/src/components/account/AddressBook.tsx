import { useState, type FormEvent } from "react";
import { useToast } from "../../context/ToastContext";
import { deleteAddress, saveAddress } from "../../services/userService";
import { EMPTY_ADDRESS, focusFirstError, validateAddress } from "../../utils/address";
import { getApiErrorMessage } from "../../utils/errors";
import AddressFields from "./AddressFields";
import TextField from "../ui/TextField";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import Badge from "../ui/Badge";
import type { Address, AddressInput, CheckoutFormErrors, Profile } from "../../types";

type Draft = AddressInput & { id?: string };

const toDraft = (a: Address): Draft => ({
  id: a._id,
  label: a.label,
  isDefault: a.isDefault,
  fullName: a.fullName,
  phone: a.phone,
  address: a.address,
  city: a.city,
  postalCode: a.postalCode,
});

export default function AddressBook({ profile, onChange }: { profile: Profile; onChange: (next: Profile) => void }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<CheckoutFormErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  function open(next: Draft) {
    setErrors({});
    setFormError("");
    setDraft(next);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    const found = validateAddress(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return focusFirstError(found, "book");

    const { id, ...address } = draft;
    setBusy(true);
    setFormError("");
    try {
      onChange(await saveAddress(address, id));
      setDraft(null);
      toast({ tone: "success", title: id ? "Address updated" : "Address saved" });
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Couldn't save this address. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<Profile>, success: string) {
    setBusy(true);
    try {
      onChange(await action());
      setRemoving(null);
      toast({ tone: "success", title: success });
    } catch (err) {
      toast({ tone: "error", title: getApiErrorMessage(err, "Something went wrong. Please try again.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="checkout-form card" aria-labelledby="address-book-title">
      <h2 id="address-book-title" className="checkout-form__legend">
        Shipping addresses
      </h2>

      {profile.addresses.length === 0 ? (
        <p className="choice__detail">You haven&rsquo;t saved an address yet.</p>
      ) : (
        <ul className="address-list">
          {profile.addresses.map((a) => (
            <li key={a._id} className="address-list__item">
              <p className="address-list__title">
                <strong>{a.label || a.fullName}</strong>
                {a.isDefault && <Badge tone="primary">Default</Badge>}
              </p>
              <p className="choice__detail">
                {a.fullName}, {a.address}, {a.city} {a.postalCode} · {a.phone}
              </p>
              <div className="address-list__actions">
                {removing === a._id ? (
                  <>
                    <span>Remove this address?</span>
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => run(() => deleteAddress(a._id), "Address removed")}>
                      Yes, remove
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setRemoving(null)}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => open(toDraft(a))}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setRemoving(a._id)}>
                      Remove
                    </Button>
                    {!a.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          const { id, ...address } = toDraft(a);
                          void run(() => saveAddress({ ...address, isDefault: true }, id), "Default address changed");
                        }}
                      >
                        Make default
                      </Button>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div>
        <Button variant="secondary" onClick={() => open({ ...EMPTY_ADDRESS, fullName: profile.name, phone: profile.phone, label: "" })}>
          Add address
        </Button>
      </div>

      <Dialog open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? "Edit address" : "Add address"}>
        {draft && (
          <form className="checkout-form__fieldset" onSubmit={handleSubmit} noValidate>
            {formError && (
              <p className="feedback feedback--error" role="alert">
                {formError}
              </p>
            )}
            <TextField id="book-label" name="label" label="Label (optional, e.g. Home)" maxLength={30} value={draft.label ?? ""} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            <AddressFields
              idPrefix="book"
              form={draft}
              errors={errors}
              onChange={(name, value) => {
                setDraft({ ...draft, [name]: value });
                setErrors((prev) => ({ ...prev, [name]: undefined }));
              }}
            />
            <label className="check-row">
              <input type="checkbox" className="checkbox" checked={Boolean(draft.isDefault)} onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })} />
              Use as my default address
            </label>
            <Button type="submit" block disabled={busy} aria-busy={busy}>
              {busy ? "Saving…" : "Save address"}
            </Button>
          </form>
        )}
      </Dialog>
    </section>
  );
}
