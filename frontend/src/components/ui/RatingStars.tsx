import { StarIcon } from "./Icons";

interface RatingStarsProps {
  /** 0–5, decimals allowed (4.5 renders four and a half stars). */
  value: number;
  /** Number of reviews, shown in brackets next to the stars. */
  count?: number;
  size?: number;
  /** Show the numeric value (e.g. "4.5") beside the stars. */
  showValue?: boolean;
  className?: string;
}

const STAR_SLOTS = [0, 1, 2, 3, 4];

/** Read-only star rating. Partial values are drawn by clipping a filled row. */
export default function RatingStars({ value, count, size = 16, showValue = false, className = "" }: RatingStarsProps) {
  const safe = Number.isFinite(value) ? Math.min(5, Math.max(0, value)) : 0;
  const rounded = Math.round(safe * 10) / 10;
  const label =
    count === undefined
      ? `Rated ${rounded} out of 5`
      : `Rated ${rounded} out of 5 from ${count} ${count === 1 ? "review" : "reviews"}`;

  return (
    <span className={`rating ${className}`.trim()} role="img" aria-label={label}>
      <span className="rating__stars" aria-hidden="true">
        <span className="rating__row rating__row--empty">
          {STAR_SLOTS.map((i) => (
            <StarIcon key={i} size={size} />
          ))}
        </span>
        <span className="rating__row rating__row--filled" style={{ width: `${(safe / 5) * 100}%` }}>
          {STAR_SLOTS.map((i) => (
            <StarIcon key={i} size={size} />
          ))}
        </span>
      </span>
      {showValue && (
        <span className="rating__value num" aria-hidden="true">
          {rounded.toFixed(1)}
        </span>
      )}
      {count !== undefined && (
        <span className="rating__count num" aria-hidden="true">
          ({count})
        </span>
      )}
    </span>
  );
}
