import { useEffect, useState } from "react";
import { Download, ShieldCheck, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import { downloadJsonFile } from "../utils/html";
import { useToast } from "./ToastProvider";

export default function PrivacyModal({ open, user, onClose, onDeleted }) {
  const [password, setPassword] = useState("");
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="privacy-modal-title" className="text-base font-bold text-slate-900">
                Privacy &amp; Data Controls
              </h2>
              <p className="text-xs text-slate-500">DPDP Act 2023 • Notice {user.privacy_notice_version || "2026.1-dpdp"}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close privacy dialog"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
          Your profile, queue bookings, prescriptions, and payments are used solely to deliver SmartClinic healthcare
          workflows. You may export a copy of your records or permanently erase your account at any time.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleExport}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Export My Data (JSON)
        </button>

        <form onSubmit={handleDelete} className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
          <div className="text-xs font-bold text-rose-700">Delete Account (Permanent)</div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Confirm with your password"
            aria-label="Confirm password to delete account"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Permanently Delete My Account
          </button>
        </form>
      </div>
    </div>
  );
}
