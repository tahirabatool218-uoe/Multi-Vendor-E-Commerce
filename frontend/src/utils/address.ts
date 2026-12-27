// Mirrors backend/src/utils/address.ts for instant feedback; the server decides.
import type { CheckoutFormErrors, CheckoutFormState } from "../types";

export const EMPTY_ADDRESS: CheckoutFormState = { fullName: "", phone: "", address: "", city: "", postalCode: "" };

export const isValidPhone = (phone: string): boolean =>
  /^[+()\d\s-]+$/.test(phone) && phone.replace(/\D/g, "").length >= 7;

export function validateAddress(form: CheckoutFormState): CheckoutFormErrors {
  const errors: CheckoutFormErrors = {};
  const fullName = form.fullName.trim();
  const phone = form.phone.trim();
  const address = form.address.trim();
  const city = form.city.trim();
  const postalCode = form.postalCode.trim();

  if (!fullName) errors.fullName = "Full name is required.";
  else if (fullName.length < 2) errors.fullName = "Enter your full name.";

  if (!phone) errors.phone = "Phone number is required.";
  else if (!isValidPhone(phone)) errors.phone = "Enter a valid phone number.";

  if (!address) errors.address = "Street address is required.";
  else if (address.length < 5) errors.address = "Enter a complete street address.";

  if (!city) errors.city = "City is required.";

  if (!postalCode) errors.postalCode = "Postal code is required.";
  else if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,9}$/.test(postalCode)) {
    errors.postalCode = "Enter a valid postal code.";
  }

  return errors;
}

export function focusFirstError(errors: CheckoutFormErrors, idPrefix: string): void {
  const first = (Object.keys(EMPTY_ADDRESS) as (keyof CheckoutFormState)[]).find((name) => errors[name]);
  if (first) document.getElementById(`${idPrefix}-${first}`)?.focus();
}
