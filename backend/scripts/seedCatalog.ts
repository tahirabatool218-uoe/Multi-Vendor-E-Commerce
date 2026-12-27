import "dotenv/config";
import mongoose from "mongoose";
import Category, { keyOf } from "../src/models/Category";
import Product from "../src/models/Product";
import User from "../src/models/User";

const categoryNames = [
  "Computers & Laptops",
  "Computer Accessories",
  "Computer Components",
  "Gaming Accessories",
  "Networking Devices",
  "Storage & Peripherals",
  "Power & Charging",
  "Software & Licenses"
];

// Original starter catalog: one product for each IT category.
// Prices are illustrative PKR values, not live market prices.
const products = [
  {
    name: "HP EliteBook 840 G8",
    description: "Business laptop with Intel Core i5 processor, 16GB RAM and 512GB SSD. Suitable for productivity and everyday professional work.",
    price: 125000,
    category: "Computers & Laptops",
    stock: 8,
    image: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Logitech Wireless Mouse",
    description: "Ergonomic wireless computer mouse with precise tracking, comfortable grip and reliable wireless connectivity.",
    price: 3500,
    category: "Computer Accessories",
    stock: 25,
    image: "https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Corsair 16GB DDR4 RAM",
    description: "High-speed DDR4 desktop memory designed to support smooth multitasking and responsive system performance.",
    price: 12500,
    category: "Computer Components",
    stock: 15,
    image: "https://images.unsplash.com/photo-1562976540-1502c2145186?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "RGB Gaming Headset",
    description: "Over-ear gaming headset with immersive stereo sound, a built-in microphone and comfortable ear cushions.",
    price: 8500,
    category: "Gaming Accessories",
    stock: 12,
    image: "https://images.unsplash.com/photo-1593508512255-86ab42a8e620?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "TP-Link Dual-Band WiFi Router",
    description: "Dual-band wireless router designed to provide stable WiFi connectivity for home and small-office networks.",
    price: 7500,
    category: "Networking Devices",
    stock: 10,
    image: "https://images.unsplash.com/photo-1551703599-6b3e8379aa8b?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "SanDisk 128GB USB Drive",
    description: "Portable 128GB USB flash drive for storing, backing up and transferring documents and media files.",
    price: 3200,
    category: "Storage & Peripherals",
    stock: 20,
    image: "https://images.unsplash.com/photo-1618410320928-25228d811631?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "APC 650VA UPS",
    description: "Compact backup power unit designed to provide temporary power protection for computers and other compatible equipment.",
    price: 18500,
    category: "Power & Charging",
    stock: 7,
    image: "https://images.unsplash.com/photo-1581092921461-eab62e97a780?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Microsoft Office Productivity License",
    description: "Productivity software license listing for document creation, spreadsheets and professional presentations. Verify license type and regional terms before sale.",
    price: 12000,
    category: "Software & Licenses",
    stock: 30,
    image: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=85"
  }
];

async function seedCatalog() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing. Configure backend/.env first.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");

  // Prefer an approved seller so seeded products appear in that seller's dashboard.
  // If no approved seller exists, use an admin account so products can still be seeded.
  const owner =
    (await User.findOne({ role: "user", sellerStatus: "approved" }).sort({ createdAt: 1 })) ??
    (await User.findOne({ role: "admin" }).sort({ createdAt: 1 }));

  if (!owner) {
    throw new Error("No approved seller or admin account found. Create an admin or approve a seller, then rerun.");
  }

  console.log(`Product owner: ${owner.email} (${owner.role}${owner.sellerStatus === "approved" ? ", approved seller" : ""})`);

  let categoriesAdded = 0;
  for (const name of categoryNames) {
    const result = await Category.updateOne(
      { key: keyOf(name) },
      { $setOnInsert: { name, key: keyOf(name) } },
      { upsert: true }
    );
    if (result.upsertedCount > 0) categoriesAdded++;
  }

  let productsAdded = 0;
  let productsUpdated = 0;
  for (const item of products) {
    const existing = await Product.findOne({ name: item.name, createdBy: owner._id });
    await Product.findOneAndUpdate(
      { name: item.name, createdBy: owner._id },
      {
        $set: {
          ...item,
          listPrice: item.price,
          discount: 0,
          published: true
        },
        $setOnInsert: { createdBy: owner._id }
      },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
    );

    if (existing) productsUpdated++;
    else productsAdded++;
  }

  const [categoryCount, productCount] = await Promise.all([
    Category.countDocuments({ key: { $in: categoryNames.map(keyOf) } }),
    Product.countDocuments({ createdBy: owner._id, category: { $in: categoryNames } })
  ]);

  console.log("\nCatalog seeding completed.");
  console.log(`Categories newly added: ${categoriesAdded}`);
  console.log(`Products newly added: ${productsAdded}`);
  console.log(`Products updated: ${productsUpdated}`);
  console.log(`Verified seeded categories: ${categoryCount}/${categoryNames.length}`);
  console.log(`Verified products for selected owner: ${productCount}`);
  console.log("Existing products outside this seed list were not deleted or changed.");
}

seedCatalog()
  .catch((error: unknown) => {
    console.error("Catalog seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
