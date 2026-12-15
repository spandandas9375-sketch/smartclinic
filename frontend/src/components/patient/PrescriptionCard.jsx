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
    <article className="sc-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sc-border)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="sc-mono rounded-[5px] bg-[var(--sc-shell)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--sc-shell-ink)]">
              Rx #{rx.id} · {rx.token_number}
            </span>
            <h3 className="text-[18px] font-semibold text-[var(--sc-ink)]">{rx.doctor_name}</h3>
            {rx.doctor_city && <span className="sc-badge sc-badge-neutral">{rx.doctor_city}</span>}
          </div>
          <p className="mt-1 text-[13px] text-[var(--sc-muted)]">
            Visit <span className="sc-mono">{rx.visit_date}</span> · {rx.doctor_specialty}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onTriggerReminder(rx)} className="sc-btn sc-btn-sm sc-btn-secondary">
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Test browser reminder
          </button>
          <button type="button" onClick={handleDownloadPdf} className="sc-btn sc-btn-sm sc-btn-secondary">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF + QR
          </button>
          <button type="button" onClick={() => onFindStore(rx.id)} className="sc-btn sc-btn-sm sc-btn-primary">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Find store in {selectedCity === "All" ? "India" : selectedCity}
          </button>
        </div>
      </div>

      {rx.safety?.has_warnings && (
        <div className="mt-4 rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] p-3.5 text-[13px] text-[var(--sc-danger)]">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            Safety alert
          </div>
          {rx.safety.allergy_warnings.map((w, i) => (
            <div key={i} className="mt-1">
              · {w}
            </div>
          ))}
          {rx.safety.duplicate_warnings.map((w, i) => (
            <div key={i} className="mt-1">
              · {w}
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="rounded-[10px] border border-[var(--sc-border)] bg-[var(--sc-bg)] p-4">
          <h4 className="text-[13px] font-semibold text-[var(--sc-ink)]">Doctor advice</h4>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-[var(--sc-ink)]">{rx.doctor_advice}</p>
          {rx.attachment_note && (
            <p className="mt-2 text-[13px] text-[var(--sc-info)]">Note: {rx.attachment_note}</p>
          )}
        </div>
        <div className="rounded-[10px] border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] p-4">
          <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sc-ok)]">
            <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
            Diet plan
          </h4>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-[var(--sc-ink)]">{rx.diet_plan}</p>
        </div>
      </div>

      {rx.attachment_data_url && (
        <div className="sc-inset mt-4 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--sc-ink)]">
              <FileText className="h-4 w-4 text-[var(--sc-accent)]" aria-hidden="true" />
              Attached doctor scan or lab report
            </span>
            <button type="button" onClick={handleDownloadAttachment} className="sc-btn sc-btn-sm sc-btn-primary">
              Download attachment
            </button>
          </div>
          {rx.attachment_data_url.startsWith("data:image/") && (
            <img
              src={rx.attachment_data_url}
              alt="Scanned prescription attachment"
              className="mt-3 max-h-48 rounded-[6px] border border-[var(--sc-border)] bg-white object-contain"
            />
          )}
        </div>
      )}

      <div className="mt-6">
        <h4 className="text-[13px] font-semibold text-[var(--sc-ink)]">Medicine schedule &amp; daily adherence</h4>
        <div className="mt-2.5 divide-y divide-[var(--sc-border)] rounded-[10px] border border-[var(--sc-border)]">
          {rx.items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 bg-[var(--sc-surface)] p-4 first:rounded-t-[10px] last:rounded-b-[10px]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold text-[var(--sc-ink)]">{item.brand_name}</span>
                  <span className="sc-badge sc-badge-info">{item.composition}</span>
                </div>
                <div className="mt-1 text-[13px] text-[var(--sc-muted)]">
                  Dosage: <strong className="text-[var(--sc-ink)]">{item.dosage}</strong> ·{" "}
                  <span className="capitalize">{item.meal_rule.replace("_", " ")}</span> ·{" "}
                  <span className="sc-mono">{item.duration_days}</span> days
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
                      className={`sc-btn sc-btn-sm capitalize ${
                        taken
                          ? "border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] text-[var(--sc-ok)]"
                          : "sc-btn-secondary"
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
                  className="sc-btn sc-btn-sm border border-[var(--sc-info-border)] bg-[var(--sc-info-bg)] text-[var(--sc-info)] hover:bg-[#d5e7ee]"
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  Alternatives
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
