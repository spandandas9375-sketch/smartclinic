import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

const ToastContext = createContext({
  notify: () => {},
  success: () => {},
  error: () => {},
});

let nextToastId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message, type = "info") => {
      if (!message) return;
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => dismiss(id), type === "error" ? 6000 : 4500);
    },
    [dismiss]
  );

  const api = {
    notify,
    success: useCallback((msg) => notify(msg, "success"), [notify]),
    error: useCallback((msg) => notify(msg, "error"), [notify]),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const Icon = t.type === "success" ? CheckCircle2 : t.type === "error" ? XCircle : Info;
          const tone =
            t.type === "success"
              ? "border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] text-[var(--sc-ok)]"
              : t.type === "error"
                ? "border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] text-[var(--sc-danger)]"
                : "border-[var(--sc-info-border)] bg-[var(--sc-info-bg)] text-[var(--sc-info)]";
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-[10px] border p-3.5 text-[13px] font-medium ${tone}`}
              style={{ boxShadow: "var(--sc-shadow-md)" }}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 leading-relaxed">{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="rounded p-0.5 opacity-75 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
