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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
        className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between bg-gradient-to-r from-blue-900 to-blue-700 p-5 text-white">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-100">
              SmartClinic Checkout • Razorpay Sandbox
            </div>
            <h3 id="checkout-modal-title" className="mt-1 text-xl font-extrabold">
              Rs. {Number(order.amount_inr).toFixed(2)}
            </h3>
            <p className="mt-0.5 text-xs text-blue-100">
              {order.doctor_name} ({order.doctor_city}) • Order: {order.order_id}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close payment checkout"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900">
            <strong>Test Sandbox Mode:</strong> Uses HMAC-SHA256 server signature verification matching live Razorpay.
            Add <code>RAZORPAY_KEY_ID</code> &amp; <code>RAZORPAY_KEY_SECRET</code> env vars to enable real Razorpay
            Checkout.
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Choose Payment Method
            </div>
            {METHODS.map((m) => {
              const Icon = m.icon;
              const selected = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{m.label}</div>
                    <div className="text-[11px] text-slate-500">{m.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {method === "UPI" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">UPI ID (Demo)</label>
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
              />
            </div>
          )}

          {method === "Card" && (
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              Test Card pre-selected: <strong>•••• •••• •••• 1111</strong> (Exp 12/30)
            </div>
          )}

          {method === "Netbanking" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Select Bank</label>
              <select
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
              >
                <option>State Bank of India</option>
                <option>HDFC Bank</option>
                <option>ICICI Bank</option>
                <option>Axis Bank</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Signed HMAC-SHA256 verification
            </span>
            <span>{user?.phone}</span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(method)}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? "Verifying Payment..." : `Pay Rs. ${Number(order.amount_inr).toFixed(2)} Securely`}
          </button>
        </div>
      </div>
    </div>
  );
}
