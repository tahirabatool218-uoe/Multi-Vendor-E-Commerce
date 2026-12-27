import type { ReactNode } from "react";
import { TrendDownIcon, TrendUpIcon } from "./Icons";
import Skeleton from "./Skeleton";

interface StatDelta {
  /** Pre-formatted change, e.g. "12.4%". */
  value: string;
  trend: "up" | "down" | "flat";
  /** What the change is measured against, e.g. "vs last 30 days". */
  label?: string;
}

interface StatCardProps {
  label: string;
  /** Pre-formatted value, e.g. "PKR 128,400" or "36". */
  value: ReactNode;
  icon?: ReactNode;
  delta?: StatDelta;
  hint?: string;
  loading?: boolean;
}

const TREND_WORD = { up: "Up", down: "Down", flat: "No change" } as const;

/** Headline metric tile for the seller and admin dashboards. */
export default function StatCard({ label, value, icon, delta, hint, loading = false }: StatCardProps) {
  return (
    <div className="stat-card">
      <div className="stat-card__top">
        <p className="stat-card__label">{label}</p>
        {icon && <span className="stat-card__icon">{icon}</span>}
      </div>

      {loading ? (
        <Skeleton height="2rem" width="55%" />
      ) : (
        <p className="stat-card__value num">{value}</p>
      )}

      {!loading && (delta || hint) && (
        <p className="stat-card__foot">
          {delta && (
            <span className={`stat-card__delta stat-card__delta--${delta.trend}`}>
              {delta.trend === "up" && <TrendUpIcon size={14} />}
              {delta.trend === "down" && <TrendDownIcon size={14} />}
              <span className="sr-only">{TREND_WORD[delta.trend]} </span>
              <span className="num">{delta.value}</span>
            </span>
          )}
          {(delta?.label || hint) && <span className="stat-card__hint">{delta?.label ?? hint}</span>}
        </p>
      )}
    </div>
  );
}
