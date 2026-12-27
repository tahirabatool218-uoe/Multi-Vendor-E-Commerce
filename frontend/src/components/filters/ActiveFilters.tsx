import { CloseIcon } from "../ui/Icons";

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Removable chips for every applied filter, plus a "Clear all" shortcut. */
export default function ActiveFilters({ chips, onClear }: { chips: ActiveFilterChip[]; onClear: () => void }) {
  if (chips.length === 0) return null;

  return (
    <div className="active-filters" aria-label="Applied filters">
      <ul>
        {chips.map((chip) => (
          <li key={chip.key}>
            <button
              type="button"
              className="chip chip--removable"
              onClick={chip.onRemove}
              aria-label={`Remove filter: ${chip.label}`}
            >
              {chip.label}
              <CloseIcon size={14} />
            </button>
          </li>
        ))}
      </ul>
      {chips.length > 1 && (
        <button type="button" className="text-link active-filters__clear" onClick={onClear}>
          Clear all
        </button>
      )}
    </div>
  );
}
