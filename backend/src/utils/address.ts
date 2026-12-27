// Shipping-address rules shared by the address book and checkout. The frontend
// mirrors these (frontend/src/utils/address.ts) for instant feedback; this copy
// is the one that is enforced.

export interface AddressFields {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
}

type Result = { value: AddressFields; error?: never } | { error: string; value?: never };

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export const isValidPhone = (phone: string): boolean =>
  phone.length <= 20 && /^[+()\d\s-]+$/.test(phone) && phone.replace(/\D/g, "").length >= 7;

export const parseAddress = (input: unknown): Result => {
  const source = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const value: AddressFields = {
    fullName: text(source.fullName),
    phone: text(source.phone),
    address: text(source.address),
    city: text(source.city),
    postalCode: text(source.postalCode)
  };

  if (value.fullName.length < 2 || value.fullName.length > 80) return { error: "Enter a valid full name" };
  if (!isValidPhone(value.phone)) return { error: "Enter a valid phone number" };
  if (value.address.length < 5 || value.address.length > 200) return { error: "Enter a complete street address" };
  if (!value.city || value.city.length > 60) return { error: "Enter a valid city" };
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,9}$/.test(value.postalCode)) return { error: "Enter a valid postal code" };

  return { value };
};

export const formatAddress = (a: AddressFields): string =>
  [a.fullName, `Phone: ${a.phone}`, a.address, `${a.city} ${a.postalCode}`].join("\n");
