interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  radius?: string;
  className?: string;
}

/** Shimmering placeholder block. Reuses the global `.skeleton` animation. */
export default function Skeleton({ width = "100%", height = "1rem", radius, className = "" }: SkeletonProps) {
  return (
    <span
      className={`skeleton skeleton-block ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}
