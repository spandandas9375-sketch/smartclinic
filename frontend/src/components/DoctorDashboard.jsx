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

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">Booked Today</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">{stats.booked_count ?? 0}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            Normal: {stats.normal_booked_count ?? 0}/{availForm.max_patients} • Emergency:{" "}
            {stats.emergency_booked_count ?? 0}/{availForm.emergency_slots}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">Waiting in Queue</div>
          <div className="mt-1.5 text-2xl font-bold text-blue-600">{stats.waiting_count ?? 0}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            In consultation: {stats.in_consultation_count ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">Completed</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-600">{stats.completed_count ?? 0}</div>
          <div className="mt-0.5 text-xs text-slate-500">Digital Rx issued</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">Rolling Avg Pace</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">{stats.rolling_avg_mins ?? 10} mins</div>
          <div className="mt-0.5 text-xs text-slate-500">Auto-calibrates patient ETA</div>
        </div>
      </div>

      {/* Availability & Shift Settings (Normal + Emergency Slots) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Clock className="h-4 w-4 text-blue-600" />
            Today's Shift, Normal &amp; Emergency Slot Controls
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleCloseDay}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <XCircle className="h-3.5 w-3.5" />
            Close Day Early (Flag Refunds)
          </button>
        </div>

        <form onSubmit={handleSaveAvailability} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Available Until</label>
            <input
              type="time"
              value={availForm.available_until}
              onChange={(e) => setAvailForm({ ...availForm, available_until: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Max Normal Patients</label>
            <input
              type="number"
              min={1}
              max={200}
              value={availForm.max_patients}
              onChange={(e) => setAvailForm({ ...availForm, max_patients: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Normal Advance Fee (Rs.)</label>
            <input
              type="number"
              min={0}
              value={availForm.advance_fee}
              onChange={(e) => setAvailForm({ ...availForm, advance_fee: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Default Consult (mins)</label>
            <input
              type="number"
              min={3}
              max={60}
              value={availForm.avg_consult_mins}
              onChange={(e) => setAvailForm({ ...availForm, avg_consult_mins: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-rose-700">Emergency Slots Reserved</label>
            <input
              type="number"
              min={0}
              max={50}
              value={availForm.emergency_slots}
              onChange={(e) => setAvailForm({ ...availForm, emergency_slots: e.target.value })}
              className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-rose-700">Emergency Priority Fee (Rs.)</label>
            <input
              type="number"
              min={0}
              value={availForm.emergency_fee}
              onChange={(e) => setAvailForm({ ...availForm, emergency_fee: e.target.value })}
              className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={availForm.is_open}
                onChange={(e) => setAvailForm({ ...availForm, is_open: e.target.checked })}
              />
              Accepting Bookings
            </label>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Save Schedule &amp; Emergency Slots
            </button>
          </div>
        </form>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Queue Command Center */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-blue-600" />
              Live Patient Queue ({filteredQueue.length})
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder="Search patient by name, token, or PAT-ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          <div className="space-y-3">
            {filteredQueue.map((apt) => {
              const isSelected = String(apt.id) === String(selectedAptId);
              const allergyText = apt.known_allergies || apt.profile_allergies;
              return (
                <div
                  key={apt.id}
                  onClick={() => setSelectedAptId(String(apt.id))}
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    isSelected ? "border-blue-500 bg-blue-50/40" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-xs font-bold text-white ${
                            apt.booking_type === "emergency" ? "bg-rose-600" : "bg-slate-900"
                          }`}
                        >
                          {apt.token_number}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{apt.patient_name}</span>
                        {apt.is_priority === 1 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            <Flame className="h-3 w-3" />{" "}
                            {apt.booking_type === "emergency" ? "EMERGENCY" : "PRIORITY"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {apt.patient_code} • Slot {apt.slot_time} • Paid Rs. {apt.advance_paid}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                        apt.status === "in_consultation"
                          ? "bg-emerald-100 text-emerald-800"
                          : apt.status === "on_hold"
                            ? "bg-amber-100 text-amber-800"
                            : apt.status === "completed"
                              ? "bg-slate-100 text-slate-700"
                              : apt.status === "cancelled"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {apt.status.replace("_", " ")}
                    </span>
                  </div>

                  {apt.symptoms && (
                    <div className="mt-2.5 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                      <div>
                        <strong>Intake:</strong> {apt.symptoms} ({apt.duration})
                      </div>
                      {apt.vitals_note && <div>Vitals: {apt.vitals_note}</div>}
                      {allergyText && (
                        <div className="mt-1 font-semibold text-rose-700">Allergies: {allergyText}</div>
                      )}
                    </div>
                  )}

                  {apt.prescription_id && (
                    <div className="mt-2 text-[11px] font-semibold text-emerald-700">
                      ✓ Digital Rx #{apt.prescription_id} published
                    </div>
                  )}

                  {apt.status !== "completed" && apt.status !== "cancelled" && (
                    <div className="mt-3 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "start")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Play className="h-3 w-3" /> Call In
                        </button>
                      )}
                      {apt.status !== "on_hold" && apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "hold")}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
                        >
                          <PauseCircle className="h-3 w-3" /> Hold (+2)
                        </button>
                      )}
                      {apt.is_priority !== 1 && apt.status !== "in_consultation" && (
                        <button
                          type="button"
                          onClick={() => handleQueueAction(apt.id, "priority")}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-200"
                        >
                          <Flame className="h-3 w-3" /> Priority
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQueueAction(apt.id, "complete")}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Complete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {!filteredQueue.length && (
              <p className="text-xs text-slate-500">No matching patients in today's queue.</p>
            )}
          </div>
        </section>

        {/* Digital Prescription Builder */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FilePlus2 className="h-4 w-4 text-blue-600" />
              Digital Prescription Uploader
            </div>
            {selectedAppointment && (
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                Writing Rx for {selectedAppointment.token_number} ({selectedAppointment.patient_name})
              </span>
            )}
          </div>

          {safety.has_warnings && (
            <div className="mt-4 space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4" />
                Clinical Safety Guardrail Triggered
              </div>
              {safety.allergy_warnings.map((w, idx) => (
                <div key={`a-${idx}`}>• {w}</div>
              ))}
              {safety.duplicate_warnings.map((w, idx) => (
                <div key={`d-${idx}`}>• {w}</div>
              ))}
            </div>
          )}

          <form onSubmit={handlePublishPrescription} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Doctor's Advice</label>
                <textarea
                  required
                  rows={3}
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  placeholder="Diagnosis notes, rest instructions, warning signs..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Diet to Follow</label>
                <textarea
                  required
                  rows={3}
                  value={dietPlan}
                  onChange={(e) => setDietPlan(e.target.value)}
                  placeholder="Warm fluids, light meals, foods to avoid..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Clinical / Lab Note (optional)
                </label>
                <input
                  value={attachmentNote}
                  onChange={(e) => setAttachmentNote(e.target.value)}
                  placeholder="e.g., CBC test advised if fever persists"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Upload Scanned Rx / Lab Report (Image or PDF, max 2 MB)
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Paperclip className="h-3.5 w-3.5" />
                    {attachmentName || "Choose File"}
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
                      className="text-xs font-semibold text-rose-600 hover:underline"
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
                className="max-h-32 rounded-xl border border-slate-200 object-contain"
              />
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Medicines &amp; Timings
                </span>
                <button
                  type="button"
                  onClick={() => setItems([...items, EMPTY_MED_ROW()])}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Medicine
                </button>
              </div>

              {items.map((row, idx) => (
                <div key={idx} className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <select
                        required
                        value={row.medicine_id}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].medicine_id = e.target.value;
                          setItems(next);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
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
                        value={row.dosage}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].dosage = e.target.value;
                          setItems(next);
                        }}
                        placeholder="Dosage (1 tab)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={row.duration_days}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].duration_days = e.target.value;
                          setItems(next);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                        title="Days"
                      />
                    </div>
                    <div className="flex items-center justify-end sm:col-span-1">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      {["morning", "afternoon", "night"].map((slot) => (
                        <label key={slot} className="inline-flex cursor-pointer items-center gap-1 capitalize">
                          <input
                            type="checkbox"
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
                      value={row.meal_rule}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].meal_rule = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="after_food">After Food</option>
                      <option value="before_food">Before Food</option>
                      <option value="anytime">Anytime</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy || !selectedAptId}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <ClipboardCheck className="h-4 w-4" />
              {busy ? "Publishing..." : "Publish Digital Prescription & Complete Consultation"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
