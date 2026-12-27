import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { CloseIcon } from "./Icons";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Action row pinned to the bottom (e.g. Cancel / Save). */
  footer?: ReactNode;
  /** `center` is a modal; `drawer` slides in from the right (filters, order details). */
  variant?: "center" | "drawer";
  size?: "sm" | "md" | "lg";
}

/**
 * Modal built on the native <dialog> element, so focus trapping, Escape to
 * close and inert background come from the browser. Clicking the backdrop
 * also closes it.
 */
export default function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = "center",
  size = "md",
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();

    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // A click that lands on the <dialog> itself (not its content) hit the backdrop.
  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === ref.current) onClose();
  }

  const classes = ["dialog", `dialog--${variant}`, variant === "center" && `dialog--${size}`]
    .filter(Boolean)
    .join(" ");

  return (
    <dialog
      ref={ref}
      className={classes}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      {open && (
        <div className="dialog__panel">
          <header className="dialog__header">
            <div>
              <h2 className="dialog__title" id={titleId}>
                {title}
              </h2>
              {description && (
                <p className="dialog__description" id={descriptionId}>
                  {description}
                </p>
              )}
            </div>
            <button type="button" className="dialog__close" onClick={onClose} aria-label="Close">
              <CloseIcon size={20} />
            </button>
          </header>

          <div className="dialog__body">{children}</div>

          {footer && <footer className="dialog__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
