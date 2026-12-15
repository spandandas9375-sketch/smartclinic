import { useEffect, useState } from "react";
import { Download, Eye, EyeOff, ShieldCheck, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import { downloadJsonFile } from "../utils/html";
import { useToast } from "./ToastProvider";

export default function PrivacyModal({ open, user, onClose, onDeleted }) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  async function handleExport() {
    setBusy(true);
    setError("");
    try {
      const data = await api.exportMyData();
      downloadJsonFile(data, `SmartClinic_Data_${user.unique_code}.json`);
      toast.success("Your personal data export has been downloaded.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(e) {
    e.preventDefault();
    if (!password) {
      setError("Enter your current password to confirm account deletion.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.deleteMyAccount(password);
      toast.success("Your account and personal data have been deleted.");
      setPassword("");
      onDeleted?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#082529]/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        className="sc-surface w-full max-w-md p-6"
        style={{ boxShadow: "var(--sc-shadow-md)" }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--sc-border)] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-[var(--sc-border)] bg-[var(--sc-inset)] text-[var(--sc-accent)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="privacy-modal-title" className="text-[17px] font-semibold text-[var(--sc-ink)]">
                Privacy &amp; data controls
              </h2>
              <p className="text-[12px] text-[var(--sc-muted)]">
                DPDP Act 2023 · Notice <span className="sc-mono">{user.privacy_notice_version || "2026.1-dpdp"}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close privacy dialog"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--sc-border)] text-[var(--sc-muted)] hover:bg-[var(--sc-inset)] hover:text-[var(--sc-ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="sc-inset mt-4 p-3.5 text-[13px] leading-[1.55] text-[var(--sc-ink)]">
          Your profile, queue bookings, prescriptions, and payments are used strictly for SmartClinic healthcare
          workflows. Export a JSON copy or permanently delete your account anytime.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-3 py-2 text-[13px] text-[var(--sc-danger)]"
          >
            {error}
          </div>
        )}

        <button type="button" disabled={busy} onClick={handleExport} className="sc-btn sc-btn-secondary mt-4 w-full">
          <Download className="h-4 w-4" aria-hidden="true" />
          Export my data (JSON)
        </button>

        <form onSubmit={handleDelete} className="mt-5 space-y-2.5 border-t border-[var(--sc-border)] pt-4">
          <label htmlFor="delete-account-password" className="sc-label text-[var(--sc-danger)]">
            Delete account permanently (confirm password)
          </label>
          <div className="relative">
            <input
              id="delete-account-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter current password"
              className="sc-input !pr-11"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[5px] text-[var(--sc-muted)] transition hover:bg-[var(--sc-inset)] hover:text-[var(--sc-ink)]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <button type="submit" disabled={busy} className="sc-btn sc-btn-danger-solid w-full">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete my account
          </button>
        </form>
      </div>
    </div>
  );
}
