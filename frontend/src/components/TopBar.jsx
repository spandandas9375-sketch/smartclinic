import { ExternalLink, LogOut, MapPin, ShieldCheck, Stethoscope } from "lucide-react";
import { api } from "../api/client";

const ROLE_COLORS = {
  patient: "bg-blue-50 text-blue-700 border-blue-200",
  doctor: "bg-emerald-50 text-emerald-700 border-emerald-200",
  pharmacy: "bg-amber-50 text-amber-700 border-amber-200",
};

export default function TopBar({ user, apiOnline, onLogout, onOpenPrivacy }) {
  const isLanding = !user;

  return (
    <header
      className={
        isLanding
          ? "sticky top-0 z-30 bg-gradient-to-r from-blue-900 via-blue-700 to-sky-600 text-white shadow-sm"
          : "sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs"
      }
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${
              isLanding ? "bg-white/15 text-white ring-1 ring-white/25" : "bg-blue-600 text-white"
            }`}
          >
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={`text-lg font-bold tracking-tight ${isLanding ? "text-white" : "text-slate-900"}`}>
                SmartClinic India
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  isLanding ? "bg-white/15 text-blue-50" : "bg-slate-100 text-slate-600"
                }`}
              >
                <MapPin className="h-3 w-3" />{" "}
                {!user ? "Pan-India" : user.city === "All" ? "All India" : user.city || "All India"}
              </span>
              {user && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                    ROLE_COLORS[user.role] || "bg-slate-100 text-slate-700"
                  }`}
                >
                  {user.role} • {user.unique_code}
                </span>
              )}
            </div>
            <p className={`text-xs ${isLanding ? "text-blue-100" : "text-slate-500"}`}>
              {user
                ? `Signed in as ${user.full_name} (ID: ${user.unique_code})`
                : "All-India Digital Health, Queue & Smart Pharmacy Portal"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              isLanding
                ? apiOnline
                  ? "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-300/30"
                  : "bg-rose-500/25 text-rose-100"
                : apiOnline
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${apiOnline ? "bg-emerald-400" : "bg-rose-400"}`} />
            {apiOnline ? "Backend Live" : "Backend Offline"}
          </span>

          <a
            href={`${api.baseUrl}/docs`}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              isLanding
                ? "bg-white/15 text-white hover:bg-white/25"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            API Docs
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          {user && (
            <>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Privacy &amp; Data
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
