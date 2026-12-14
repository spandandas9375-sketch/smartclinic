import { Globe2, LocateFixed } from "lucide-react";

const QUICK_CITIES = [
  "All",
  "Bhubaneswar",
  "Bengaluru",
  "Delhi",
  "Mumbai",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Jaipur",
  "Kochi",
];

export default function CitySwitcherBar({
  cities,
  selectedCity,
  totalDoctorsIndia,
  fallbackDoctorCount,
  gpsStatus,
  onCityChange,
  onUseGps,
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Globe2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">
              Your Current City in India:{" "}
              <span className="text-blue-600">{selectedCity === "All" ? "All India" : selectedCity}</span>
            </div>
            <div className="text-xs text-slate-500">
              {gpsStatus || "Select any Indian city below (saved to your profile) to check doctors & pharmacies"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Choose Indian city"
            value={selectedCity}
            onChange={(e) => onCityChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
          >
            <option value="All">All India ({totalDoctorsIndia || fallbackDoctorCount} Doctors)</option>
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}, {c.state} ({c.doctor_count ?? 0} Dr • {c.store_count ?? 0} Stores)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onUseGps}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            Use My Current GPS
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
        {QUICK_CITIES.map((cityChip) => {
          const active = selectedCity === cityChip;
          return (
            <button
              key={cityChip}
              type="button"
              aria-pressed={active}
              onClick={() => onCityChange(cityChip)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                active ? "bg-blue-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {cityChip === "All" ? "All India" : cityChip}
            </button>
          );
        })}
      </div>
    </div>
  );
}
