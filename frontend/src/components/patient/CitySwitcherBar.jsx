import { LocateFixed, MapPin } from "lucide-react";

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
    <section className="sc-inset space-y-3 p-4 sm:p-5" aria-label="City and GPS filter">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--sc-border)] bg-[var(--sc-surface)] text-[var(--sc-accent)]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="text-[14px] font-semibold text-[var(--sc-ink)]">
              Current city:{" "}
              <span className="text-[var(--sc-accent)]">
                {selectedCity === "All" ? "All India" : selectedCity}
              </span>
            </div>
            <div className="text-[13px] text-[var(--sc-muted)]">
              {gpsStatus || "Choose a city to filter doctors and nearby medical stores (saved to your profile)."}
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-nowrap sm:items-center">
          <select
            aria-label="Choose Indian city"
            value={selectedCity}
            onChange={(e) => onCityChange(e.target.value)}
            className="sc-input min-w-0 w-full !py-2 text-[13px] font-medium sm:w-[260px]"
          >
            <option value="All">All India ({totalDoctorsIndia || fallbackDoctorCount} doctors)</option>
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}, {c.state} ({c.doctor_count ?? 0} Dr · {c.store_count ?? 0} stores)
              </option>
            ))}
          </select>

          <button type="button" onClick={onUseGps} className="sc-btn sc-btn-secondary w-full shrink-0 sm:w-auto">
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            Use GPS location
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sc-border)] pt-3">
        {QUICK_CITIES.map((cityChip) => {
          const active = selectedCity === cityChip;
          return (
            <button
              key={cityChip}
              type="button"
              aria-pressed={active}
              onClick={() => onCityChange(cityChip)}
              className={`min-h-[36px] rounded-[6px] border px-3 text-[13px] font-medium transition ${
                active
                  ? "border-[var(--sc-accent)] bg-[var(--sc-accent)] text-white"
                  : "border-[var(--sc-border)] bg-[var(--sc-surface)] text-[var(--sc-ink)] hover:border-[var(--sc-border-strong)]"
              }`}
            >
              {cityChip === "All" ? "All India" : cityChip}
            </button>
          );
        })}
      </div>
    </section>
  );
}
