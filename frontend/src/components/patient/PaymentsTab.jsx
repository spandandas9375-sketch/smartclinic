export default function PaymentsTab({ payments }) {
  return (
    <section className="sc-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sc-border)] px-5 py-4">
        <div>
          <h2 className="text-[17px] font-semibold text-[var(--sc-ink)]">Payments &amp; receipts</h2>
          <p className="mt-0.5 text-[13px] text-[var(--sc-muted)]">
            Order IDs, payment references, and refund status for every appointment booking.
          </p>
        </div>
        <span className="sc-badge sc-badge-neutral sc-mono">
          {payments.length} transaction{payments.length === 1 ? "" : "s"}
        </span>
      </div>

      {payments.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--sc-border)] bg-[var(--sc-bg)] text-[12px] font-medium text-[var(--sc-muted)]">
                <th className="px-5 py-3">Doctor / Token</th>
                <th className="px-4 py-3">Order &amp; Payment ID</th>
                <th className="px-4 py-3">Slot &amp; Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sc-border)]">
              {payments.map((pay) => {
                const badgeClass =
                  pay.status === "paid"
                    ? "sc-badge-ok"
                    : pay.status === "refunded"
                      ? "sc-badge-info"
                      : pay.status === "refund_eligible"
                        ? "sc-badge-warn"
                        : pay.status === "failed"
                          ? "sc-badge-danger"
                          : "sc-badge-neutral";
                return (
                  <tr key={pay.id} className="hover:bg-[var(--sc-bg)]/60">
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-[14px] text-[var(--sc-ink)]">{pay.doctor_name}</strong>
                        {pay.token_number && (
                          <span
                            className={`sc-mono rounded-[4px] px-1.5 py-0.5 text-[12px] font-medium text-white ${
                              pay.booking_type === "emergency" ? "bg-[var(--sc-danger)]" : "bg-[var(--sc-shell)]"
                            }`}
                          >
                            {pay.token_number}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[var(--sc-muted)]">
                        {pay.doctor_city} · <span className="capitalize">{pay.booking_type}</span>
                      </div>
                    </td>
                    <td className="sc-mono px-4 py-3.5 text-[12px] text-[var(--sc-ink)]">
                      <div>{pay.order_id}</div>
                      {pay.payment_id && <div className="text-[var(--sc-muted)]">{pay.payment_id}</div>}
                      {pay.refund_id && <div className="text-[var(--sc-info)]">Refund: {pay.refund_id}</div>}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] text-[var(--sc-muted)]">
                      <div className="sc-mono text-[var(--sc-ink)]">
                        {pay.appointment_date} · {pay.slot_time}
                      </div>
                      <div>
                        {pay.method || "Pending"} · {pay.gateway === "razorpay" ? "Razorpay Live" : "Razorpay Sandbox"}
                      </div>
                    </td>
                    <td className="sc-mono px-4 py-3.5 text-right text-[14px] font-semibold text-[var(--sc-ink)]">
                      Rs. {Number(pay.amount_inr).toFixed(2)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <span className={`sc-badge capitalize ${badgeClass}`}>
                        {String(pay.status || "created").replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-5 py-10 text-center text-[14px] text-[var(--sc-muted)]">
          No payment transactions yet. Book a doctor slot to create a verified receipt.
        </div>
      )}
    </section>
  );
}
