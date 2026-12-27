import type { ReactNode } from "react";

export type BadgeTone = "success" | "warning" | "danger" | "info" | "primary" | "neutral";

interface BadgeProps {
  tone?: BadgeTone;
  /** Show the leading status dot. Defaults to true to match the existing badges. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

/** Small pill for statuses, labels and counts. */
export default function Badge({ tone = "neutral", dot = true, className = "", children }: BadgeProps) {
  const classes = ["badge", `badge--${tone}`, !dot && "badge--plain", className].filter(Boolean).join(" ");
  return <span className={classes}>{children}</span>;
}
