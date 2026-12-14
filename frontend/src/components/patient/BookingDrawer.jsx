import { CalendarCheck } from "lucide-react";

export default function BookingDrawer({
  bookingDoc,
  bookingType,
  bookDate,
  slotTime,
  duration,
  symptoms,
  knownAllergies,
  vitalsNote,
  activeBookingFee,
  busy,
  onBookingTypeChange,
  onSlotTimeChange,
  onDurationChange,
  onSymptomsChange,
  onAllergiesChange,
  onVitalsChange,
  onCancel,
  onSubmit,
}) {
  if (!bookingDoc) return null;

  return (
    <form
      onSubmit={onSubmit}
      className={`space-y-4 rounded-2xl border-2 bg-white p-6 shadow-sm ${
        bookingType === "emergency" ? "border-rose-300" : "border-blue-200"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Book {bookingType === "emergency" ? "Emergency Priority" : "Normal"} Slot — {bookingDoc.full_name}
          </h3>
          <p className="text-xs text-slate-500">
            City: {bookingDoc.city} • Date: {bookDate} (Must be before {bookingDoc.available_until})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onBookingTypeChange("normal")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
              bookingType === "normal" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            Normal (Rs. {bookingDoc.advance_fee})
          </button>
          <button
            type="button"
            disabled={bookingDoc.emergency_slots_remaining <= 0}
            onClick={() => onBookingTypeChange("emergency")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
              bookingType === "emergency"
                ? "bg-rose-600 text-white"
                : "bg-rose-50 text-rose-700 disabled:opacity-40"
            }`}
          >
            Emergency (Rs. {bookingDoc.emergency_fee})
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="ml-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            Cancel
          </button>
        </div>
      </div>

      {bookingType === "emergency" && (
        <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
          <strong>Emergency Priority Queue:</strong> Issues an <code>E-xx</code> token and places you ahead of regular
          waiting patients for urgent evaluation.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-slot-time" className="mb-1 block text-xs font-medium text-slate-700">
            Preferred Time
          </label>
          <input
            id="book-slot-time"
            type="time"
            required
            value={slotTime}
            onChange={(e) => onSlotTimeChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="book-duration" className="mb-1 block text-xs font-medium text-slate-700">
            Symptom Duration
          </label>
          <input
            id="book-duration"
            required
            value={duration}
            onChange={(e) => onDurationChange(e.target.value)}
            placeholder="e.g., 2 days"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-900">
        <strong>Payment Gateway:</strong> Rs. {activeBookingFee} will be collected in the next step via{" "}
        <strong>Razorpay Checkout</strong> (UPI / Card / Netbanking) with HMAC-SHA256 signature verification.
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-symptoms" className="mb-1 block text-xs font-medium text-slate-700">
            Pre-Visit Symptoms (shared with doctor)
          </label>
          <input
            id="book-symptoms"
            required
            value={symptoms}
            onChange={(e) => onSymptomsChange(e.target.value)}
            placeholder="e.g., High fever, chest discomfort, severe cough"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="book-allergies" className="mb-1 block text-xs font-medium text-slate-700">
            Known Drug Allergies / Vitals
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              id="book-allergies"
              value={knownAllergies}
              onChange={(e) => onAllergiesChange(e.target.value)}
              placeholder="Allergies (e.g. Penicillin)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              aria-label="Vitals note (optional)"
              value={vitalsNote}
              onChange={(e) => onVitalsChange(e.target.value)}
              placeholder="Temp / BP (optional)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={busy}
        className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
          bookingType === "emergency" ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
        }`}
      >
        <CalendarCheck className="h-4 w-4" aria-hidden="true" />
        {busy ? "Processing..." : `Pay Rs. ${activeBookingFee} & Generate Queue Token`}
      </button>
    </form>
  );
}
