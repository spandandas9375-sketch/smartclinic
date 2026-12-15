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
          theme: { color: "#0b4a52" },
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
    <div className="sc-wrap space-y-6 py-6">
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
        <section
          aria-label="Live virtual queue tracker"
          className={`sc-on-dark overflow-hidden ${
            activeApt.booking_type === "emergency" ? "sc-board-urgent" : "sc-board"
          }`}
        >
          <div className="grid items-center gap-4 px-5 py-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-white/85">
                <span className="h-2 w-2 rounded-full bg-[#7be0a7]" aria-hidden="true" />
                <span>
                  {activeApt.booking_type === "emergency" ? "Emergency priority queue" : "Regular OPD queue"} · Live
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                <span className="sc-mono rounded-[6px] bg-white/16 px-2.5 py-1 text-[20px] font-semibold text-white">
                  {activeApt.token_number}
                </span>
                <div className="text-[15px] font-semibold text-white">
                  {activeApt.doctor_name}
                  <span className="font-normal text-white/80"> · {activeApt.doctor_city}</span>
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-3 divide-x divide-white/20 rounded-[8px] border border-white/20 bg-black/15 lg:col-span-7">
              <div className="px-4 py-2.5">
                <dt className="text-[12px] text-white/80">Now serving</dt>
                <dd className="sc-mono mt-0.5 text-[17px] font-semibold text-white">
                  {activeApt.now_serving_token || "Starting"}
                </dd>
              </div>
              <div className="px-4 py-2.5">
                <dt className="text-[12px] text-white/80">Ahead of you</dt>
                <dd className="sc-mono mt-0.5 text-[17px] font-semibold text-white">{activeApt.patients_ahead}</dd>
              </div>
              <div className="px-4 py-2.5">
                <dt className="text-[12px] text-white/80">Est. wait</dt>
                <dd className="sc-mono mt-0.5 text-[17px] font-semibold text-white">
                  {activeApt.status === "in_consultation" ? "Your turn" : `~${activeApt.estimated_wait_mins}m`}
                </dd>
              </div>
            </dl>
          </div>
          {activeApt.status === "on_hold" && (
            <div className="border-t border-white/20 bg-black/20 px-5 py-2.5 text-[13px] text-white">
              You were marked on hold and moved 2 slots back (your priority flag is preserved). Check in at the clinic
              desk.
            </div>
          )}
        </section>
      )}

      {refundApt && (
        <div className="rounded-[10px] border border-[var(--sc-warn-border)] bg-[var(--sc-warn-bg)] px-4 py-3 text-[13px] text-[var(--sc-warn)]">
          <strong>Advance refund notice:</strong> Booking <span className="sc-mono">{refundApt.token_number}</span> with{" "}
          {refundApt.doctor_name} was cancelled. Rs. <span className="sc-mono">{refundApt.advance_paid}</span> is{" "}
          <strong>{refundApt.payment_status === "refunded" ? "refunded" : "refund eligible"}</strong>.
        </div>
      )}

      <div className="sc-tab-bar" role="tablist" aria-label="Patient sections">
        {[
          {
            id: "book",
            label: `Doctors (${selectedCity === "All" ? "All India" : selectedCity}: ${doctors.length})`,
            icon: Stethoscope,
          },
          { id: "rx", label: `Prescriptions (${prescriptions.length})`, icon: Pill },
          { id: "map", label: `Pharmacy map (${selectedCity === "All" ? "Nearest" : selectedCity})`, icon: MapPin },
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
              className="sc-tab"
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "book" && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--sc-ink)]">
              {selectedCity === "All" ? "Available doctors across India" : `Available doctors in ${selectedCity}`}
            </h1>
            <div className="flex flex-col gap-2.5 text-[13px] sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:w-[240px]">
                <Search
                  className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--sc-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search doctors"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor, specialty, or city"
                  className="sc-input !min-h-[40px] w-full !pl-9 !text-[13px]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="booking-date" className="shrink-0 text-[13px] font-medium text-[var(--sc-muted)]">
                  Date
                </label>
                <input
                  id="booking-date"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={bookDate}
                  onChange={(e) => setBookDate(e.target.value)}
                  className="sc-input sc-mono !min-h-[40px] w-full !text-[13px] sm:!w-auto"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-48 animate-pulse rounded-[14px] border border-[var(--sc-border)] bg-[var(--sc-surface)] p-5"
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {doctors.map((doc) => (
                <DoctorCard key={doc.id} doctor={doc} onBook={openBookingForm} />
              ))}
              {!doctors.length && (
                <div className="sc-surface p-8 text-center text-[14px] text-[var(--sc-muted)] md:col-span-2">
                  No doctors registered in {selectedCity} yet. Switch to another city or All India.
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

          <section className="sc-surface overflow-hidden">
            <div className="border-b border-[var(--sc-border)] px-5 py-3.5">
              <h3 className="text-[15px] font-semibold text-[var(--sc-ink)]">
                Your appointments (<span className="sc-mono">{appointments.length}</span>)
              </h3>
            </div>
            {appointments.length > 0 ? (
              <div className="divide-y divide-[var(--sc-border)] text-[13px]">
                {appointments.map((apt) => (
                  <div key={apt.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`sc-mono rounded-[4px] px-2 py-0.5 text-[12px] font-semibold text-white ${
                          apt.booking_type === "emergency" ? "bg-[var(--sc-danger)]" : "bg-[var(--sc-shell)]"
                        }`}
                      >
                        {apt.token_number}
                      </span>
                      <strong className="text-[14px] text-[var(--sc-ink)]">{apt.doctor_name}</strong>
                      <span className="text-[var(--sc-muted)]">({apt.doctor_city})</span>
                      <span className="sc-mono text-[12px] text-[var(--sc-muted)]">
                        {apt.date} · {apt.slot_time} · Rs. {apt.advance_paid}
                      </span>
                      {apt.booking_type === "emergency" && (
                        <span className="sc-badge sc-badge-danger">Emergency</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="sc-badge sc-badge-neutral capitalize">{apt.status.replace("_", " ")}</span>
                      {apt.prescription_id && (
                        <button
                          type="button"
                          onClick={() => setTab("rx")}
                          className="sc-link-underline text-[13px] font-semibold text-[var(--sc-accent)]"
                        >
                          View Rx
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-5 py-6 text-[13px] text-[var(--sc-muted)]">No appointments booked yet.</p>
            )}
          </section>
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
            <div className="sc-surface p-8 text-center text-[14px] text-[var(--sc-muted)]">
              No digital prescriptions yet. Book a consultation or wait for your doctor to publish your Rx.
            </div>
          )}
        </div>
      )}

      {tab === "map" && (
        <div className="space-y-6">
          {reservations.some((r) => r.status === "active") && (
            <div className="rounded-[12px] border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] p-4">
              <div className="text-[13px] font-semibold text-[var(--sc-ok)]">Active 30-minute store reservation</div>
              <div className="mt-2 space-y-2">
                {reservations
                  .filter((r) => r.status === "active")
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--sc-ink)]"
                    >
                      <span>
                        <strong>{r.store_name}</strong> ({r.store_city} · {r.store_address}) — Est. Rs.{" "}
                        <span className="sc-mono font-semibold">{r.total_estimated_cost}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="sc-mono rounded-[5px] border border-[var(--sc-ok-border)] bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--sc-ok)]">
                          Expires in {formatCountdown(r.expires_at)}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancelReservation(r.id)}
                          className="sc-btn sc-btn-sm sc-btn-danger"
                        >
                          Cancel hold
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="sc-inset flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="rx-select" className="text-[13px] font-medium text-[var(--sc-ink)]">
                Prescription
              </label>
              <select
                id="rx-select"
                value={selectedRxId}
                onChange={(e) => setSelectedRxId(e.target.value)}
                className="sc-input !min-h-[40px] !w-auto !text-[13px]"
              >
                {prescriptions.map((rx) => (
                  <option key={rx.id} value={rx.id}>
                    Rx #{rx.id} ({rx.token_number} — {rx.doctor_name})
                  </option>
                ))}
              </select>

              {areaPresets.length > 0 && (
                <>
                  <label htmlFor="area-select" className="text-[13px] font-medium text-[var(--sc-ink)]">
                    Area in {selectedCity}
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
                    className="sc-input !min-h-[40px] !w-auto !text-[13px]"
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

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleUseCurrentGps} className="sc-btn sc-btn-sm sc-btn-secondary">
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                GPS location
              </button>
              {selectedRxId && (
                <button
                  type="button"
                  onClick={() =>
                    fetchRecommendedStores(Number(selectedRxId), patientLoc.lat, patientLoc.lng, selectedCity)
                  }
                  className="sc-btn sc-btn-sm sc-btn-primary"
                >
                  Recalculate best choice
                </button>
              )}
            </div>
          </div>

          {!prescriptions.length ? (
            <div className="sc-surface p-8 text-center text-[14px] text-[var(--sc-muted)]">
              You need a digital prescription first to compare nearby medical stores.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <Suspense
                  fallback={
                    <div className="sc-surface flex h-80 items-center justify-center text-[13px] text-[var(--sc-muted)] sm:h-96">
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
                <div className="flex flex-wrap gap-4 text-[12px] text-[var(--sc-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1f5e3d]" /> Best overall choice
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#14556a]" /> Full Rx available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#864f0e]" /> Partial stock
                  </span>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-6">
                {storeResults.map((store) => (
                  <div
                    key={store.store_id}
                    onClick={() => setSelectedStoreId(store.store_id)}
                    className={`cursor-pointer rounded-[12px] border p-4 transition ${
                      store.is_best_choice
                        ? "border-[#1f5e3d] bg-[#f4faf6]"
                        : store.store_id === selectedStoreId
                          ? "border-[var(--sc-accent)] bg-[var(--sc-surface)]"
                          : "border-[var(--sc-border)] bg-[var(--sc-surface)] hover:border-[var(--sc-border-strong)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15px] font-semibold text-[var(--sc-ink)]">{store.name}</h3>
                          <span className="sc-badge sc-badge-neutral">{store.city}</span>
                          {store.is_best_choice && (
                            <span className="sc-badge sc-badge-ok">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              Best choice
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[12px] text-[var(--sc-muted)]">
                          {store.address} · <span className="sc-mono">{store.distance_km} km</span> · Open until{" "}
                          <span className="sc-mono">{store.open_until}</span>
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="sc-mono text-[15px] font-semibold text-[var(--sc-ink)]">
                          Rs. {Number(store.total_estimated_cost || 0).toFixed(2)}
                        </div>
                        <div className="sc-mono text-[12px] text-[var(--sc-muted)]">
                          {store.fulfilled_count}/{store.total_items} ready
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-[var(--sc-border)] pt-2.5 text-[13px]">
                      {store.items.map((it, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-medium text-[var(--sc-ink)]">{it.prescribed_brand}</span>
                            {it.match_type === "alternative" && (
                              <span className="sc-badge sc-badge-info ml-2">Alt: {it.available_brand}</span>
                            )}
                            {it.match_type === "unavailable" && (
                              <span className="sc-badge sc-badge-danger ml-2">Out of stock</span>
                            )}
                          </div>
                          <span className="sc-mono shrink-0 font-medium text-[var(--sc-ink)]">
                            {it.price != null ? `Rs. ${Number(it.price).toFixed(2)}` : "—"}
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
                        className="sc-btn sc-btn-primary mt-3 w-full"
                      >
                        Reserve available medicines (30 min)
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
