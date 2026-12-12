import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Check,
  Clock,
  Download,
  FileText,
  Flame,
  FlaskConical,
  Globe2,
  IndianRupee,
  LocateFixed,
  MapPin,
  Pill,
  Search,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Utensils,
} from "lucide-react";
import { api } from "../api/client";
import { downloadPrescriptionPdf } from "../utils/prescriptionPdf";
import StoreMap from "./StoreMap";

const FALLBACK_CITY = {
  name: "Bhubaneswar",
  state: "Odisha",
  latitude: 20.2961,
  longitude: 85.8245,
  areas: [
    { label: "Saheed Nagar / Janpath", lat: 20.2915, lng: 85.8435 },
    { label: "Jayadev Vihar / IRC Village", lat: 20.298, lng: 85.8215 },
  ],
};

export default function PatientDashboard({ user, onUserUpdated }) {
  const [tab, setTab] = useState("book");
  const [cities, setCities] = useState([FALLBACK_CITY]);
  const [selectedCity, setSelectedCity] = useState(user.city || "All");
  const [doctorSearch, setDoctorSearch] = useState("");
  const [totalDoctorsIndia, setTotalDoctorsIndia] = useState(0);
  const [patientLoc, setPatientLoc] = useState({
    label: "Saheed Nagar / Janpath",
    lat: FALLBACK_CITY.latitude,
    lng: FALLBACK_CITY.longitude,
  });
  const [gpsStatus, setGpsStatus] = useState("");

  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [reservations, setReservations] = useState([]);

  // Booking drawer state
  const [bookingDoc, setBookingDoc] = useState(null);
  const [bookingType, setBookingType] = useState("normal");
  const [bookDate, setBookDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotTime, setSlotTime] = useState("11:30");
  const [paymentMethod, setPaymentMethod] = useState("UPI Demo");
  const [symptoms, setSymptoms] = useState("");
  const [duration, setDuration] = useState("2 days");
  const [knownAllergies, setKnownAllergies] = useState(user.allergies || "");
  const [vitalsNote, setVitalsNote] = useState("");

  // Alternatives modal state
  const [altModal, setAltModal] = useState(null);

  // Store recommendation & map state
  const [selectedRxId, setSelectedRxId] = useState("");
  const [storeResults, setStoreResults] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getCities()
      .then((res) => {
        if (res.cities?.length) {
          setCities(res.cities);
          const initialName = user.city || "All";
          setSelectedCity(initialName);
          const matchCity = res.cities.find((c) => c.name === initialName) || res.cities[0];
          const firstArea = matchCity.areas?.[0];
          setPatientLoc({
            label: firstArea?.label || matchCity.name,
            lat: firstArea?.lat ?? matchCity.latitude,
            lng: firstArea?.lng ?? matchCity.longitude,
          });
        }
      })
      .catch(() => {});
  }, [user.city]);

  async function refreshPatientData(cityFilter = selectedCity, docQuery = doctorSearch) {
    try {
      const [docRes, aptRes, rxRes, resRes] = await Promise.all([
        api.getDoctors(bookDate, cityFilter, docQuery),
        api.getMyAppointments(),
        api.getMyPrescriptions(),
        api.getMyReservations(),
      ]);
      setDoctors(docRes.doctors || []);
      setTotalDoctorsIndia(docRes.total_doctors_india ?? (docRes.doctors?.length || 0));
      setAppointments(aptRes.appointments || []);
      const rxList = rxRes.prescriptions || [];
      setPrescriptions(rxList);
      setReservations(resRes.reservations || []);
      if (!selectedRxId && rxList.length) {
        setSelectedRxId(String(rxList[0].id));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refreshPatientData(selectedCity, doctorSearch);
    const poll = setInterval(() => refreshPatientData(selectedCity, doctorSearch), 4000);
    return () => clearInterval(poll);
  }, [bookDate, selectedCity, doctorSearch]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (tab === "map" && selectedRxId) {
      fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity);
    }
  }, [tab, selectedRxId, patientLoc, selectedCity]);

  async function handleCityChange(nextCity) {
    setSelectedCity(nextCity);
    setBookingDoc(null);
    setGpsStatus("");
    if (nextCity !== "All") {
      const cityObj = cities.find((c) => c.name === nextCity);
      if (cityObj) {
        const area = cityObj.areas?.[0];
        setPatientLoc({
          label: area?.label || cityObj.name,
          lat: area?.lat ?? cityObj.latitude,
          lng: area?.lng ?? cityObj.longitude,
        });
      }
    }
    try {
      const res = await api.updateCity(nextCity);
      if (res.user) onUserUpdated?.(res.user);
    } catch {
      // Keep local filter working even if profile persistence fails
    }
  }

  function handleUseCurrentGps() {
    if (!navigator.geolocation) {
      setError("Browser geolocation is not supported on this device.");
      return;
    }
    setGpsStatus("Detecting your current GPS location...");
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        try {
          const res = await api.getCities(lat, lng);
          const nearest = res.nearest_city || "All";
          setSelectedCity("All");
          setPatientLoc({ label: `Current GPS (${lat}, ${lng})`, lat, lng });
          setGpsStatus(
            nearest && nearest !== "All"
              ? `GPS locked (${lat}, ${lng}) — nearest supported hub: ${nearest}`
              : `GPS locked (${lat}, ${lng})`
          );
        } catch {
          setSelectedCity("All");
          setPatientLoc({ label: `Current GPS (${lat}, ${lng})`, lat, lng });
          setGpsStatus(`GPS locked (${lat}, ${lng})`);
        }
      },
      (geoErr) => {
        setGpsStatus("");
        setError(`Location access unavailable (${geoErr.message}). Choose your city from the dropdown instead.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  async function fetchRecommendedStores(rxId, lat, lng, cityName) {
    try {
      const res = await api.recommendStores({
        prescription_id: rxId,
        latitude: lat,
        longitude: lng,
        city: cityName,
      });
      const list = res.stores || [];
      setStoreResults(list);
      const best = list.find((s) => s.is_best_choice) || list[0];
      if (best) setSelectedStoreId(best.store_id);
    } catch (err) {
      setError(err.message);
    }
  }

  function openBookingForm(doc, type) {
    setBookingDoc(doc);
    setBookingType(type);
    setError("");
  }

  async function handleBookSubmit(e) {
    e.preventDefault();
    if (!bookingDoc) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api.bookAppointment({
        doctor_id: bookingDoc.id,
        date: bookDate,
        slot_time: slotTime,
        booking_type: bookingType,
        payment_method: paymentMethod,
        symptoms,
        duration,
        known_allergies: knownAllergies,
        vitals_note: vitalsNote,
      });
      const label = res.booking_type === "emergency" ? "Emergency Priority" : "Normal";
      setNotice(
        `Booked (${label})! Token ${res.token_number} issued for ${res.doctor_name} (${res.doctor_city}). Advance Rs. ${res.advance_paid} paid.`
      );
      setBookingDoc(null);
      setSymptoms("");
      setVitalsNote("");
      await refreshPatientData(selectedCity);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDose(itemId, slot, currentlyTaken) {
    try {
      await api.markAdherence({ prescription_item_id: itemId, dose_slot: slot, taken: !currentlyTaken });
      await refreshPatientData(selectedCity);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleOpenAlternatives(medicineId) {
    setError("");
    try {
      const data = await api.getMedicineAlternatives(medicineId);
      setAltModal(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleTriggerReminder(rx) {
    const dueSummary = rx.items
      .map((i) => `${i.brand_name} (${i.dosage}, ${i.meal_rule.replace("_", " ")})`)
      .join(" • ");

    if (typeof Notification !== "undefined") {
      if (Notification.permission === "default") {
        await Notification.requestPermission();
      }
      if (Notification.permission === "granted") {
        new Notification("SmartClinic Medicine Reminder", { body: dueSummary });
      }
    }
    setNotice(`Medicine Reminder: ${dueSummary}`);
  }

  async function handleReserveStore(storeId) {
    if (!selectedRxId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api.reserveStore({
        store_id: storeId,
        prescription_id: Number(selectedRxId),
        latitude: patientLoc.lat,
        longitude: patientLoc.lng,
        city: selectedCity,
      });
      setNotice(`${res.message} at ${res.store_name} (Est. Rs. ${res.total_estimated_cost}).`);
      await Promise.all([
        refreshPatientData(selectedCity),
        fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity),
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelReservation(reservationId) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await api.cancelReservation(reservationId);
      setNotice(res.message);
      await Promise.all([
        refreshPatientData(selectedCity),
        selectedRxId
          ? fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity)
          : Promise.resolve(),
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function formatCountdown(expiresIso) {
    const diff = Math.max(0, Math.floor((new Date(expiresIso).getTime() - nowMs) / 1000));
    const mins = String(Math.floor(diff / 60)).padStart(2, "0");
    const secs = String(diff % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }

  const activeApt = appointments.find((a) =>
    ["booked", "waiting", "in_consultation", "on_hold"].includes(a.status)
  );
  const refundApt = appointments.find((a) => a.payment_status === "refund_eligible");
  const activeBookingFee = bookingDoc
    ? bookingType === "emergency"
      ? bookingDoc.emergency_fee
      : bookingDoc.advance_fee
    : 0;
  const activeCityObj = cities.find((c) => c.name === selectedCity);
  const areaPresets = activeCityObj?.areas || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Pan-India Current City Switcher */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Globe2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900">
                Your Current City in India:{" "}
                <span className="text-blue-600">{selectedCity === "All" ? "All India" : selectedCity}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {gpsStatus || "Select any Indian city below (saved to your profile) to check doctors & pharmacies"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCity}
              onChange={(e) => handleCityChange(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
            >
              <option value="All">All India ({totalDoctorsIndia || doctors.length} Doctors)</option>
              {cities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}, {c.state} ({c.doctor_count ?? 0} Dr • {c.store_count ?? 0} Stores)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleUseCurrentGps}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              Use My Current GPS
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
          {["All", "Bhubaneswar", "Bengaluru", "Delhi", "Mumbai", "Hyderabad", "Chennai", "Kolkata", "Pune", "Jaipur", "Kochi"].map(
            (cityChip) => {
              const active = selectedCity === cityChip;
              return (
                <button
                  key={cityChip}
                  type="button"
                  onClick={() => handleCityChange(cityChip)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {cityChip === "All" ? "All India" : cityChip}
                </button>
              );
            }
          )}
        </div>
      </div>

      {/* Live Queue Status Banner */}
      {activeApt && (
        <div
          className={`rounded-3xl p-5 text-white shadow-sm ${
            activeApt.booking_type === "emergency"
              ? "bg-gradient-to-r from-rose-600 to-orange-600"
              : "bg-gradient-to-r from-blue-600 to-indigo-700"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-white/85">
                Live Virtual Queue Tracker •{" "}
                {activeApt.booking_type === "emergency" ? "EMERGENCY PRIORITY" : "Regular Queue"} • Auto-Updates Every 4s
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <span className="rounded-xl bg-white/20 px-3 py-1 text-lg font-extrabold">
                  Token {activeApt.token_number}
                </span>
                <span className="text-base font-semibold">
                  {activeApt.doctor_name} ({activeApt.doctor_city}) • {activeApt.slot_time}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-center">
              <div className="rounded-2xl bg-white/15 px-4 py-2">
                <div className="text-[11px] text-white/80">Now Serving</div>
                <div className="text-base font-bold">{activeApt.now_serving_token || "Starting Soon"}</div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2">
                <div className="text-[11px] text-white/80">Ahead of You</div>
                <div className="text-base font-bold">{activeApt.patients_ahead}</div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2">
                <div className="text-[11px] text-white/80">Est. Wait Time</div>
                <div className="text-base font-bold">
                  {activeApt.status === "in_consultation"
                    ? "Your Turn Now!"
                    : `~${activeApt.estimated_wait_mins} mins`}
                </div>
              </div>
            </div>
          </div>

          {activeApt.status === "on_hold" && (
            <div className="mt-3 rounded-xl bg-amber-400/20 px-3 py-2 text-xs font-medium text-amber-100">
              You were marked absent/on hold and moved 2 slots back. Please check in at the clinic desk.
            </div>
          )}
        </div>
      )}

      {refundApt && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <strong>Advance Refund / Free Reschedule Notice:</strong> Your booking {refundApt.token_number} with{" "}
          {refundApt.doctor_name} was cancelled due to early shift closure. Advance fee Rs. {refundApt.advance_paid} is
          marked <strong>Refund Eligible</strong>.
        </div>
      )}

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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          {
            id: "book",
            label: `Doctors (${selectedCity === "All" ? "All India" : selectedCity}: ${doctors.length})`,
            icon: Stethoscope,
          },
          { id: "rx", label: `Prescriptions & Reminders (${prescriptions.length})`, icon: Pill },
          { id: "map", label: `Pharmacy Map (${selectedCity === "All" ? "Nearest India" : selectedCity})`, icon: MapPin },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Doctors & Booking */}
      {tab === "book" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">
              {selectedCity === "All" ? "Available Doctors Across India" : `Available Doctors in ${selectedCity}`}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor, specialty, or city..."
                  className="rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <span className="font-medium text-slate-600">Date:</span>
              <input
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={bookDate}
                onChange={(e) => setBookDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
              />
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {doctors.map((doc) => (
              <div key={doc.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{doc.full_name}</h3>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        {doc.unique_code}
                      </span>
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        {doc.city}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-blue-600">{doc.specialty}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      doc.is_open && (doc.slots_remaining > 0 || doc.emergency_slots_remaining > 0)
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {doc.is_open ? "Open" : "Closed"}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Until <strong className="text-slate-900">{doc.available_until}</strong>
                  </div>
                  <div>
                    Est. Wait: <strong className="text-slate-900">{doc.estimated_wait_mins} mins</strong>
                  </div>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-3.5 w-3.5 text-slate-400" />
                    Normal:{" "}
                    <strong className="text-slate-900">
                      {doc.slots_remaining}/{doc.max_patients} left (Rs. {doc.advance_fee})
                    </strong>
                  </div>
                  <div className="flex items-center gap-1 text-rose-700">
                    <Flame className="h-3.5 w-3.5 text-rose-500" />
                    Emergency:{" "}
                    <strong>
                      {doc.emergency_slots_remaining}/{doc.emergency_slots} left (Rs. {doc.emergency_fee})
                    </strong>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!doc.is_open || doc.slots_remaining <= 0}
                    onClick={() => openBookingForm(doc, "normal")}
                    className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    Book Normal (Rs. {doc.advance_fee})
                  </button>
                  <button
                    type="button"
                    disabled={!doc.is_open || doc.emergency_slots_remaining <= 0}
                    onClick={() => openBookingForm(doc, "emergency")}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Emergency Priority (Rs. {doc.emergency_fee})
                  </button>
                </div>
              </div>
            ))}

            {!doctors.length && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 md:col-span-2">
                No doctors registered in {selectedCity} yet. Switch to another Indian city or &ldquo;All India&rdquo;.
              </div>
            )}
          </div>

          {bookingDoc && (
            <form
              onSubmit={handleBookSubmit}
              className={`space-y-4 rounded-2xl border-2 bg-white p-6 shadow-sm ${
                bookingType === "emergency" ? "border-rose-300" : "border-blue-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Book {bookingType === "emergency" ? "Emergency Priority" : "Normal"} Slot — {bookingDoc.full_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    City: {bookingDoc.city} • Date: {bookDate} (Must be before {bookingDoc.available_until})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingType("normal")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      bookingType === "normal" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    Normal (Rs. {bookingDoc.advance_fee})
                  </button>
                  <button
                    type="button"
                    disabled={bookingDoc.emergency_slots_remaining <= 0}
                    onClick={() => setBookingType("emergency")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      bookingType === "emergency"
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 text-rose-700 disabled:opacity-40"
                    }`}
                  >
                    Emergency (Rs. {bookingDoc.emergency_fee})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingDoc(null)}
                    className="ml-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {bookingType === "emergency" && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                  <strong>Emergency Priority Queue:</strong> Issues an <code>E-xx</code> token and places you ahead of
                  regular waiting patients for urgent evaluation.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Preferred Time</label>
                  <input
                    type="time"
                    required
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Symptom Duration</label>
                  <input
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g., 2 days"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Advance Payment Mode (Rs. {activeBookingFee})
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="UPI Demo">UPI Instant (Demo)</option>
                    <option value="Card Test Mode">Debit / Credit Card (Test)</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Pre-Visit Symptoms (shared with doctor)
                  </label>
                  <input
                    required
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="e.g., High fever, chest discomfort, severe cough"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Known Drug Allergies / Vitals
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={knownAllergies}
                      onChange={(e) => setKnownAllergies(e.target.value)}
                      placeholder="Allergies (e.g. Penicillin)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={vitalsNote}
                      onChange={(e) => setVitalsNote(e.target.value)}
                      placeholder="Temp / BP (optional)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
                  bookingType === "emergency" ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <CalendarCheck className="h-4 w-4" />
                {busy ? "Processing..." : `Pay Rs. ${activeBookingFee} & Generate Queue Token`}
              </button>
            </form>
          )}

          {/* Appointments History */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">Your Appointments ({appointments.length})</h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {appointments.map((apt) => (
                <div key={apt.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 font-bold text-white ${
                        apt.booking_type === "emergency" ? "bg-rose-600" : "bg-slate-900"
                      }`}
                    >
                      {apt.token_number}
                    </span>
                    <strong className="text-slate-900">{apt.doctor_name}</strong>
                    <span className="text-slate-500">({apt.doctor_city})</span>
                    <span className="text-slate-600">
                      — {apt.date} at {apt.slot_time} (Rs. {apt.advance_paid})
                    </span>
                    {apt.booking_type === "emergency" && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        EMERGENCY
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold uppercase text-slate-700">
                      {apt.status.replace("_", " ")}
                    </span>
                    {apt.prescription_id && (
                      <button
                        type="button"
                        onClick={() => setTab("rx")}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        View Prescription
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {!appointments.length && <p className="py-3 text-slate-500">No appointments booked yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Prescriptions & Reminders */}
      {tab === "rx" && (
        <div className="space-y-6">
          {prescriptions.map((rx) => (
            <div key={rx.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                      Rx #{rx.id} • {rx.token_number}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">{rx.doctor_name}</h3>
                    {rx.doctor_city && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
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
                    onClick={() => handleTriggerReminder(rx)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    Test Medicine Reminder
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadPrescriptionPdf(rx, user.full_name)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF + QR
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRxId(String(rx.id));
                      setTab("map");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Find Store in {selectedCity}
                  </button>
                </div>
              </div>

              {rx.safety?.has_warnings && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldAlert className="h-4 w-4" /> Safety Note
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
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Doctor's Advice</div>
                  <p className="mt-1 text-sm text-slate-800">{rx.doctor_advice}</p>
                  {rx.attachment_note && (
                    <p className="mt-2 text-xs text-blue-700">Note: {rx.attachment_note}</p>
                  )}
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                    <Utensils className="h-3.5 w-3.5" /> Diet Plan to Follow
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{rx.diet_plan}</p>
                </div>
              </div>

              {rx.attachment_data_url && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <FileText className="h-4 w-4 text-blue-600" />
                      Attached Doctor Scan / Document
                    </span>
                    <a
                      href={rx.attachment_data_url}
                      download={`SmartClinic_Attachment_Rx_${rx.id}`}
                      className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Download Attachment
                    </a>
                  </div>
                  {rx.attachment_data_url.startsWith("data:image/") && (
                    <img
                      src={rx.attachment_data_url}
                      alt="Prescription scan"
                      className="mt-3 max-h-48 rounded-lg border border-slate-200 object-contain"
                    />
                  )}
                </div>
              )}

              <div className="mt-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Medicine Schedule & Adherence Tracker
                </div>
                {rx.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{item.brand_name}</span>
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          {item.composition}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Dosage: <strong>{item.dosage}</strong> •{" "}
                        <span className="capitalize">{item.meal_rule.replace("_", " ")}</span> •{" "}
                        {item.duration_days} days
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
                            onClick={() => handleToggleDose(item.id, slot, taken)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold capitalize transition ${
                              taken
                                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {taken && <Check className="h-3.5 w-3.5" />}
                            {slot}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => handleOpenAlternatives(item.medicine_id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        Alternatives
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {!prescriptions.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No digital prescriptions yet. Book a consultation or wait for your doctor to publish your Rx.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Pan-India Pharmacy Map & Best Choice */}
      {tab === "map" && (
        <div className="space-y-6">
          {reservations.some((r) => r.status === "active") && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Active 30-Minute Store Reservation
              </div>
              <div className="mt-2 space-y-2">
                {reservations
                  .filter((r) => r.status === "active")
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900"
                    >
                      <span>
                        <strong>{r.store_name}</strong> ({r.store_city} • {r.store_address}) — Est. Rs.{" "}
                        {r.total_estimated_cost}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-emerald-200 px-2.5 py-1 font-mono font-bold">
                          Hold expires in {formatCountdown(r.expires_at)}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancelReservation(r.id)}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Cancel Hold
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-slate-700">Prescription:</label>
              <select
                value={selectedRxId}
                onChange={(e) => setSelectedRxId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
              >
                {prescriptions.map((rx) => (
                  <option key={rx.id} value={rx.id}>
                    Rx #{rx.id} ({rx.token_number} — {rx.doctor_name})
                  </option>
                ))}
              </select>

              {areaPresets.length > 0 && (
                <>
                  <label className="text-xs font-semibold text-slate-700">Area in {selectedCity}:</label>
                  <select
                    value={patientLoc.label}
                    onChange={(e) => {
                      const chosen = areaPresets.find((l) => l.label === e.target.value);
                      if (chosen) setPatientLoc(chosen);
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    {areaPresets.map((loc) => (
                      <option key={loc.label} value={loc.label}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUseCurrentGps}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                GPS Location
              </button>
              {selectedRxId && (
                <button
                  type="button"
                  onClick={() =>
                    fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity)
                  }
                  className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Recalculate Best Choice
                </button>
              )}
            </div>
          </div>

          {!prescriptions.length ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              You need a digital prescription first to compare nearby medical stores.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <StoreMap
                  patientLat={patientLoc.lat}
                  patientLng={patientLoc.lng}
                  stores={storeResults}
                  selectedStoreId={selectedStoreId}
                  onSelectStore={setSelectedStoreId}
                />
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Best Overall Choice
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> 100% Rx Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> Partial Stock
                  </span>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-6">
                {storeResults.map((store) => (
                  <div
                    key={store.store_id}
                    onClick={() => setSelectedStoreId(store.store_id)}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      store.is_best_choice
                        ? "border-emerald-400 bg-emerald-50/40 shadow-xs"
                        : store.store_id === selectedStoreId
                          ? "border-blue-400 bg-white"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{store.name}</h3>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {store.city}
                          </span>
                          {store.is_best_choice && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                              <Sparkles className="h-3 w-3" /> BEST CHOICE
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {store.address} • {store.distance_km} km • Open until {store.open_until}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-slate-900">Rs. {store.total_estimated_cost}</div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          {store.fulfilled_count} / {store.total_items} items ready
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
                      {store.items.map((it, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-medium text-slate-800">{it.prescribed_brand}</span>
                            {it.match_type === "alternative" && (
                              <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Alt: {it.available_brand}
                              </span>
                            )}
                            {it.match_type === "unavailable" && (
                              <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                Out of stock
                              </span>
                            )}
                          </div>
                          <span className="font-medium text-slate-700">
                            {it.price != null ? `Rs. ${it.price}` : "-"}
                          </span>
                        </div>
                      ))}
                    </div>

                    {store.fulfilled_count > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReserveStore(store.store_id);
                        }}
                        className="mt-3 w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        Reserve Available Medicines for 30 Mins
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Alternatives Modal */}
      {altModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Alternatives for {altModal.prescribed.brand_name}
                </h3>
                <p className="text-xs font-medium text-blue-600">{altModal.prescribed.composition}</p>
              </div>
              <button
                type="button"
                onClick={() => setAltModal(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {altModal.alternatives.map((alt) => (
                <div
                  key={alt.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{alt.brand_name}</div>
                    <div className="text-slate-500">{alt.unit_label}</div>
                  </div>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                    Rs. {alt.approx_price}
                  </span>
                </div>
              ))}
              {!altModal.alternatives.length && (
                <p className="text-xs text-slate-500">No alternative brands found for this composition.</p>
              )}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{altModal.disclaimer}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
