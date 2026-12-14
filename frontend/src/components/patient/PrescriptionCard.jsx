import { Bell, Check, Download, FileText, FlaskConical, MapPin, ShieldAlert, Utensils } from "lucide-react";
import { downloadDataUrlAsBlob } from "../../utils/html";

export default function PrescriptionCard({
  rx,
  patientName,
  selectedCity,
  onTriggerReminder,
  onFindStore,
  onToggleDose,
  onOpenAlternatives,
  onError,
}) {
  async function handleDownloadPdf() {
    try {
      const { downloadPrescriptionPdf } = await import("../../utils/prescriptionPdf");
      await downloadPrescriptionPdf(rx, patientName);
    } catch (err) {
      onError?.(err.message || "Could not generate prescription PDF.");
    }
  }

  function handleDownloadAttachment() {
    try {
      downloadDataUrlAsBlob(rx.attachment_data_url, `SmartClinic_Attachment_Rx_${rx.id}`);
    } catch (err) {
      onError?.(err.message || "Could not download attachment.");
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
              Rx #{rx.id} • {rx.token_number}
            </span>
            <h3 className="text-base font-bold text-slate-900">{rx.doctor_name}</h3>
            {rx.doctor_city && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {rx.doctor_city}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Visit Date: {rx.visit_date} • {rx.doctor_specialty}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onTriggerReminder(rx)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Test Browser Reminder (One-Shot)
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF + QR
          </button>
          <button
            type="button"
            onClick={() => onFindStore(rx.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Find Store in {selectedCity === "All" ? "India" : selectedCity}
          </button>
        </div>
      </div>

      {rx.safety?.has_warnings && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Safety Note
          </div>
          {rx.safety.allergy_warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
          {rx.safety.duplicate_warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600">Doctor's Advice</div>
          <p className="mt-1 text-sm text-slate-800">{rx.doctor_advice}</p>
          {rx.attachment_note && <p className="mt-2 text-xs text-blue-700">Note: {rx.attachment_note}</p>}
        </div>
        <div className="rounded-xl bg-emerald-50/70 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
            <Utensils className="h-3.5 w-3.5" aria-hidden="true" /> Diet Plan to Follow
          </div>
          <p className="mt-1 text-sm text-slate-800">{rx.diet_plan}</p>
        </div>
      </div>

      {rx.attachment_data_url && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Attached Doctor Scan / Document
            </span>
            <button
              type="button"
              onClick={handleDownloadAttachment}
              className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Download Attachment
            </button>
          </div>
          {rx.attachment_data_url.startsWith("data:image/") && (
            <img
              src={rx.attachment_data_url}
              alt="Scanned prescription attachment"
              className="mt-3 max-h-48 rounded-lg border border-slate-200 object-contain"
            />
          )}
        </div>
      )}

      <div className="mt-5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Medicine Schedule &amp; Adherence Tracker
        </div>
        {rx.items.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">{item.brand_name}</span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                  {item.composition}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Dosage: <strong>{item.dosage}</strong> •{" "}
                <span className="capitalize">{item.meal_rule.replace("_", " ")}</span> • {item.duration_days} days
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["morning", "afternoon", "night"].map((slot) => {
                if (!item[slot]) return null;
                const taken = item.taken_today?.[slot];
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={taken}
                    onClick={() => onToggleDose(item.id, slot, taken)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold capitalize transition ${
                      taken
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {taken && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {slot}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onOpenAlternatives(item.medicine_id)}
                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                Alternatives
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
