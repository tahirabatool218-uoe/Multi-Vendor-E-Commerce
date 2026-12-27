import Product from "../models/Product";
import User from "../models/User";

// What customers may see and buy: published, and not from a blocked seller.
export const visibleFilter = async () => ({
  published: { $ne: false },
  createdBy: { $nin: await User.find({ sellerStatus: { $in: ["suspended", "rejected"] } }).distinct("_id") }
});

export const isVisible = async (id: unknown): Promise<boolean> =>
  Boolean(await Product.exists({ ...(await visibleFilter()), _id: String(id) }));
