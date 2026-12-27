import bcrypt from "bcryptjs";
import { isValidObjectId } from "mongoose";
import User, { IAddress, MAX_ADDRESSES } from "../models/User";
import type { ApiHandler } from "../types/api";
import type { AddressBody, AddressParams, ProfileBody } from "../types/requests";
import { isValidPhone, parseAddress } from "../utils/address";
import { getErrorMessage } from "../utils/errors";

// Every handler acts on the signed-in account only (req.user.id), so there is no
// user id in any URL that could be swapped for someone else's.

type Profile = {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string;
  addresses: IAddress[];
};

type ProfileData = { user: Profile };

const loadUser = (id: string) => User.findById(id);
type UserDoc = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

const toProfile = (user: UserDoc): Profile => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone ?? "",
  addresses: user.addresses
});

const notFound = { message: "Account not found" };

export const getProfile: ApiHandler<ProfileData> = async (req, res) => {
  try {
    const user = await loadUser(req.user!.id);
    if (!user) {
      res.status(404).json(notFound);
      return;
    }
    res.status(200).json({ user: toProfile(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to load profile", error: getErrorMessage(error) });
  }
};

// Name, email and phone only: role and password cannot be changed here.
export const updateProfile: ApiHandler<ProfileData, ProfileBody> = async (req, res) => {
  try {
    const { name, email, phone, currentPassword } = req.body ?? {};
    const user = await loadUser(req.user!.id);
    if (!user) {
      res.status(404).json(notFound);
      return;
    }

    if (name !== undefined) {
      if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
        res.status(400).json({ message: "Enter a valid name" });
        return;
      }
      user.name = name.trim();
    }

    if (phone !== undefined) {
      if (typeof phone !== "string" || (phone.trim() && !isValidPhone(phone.trim()))) {
        res.status(400).json({ message: "Enter a valid phone number" });
        return;
      }
      user.phone = phone.trim();
    }

    if (email !== undefined) {
      const next = typeof email === "string" ? email.trim().toLowerCase() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
        res.status(400).json({ message: "Enter a valid email address" });
        return;
      }
      if (next !== user.email) {
        // The email is the login name, so changing it needs the password.
        // 400 (not 401) so the client does not treat this as an expired session.
        const ok =
          typeof currentPassword === "string" &&
          (await bcrypt.compare(currentPassword, user.password));
        if (!ok) {
          res.status(400).json({ message: "Enter your current password to change your email" });
          return;
        }
        if (await User.exists({ email: next })) {
          res.status(400).json({ message: "That email is already in use" });
          return;
        }
        user.email = next;
      }
    }

    await user.save();
    res.status(200).json({ message: "Profile updated", user: toProfile(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to update profile", error: getErrorMessage(error) });
  }
};

// Keeps exactly one default whenever there is at least one address.
const setDefault = (user: UserDoc, preferredId?: string): void => {
  const chosen =
    (preferredId ? user.addresses.id(preferredId) : null) ??
    user.addresses.find((a) => a.isDefault) ??
    user.addresses[0];
  user.addresses.forEach((a) => {
    a.isDefault = a === chosen || a._id.equals(chosen?._id);
  });
};

const readLabel = (value: unknown): string =>
  typeof value === "string" ? value.trim().slice(0, 30) : "";

export const addAddress: ApiHandler<ProfileData, AddressBody> = async (req, res) => {
  try {
    const parsed = parseAddress(req.body);
    if (!parsed.value) {
      res.status(400).json({ message: parsed.error });
      return;
    }
    const user = await loadUser(req.user!.id);
    if (!user) {
      res.status(404).json(notFound);
      return;
    }
    if (user.addresses.length >= MAX_ADDRESSES) {
      res.status(400).json({ message: `You can save up to ${MAX_ADDRESSES} addresses` });
      return;
    }
    user.addresses.push({ ...parsed.value, label: readLabel(req.body.label), isDefault: false });
    const added = user.addresses[user.addresses.length - 1];
    setDefault(user, req.body.isDefault === true ? added._id.toString() : undefined);
    await user.save();
    res.status(201).json({ message: "Address saved", user: toProfile(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to save address", error: getErrorMessage(error) });
  }
};

export const updateAddress: ApiHandler<ProfileData, AddressBody, AddressParams> = async (req, res) => {
  try {
    const parsed = parseAddress(req.body);
    if (!parsed.value) {
      res.status(400).json({ message: parsed.error });
      return;
    }
    const { addressId } = req.params;
    const user = await loadUser(req.user!.id);
    const address = user && isValidObjectId(addressId) ? user.addresses.id(addressId) : null;
    if (!user || !address) {
      res.status(404).json({ message: "Address not found" });
      return;
    }
    address.set({ ...parsed.value, label: readLabel(req.body.label) });
    setDefault(user, req.body.isDefault === true ? addressId : undefined);
    await user.save();
    res.status(200).json({ message: "Address updated", user: toProfile(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to update address", error: getErrorMessage(error) });
  }
};

export const deleteAddress: ApiHandler<ProfileData, unknown, AddressParams> = async (req, res) => {
  try {
    const { addressId } = req.params;
    const user = await loadUser(req.user!.id);
    const address = user && isValidObjectId(addressId) ? user.addresses.id(addressId) : null;
    if (!user || !address) {
      res.status(404).json({ message: "Address not found" });
      return;
    }
    address.deleteOne();
    setDefault(user);
    await user.save();
    res.status(200).json({ message: "Address removed", user: toProfile(user) });
  } catch (error) {
    res.status(500).json({ message: "Failed to remove address", error: getErrorMessage(error) });
  }
};
