import "dotenv/config";
import mongoose from "mongoose";
import Product from "../src/models/Product";

type ImageRepair = { name: string; category: string; image: string };

// Image-only repairs for the original 8 products and the 16 additional products.
// This script never inserts/deletes products or changes any other product field.
const imageRepairs: ImageRepair[] = [
  {
    name: "HP EliteBook 840 G8",
    category: "Computers & Laptops",
    image: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Logitech Wireless Mouse",
    category: "Computer Accessories",
    image: "https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Corsair 16GB DDR4 RAM",
    category: "Computer Components",
    image: "https://images.unsplash.com/photo-1562976540-1502c2145186?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "RGB Gaming Headset",
    category: "Gaming Accessories",
    image: "https://images.unsplash.com/photo-1593508512255-86ab42a8e620?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "TP-Link Dual-Band WiFi Router",
    category: "Networking Devices",
    image: "https://images.unsplash.com/photo-1551703599-6b3e8379aa8b?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "SanDisk 128GB USB Drive",
    category: "Storage & Peripherals",
    image: "https://images.unsplash.com/photo-1618410320928-25228d811631?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "APC 650VA UPS",
    category: "Power & Charging",
    image: "https://images.unsplash.com/photo-1581092921461-eab62e97a780?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Microsoft Office Productivity License",
    category: "Software & Licenses",
    image: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Lenovo IdeaPad Slim 3 Laptop",
    category: "Computers & Laptops",
    image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "HP 15s Core i5 Laptop",
    category: "Computers & Laptops",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Logitech Wireless Mouse M185",
    category: "Computer Accessories",
    image: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Mechanical USB Keyboard",
    category: "Computer Accessories",
    image: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Corsair Vengeance 16GB DDR4 RAM",
    category: "Computer Components",
    image: "https://images.unsplash.com/photo-1563213126-a4273aed2016?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "MSI GeForce GTX Graphics Card",
    category: "Computer Components",
    image: "https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Redragon H510 Zeus Gaming Headset",
    category: "Gaming Accessories",
    image: "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "RGB Gaming Mouse",
    category: "Gaming Accessories",
    image: "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "TP-Link Dual-Band Wi-Fi Router",
    category: "Networking Devices",
    image: "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "5-Port Gigabit Network Switch",
    category: "Networking Devices",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "1TB Portable External Hard Drive",
    category: "Storage & Peripherals",
    image: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "128GB USB 3.0 Flash Drive",
    category: "Storage & Peripherals",
    image: "https://images.unsplash.com/photo-1628557044797-f21a177c37ec?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "65W USB-C Laptop Charger",
    category: "Power & Charging",
    image: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "20000mAh Fast-Charging Power Bank",
    category: "Power & Charging",
    image: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Microsoft Office Home Digital License",
    category: "Software & Licenses",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Windows 11 Pro Digital License",
    category: "Software & Licenses",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=85"
  },
];

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("MONGO_URI is missing from backend/.env");

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB.");

  let updated = 0;
  let unchanged = 0;
  let missing = 0;

  for (const item of imageRepairs) {
    const result = await Product.updateMany(
      { name: item.name, category: item.category },
      { $set: { image: item.image } },
      { runValidators: true }
    );

    if (result.matchedCount === 0) {
      missing++;
      console.log(`NOT FOUND: ${item.name}`);
    } else if (result.modifiedCount > 0) {
      updated += result.modifiedCount;
      console.log(`UPDATED: ${item.name} (${result.modifiedCount})`);
    } else {
      unchanged += result.matchedCount;
      console.log(`ALREADY CURRENT: ${item.name}`);
    }
  }

  // Audit the entire catalog, including products outside these 24 mappings.
  const allProducts = await Product.find({}, { name: 1, category: 1, image: 1 }).lean();
  const imageGroups = new Map<string, string[]>();

  for (const product of allProducts) {
    const image = (product.image || "").trim();
    if (!image) continue;
    const names = imageGroups.get(image) ?? [];
    names.push(`${product.name} [${product.category}]`);
    imageGroups.set(image, names);
  }

  const duplicateGroups = [...imageGroups.entries()].filter(([, names]) => names.length > 1);

  console.log("\n========== IMAGE UPDATE REPORT ==========");
  console.log(`Image mappings checked: ${imageRepairs.length}`);
  console.log(`Product records updated: ${updated}`);
  console.log(`Already-correct records: ${unchanged}`);
  console.log(`Product mappings not found: ${missing}`);
  console.log(`Total products audited: ${allProducts.length}`);
  console.log(`Duplicate image URL groups remaining: ${duplicateGroups.length}`);

  if (duplicateGroups.length) {
    console.log("\nRemaining duplicate image URLs:");
    for (const [, names] of duplicateGroups) {
      console.log(`- ${names.join("\n  - ")}`);
    }
  } else {
    console.log("No duplicate non-empty image URLs found.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("Product image update failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
