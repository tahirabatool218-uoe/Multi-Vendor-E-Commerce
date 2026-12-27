import type { ChangeEvent } from "react";
import TextField from "../ui/TextField";
import type { CheckoutFormErrors, CheckoutFormState } from "../../types";

type Props = {
  idPrefix: string;
  form: CheckoutFormState;
  errors: CheckoutFormErrors;
  onChange: (name: keyof CheckoutFormState, value: string) => void;
};

/** The five shipping fields, shared by checkout and the address book. */
export default function AddressFields({ idPrefix, form, errors, onChange }: Props) {
  const field = (name: keyof CheckoutFormState) => ({
    id: `${idPrefix}-${name}`,
    name,
    value: form[name],
    error: errors[name],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(name, event.target.value),
  });

  return (
    <>
      <TextField {...field("fullName")} label="Full name" autoComplete="name" maxLength={80} />
      <TextField {...field("phone")} label="Phone number" type="tel" autoComplete="tel" maxLength={20} />
      <TextField {...field("address")} label="Street address" autoComplete="street-address" multiline maxLength={200} />
      <div className="checkout-form__row">
        <TextField {...field("city")} label="City" autoComplete="address-level2" maxLength={60} />
        <TextField {...field("postalCode")} label="Postal code" autoComplete="postal-code" maxLength={10} />
      </div>
    </>
  );
}
