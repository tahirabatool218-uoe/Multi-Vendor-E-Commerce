import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

interface PaginationProps {
  /** Current page, 1-based. */
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  /** Pages shown on each side of the current one. */
  siblings?: number;
  className?: string;
}

type PageItem = number | "start-ellipsis" | "end-ellipsis";

function buildItems(page: number, pageCount: number, siblings: number): PageItem[] {
  // first + last + current + siblings on both sides + two ellipsis slots
  const maxSlots = siblings * 2 + 5;
  if (pageCount <= maxSlots) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }

  const left = Math.max(page - siblings, 2);
  const right = Math.min(page + siblings, pageCount - 1);
  const items: PageItem[] = [1];

  if (left > 2) items.push("start-ellipsis");
  for (let n = left; n <= right; n += 1) items.push(n);
  if (right < pageCount - 1) items.push("end-ellipsis");

  items.push(pageCount);
  return items;
}

export default function Pagination({ page, pageCount, onChange, siblings = 1, className = "" }: PaginationProps) {
  if (pageCount <= 1) return null;

  const current = Math.min(Math.max(page, 1), pageCount);
  const items = buildItems(current, pageCount, siblings);

  return (
    <nav className={`pager ${className}`.trim()} aria-label="Pagination">
      <button
        type="button"
        className="pager__btn"
        onClick={() => onChange(current - 1)}
        disabled={current === 1}
        aria-label="Previous page"
      >
        <ChevronLeftIcon size={18} />
      </button>

      <ul className="pager__list">
        {items.map((item) =>
          typeof item === "number" ? (
            <li key={item}>
              <button
                type="button"
                className="pager__btn num"
                onClick={() => onChange(item)}
                aria-current={item === current ? "page" : undefined}
                aria-label={`Page ${item}`}
              >
                {item}
              </button>
            </li>
          ) : (
            <li key={item} className="pager__gap" aria-hidden="true">
              …
            </li>
          ),
        )}
      </ul>

      <button
        type="button"
        className="pager__btn"
        onClick={() => onChange(current + 1)}
        disabled={current === pageCount}
        aria-label="Next page"
      >
        <ChevronRightIcon size={18} />
      </button>
    </nav>
  );
}
