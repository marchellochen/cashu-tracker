import { useEffect, useId, useRef, type ReactNode } from "react";
import UiIcon from "./UiIcon";

interface WorkspaceDialogProps {
  title: string;
  eyebrow: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  variant?: "drawer" | "modal";
}

export default function WorkspaceDialog({
  title, eyebrow, description, onClose, children, variant = "drawer",
}: WorkspaceDialogProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, a[href], textarea:not(:disabled)',
      )).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div className={`workspace-dialog-backdrop ${variant === "modal" ? "is-modal" : ""}`}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={headingId}
        className={`workspace-dialog workspace-dialog-${variant}`}>
        <header className="workspace-dialog-head">
          <div>
            <p className="workspace-eyebrow">{eyebrow}</p>
            <h2 id={headingId}>{title}</h2>
            {description && <p className="workspace-subtitle">{description}</p>}
          </div>
          <button type="button" className="workspace-icon-button" aria-label="Close" onClick={onClose}>
            <UiIcon name="close" />
          </button>
        </header>
        <div className="workspace-dialog-body">{children}</div>
      </div>
    </div>
  );
}
