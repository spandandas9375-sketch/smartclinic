export default function PaymentsTab({ payments }) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Payments &amp; Receipts</h2>
            <p className="text-xs text-slate-500">
              Every paid appointment booking is recorded with a gateway order ID, payment ID, and refund status.
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {payments.length} transaction{payments.length === 1 ? "" : "s"}
          </span>
        </div>

        {payments.length > 0 ? (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {payments.map((pay) => {
              const statusTone =
                pay.status === "paid"
                  ? "bg-emerald-50 text-emerald-700"
                  : pay.status === "refunded"
                    ? "bg-blue-50 text-blue-700"
                    : pay.status === "refund_eligible"
                      ? "bg-amber-50 text-amber-900"
                      : pay.status === "failed"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-slate-100 text-slate-700";
              return (
                <div key={pay.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-slate-900">{pay.doctor_name}</strong>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {pay.doctor_city}
                      </span>
                      {pay.token_number && (
                        <span
                          className={`rounded px-2 py-0.5 font-bold text-white ${
                            pay.booking_type === "emergency" ? "bg-rose-600" : "bg-slate-900"
                          }`}
                        >
                          {pay.token_number}
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                        {pay.booking_type}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-600">
                      <span>Order: {pay.order_id}</span>
                      {pay.payment_id && <span>Payment: {pay.payment_id}</span>}
                      {pay.refund_id && <span>Refund: {pay.refund_id}</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      Slot: {pay.appointment_date} at {pay.slot_time} • {pay.method || "Pending"} • Gateway:{" "}
                      {pay.gateway === "razorpay" ? "Razorpay Live" : "Razorpay Sandbox"}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        Rs. {Number(pay.amount_inr).toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-500">{pay.currency || "INR"}</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${statusTone}`}>
                      {String(pay.status || "created").replace("_", " ")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500">
            No payment transactions yet. Book a doctor slot to generate a verified receipt.
          </div>
        )}
      </div>
    </div>
  );
}
