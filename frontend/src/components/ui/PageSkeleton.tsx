import Skeleton from "./Skeleton";

interface PageSkeletonProps {
  /** Read out by screen readers while the placeholders are shown. */
  label: string;
  rows?: number;
  /** Plain lines for use inside a card; otherwise each row is its own card. */
  compact?: boolean;
}

export default function PageSkeleton({ label, rows = 3, compact = false }: PageSkeletonProps) {
  return (
    <div className="page-skeleton" role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) =>
        compact ? (
          <Skeleton key={index} height="1.25rem" />
        ) : (
          <div key={index} className="card page-skeleton__card">
            <Skeleton width="40%" height="1.25rem" />
            <Skeleton />
            <Skeleton width="70%" />
          </div>
        ),
      )}
    </div>
  );
}
