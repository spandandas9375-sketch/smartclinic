import { useEffect, useState } from "react";
import { CreditCard, Landmark, ShieldCheck, Smartphone, X } from "lucide-react";

const METHODS = [
  { id: "UPI", label: "UPI / QR", hint: "GPay, PhonePe, Paytm, BHIM", icon: Smartphone },
  { id: "Card", label: "Card", hint: "Visa, Mastercard, RuPay", icon: CreditCard },
  { id: "Netbanking", label: "Netbanking", hint: "SBI, HDFC, ICICI, Axis", icon: Landmark },
];

export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function RazorpayCheckoutModal({ order, user, onConfirm, onClose, busy }) {
  const [method, setMethod] = useState("UPI");
  const [upiId, setUpiId] = useState("demo@upi");
  const [bank, setBank] = useState("State Bank of India");

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [order, busy, onClose]);

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#082529]/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
        className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--sc-border)] bg-[var(--sc-surface)]"
        style={{ boxShadow: "var(--sc-shadow-md)" }}
      >
        <div className="sc-on-dark flex items-start justify-between border-b border-[var(--sc-shell-line)] bg-[var(--sc-shell)] p-5 text-[var(--sc-shell-ink)]">
          <div>
            <div className="text-[12px] font-medium text-[var(--sc-shell-muted)]">
              SmartClinic checkout · Razorpay sandbox
            </div>
            <h3 id="checkout-modal-title" className="sc-mono mt-1 text-[24px] font-semibold leading-tight">
              Rs. {Number(order.amount_inr).toFixed(2)}
            </h3>
            <p className="mt-1 text-[12px] text-[var(--sc-shell-muted)]">
              {order.doctor_name} ({order.doctor_city}) · <span className="sc-mono">{order.order_id}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close payment checkout"
            disabled={busy}
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--sc-shell-line)] text-[var(--sc-shell-ink)] hover:bg-white/12"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-[8px] border border-[var(--sc-warn-border)] bg-[var(--sc-warn-bg)] px-3.5 py-2.5 text-[12px] leading-[1.5] text-[var(--sc-warn)]">
            <strong>Sandbox mode:</strong> No real money is charged. Server verification still checks the HMAC-SHA256
            signature. Add <code className="sc-mono">RAZORPAY_KEY_ID</code> and{" "}
            <code className="sc-mono">RAZORPAY_KEY_SECRET</code> to enable live checkout.
          </div>

          <div className="space-y-2">
            <div className="text-[13px] font-medium text-[var(--sc-ink)]">Payment method</div>
            {METHODS.map((m) => {
              const Icon = m.icon;
              const selected = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMethod(m.id)}
                  className={`flex w-full items-center gap-3 rounded-[10px] border p-3 text-left transition ${
                    selected
                      ? "border-[var(--sc-accent)] bg-[var(--sc-accent-tint)]"
                      : "border-[var(--sc-border)] bg-[var(--sc-surface)] hover:border-[var(--sc-border-strong)]"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-[6px] ${
                      selected
                        ? "bg-[var(--sc-accent)] text-white"
                        : "border border-[var(--sc-border)] bg-[var(--sc-inset)] text-[var(--sc-ink)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold text-[var(--sc-ink)]">{m.label}</div>
                    <div className="text-[12px] text-[var(--sc-muted)]">{m.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {method === "UPI" && (
            <div>
              <label htmlFor="upi-demo-id" className="sc-label">
                UPI ID (demo)
              </label>
              <input
                id="upi-demo-id"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="sc-input sc-mono"
              />
            </div>
          )}

          {method === "Card" && (
            <div className="sc-inset sc-mono p-3 text-[12px] text-[var(--sc-ink)]">
              Test card: •••• •••• •••• 1111 · Exp 12/30
            </div>
          )}

          {method === "Netbanking" && (
            <div>
              <label htmlFor="netbanking-select" className="sc-label">
                Bank
              </label>
              <select
                id="netbanking-select"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                className="sc-input"
              >
                <option>State Bank of India</option>
                <option>HDFC Bank</option>
                <option>ICICI Bank</option>
                <option>Axis Bank</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[var(--sc-border)] pt-3 text-[12px] text-[var(--sc-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[var(--sc-ok)]" aria-hidden="true" />
              HMAC-SHA256 verified
            </span>
            <span className="sc-mono">{user?.phone}</span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(method)}
            className="sc-btn sc-btn-primary w-full"
          >
            {busy ? "Verifying payment..." : `Complete Rs. ${Number(order.amount_inr).toFixed(2)} sandbox payment`}
          </button>
        </div>
      </div>
    </div>
  );
}
