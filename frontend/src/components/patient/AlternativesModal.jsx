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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alt-modal-title"
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="alt-modal-title" className="text-base font-bold text-slate-900">
              Alternatives for {data.prescribed.brand_name}
            </h3>
            <p className="text-xs font-medium text-blue-700">{data.prescribed.composition}</p>
          </div>
          <button
            type="button"
            aria-label="Close alternatives modal"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {data.alternatives.map((alt) => (
            <div
              key={alt.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
            >
              <div>
                <div className="font-bold text-slate-900">{alt.brand_name}</div>
                <div className="text-slate-600">{alt.unit_label}</div>
              </div>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                Rs. {alt.approx_price}
              </span>
            </div>
          ))}
          {!data.alternatives.length && (
            <p className="text-xs text-slate-500">No alternative brands found for this composition.</p>
          )}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{data.disclaimer}</span>
        </div>
      </div>
    </div>
  );
}
