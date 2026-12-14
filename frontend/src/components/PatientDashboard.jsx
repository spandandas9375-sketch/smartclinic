import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Pill, Receipt, Search, Sparkles, Stethoscope } from "lucide-react";
import { api } from "../api/client";
import RazorpayCheckoutModal, { loadRazorpayScript } from "./RazorpayCheckoutModal";
import { useToast } from "./ToastProvider";
import AlternativesModal from "./patient/AlternativesModal";
import BookingDrawer from "./patient/BookingDrawer";
import CitySwitcherBar from "./patient/CitySwitcherBar";
import DoctorCard from "./patient/DoctorCard";
import PaymentsTab from "./patient/PaymentsTab";
import PrescriptionCard from "./patient/PrescriptionCard";

const StoreMap = lazy(() => import("./StoreMap"));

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

function generateIdempotencyKey() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function PatientDashboard({ user, onUserUpdated }) {
  const toast = useToast();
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
  const gpsLockedRef = useRef(false);

  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [payments, setPayments] = useState([]);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const [bookingDoc, setBookingDoc] = useState(null);
  const [bookingType, setBookingType] = useState("normal");
  const [bookDate, setBookDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotTime, setSlotTime] = useState("11:30");
  const [symptoms, setSymptoms] = useState("");
  const [duration, setDuration] = useState("2 days");
  const [knownAllergies, setKnownAllergies] = useState(user.allergies || "");
  const [vitalsNote, setVitalsNote] = useState("");
  const bookingIdempRef = useRef("");

  const [altModal, setAltModal] = useState(null);
  const [selectedRxId, setSelectedRxId] = useState("");
  const [storeResults, setStoreResults] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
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
          if (!gpsLockedRef.current) {
            setPatientLoc({
              label: firstArea?.label || matchCity.name,
              lat: firstArea?.lat ?? matchCity.latitude,
              lng: firstArea?.lng ?? matchCity.longitude,
            });
          }
        }
      })
      .catch(() => {});
  }, [user.city]);

  async function refreshPatientData(cityFilter = selectedCity, docQuery = doctorSearch) {
    try {
      const [docRes, aptRes, rxRes, resRes, payRes] = await Promise.all([
        api.getDoctors(bookDate, cityFilter, docQuery),
        api.getMyAppointments(),
        api.getMyPrescriptions(),
        api.getMyReservations(),
        api.getMyPayments(),
      ]);
      setDoctors(docRes.doctors || []);
      setTotalDoctorsIndia(docRes.total_doctors_india ?? (docRes.doctors?.length || 0));
      setAppointments(aptRes.appointments || []);
      const rxList = rxRes.prescriptions || [];
      setPrescriptions(rxList);
      setReservations(resRes.reservations || []);
      setPayments(payRes.payments || []);
      if (!selectedRxId && rxList.length) {
        setSelectedRxId(String(rxList[0].id));
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshPatientData(selectedCity, doctorSearch);
    const poll = setInterval(() => refreshPatientData(selectedCity, doctorSearch), 6000);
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
    gpsLockedRef.current = false;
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
      toast.error("Browser geolocation is not supported on this device.");
      return;
    }
    setGpsStatus("Detecting your current GPS location...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        try {
          const res = await api.getCities(lat, lng);
          const nearest = res.nearest_city;
          const dist = res.nearest_distance_km;
          gpsLockedRef.current = true;
          if (nearest) {
            setPatientLoc({ label: `GPS: ${nearest} (${lat}, ${lng})`, lat, lng });
            setSelectedCity(nearest);
            setBookingDoc(null);
            setGpsStatus(
              `GPS active near ${nearest}${dist != null ? ` (${dist} km)` : ""} — showing doctors & pharmacies in ${nearest}`
            );
            try {
              const upd = await api.updateCity(nearest);
              if (upd?.user) onUserUpdated?.(upd.user);
            } catch {
              // Keep local GPS city active
            }
            await refreshPatientData(nearest, doctorSearch);
            toast.success(`Switched to ${nearest} using your GPS location.`);
          } else {
            setPatientLoc({ label: `Current GPS (${lat}, ${lng})`, lat, lng });
            setGpsStatus(`GPS locked (${lat}, ${lng})`);
          }
        } catch {
          gpsLockedRef.current = true;
          setPatientLoc({ label: `Current GPS (${lat}, ${lng})`, lat, lng });
          setGpsStatus(`GPS locked (${lat}, ${lng}) — unable to match nearest hub`);
        }
      },
      (geoErr) => {
        setGpsStatus("");
        toast.error(`Location access unavailable (${geoErr.message}). Choose your city from the dropdown instead.`);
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
      toast.error(err.message);
    }
  }

  function openBookingForm(doc, type) {
    setBookingDoc(doc);
    setBookingType(type);
    bookingIdempRef.current = generateIdempotencyKey();
  }

  async function finalizeBookingSuccess(res) {
    const label = res.booking_type === "emergency" ? "Emergency Priority" : "Normal";
    const paymentMeta = res.payment_id ? ` • Order ${res.payment_order_id}` : "";
    toast.success(
      `Booked (${label})! Token ${res.token_number} issued for ${res.doctor_name} (${res.doctor_city}). Rs. ${res.advance_paid} paid${paymentMeta}.`
    );
    setPendingOrder(null);
    setBookingDoc(null);
    setSymptoms("");
    setVitalsNote("");
    bookingIdempRef.current = "";
    await refreshPatientData(selectedCity, doctorSearch);
  }

  async function handleBookSubmit(e) {
    e.preventDefault();
    if (!bookingDoc) return;
    setBusy(true);
    const intake = { symptoms, duration, known_allergies: knownAllergies, vitals_note: vitalsNote };
    const idempKey = bookingIdempRef.current || generateIdempotencyKey();
    bookingIdempRef.current = idempKey;

    try {
      const order = await api.createPaymentOrder(
        {
          doctor_id: bookingDoc.id,
          date: bookDate,
          slot_time: slotTime,
          booking_type: bookingType,
          ...intake,
        },
        idempKey
      );

      if (!order.requires_payment) {
        const res = await api.bookAppointment(
          {
            doctor_id: bookingDoc.id,
            date: bookDate,
            slot_time: slotTime,
            booking_type: bookingType,
            payment_method: "Free",
            ...intake,
          },
          idempKey
        );
        await finalizeBookingSuccess(res);
        setBusy(false);
        return;
      }

      if (order.is_live_keys) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error("Could not load Razorpay Checkout script. Check your internet connection.");
        }
        const rzp = new window.Razorpay({
          key: order.key_id,
          amount: order.amount_paise,
          currency: order.currency,
          order_id: order.order_id,
          name: "SmartClinic India",
          description: `${bookingType === "emergency" ? "Emergency Priority" : "Normal"} Slot — ${order.doctor_name}`,
          prefill: { name: user.full_name, email: user.email, contact: user.phone },
          theme: { color: "#1d4ed8" },
          handler: async (resp) => {
            setBusy(true);
            try {
              const verified = await api.verifyPayment({
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
                method: "Razorpay",
                ...intake,
              });
              await finalizeBookingSuccess(verified);
            } catch (verifyErr) {
              toast.error(verifyErr.message);
            } finally {
              setBusy(false);
            }
          },
          modal: {
            ondismiss: () => {
              setBusy(false);
              toast.error("Payment checkout was closed before completion.");
            },
          },
        });
        rzp.on("payment.failed", (evt) => {
          setBusy(false);
          toast.error(evt?.error?.description || "Razorpay payment failed. Please try again.");
        });
        rzp.open();
        return;
      }

      setPendingOrder({ ...order, intake });
      setBusy(false);
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  }

  async function handleSandboxConfirm(method) {
    if (!pendingOrder) return;
    setBusy(true);
    try {
      const signed = await api.completeSandboxPayment(pendingOrder.order_id, method);
      const verified = await api.verifyPayment({
        razorpay_order_id: signed.razorpay_order_id,
        razorpay_payment_id: signed.razorpay_payment_id,
        razorpay_signature: signed.razorpay_signature,
        method,
        ...pendingOrder.intake,
      });
      await finalizeBookingSuccess(verified);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDose(itemId, slot, currentlyTaken) {
    try {
      await api.markAdherence({ prescription_item_id: itemId, dose_slot: slot, taken: !currentlyTaken });
      await refreshPatientData(selectedCity);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleOpenAlternatives(medicineId) {
    try {
      const data = await api.getMedicineAlternatives(medicineId);
      setAltModal(data);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleTriggerReminder(rx) {
    const dueSummary = rx.items
      .map((i) => `${i.brand_name} (${i.dosage}, ${i.meal_rule.replace("_", " ")})`)
      .join(" • ");

    if (typeof Notification !== "undefined") {
      if (Notification.permission === "default") await Notification.requestPermission();
      if (Notification.permission === "granted") {
        new Notification("SmartClinic Medicine Reminder (One-Shot Test)", { body: dueSummary });
      }
    }
    toast.notify(`Reminder Test: ${dueSummary}`, "info");
  }

  async function handleReserveStore(storeId) {
    if (!selectedRxId) return;
    setBusy(true);
    try {
      const res = await api.reserveStore({
        store_id: storeId,
        prescription_id: Number(selectedRxId),
        latitude: patientLoc.lat,
        longitude: patientLoc.lng,
        city: selectedCity,
      });
      toast.success(`${res.message} at ${res.store_name} (Est. Rs. ${res.total_estimated_cost}).`);
      await Promise.all([
        refreshPatientData(selectedCity),
        fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity),
      ]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelReservation(reservationId) {
    setBusy(true);
    try {
      const res = await api.cancelReservation(reservationId);
      toast.success(res.message);
      await Promise.all([
        refreshPatientData(selectedCity),
        selectedRxId
          ? fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity)
          : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  function formatCountdown(expiresIso) {
    const diff = Math.max(0, Math.floor((new Date(expiresIso).getTime() - nowMs) / 1000));
    return `${String(Math.floor(diff / 60)).padStart(2, "0")}:${String(diff % 60).padStart(2, "0")}`;
  }

  const activeApt = appointments.find((a) =>
    ["booked", "waiting", "in_consultation", "on_hold"].includes(a.status)
  );
  const refundApt = appointments.find((a) => ["refund_eligible", "refunded"].includes(a.payment_status));
  const activeBookingFee = bookingDoc
    ? bookingType === "emergency"
      ? bookingDoc.emergency_fee
      : bookingDoc.advance_fee
    : 0;
  const activeCityObj = cities.find((c) => c.name === selectedCity);
  const areaPresets = activeCityObj?.areas || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <CitySwitcherBar
        cities={cities}
        selectedCity={selectedCity}
        totalDoctorsIndia={totalDoctorsIndia}
        fallbackDoctorCount={doctors.length}
        gpsStatus={gpsStatus}
        onCityChange={handleCityChange}
        onUseGps={handleUseCurrentGps}
      />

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
              <div className="text-xs font-semibold uppercase tracking-wider text-white/90">
                Live Virtual Queue Tracker •{" "}
                {activeApt.booking_type === "emergency" ? "EMERGENCY PRIORITY" : "Regular Queue"} • Auto-Updates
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
                <div className="text-[11px] text-white/85">Now Serving</div>
                <div className="text-base font-bold">{activeApt.now_serving_token || "Starting Soon"}</div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2">
                <div className="text-[11px] text-white/85">Ahead of You</div>
                <div className="text-base font-bold">{activeApt.patients_ahead}</div>
              </div>
              <div className="rounded-2xl bg-white/15 px-4 py-2">
                <div className="text-[11px] text-white/85">Est. Wait Time</div>
                <div className="text-base font-bold">
                  {activeApt.status === "in_consultation"
                    ? "Your Turn Now!"
                    : `~${activeApt.estimated_wait_mins} mins`}
                </div>
              </div>
            </div>
          </div>
          {activeApt.status === "on_hold" && (
            <div className="mt-3 rounded-xl bg-amber-400/20 px-3 py-2 text-xs font-medium text-amber-50">
              You were marked on hold and moved 2 slots back (your priority status is preserved). Please check in at the
              clinic desk.
            </div>
          )}
        </div>
      )}

      {refundApt && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <strong>Advance Refund Notice:</strong> Your booking {refundApt.token_number} with {refundApt.doctor_name}{" "}
          was cancelled. Advance fee Rs. {refundApt.advance_paid} is marked{" "}
          <strong>{refundApt.payment_status === "refunded" ? "Refunded" : "Refund Eligible"}</strong>.
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Patient sections">
        {[
          {
            id: "book",
            label: `Doctors (${selectedCity === "All" ? "All India" : selectedCity}: ${doctors.length})`,
            icon: Stethoscope,
          },
          { id: "rx", label: `Prescriptions & Reminders (${prescriptions.length})`, icon: Pill },
          { id: "map", label: `Pharmacy Map (${selectedCity === "All" ? "Nearest India" : selectedCity})`, icon: MapPin },
          { id: "payments", label: `Payments (${payments.length})`, icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "book" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">
              {selectedCity === "All" ? "Available Doctors Across India" : `Available Doctors in ${selectedCity}`}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Search doctors"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor, specialty, or city..."
                  className="rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <label htmlFor="booking-date" className="font-medium text-slate-600">
                Date:
              </label>
              <input
                id="booking-date"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={bookDate}
                onChange={(e) => setBookDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {doctors.map((doc) => (
                <DoctorCard key={doc.id} doctor={doc} onBook={openBookingForm} />
              ))}
              {!doctors.length && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 md:col-span-2">
                  No doctors registered in {selectedCity} yet. Switch to another Indian city or &ldquo;All India&rdquo;.
                </div>
              )}
            </div>
          )}

          <BookingDrawer
            bookingDoc={bookingDoc}
            bookingType={bookingType}
            bookDate={bookDate}
            slotTime={slotTime}
            duration={duration}
            symptoms={symptoms}
            knownAllergies={knownAllergies}
            vitalsNote={vitalsNote}
            activeBookingFee={activeBookingFee}
            busy={busy}
            onBookingTypeChange={setBookingType}
            onSlotTimeChange={setSlotTime}
            onDurationChange={setDuration}
            onSymptomsChange={setSymptoms}
            onAllergiesChange={setKnownAllergies}
            onVitalsChange={setVitalsNote}
            onCancel={() => setBookingDoc(null)}
            onSubmit={handleBookSubmit}
          />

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
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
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
                        className="font-semibold text-blue-700 hover:underline"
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

      {tab === "rx" && (
        <div className="space-y-6">
          {prescriptions.map((rx) => (
            <PrescriptionCard
              key={rx.id}
              rx={rx}
              patientName={user.full_name}
              selectedCity={selectedCity}
              onTriggerReminder={handleTriggerReminder}
              onFindStore={(rxId) => {
                setSelectedRxId(String(rxId));
                setTab("map");
              }}
              onToggleDose={handleToggleDose}
              onOpenAlternatives={handleOpenAlternatives}
              onError={(msg) => toast.error(msg)}
            />
          ))}
          {!prescriptions.length && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No digital prescriptions yet. Book a consultation or wait for your doctor to publish your Rx.
            </div>
          )}
        </div>
      )}

      {tab === "map" && (
        <div className="space-y-6">
          {reservations.some((r) => r.status === "active") && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-900">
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
              <label htmlFor="rx-select" className="text-xs font-semibold text-slate-700">
                Prescription:
              </label>
              <select
                id="rx-select"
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
                  <label htmlFor="area-select" className="text-xs font-semibold text-slate-700">
                    Area in {selectedCity}:
                  </label>
                  <select
                    id="area-select"
                    value={patientLoc.label}
                    onChange={(e) => {
                      const chosen = areaPresets.find((l) => l.label === e.target.value);
                      if (chosen) {
                        gpsLockedRef.current = false;
                        setPatientLoc(chosen);
                      }
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    {!areaPresets.some((loc) => loc.label === patientLoc.label) && (
                      <option value={patientLoc.label}>{patientLoc.label}</option>
                    )}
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
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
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
                <Suspense
                  fallback={
                    <div className="flex h-80 items-center justify-center rounded-2xl border border-slate-200 bg-white text-xs text-slate-500 sm:h-96">
                      Loading interactive pharmacy map...
                    </div>
                  }
                >
                  <StoreMap
                    patientLat={patientLoc.lat}
                    patientLng={patientLoc.lng}
                    stores={storeResults}
                    selectedStoreId={selectedStoreId}
                    onSelectStore={setSelectedStoreId}
                  />
                </Suspense>
                <div className="flex flex-wrap gap-3 text-xs text-slate-600">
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
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {store.city}
                          </span>
                          {store.is_best_choice && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              <Sparkles className="h-3 w-3" aria-hidden="true" /> BEST CHOICE
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {store.address} • {store.distance_km} km • Open until {store.open_until}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-slate-900">Rs. {store.total_estimated_cost}</div>
                        <div className="text-xs font-semibold text-slate-600">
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
                              <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                Alt: {it.available_brand}
                              </span>
                            )}
                            {it.match_type === "unavailable" && (
                              <span className="ml-1.5 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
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

      {tab === "payments" && <PaymentsTab payments={payments} />}

      <RazorpayCheckoutModal
        order={pendingOrder}
        user={user}
        busy={busy}
        onClose={() => {
          setPendingOrder(null);
          setBusy(false);
        }}
        onConfirm={handleSandboxConfirm}
      />

      <AlternativesModal data={altModal} onClose={() => setAltModal(null)} />
    </div>
  );
}
