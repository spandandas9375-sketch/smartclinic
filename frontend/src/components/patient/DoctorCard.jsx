import { Clock, Flame, IndianRupee } from "lucide-react";

export default function DoctorCard({ doctor, onBook }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">{doctor.full_name}</h3>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
              {doctor.unique_code}
            </span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              {doctor.city}
            </span>
          </div>
          <p className="text-xs font-medium text-blue-700">{doctor.specialty}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            doctor.is_open && (doctor.slots_remaining > 0 || doctor.emergency_slots_remaining > 0)
              ? "bg-emerald-50 text-emerald-700"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {doctor.is_open ? "Open" : "Closed"}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-2">
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          Until <strong className="text-slate-900">{doctor.available_until}</strong>
        </div>
        <div>
          Est. Wait: <strong className="text-slate-900">{doctor.estimated_wait_mins} mins</strong>
        </div>
        <div className="flex items-center gap-1">
          <IndianRupee className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          Normal:{" "}
          <strong className="text-slate-900">
            {doctor.slots_remaining}/{doctor.max_patients} left (Rs. {doctor.advance_fee})
          </strong>
        </div>
        <div className="flex items-center gap-1 text-rose-700">
          <Flame className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
          Emergency:{" "}
          <strong>
            {doctor.emergency_slots_remaining}/{doctor.emergency_slots} left (Rs. {doctor.emergency_fee})
          </strong>
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!doctor.is_open || doctor.slots_remaining <= 0}
          onClick={() => onBook(doctor, "normal")}
          className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500"
        >
          Book Normal (Rs. {doctor.advance_fee})
        </button>
        <button
          type="button"
          disabled={!doctor.is_open || doctor.emergency_slots_remaining <= 0}
          onClick={() => onBook(doctor, "emergency")}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          Emergency Priority (Rs. {doctor.emergency_fee})
        </button>
      </div>
    </div>
  );
}
