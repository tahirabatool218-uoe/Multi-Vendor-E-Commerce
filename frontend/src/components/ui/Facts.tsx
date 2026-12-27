import type { ReactNode } from "react";
import "../../styles/details.css";

/** Titled card inside a detail popup. */
export const DetailCard = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="dt-card">{title && <h3>{title}</h3>}{children}</section>
);

/** Label on the left, value on the right. Empty values are left out. */
export default function Facts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="dt-facts">
      {rows.filter(([, v]) => v !== undefined && v !== null && v !== "").map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}
