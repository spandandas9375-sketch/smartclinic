import { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

export default function AlternativesModal({ data, onClose }) {
  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, onClose]);

  if (!data) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#082529]/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alt-modal-title"
        className="sc-surface w-full max-w-md p-6"
        style={{ boxShadow: "var(--sc-shadow-md)" }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--sc-border)] pb-3.5">
          <div>
            <h3 id="alt-modal-title" className="text-[17px] font-semibold text-[var(--sc-ink)]">
              Alternatives for {data.prescribed.brand_name}
            </h3>
            <p className="mt-0.5 text-[13px] font-medium text-[var(--sc-accent)]">{data.prescribed.composition}</p>
          </div>
          <button
            type="button"
            aria-label="Close alternatives modal"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--sc-border)] text-[var(--sc-muted)] hover:bg-[var(--sc-inset)] hover:text-[var(--sc-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[var(--sc-border)] rounded-[8px] border border-[var(--sc-border)]">
          {data.alternatives.map((alt) => (
            <div key={alt.id} className="flex items-center justify-between gap-3 p-3.5 text-[13px]">
              <div>
                <div className="font-semibold text-[var(--sc-ink)]">{alt.brand_name}</div>
                <div className="text-[12px] text-[var(--sc-muted)]">{alt.unit_label}</div>
              </div>
              <span className="sc-badge sc-badge-ok sc-mono">Rs. {alt.approx_price}</span>
            </div>
          ))}
          {!data.alternatives.length && (
            <p className="p-4 text-[13px] text-[var(--sc-muted)]">No alternative brands found for this composition.</p>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-[8px] border border-[var(--sc-warn-border)] bg-[var(--sc-warn-bg)] p-3 text-[13px] text-[var(--sc-warn)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{data.disclaimer}</span>
        </div>
      </div>
    </div>
  );
}
