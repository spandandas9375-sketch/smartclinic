import { CalendarCheck, Flame } from "lucide-react";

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

  const isEmergency = bookingType === "emergency";

  return (
    <form
      onSubmit={onSubmit}
      className={`sc-surface space-y-5 p-6 ${
        isEmergency ? "!border-[var(--sc-danger)]" : "!border-[var(--sc-accent)]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sc-border)] pb-4">
        <div>
          <h3 className="text-[18px] font-semibold text-[var(--sc-ink)]">
            Book {isEmergency ? "emergency priority" : "normal"} slot — {bookingDoc.full_name}
          </h3>
          <p className="mt-1 text-[13px] text-[var(--sc-muted)]">
            {bookingDoc.city} · Date <span className="sc-mono">{bookDate}</span> · Closing{" "}
            <span className="sc-mono">{bookingDoc.available_until}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onBookingTypeChange("normal")}
            className={`sc-btn sc-btn-sm ${!isEmergency ? "sc-btn-primary" : "sc-btn-secondary"}`}
          >
            Normal · Rs. {bookingDoc.advance_fee}
          </button>
          <button
            type="button"
            disabled={bookingDoc.emergency_slots_remaining <= 0}
            onClick={() => onBookingTypeChange("emergency")}
            className={`sc-btn sc-btn-sm ${isEmergency ? "sc-btn-danger-solid" : "sc-btn-danger"}`}
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            Urgent · Rs. {bookingDoc.emergency_fee}
          </button>
          <button type="button" onClick={onCancel} className="sc-btn sc-btn-sm sc-btn-secondary">
            Cancel
          </button>
        </div>
      </div>

      {isEmergency && (
        <div className="rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-4 py-2.5 text-[13px] text-[var(--sc-danger)]">
          <strong>Emergency priority queue:</strong> Issues an <code className="sc-mono font-semibold">E-xx</code> token
          placed ahead of routine waiting patients.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-slot-time" className="sc-label">
            Preferred time
          </label>
          <input
            id="book-slot-time"
            type="time"
            required
            value={slotTime}
            onChange={(e) => onSlotTimeChange(e.target.value)}
            className="sc-input sc-mono"
          />
        </div>
        <div>
          <label htmlFor="book-duration" className="sc-label">
            Symptom duration
          </label>
          <input
            id="book-duration"
            required
            value={duration}
            onChange={(e) => onDurationChange(e.target.value)}
            placeholder="2 days"
            className="sc-input"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="book-symptoms" className="sc-label">
            Pre-visit symptoms (shared with doctor)
          </label>
          <input
            id="book-symptoms"
            required
            value={symptoms}
            onChange={(e) => onSymptomsChange(e.target.value)}
            placeholder="High fever, cough, headache"
            className="sc-input"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="book-allergies" className="sc-label">
              Drug allergies
            </label>
            <input
              id="book-allergies"
              value={knownAllergies}
              onChange={(e) => onAllergiesChange(e.target.value)}
              placeholder="Penicillin"
              className="sc-input"
            />
          </div>
          <div>
            <label htmlFor="book-vitals" className="sc-label">
              Temp / BP (optional)
            </label>
            <input
              id="book-vitals"
              value={vitalsNote}
              onChange={(e) => onVitalsChange(e.target.value)}
              placeholder="101 F"
              className="sc-input"
            />
          </div>
        </div>
      </div>

      <div className="rounded-[8px] border border-[var(--sc-info-border)] bg-[var(--sc-info-bg)] px-4 py-2.5 text-[13px] text-[var(--sc-info)]">
        <strong>Checkout:</strong> Rs. <span className="sc-mono font-semibold">{activeBookingFee}</span> verified via
        Razorpay Checkout (Sandbox mode active unless live keys are configured).
      </div>

      <button
        type="submit"
        disabled={busy}
        className={`sc-btn ${isEmergency ? "sc-btn-danger-solid" : "sc-btn-primary"}`}
      >
        <CalendarCheck className="h-4 w-4" aria-hidden="true" />
        {busy ? "Processing..." : `Pay Rs. ${activeBookingFee} & issue token`}
      </button>
    </form>
  );
}
