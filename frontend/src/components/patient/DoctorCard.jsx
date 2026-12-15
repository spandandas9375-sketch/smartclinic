import { Clock, Flame } from "lucide-react";

export default function DoctorCard({ doctor, onBook }) {
  const canBookNormal = doctor.is_open && doctor.slots_remaining > 0;
  const canBookUrgent = doctor.is_open && doctor.emergency_slots_remaining > 0;

  return (
    <article className="sc-surface flex flex-col justify-between p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[17px] font-semibold text-[var(--sc-ink)]">{doctor.full_name}</h3>
              <span className="sc-mono rounded-[4px] border border-[var(--sc-border)] bg-[var(--sc-bg)] px-1.5 py-0.5 text-[12px] text-[var(--sc-muted)]">
                {doctor.unique_code}
              </span>
            </div>
            <p className="mt-1 text-[13px] font-medium text-[var(--sc-accent)]">
              {doctor.specialty} · {doctor.city}
            </p>
          </div>
          <span className={`sc-badge ${doctor.is_open && (canBookNormal || canBookUrgent) ? "sc-badge-ok" : "sc-badge-danger"}`}>
            {doctor.is_open ? "Open" : "Closed"}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 divide-x divide-y divide-[var(--sc-border)] overflow-hidden rounded-[8px] border border-[var(--sc-border)] bg-[var(--sc-bg)] text-[13px]">
          <div className="p-2.5">
            <dt className="flex items-center gap-1 text-[12px] text-[var(--sc-muted)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Hours until
            </dt>
            <dd className="sc-mono mt-0.5 font-medium text-[var(--sc-ink)]">{doctor.available_until}</dd>
          </div>
          <div className="p-2.5">
            <dt className="text-[12px] text-[var(--sc-muted)]">Estimated wait</dt>
            <dd className="sc-mono mt-0.5 font-medium text-[var(--sc-ink)]">{doctor.estimated_wait_mins} mins</dd>
          </div>
          <div className="p-2.5">
            <dt className="text-[12px] text-[var(--sc-muted)]">Normal slots</dt>
            <dd className="sc-mono mt-0.5 font-medium text-[var(--sc-ink)]">
              {doctor.slots_remaining}/{doctor.max_patients} · Rs. {doctor.advance_fee}
            </dd>
          </div>
          <div className="bg-[var(--sc-danger-bg)]/60 p-2.5">
            <dt className="flex items-center gap-1 text-[12px] font-medium text-[var(--sc-danger)]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Emergency slots
            </dt>
            <dd className="sc-mono mt-0.5 font-semibold text-[var(--sc-danger)]">
              {doctor.emergency_slots_remaining}/{doctor.emergency_slots} · Rs. {doctor.emergency_fee}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!canBookNormal}
          onClick={() => onBook(doctor, "normal")}
          className="sc-btn sc-btn-primary w-full"
        >
          Book normal slot
        </button>
        <button
          type="button"
          disabled={!canBookUrgent}
          onClick={() => onBook(doctor, "emergency")}
          className="sc-btn sc-btn-danger w-full"
        >
          <Flame className="h-4 w-4" aria-hidden="true" />
          Book urgent slot
        </button>
      </div>
    </article>
  );
}
