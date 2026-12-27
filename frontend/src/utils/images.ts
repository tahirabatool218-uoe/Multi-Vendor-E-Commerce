// Delivery-time image sizing. Only the URL the browser requests changes; the
// stored URL and the original file are never modified.

export type ImageVariant = "thumb" | "card" | "hero" | "detail";

type Preset = { widths: number[]; fallback: number; sizes: string; quality: "auto" | "auto:best" };

// A small fixed set of widths, so the CDN is asked for few distinct renditions
// and each one is likely to be a cache hit.
const PRESETS: Record<ImageVariant, Preset> = {
  // 3rem to 6rem boxes: tables, cart and order lines.
  thumb: { widths: [96, 192, 288], fallback: 192, sizes: "96px", quality: "auto" },
  // Product grid: two columns on phones, then 13.5rem-or-wider columns.
  card: {
    widths: [240, 360, 480, 720],
    fallback: 480,
    sizes: "(max-width: 36rem) 50vw, (max-width: 64rem) 33vw, 300px",
    quality: "auto",
  },
  // Home page showcase tiles. They are cropped from the source, hence generous.
  hero: {
    widths: [360, 560, 800, 1080],
    fallback: 800,
    sizes: "(max-width: 55rem) 50vw, 320px",
    quality: "auto",
  },
  // Product details photo: about half the container on desktop, full width on phones.
  detail: {
    widths: [480, 800, 1200, 1600],
    fallback: 1200,
    sizes: "(max-width: 47.99rem) 100vw, 600px",
    quality: "auto:best",
  },
};

export type ResponsiveImage = { src: string; srcSet?: string; sizes?: string };

// Public uploads only. Signed, private and authenticated deliveries are left
// exactly as stored, because changing them would break the signature.
const CLOUDINARY_UPLOAD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!s--)(.+)$/;
const UNSPLASH = /^https:\/\/images\.unsplash\.com\//;

function transform(url: string, width: number, quality: Preset["quality"]): string | null {
  const cloudinary = CLOUDINARY_UPLOAD.exec(url);
  if (cloudinary) {
    // c_limit never enlarges a source that is smaller than the requested width.
    return `${cloudinary[1]}f_auto,q_${quality},c_limit,w_${width}/${cloudinary[2]}`;
  }
  // The sample catalog uses Unsplash, which resizes through query parameters.
  if (UNSPLASH.test(url)) {
    try {
      const next = new URL(url);
      if (next.searchParams.has("h")) return null; // changing only w would change the crop
      next.searchParams.set("auto", "format");
      next.searchParams.set("w", String(width));
      next.searchParams.set("q", quality === "auto:best" ? "85" : "75");
      return next.toString();
    } catch {
      return null;
    }
  }
  return null;
}

/** Sized URLs for a supported image host; any other URL is returned unchanged. */
export function responsiveImage(url: string, variant: ImageVariant): ResponsiveImage {
  const { widths, fallback, sizes, quality } = PRESETS[variant];
  const src = transform(url, fallback, quality);
  if (!src) return { src: url };
  return {
    src,
    srcSet: widths.map((w) => `${transform(url, w, quality)} ${w}w`).join(", "),
    sizes,
  };
}
