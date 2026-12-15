import { ExternalLink, LogOut, MapPin, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import BrandMark from "./BrandMark";

export default function TopBar({ user, apiOnline, onLogout, onOpenPrivacy, onGoHome }) {
  const cityLabel = !user ? "23 cities" : user.city === "All" ? "All India" : user.city || "All India";

  return (
    <header className="sc-on-dark sticky top-0 z-30 border-b border-[var(--sc-shell-line)] bg-[var(--sc-shell)] text-[var(--sc-shell-ink)]">
      <a href="#main-content" className="sc-skip-link">
        Skip to main content
      </a>
      <div className="sc-wrap flex min-h-[58px] flex-wrap items-center justify-between gap-2.5 py-2 sm:min-h-[68px] sm:gap-3 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 rounded-md text-left transition hover:opacity-90"
            aria-label="SmartClinic India home"
          >
            <BrandMark size={30} inverted />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-semibold leading-tight tracking-[-0.02em] text-[var(--sc-shell-ink)]">
                  SmartClinic India
                </span>
                <span className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--sc-shell-line)] bg-white/10 px-2 py-0.5 text-[12px] font-medium text-[var(--sc-shell-ink)]">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {cityLabel}
                </span>
                {user && (
                  <span className="sc-mono rounded-[5px] border border-white/25 bg-white/14 px-2 py-0.5 text-[12px] font-medium uppercase text-[var(--sc-shell-ink)]">
                    {user.role} · {user.unique_code}
                  </span>
                )}
              </div>
              <p className="hidden truncate text-[12px] text-[var(--sc-shell-muted)] sm:block">
                {user ? `${user.full_name}` : "OPD queues, digital prescriptions, and mapped pharmacies"}
              </p>
            </div>
          </button>
        </div>

        <nav aria-label="Header actions" className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[12px] font-medium ${
              apiOnline
                ? "border-[#56a87c]/40 bg-[#175b44]/60 text-[#d8f3e4]"
                : "border-[#e59289]/40 bg-[#7d2219]/60 text-[#fce5e2]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${apiOnline ? "bg-[#7be0a7]" : "bg-[#f4a59d]"}`}
              aria-hidden="true"
            />
            {apiOnline ? "Live" : "Offline"}
          </span>

          <a
            href={`${api.baseUrl}/docs`}
            target="_blank"
            rel="noreferrer"
            className="sc-btn sc-btn-sm sc-btn-on-dark"
          >
            API docs
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          {user && (
            <>
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="sc-btn sc-btn-sm sc-btn-on-dark"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Privacy &amp; data
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="sc-btn sc-btn-sm border border-[#f3f7f6] bg-[#f3f7f6] text-[#0b4a52] hover:bg-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
