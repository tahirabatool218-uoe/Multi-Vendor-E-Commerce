import type { AddressInput, ApiResponse, Profile } from "../types";
import api from "./api";

// Every endpoint answers with { user } for the signed-in account.
type Payload = ApiResponse<{ user: Profile }>;
const addressUrl = (id: string) => `/users/me/addresses/${encodeURIComponent(id)}`;

export async function fetchProfile({ signal }: { signal?: AbortSignal } = {}): Promise<Profile> {
  return (await api.get<Payload>("/users/me", { signal })).data.user;
}

export async function updateProfile(changes: {
  name: string;
  email: string;
  phone: string;
  currentPassword?: string;
}): Promise<Profile> {
  return (await api.put<Payload>("/users/me", changes)).data.user;
}

export async function saveAddress(address: AddressInput, id?: string): Promise<Profile> {
  const request = id ? api.put<Payload>(addressUrl(id), address) : api.post<Payload>("/users/me/addresses", address);
  return (await request).data.user;
}

export async function deleteAddress(id: string): Promise<Profile> {
  return (await api.delete<Payload>(addressUrl(id))).data.user;
}
