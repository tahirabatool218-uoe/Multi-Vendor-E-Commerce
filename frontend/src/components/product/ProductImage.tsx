import { useState } from "react";
import { BagIcon } from "../ui/Icons";
import { responsiveImage, type ImageVariant } from "../../utils/images";

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  /** Where the photo is shown; decides which sizes are requested. */
  variant?: ImageVariant;
  /** "high" for the main image of a page, "eager" for others above the fold. */
  priority?: "high" | "eager" | "lazy";
}

/**
 * Product photo with a neutral fallback for missing or broken image URLs.
 * The fallback is announced with the same alt text so nothing is lost.
 *
 * Every container that holds this image has a fixed (square or explicit) box,
 * so width/height only give the browser an intrinsic ratio; CSS sizes it.
 */
export default function ProductImage({ src, alt, className = "", variant = "card", priority = "lazy" }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // Set when a sized rendition fails, to try the stored URL once.
  const [plainSrc, setPlainSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <div className={`product-image product-image--fallback ${className}`} role="img" aria-label={alt}>
        <BagIcon size={32} />
      </div>
    );
  }

  const image = plainSrc === src ? { src } : responsiveImage(src, variant);

  return (
    <img
      // A new element per source, so a changed photo never shows the old bitmap.
      key={image.src}
      className={`product-image ${className}`}
      loading={priority === "lazy" ? "lazy" : "eager"}
      fetchPriority={priority === "high" ? "high" : "auto"}
      decoding="async"
      width={800}
      height={800}
      sizes={image.sizes}
      srcSet={image.srcSet}
      src={image.src}
      alt={alt}
      onError={() => (image.src !== src ? setPlainSrc(src) : setFailedSrc(src))}
    />
  );
}
