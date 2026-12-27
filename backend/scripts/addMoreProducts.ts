import "dotenv/config";
import mongoose from "mongoose";
import Product from "../src/models/Product";
import User from "../src/models/User";
import { syncCategories } from "../src/models/Category";

type SeedProduct = {
  name: string;
  description: string;
  price: number;
  listPrice: number;
  discount: number;
  category: string;
  stock: number;
  image: string;
};

// Two additional products for each category.
// Names are intentionally distinct from seedCatalog.ts.
const newProducts: SeedProduct[] = [
  // Computers & Laptops
  {
    name: "Lenovo IdeaPad Slim 3 Laptop",
    description: "A versatile everyday laptop for study, office work, browsing and productivity.",
    price: 164999, listPrice: 174999, discount: 6,
    category: "Computers & Laptops", stock: 12,
    image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "HP 15s Core i5 Laptop",
    description: "A practical 15-inch laptop suitable for multitasking, online classes and office tasks.",
    price: 189999, listPrice: 199999, discount: 5,
    category: "Computers & Laptops", stock: 9,
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=900&q=85"
  },

  // Computer Accessories
  {
    name: "Logitech Wireless Mouse M185",
    description: "A compact wireless mouse with a comfortable shape for everyday computer use.",
    price: 3499, listPrice: 3999, discount: 13,
    category: "Computer Accessories", stock: 35,
    image: "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Mechanical USB Keyboard",
    description: "A durable USB mechanical-style keyboard designed for comfortable daily typing.",
    price: 7499, listPrice: 8499, discount: 12,
    category: "Computer Accessories", stock: 22,
    image: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=85"
  },

  // Computer Components
  {
    name: "Corsair Vengeance 16GB DDR4 RAM",
    description: "A 16GB DDR4 desktop memory kit for smoother multitasking and system performance.",
    price: 11999, listPrice: 12999, discount: 8,
    category: "Computer Components", stock: 18,
    image: "https://images.unsplash.com/photo-1563213126-a4273aed2016?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "MSI GeForce GTX Graphics Card",
    description: "A dedicated graphics card for everyday graphics workloads and entry-level gaming.",
    price: 64999, listPrice: 69999, discount: 7,
    category: "Computer Components", stock: 6,
    image: "https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=900&q=85"
  },

  // Gaming Accessories
  {
    name: "Redragon H510 Zeus Gaming Headset",
    description: "An over-ear gaming headset with a detachable microphone for gaming and voice chat.",
    price: 8999, listPrice: 9999, discount: 10,
    category: "Gaming Accessories", stock: 16,
    image: "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "RGB Gaming Mouse",
    description: "An ergonomic wired gaming mouse with adjustable sensitivity and RGB lighting.",
    price: 5499, listPrice: 5999, discount: 8,
    category: "Gaming Accessories", stock: 20,
    image: "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=900&q=85"
  },

  // Networking Devices
  {
    name: "TP-Link Dual-Band Wi-Fi Router",
    description: "A dual-band wireless router for stable home internet connectivity and multiple devices.",
    price: 10999, listPrice: 11999, discount: 8,
    category: "Networking Devices", stock: 14,
    image: "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "5-Port Gigabit Network Switch",
    description: "A compact unmanaged gigabit switch for expanding wired network connections.",
    price: 4999, listPrice: 5499, discount: 9,
    category: "Networking Devices", stock: 19,
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=85"
  },

  // Storage & Peripherals
  {
    name: "1TB Portable External Hard Drive",
    description: "Portable 1TB external storage for backups, documents, photos and media files.",
    price: 18999, listPrice: 19999, discount: 5,
    category: "Storage & Peripherals", stock: 13,
    image: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "128GB USB 3.0 Flash Drive",
    description: "A high-capacity USB 3.0 flash drive for transferring and storing everyday files.",
    price: 2999, listPrice: 3499, discount: 14,
    category: "Storage & Peripherals", stock: 30,
    image: "https://images.unsplash.com/photo-1628557044797-f21a177c37ec?auto=format&fit=crop&w=900&q=85"
  },

  // Power & Charging
  {
    name: "65W USB-C Laptop Charger",
    description: "A 65W USB-C power adapter for compatible laptops, tablets and other USB-C devices.",
    price: 7999, listPrice: 8999, discount: 11,
    category: "Power & Charging", stock: 17,
    image: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "20000mAh Fast-Charging Power Bank",
    description: "A 20000mAh portable power bank for charging compatible phones and accessories on the go.",
    price: 6499, listPrice: 7499, discount: 13,
    category: "Power & Charging", stock: 24,
    image: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=900&q=85"
  },

  // Software & Licenses
  {
    name: "Microsoft Office Home Digital License",
    description: "A digital productivity software license. Confirm edition and device compatibility before activation.",
    price: 14999, listPrice: 16999, discount: 12,
    category: "Software & Licenses", stock: 50,
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=85"
  },
  {
    name: "Windows 11 Pro Digital License",
    description: "A digital operating-system license for compatible PCs. Verify license authenticity and region before purchase.",
    price: 18999, listPrice: 19999, discount: 5,
    category: "Software & Licenses", stock: 40,
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=85"
  }
];

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("MONGO_URI is missing from backend/.env");

  const ownerEmail = process.env.PRODUCT_OWNER_EMAIL?.toLowerCase();
  if (!ownerEmail) throw new Error("Set PRODUCT_OWNER_EMAIL in backend/.env to the account that should own the products");

  await mongoose.connect(mongoUri);
  console.log("Connected to MongoDB.");

  const owner = await User.findOne({ email: ownerEmail });
  if (!owner) {
    throw new Error(`Product owner not found: ${ownerEmail}. Set PRODUCT_OWNER_EMAIL in .env.`);
  }

  let inserted = 0;
  let alreadyPresent = 0;

  for (const item of newProducts) {
    const result = await Product.updateOne(
      { name: item.name, category: item.category, createdBy: owner._id },
      {
        $setOnInsert: {
          ...item,
          published: true,
          createdBy: owner._id
        }
      },
      { upsert: true, runValidators: true }
    );

    if (result.upsertedCount > 0) {
      inserted++;
      console.log(`+ Added: ${item.name}`);
    } else {
      alreadyPresent++;
      console.log(`= Already exists: ${item.name}`);
    }
  }

  await syncCategories();
  console.log("\nCatalog expansion completed.");
  console.log(`New products inserted: ${inserted}`);
  console.log(`Skipped existing products: ${alreadyPresent}`);
  console.log(`Total products processed: ${newProducts.length}`);
}

main()
  .catch((error: unknown) => {
    console.error("Catalog seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
