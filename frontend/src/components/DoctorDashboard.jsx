import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  Flame,
  Paperclip,
  PauseCircle,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";

const EMPTY_MED_ROW = () => ({
  medicine_id: "",
  dosage: "1 tablet",
  morning: true,
  afternoon: false,
  night: true,
  meal_rule: "after_food",
  duration_days: 5,
});

export default function DoctorDashboard() {
  const [queueData, setQueueData] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [queueSearch, setQueueSearch] = useState("");
  const [availForm, setAvailForm] = useState({
    available_until: "21:30",
    max_patients: 20,
    avg_consult_mins: 10,
    advance_fee: 150,
    emergency_slots: 3,
    emergency_fee: 350,
    is_open: true,
  });

  const [selectedAptId, setSelectedAptId] = useState("");
  const [advice, setAdvice] = useState("");
  const [dietPlan, setDietPlan] = useState("");
  const [attachmentNote, setAttachmentNote] = useState("");
  const [attachmentDataUrl, setAttachmentDataUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [items, setItems] = useState([EMPTY_MED_ROW()]);
  const [safety, setSafety] = useState({ allergy_warnings: [], duplicate_warnings: [], has_warnings: false });

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadDoctorData(syncAvail = false) {
    try {
      const [qRes, mRes] = await Promise.all([api.getDoctorQueue(), api.getMedicines()]);
      setQueueData(qRes);
      setMedicines(mRes.medicines || []);

      if (syncAvail && qRes.availability) {
        setAvailForm({
          available_until: qRes.availability.available_until || "21:30",
          max_patients: qRes.availability.max_patients || 20,
          avg_consult_mins: qRes.availability.avg_consult_mins || 10,
          advance_fee: qRes.availability.advance_fee ?? 150,
          emergency_slots: qRes.availability.emergency_slots ?? 3,
          emergency_fee: qRes.availability.emergency_fee ?? 350,
          is_open: qRes.availability.is_open !== 0,
        });
      }

      if (!selectedAptId && qRes.queue?.length) {
        const active =
          qRes.queue.find((q) => q.status === "in_consultation") ||
          qRes.queue.find((q) => q.status === "waiting" || q.status === "booked");
        if (active) setSelectedAptId(String(active.id));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDoctorData(true);
    const timer = setInterval(() => loadDoctorData(false), 5000);
    return () => clearInterval(timer);
  }, []);

  const selectedMedIds = useMemo(
    () => items.map((i) => Number(i.medicine_id)).filter((id) => id > 0),
    [items]
  );

  useEffect(() => {
    let ignore = false;
    async function runSafetyCheck() {
      if (!selectedAptId || !selectedMedIds.length) {
        setSafety({ allergy_warnings: [], duplicate_warnings: [], has_warnings: false });
        return;
      }
      try {
        const res = await api.checkPrescriptionSafety(Number(selectedAptId), selectedMedIds);
        if (!ignore) setSafety(res);
      } catch {
        // Ignore transient safety check errors
      }
    }
    runSafetyCheck();
    return () => {
      ignore = true;
    };
  }, [selectedAptId, selectedMedIds]);

  async function handleSaveAvailability(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.updateAvailability({
        available_until: availForm.available_until,
        max_patients: Number(availForm.max_patients),
        avg_consult_mins: Number(availForm.avg_consult_mins),
        advance_fee: Number(availForm.advance_fee),
        emergency_slots: Number(availForm.emergency_slots),
        emergency_fee: Number(availForm.emergency_fee),
        is_open: availForm.is_open,
      });
      setNotice("Daily shift, normal slots, and emergency slots updated.");
      await loadDoctorData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseDay() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api.closeDoctorDay();
      setNotice(`${res.message} (${res.refund_flagged_count} booking(s) flagged).`);
      await loadDoctorData(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleQueueAction(appointmentId, action) {
    setError("");
    setNotice("");
    try {
      const res = await api.queueAction(appointmentId, action);
      setNotice(res.message);
      if (action === "start") {
        setSelectedAptId(String(appointmentId));
      }
      await loadDoctorData(false);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleAttachmentChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowedTypes.includes(file.type)) {
      setError("Only PNG, JPEG, WEBP images or PDF files are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Attachment must be 2 MB or smaller.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentDataUrl(String(reader.result || ""));
      setAttachmentName(file.name);
      setError("");
    };
    reader.readAsDataURL(file);
  }

  async function handlePublishPrescription(e) {
    e.preventDefault();
    if (!selectedAptId) {
      setError("Please select a patient appointment first.");
      return;
    }
    const validItems = items.filter((i) => Number(i.medicine_id) > 0);
    if (!validItems.length) {
      setError("Add at least one medicine to publish the digital prescription.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.createPrescription({
        appointment_id: Number(selectedAptId),
        doctor_advice: advice,
        diet_plan: dietPlan,
        attachment_note: attachmentNote,
        attachment_data_url: attachmentDataUrl || null,
        items: validItems.map((i) => ({
          ...i,
          medicine_id: Number(i.medicine_id),
          duration_days: Number(i.duration_days),
        })),
      });
      setNotice("Digital prescription published and consultation marked complete!");
      setAdvice("");
      setDietPlan("");
      setAttachmentNote("");
      setAttachmentDataUrl("");
      setAttachmentName("");
      setItems([EMPTY_MED_ROW()]);
      await loadDoctorData(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const stats = queueData?.stats || {};
  const queue = queueData?.queue || [];
  const filteredQueue = queue.filter((apt) => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      apt.patient_name.toLowerCase().includes(q) ||
      apt.token_number.toLowerCase().includes(q) ||
      (apt.patient_code || "").toLowerCase().includes(q)
    );
  });
  const selectedAppointment = queue.find((q) => String(q.id) === String(selectedAptId));

  const nowServing = queue.find((q) => q.status === "in_consultation");

  return (
    <div className="sc-wrap space-y-6 py-6">
      {notice && (
        <div
          role="status"
          className="rounded-[8px] border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--sc-ok)]"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--sc-danger)]"
        >
          {error}
        </div>
      )}

      {/* Signature OPD Status Plaque + Hairline KPI Row */}
      <section className="sc-board sc-on-dark overflow-hidden" aria-label="Doctor shift summary">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--sc-shell-line)] px-5 py-4">
          <div>
            <h1 className="text-[13px] font-medium text-[var(--sc-shell-muted)]">Doctor queue desk</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="sc-mono rounded-[5px] bg-white/15 px-2.5 py-1 text-[17px] font-semibold text-white">
                {nowServing ? nowServing.token_number : "Idle"}
              </span>
              <span className="text-[15px] font-medium text-[var(--sc-shell-ink)]">
                {nowServing ? `In consultation: ${nowServing.patient_name}` : "No patient currently in consultation"}
              </span>
            </div>
          </div>
          <span className="sc-mono rounded-[5px] border border-[var(--sc-shell-line)] bg-white/10 px-3 py-1.5 text-[12px] text-[var(--sc-shell-ink)]">
            {availForm.is_open ? `Open until ${availForm.available_until}` : "Bookings closed"}
          </span>
        </div>

        <dl className="grid grid-cols-2 divide-x divide-y divide-[var(--sc-shell-line)] lg:grid-cols-4 lg:divide-y-0">
          <div className="px-5 py-4">
            <dt className="text-[12px] text-[var(--sc-shell-muted)]">Booked today</dt>
            <dd className="sc-mono mt-1 text-[24px] font-semibold text-white">{stats.booked_count ?? 0}</dd>
            <div className="sc-mono mt-0.5 text-[12px] text-[var(--sc-shell-muted)]">
              N {stats.normal_booked_count ?? 0}/{availForm.max_patients} · E {stats.emergency_booked_count ?? 0}/
              {availForm.emergency_slots}
            </div>
          </div>
          <div className="px-5 py-4">
            <dt className="text-[12px] text-[var(--sc-shell-muted)]">Waiting</dt>
            <dd className="sc-mono mt-1 text-[24px] font-semibold text-white">{stats.waiting_count ?? 0}</dd>
            <div className="mt-0.5 text-[12px] text-[var(--sc-shell-muted)]">
              In consult: <span className="sc-mono">{stats.in_consultation_count ?? 0}</span>
            </div>
          </div>
          <div className="px-5 py-4">
            <dt className="text-[12px] text-[var(--sc-shell-muted)]">Completed</dt>
            <dd className="sc-mono mt-1 text-[24px] font-semibold text-[#98e0b7]">{stats.completed_count ?? 0}</dd>
            <div className="mt-0.5 text-[12px] text-[var(--sc-shell-muted)]">Digital Rx issued</div>
          </div>
          <div className="px-5 py-4">
            <dt className="text-[12px] text-[var(--sc-shell-muted)]">Rolling avg pace</dt>
            <dd className="sc-mono mt-1 text-[24px] font-semibold text-white">{stats.rolling_avg_mins ?? 10}m</dd>
            <div className="mt-0.5 text-[12px] text-[var(--sc-shell-muted)]">Calibrates patient ETA</div>
          </div>
        </dl>
      </section>

      {/* Availability & Shift Settings */}
      <section className="sc-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sc-border)] pb-3.5">
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--sc-ink)]">
            <Clock className="h-4 w-4 text-[var(--sc-accent)]" aria-hidden="true" />
            Today's shift, normal &amp; emergency slot settings
          </div>
          <button type="button" disabled={busy} onClick={handleCloseDay} className="sc-btn sc-btn-sm sc-btn-danger">
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Close day early
          </button>
        </div>

        <form onSubmit={handleSaveAvailability} className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="doc-until" className="sc-label">
              Available until
            </label>
            <input
              id="doc-until"
              type="time"
              value={availForm.available_until}
              onChange={(e) => setAvailForm({ ...availForm, available_until: e.target.value })}
              className="sc-input sc-mono"
            />
          </div>
          <div>
            <label htmlFor="doc-max" className="sc-label">
              Max normal patients
            </label>
            <input
              id="doc-max"
              type="number"
              min={1}
              max={200}
              value={availForm.max_patients}
              onChange={(e) => setAvailForm({ ...availForm, max_patients: e.target.value })}
              className="sc-input sc-mono"
            />
          </div>
          <div>
            <label htmlFor="doc-fee" className="sc-label">
              Normal advance fee (Rs.)
            </label>
            <input
              id="doc-fee"
              type="number"
              min={0}
              value={availForm.advance_fee}
              onChange={(e) => setAvailForm({ ...availForm, advance_fee: e.target.value })}
              className="sc-input sc-mono"
            />
          </div>
          <div>
            <label htmlFor="doc-avg" className="sc-label">
              Default consult (mins)
            </label>
            <input
              id="doc-avg"
              type="number"
              min={3}
              max={60}
              value={availForm.avg_consult_mins}
              onChange={(e) => setAvailForm({ ...availForm, avg_consult_mins: e.target.value })}
              className="sc-input sc-mono"
            />
          </div>

          <div>
            <label htmlFor="doc-emg-slots" className="sc-label text-[var(--sc-danger)]">
              Emergency slots reserved
            </label>
            <input
              id="doc-emg-slots"
              type="number"
              min={0}
              max={50}
              value={availForm.emergency_slots}
              onChange={(e) => setAvailForm({ ...availForm, emergency_slots: e.target.value })}
              className="sc-input sc-mono !border-[var(--sc-danger-border)] !bg-[var(--sc-danger-bg)]/45"
            />
          </div>
          <div>
            <label htmlFor="doc-emg-fee" className="sc-label text-[var(--sc-danger)]">
              Emergency fee (Rs.)
            </label>
            <input
              id="doc-emg-fee"
              type="number"
              min={0}
              value={availForm.emergency_fee}
              onChange={(e) => setAvailForm({ ...availForm, emergency_fee: e.target.value })}
              className="sc-input sc-mono !border-[var(--sc-danger-border)] !bg-[var(--sc-danger-bg)]/45"
            />
          </div>
          <div className="flex items-end">
            <label className="sc-inset flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 px-3 text-[13px] font-medium text-[var(--sc-ink)]">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#0b4a52]"
                checked={availForm.is_open}
                onChange={(e) => setAvailForm({ ...availForm, is_open: e.target.checked })}
              />
              Accepting bookings
            </label>
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busy} className="sc-btn sc-btn-primary w-full">
              Save daily schedule
            </button>
          </div>
        </form>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Queue Command Center */}
        <section className="sc-surface space-y-4 p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--sc-border)] pb-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--sc-ink)]">
              <Users className="h-4 w-4 text-[var(--sc-accent)]" aria-hidden="true" />
              <span>
                Patient queue (<span className="sc-mono">{filteredQueue.length}</span>)
              </span>
            </div>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--sc-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search patient queue"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder="Search name, token, or PAT-ID"
              className="sc-input !pl-9"
            />
          </div>

          <div className="space-y-3">
            {filteredQueue.map((apt) => {
              const isSelected = String(apt.id) === String(selectedAptId);
              const allergyText = apt.known_allergies || apt.profile_allergies;
              const statusBadge =
                apt.status === "in_consultation"
                  ? "sc-badge-ok"
                  : apt.status === "on_hold"
                    ? "sc-badge-warn"
                    : apt.status === "completed"
                      ? "sc-badge-neutral"
                      : apt.status === "cancelled"
                        ? "sc-badge-danger"
                        : "sc-badge-info";

              return (
                <article
                  key={apt.id}
                  onClick={() => setSelectedAptId(String(apt.id))}
                  className={`cursor-pointer rounded-[10px] border p-4 transition ${
                    isSelected
                      ? "border-[var(--sc-accent)] bg-[var(--sc-accent-tint)]/55"
                      : "border-[var(--sc-border)] bg-[var(--sc-surface)] hover:border-[var(--sc-border-strong)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`sc-mono rounded-[4px] px-2 py-0.5 text-[12px] font-semibold text-white ${
                            apt.booking_type === "emergency" ? "bg-[var(--sc-danger)]" : "bg-[var(--sc-shell)]"
                          }`}
                        >
                          {apt.token_number}
                        </span>
                        <span className="text-[14px] font-semibold text-[var(--sc-ink)]">{apt.patient_name}</span>
                        {apt.is_priority === 1 && (
                          <span className="sc-badge sc-badge-danger">
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            {apt.booking_type === "emergency" ? "Emergency" : "Priority"}
                          </span>
                        )}
                      </div>
                      <p className="sc-mono mt-1 text-[12px] text-[var(--sc-muted)]">
                        {apt.patient_code} · {apt.slot_time} · Rs. {apt.advance_paid}
                      </p>
                    </div>
                    <span className={`sc-badge capitalize ${statusBadge}`}>{apt.status.replace("_", " ")}</span>
                  </div>

                  {apt.symptoms && (
                    <div className="mt-2.5 rounded-[8px] border border-[var(--sc-border)] bg-[var(--sc-bg)] p-2.5 text-[13px] text-[var(--sc-ink)]">
                      <div>
                        <strong>Intake:</strong> {apt.symptoms} ({apt.duration})
                      </div>
                      {apt.vitals_note && <div className="mt-0.5 text-[var(--sc-muted)]">Vitals: {apt.vitals_note}</div>}
                      {allergyText && (
                        <div className="mt-1 font-semibold text-[var(--sc-danger)]">Allergies: {allergyText}</div>
                      )}
                    </div>
                  )}

                  {apt.prescription_id && (
                    <div className="mt-2 text-[12px] font-semibold text-[var(--sc-ok)]">
                      Digital Rx #{apt.prescription_id} published
                    </div>
                  )}

                  {apt.status !== "completed" && apt.status !== "cancelled" && (
                    <div className="mt-3 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "start")}
                          className="sc-btn sc-btn-sm sc-btn-primary"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" /> Call in
                        </button>
                      )}
                      {apt.status !== "on_hold" && apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "hold")}
                          className="sc-btn sc-btn-sm border border-[var(--sc-warn-border)] bg-[var(--sc-warn-bg)] text-[var(--sc-warn)] hover:bg-[#f2e2c2]"
                        >
                          <PauseCircle className="h-3 w-3" aria-hidden="true" /> Hold (+2)
                        </button>
                      )}
                      {apt.is_priority !== 1 && apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "priority")}
                          className="sc-btn sc-btn-sm sc-btn-danger"
                        >
                          <Flame className="h-3 w-3" aria-hidden="true" /> Priority
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQueueAction(apt.id, "complete")}
                        className="sc-btn sc-btn-sm sc-btn-secondary"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Complete
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {!filteredQueue.length && (
              <p className="text-[13px] text-[var(--sc-muted)]">No matching patients in today's queue.</p>
            )}
          </div>
        </section>

        {/* Digital Prescription Builder */}
        <section className="sc-surface p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sc-border)] pb-3">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--sc-ink)]">
              <FilePlus2 className="h-4 w-4 text-[var(--sc-accent)]" aria-hidden="true" />
              Digital prescription uploader
            </div>
            {selectedAppointment && (
              <span className="sc-badge sc-badge-info">
                Rx for {selectedAppointment.token_number} · {selectedAppointment.patient_name}
              </span>
            )}
          </div>

          {safety.has_warnings && (
            <div className="mt-4 space-y-1.5 rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] p-3.5 text-[13px] text-[var(--sc-danger)]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Clinical safety alert
              </div>
              {safety.allergy_warnings.map((w, idx) => (
                <div key={`a-${idx}`}>· {w}</div>
              ))}
              {safety.duplicate_warnings.map((w, idx) => (
                <div key={`d-${idx}`}>· {w}</div>
              ))}
            </div>
          )}

          <form onSubmit={handlePublishPrescription} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rx-advice" className="sc-label">
                  Doctor advice
                </label>
                <textarea
                  id="rx-advice"
                  required
                  rows={3}
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  placeholder="Diagnosis notes, rest instructions, warning signs"
                  className="sc-input"
                />
              </div>
              <div>
                <label htmlFor="rx-diet" className="sc-label">
                  Diet plan
                </label>
                <textarea
                  id="rx-diet"
                  required
                  rows={3}
                  value={dietPlan}
                  onChange={(e) => setDietPlan(e.target.value)}
                  placeholder="Warm fluids, light meals, foods to avoid"
                  className="sc-input"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rx-note" className="sc-label">
                  Clinical or lab note (optional)
                </label>
                <input
                  id="rx-note"
                  value={attachmentNote}
                  onChange={(e) => setAttachmentNote(e.target.value)}
                  placeholder="CBC test advised if fever persists"
                  className="sc-input"
                />
              </div>

              <div>
                <label className="sc-label">Scanned Rx or lab report (PNG/JPG/WEBP/PDF, max 2 MB)</label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sc-btn sc-btn-secondary cursor-pointer">
                    <Paperclip className="h-4 w-4" aria-hidden="true" />
                    <span className="max-w-[180px] truncate">{attachmentName || "Choose file"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={handleAttachmentChange}
                      className="hidden"
                    />
                  </label>
                  {attachmentDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentDataUrl("");
                        setAttachmentName("");
                      }}
                      className="sc-btn sc-btn-sm sc-btn-danger"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {attachmentDataUrl && attachmentDataUrl.startsWith("data:image/") && (
              <img
                src={attachmentDataUrl}
                alt="Attachment preview"
                className="max-h-32 rounded-[8px] border border-[var(--sc-border)] bg-white object-contain"
              />
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[var(--sc-ink)]">Medicines &amp; timings</span>
                <button
                  type="button"
                  onClick={() => setItems([...items, EMPTY_MED_ROW()])}
                  className="sc-btn sc-btn-sm sc-btn-secondary"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add medicine
                </button>
              </div>

              {items.map((row, idx) => (
                <div key={idx} className="sc-inset space-y-2.5 p-3.5">
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <select
                        required
                        aria-label={`Medicine ${idx + 1}`}
                        value={row.medicine_id}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].medicine_id = e.target.value;
                          setItems(next);
                        }}
                        className="sc-input !min-h-[40px] !text-[13px]"
                      >
                        <option value="">Select medicine...</option>
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.brand_name} ({m.composition})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        required
                        aria-label={`Dosage for medicine ${idx + 1}`}
                        value={row.dosage}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].dosage = e.target.value;
                          setItems(next);
                        }}
                        placeholder="1 tablet"
                        className="sc-input !min-h-[40px] !text-[13px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        aria-label={`Duration in days for medicine ${idx + 1}`}
                        min={1}
                        max={90}
                        value={row.duration_days}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].duration_days = e.target.value;
                          setItems(next);
                        }}
                        className="sc-input sc-mono !min-h-[40px] !text-[13px]"
                        title="Days"
                      />
                    </div>
                    <div className="flex items-center justify-end sm:col-span-1">
                      {items.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove medicine ${idx + 1}`}
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[var(--sc-danger)] hover:bg-[var(--sc-danger-bg)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="flex flex-wrap items-center gap-3.5">
                      {["morning", "afternoon", "night"].map((slot) => (
                        <label key={slot} className="inline-flex cursor-pointer items-center gap-1.5 capitalize">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#0b4a52]"
                            checked={row[slot]}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx][slot] = e.target.checked;
                              setItems(next);
                            }}
                          />
                          {slot}
                        </label>
                      ))}
                    </div>

                    <select
                      aria-label={`Meal rule for medicine ${idx + 1}`}
                      value={row.meal_rule}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].meal_rule = e.target.value;
                        setItems(next);
                      }}
                      className="sc-input !min-h-[36px] !w-auto !py-1 !text-[13px]"
                    >
                      <option value="after_food">After food</option>
                      <option value="before_food">Before food</option>
                      <option value="anytime">Anytime</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <button type="submit" disabled={busy || !selectedAptId} className="sc-btn sc-btn-primary w-full">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              {busy ? "Publishing..." : "Publish prescription & complete visit"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
