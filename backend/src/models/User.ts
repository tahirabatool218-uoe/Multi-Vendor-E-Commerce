import mongoose, { Model, Schema, Types } from "mongoose";
import type { AddressFields } from "../utils/address";
import type { UserRole } from "../types/express";

export interface IAddress extends AddressFields {
  _id: Types.ObjectId;
  label: string;
  isDefault: boolean;
}

export const MAX_ADDRESSES = 10;

export interface IUser {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone: string;
  sellerStatus?: "pending" | "approved" | "rejected" | "suspended";
  storeName?: string;
  storeDescription?: string;
  storePhone?: string;
  storeLogo?: string;
  addresses: Types.DocumentArray<IAddress>;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true,
      minlength: 6
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user"
    },

    sellerStatus: { type: String, enum: ["pending", "approved", "rejected", "suspended"], index: true },
    storeName: { type: String, trim: true, maxlength: 60 },

    storeDescription: { type: String, default: undefined },
    storePhone: { type: String },
    storeLogo: { type: String },

    phone: { type: String, default: "", trim: true },

    addresses: [
      {
        label: { type: String, default: "", trim: true },
        fullName: { type: String, required: true },
        phone: { type: String, required: true },
        address: { type: String, required: true },
        city: { type: String, required: true },
        postalCode: { type: String, required: true },
        isDefault: { type: Boolean, default: false }
      }
    ]
  },
  {
    timestamps: true
  }
);

const User: Model<IUser> = mongoose.model<IUser>("User", userSchema);

export default User;
