import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { api } from "../api/client";
import BrandMark from "./BrandMark";

const FALLBACK_CITY_LIST = ["Bhubaneswar"];
const BOARD_CITIES = ["Bhubaneswar", "Bengaluru", "Delhi", "Mumbai"];

const PORTALS = [
  {
    role: "patient",
    title: "Patient portal",
    action: "Open patient portal",
    summary: "Find doctors by city or GPS, book normal or emergency priority slots, track tokens, and reserve medicines.",
    icon: UserRound,
    placeholderId: "PAT-101 or email",
    demos: [
      { id: "PAT-101", label: "PAT-101 · Aarav Patel (Penicillin allergy)" },
      { id: "PAT-102", label: "PAT-102 · Priya Nair (In consultation)" },
    ],
  },
  {
    role: "doctor",
    title: "Doctor desk",
    action: "Open doctor desk",
    summary: "Set shift hours and slot fees, run the live consultation queue, check drug safety, and publish digital prescriptions.",
    icon: Stethoscope,
    placeholderId: "DOC-101 or email",
    demos: [
      { id: "DOC-101", label: "DOC-101 · Dr. Ananya (Bhubaneswar)" },
      { id: "DOC-103", label: "DOC-103 · Dr. Kavya (Bengaluru)" },
      { id: "DOC-105", label: "DOC-105 · Dr. Vikram (Delhi)" },
    ],
  },
  {
    role: "pharmacy",
    title: "Pharmacy desk",
    action: "Open pharmacy desk",
    summary: "Update medicine prices, stock status, and quantities for your owned store and view 30-minute patient holds.",
    icon: Building2,
    placeholderId: "PHM-101 or email",
    demos: [{ id: "PHM-101", label: "PHM-101 · Apollo Care Pharmacy" }],
  },
];

const VISIT_STEPS = [
  {
    title: "Pick your city or GPS",
    body: "Switch between 23 Indian cities or let GPS match the nearest clinic hub and lock distances for pharmacies.",
  },
  {
    title: "Book a routine or E-xx slot",
    body: "Reserve a regular queue token or a priority emergency slot with transparent fees and wait-time estimates.",
  },
  {
    title: "Read the digital prescription",
    body: "Review doctor advice, meal timings, allergy safety notes, uploaded scans, and download a PDF with QR code.",
  },
  {
    title: "Hold medicines at the best store",
    body: "Compare nearby stores by exact or equivalent composition stock, price, and distance, then hold for 30 minutes.",
  },
];

export default function LoginView({ onAuthenticated, healthCounts, healthMeta, apiOnline }) {
  const [selectedRole, setSelectedRole] = useState(null);
  const [authTab, setAuthTab] = useState("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cityOptions, setCityOptions] = useState(FALLBACK_CITY_LIST);

  // Live departure board state (real API data only)
  const [boardCity, setBoardCity] = useState("Bhubaneswar");
  const [boardDoctors, setBoardDoctors] = useState([]);
  const [boardLoading, setBoardLoading] = useState(true);

  // Registration fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Bhubaneswar");
  const [specialty, setSpecialty] = useState("");
  const [allergies, setAllergies] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    api
      .getCities()
      .then((res) => {
        if (!ignore && res.cities?.length) {
          setCityOptions(res.cities.map((c) => c.name));
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (selectedRole) return;
    let ignore = false;
    setBoardLoading(true);
    api
      .getDoctors("", boardCity, "")
      .then((res) => {
        if (!ignore) setBoardDoctors((res.doctors || []).slice(0, 4));
      })
      .catch(() => {
        if (!ignore) setBoardDoctors([]);
      })
      .finally(() => {
        if (!ignore) setBoardLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [boardCity, selectedRole]);

  const portal = PORTALS.find((c) => c.role === selectedRole) || null;

  function choosePortal(role) {
    setSelectedRole(role);
    setAuthTab("login");
    setIdentifier("");
    setPassword("");
    setShowPassword(false);
    setError("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goBackToPortals() {
    setSelectedRole(null);
    setError("");
    setIdentifier("");
    setPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!portal) return;
    setLoading(true);
    setError("");
    try {
      const res =
        authTab === "login"
          ? await api.login(identifier, password, portal.role)
          : await api.register({
              full_name: fullName,
              email,
              phone,
              password,
              role: portal.role,
              city,
              specialty: portal.role === "doctor" ? specialty : null,
              allergies: portal.role === "patient" ? allergies : "",
              consent_accepted: consentAccepted,
            });
      onAuthenticated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!portal) {
    const cityCount = healthCounts?.cities ?? 23;
    const doctorCount = healthCounts?.doctors ?? 46;
    const storeCount = healthCounts?.medical_stores ?? 72;
    const medCount = healthCounts?.medicines ?? 18;

    return (
      <div>
        {/* First viewport: category-first split + live OPD departure board */}
        <section className="sc-enter border-b border-[var(--sc-border)] bg-[var(--sc-bg)] py-12 lg:py-16">
          <div className="sc-wrap grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 lg:pt-4">
              <h1 className="sc-display text-[36px] font-semibold leading-[1.06] text-[var(--sc-ink)] sm:text-[46px] lg:text-[52px]">
                Clinic queues, prescriptions, and nearby pharmacies across India
              </h1>
              <p className="sc-measure mt-5 text-[16px] leading-[1.6] text-[var(--sc-muted)] sm:text-[17px]">
                Track live waiting lines across {cityCount} Indian cities, {doctorCount} specialist doctors, and{" "}
                {storeCount} mapped medical stores. Book routine or urgent priority slots, read verified prescriptions,
                and hold medicines for 30 minutes.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => choosePortal("patient")} className="sc-btn sc-btn-primary">
                  Open patient portal
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a href="#portals" className="sc-btn sc-btn-secondary">
                  Choose another portal
                </a>
              </div>

              <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--sc-border)] pt-6 sm:grid-cols-4">
                <div>
                  <dt className="text-[13px] font-medium text-[var(--sc-muted)]">Cities</dt>
                  <dd className="sc-mono mt-0.5 text-[24px] font-semibold text-[var(--sc-ink)]">{cityCount}</dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-[var(--sc-muted)]">Doctors</dt>
                  <dd className="sc-mono mt-0.5 text-[24px] font-semibold text-[var(--sc-ink)]">{doctorCount}</dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-[var(--sc-muted)]">Stores</dt>
                  <dd className="sc-mono mt-0.5 text-[24px] font-semibold text-[var(--sc-ink)]">{storeCount}</dd>
                </div>
                <div>
                  <dt className="text-[13px] font-medium text-[var(--sc-muted)]">Medicines</dt>
                  <dd className="sc-mono mt-0.5 text-[24px] font-semibold text-[var(--sc-ink)]">{medCount}</dd>
                </div>
              </dl>
            </div>

            {/* Signature Move: Live OPD Token Departure Board (real backend data) */}
            <div className="sc-board sc-on-dark overflow-hidden lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sc-shell-line)] px-5 py-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--sc-shell-muted)]" aria-hidden="true" />
                  <h2 className="text-[15px] font-semibold text-[var(--sc-shell-ink)]">Live OPD queue board</h2>
                </div>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter queue board by city">
                  {BOARD_CITIES.map((c) => {
                    const active = boardCity === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setBoardCity(c)}
                        className={`min-h-[34px] rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition ${
                          active
                            ? "bg-[#f3f7f6] text-[#0b4a52]"
                            : "text-[var(--sc-shell-muted)] hover:bg-white/10 hover:text-[var(--sc-shell-ink)]"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile stacked plaque rows — zero clipping at 390px */}
              <div className="divide-y divide-[var(--sc-shell-line)] sm:hidden">
                {boardLoading ? (
                  [1, 2].map((n) => (
                    <div key={n} className="px-4 py-4">
                      <div className="h-5 animate-pulse rounded bg-white/10" />
                    </div>
                  ))
                ) : boardDoctors.length > 0 ? (
                  boardDoctors.map((doc) => (
                    <div key={doc.id} className="space-y-2.5 px-4 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--sc-shell-ink)]">{doc.full_name}</div>
                          <div className="text-[12px] text-[var(--sc-shell-muted)]">
                            {doc.specialty} · Until <span className="sc-mono">{doc.available_until}</span>
                          </div>
                        </div>
                        <span
                          className={`sc-mono shrink-0 rounded-[4px] px-2 py-0.5 text-[12px] font-medium ${
                            doc.now_serving_token
                              ? doc.now_serving_token.startsWith("E-")
                                ? "bg-[#a83226] text-white"
                                : "bg-[#f3f7f6] text-[#0b4a52]"
                              : "bg-white/10 text-[var(--sc-shell-muted)]"
                          }`}
                        >
                          {doc.now_serving_token || (doc.is_open ? "Ready" : "Closed")}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 border-t border-[var(--sc-shell-line)] pt-2 text-[12px]">
                        <div>
                          <div className="text-[var(--sc-shell-muted)]">Wait</div>
                          <div className="sc-mono font-medium text-[var(--sc-shell-ink)]">{doc.estimated_wait_mins}m</div>
                        </div>
                        <div>
                          <div className="text-[var(--sc-shell-muted)]">Normal</div>
                          <div className="sc-mono font-medium text-[var(--sc-shell-ink)]">
                            {doc.slots_remaining}/{doc.max_patients}
                          </div>
                        </div>
                        <div>
                          <div className="text-[var(--sc-shell-muted)]">Urgent</div>
                          <div className="sc-mono font-medium text-[#f7c8c2]">
                            {doc.emergency_slots_remaining}/{doc.emergency_slots}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-5 text-[13px] text-[var(--sc-shell-muted)]">
                    {apiOnline
                      ? `No doctors listed in ${boardCity} right now.`
                      : "Start the backend server to inspect live queue data."}
                  </div>
                )}
              </div>

              <div className="hidden sm:block">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--sc-shell-line)] text-[12px] font-medium text-[var(--sc-shell-muted)]">
                      <th className="px-5 py-2.5">Doctor</th>
                      <th className="px-3 py-2.5">Serving</th>
                      <th className="px-3 py-2.5 text-right">Wait</th>
                      <th className="px-3 py-2.5 text-right">Normal</th>
                      <th className="px-5 py-2.5 text-right">Urgent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sc-shell-line)]">
                    {boardLoading ? (
                      [1, 2].map((n) => (
                        <tr key={n}>
                          <td colSpan={5} className="px-5 py-5">
                            <div className="h-5 animate-pulse rounded bg-white/10" />
                          </td>
                        </tr>
                      ))
                    ) : boardDoctors.length > 0 ? (
                      boardDoctors.map((doc) => (
                        <tr key={doc.id} className="transition hover:bg-white/6">
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-[var(--sc-shell-ink)]">{doc.full_name}</div>
                            <div className="text-[12px] text-[var(--sc-shell-muted)]">
                              {doc.specialty} · Until <span className="sc-mono">{doc.available_until}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`sc-mono inline-block rounded-[4px] px-2 py-0.5 text-[12px] font-medium ${
                                doc.now_serving_token
                                  ? doc.now_serving_token.startsWith("E-")
                                    ? "bg-[#a83226] text-white"
                                    : "bg-[#f3f7f6] text-[#0b4a52]"
                                  : "bg-white/10 text-[var(--sc-shell-muted)]"
                              }`}
                            >
                              {doc.now_serving_token || (doc.is_open ? "Ready" : "Closed")}
                            </span>
                          </td>
                          <td className="sc-mono px-3 py-3.5 text-right text-[var(--sc-shell-ink)]">
                            {doc.estimated_wait_mins}m
                          </td>
                          <td className="sc-mono px-3 py-3.5 text-right text-[var(--sc-shell-ink)]">
                            {doc.slots_remaining}/{doc.max_patients}
                          </td>
                          <td className="sc-mono px-5 py-3.5 text-right text-[#f7c8c2]">
                            {doc.emergency_slots_remaining}/{doc.emergency_slots}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-5 py-6 text-[13px] text-[var(--sc-shell-muted)]">
                          {apiOnline
                            ? `No doctors listed in ${boardCity} right now.`
                            : "Start the backend server to inspect live queue data."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sc-shell-line)] bg-[var(--sc-shell-deep)] px-5 py-3.5">
                <span className="text-[12px] text-[var(--sc-shell-muted)]">
                  Live clinic availability · {boardCity}
                </span>
                <button
                  type="button"
                  onClick={() => choosePortal("patient")}
                  className="sc-link-underline inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sc-shell-ink)]"
                >
                  Book a slot in {boardCity}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Portal Selection (clean hairline cards, zero top stripes or giant blobs) */}
        <section id="portals" className="border-b border-[var(--sc-border)] bg-[var(--sc-inset)] py-14 lg:py-16">
          <div className="sc-wrap">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="sc-display text-[28px] font-semibold leading-tight text-[var(--sc-ink)] sm:text-[34px]">
                  Three role portals
                </h2>
                <p className="sc-measure mt-2 text-[15px] text-[var(--sc-muted)]">
                  Separate sign-in and account creation for patients, clinic doctors, and pharmacy owners.
                </p>
              </div>
              <p className="sc-mono text-[13px] text-[var(--sc-muted)]">
                Demo password: <strong className="text-[var(--sc-ink)]">demo1234</strong>
              </p>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {PORTALS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.role}
                    type="button"
                    onClick={() => choosePortal(card.role)}
                    className="sc-card-interactive flex h-full flex-col justify-between p-6 text-left"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--sc-border)] bg-[var(--sc-inset)] text-[var(--sc-accent)]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="sc-mono rounded-[5px] border border-[var(--sc-border)] bg-[var(--sc-bg)] px-2 py-0.5 text-[12px] text-[var(--sc-muted)]">
                          {card.demos[0].id}
                        </span>
                      </div>
                      <h3 className="mt-5 text-[19px] font-semibold text-[var(--sc-ink)]">{card.title}</h3>
                      <p className="mt-2 text-[14px] leading-[1.55] text-[var(--sc-muted)]">{card.summary}</p>
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-[var(--sc-border)] pt-4 text-[14px] font-semibold text-[var(--sc-accent)]">
                      <span>{card.action}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Connected 4-step workflow */}
        <section className="bg-[var(--sc-bg)] py-14 lg:py-16">
          <div className="sc-wrap">
            <h2 className="sc-display text-[28px] font-semibold leading-tight text-[var(--sc-ink)] sm:text-[34px]">
              One clinic visit from booking to pickup
            </h2>
            <p className="sc-measure mt-2 text-[15px] text-[var(--sc-muted)]">
              Every portal updates the same live queue, prescription safety check, and store inventory record.
            </p>

            <ol className="mt-9 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {VISIT_STEPS.map((step, idx) => (
                <li key={step.title} className="border-t-2 border-[var(--sc-accent)] pt-4">
                  <h3 className="text-[17px] font-semibold text-[var(--sc-ink)]">
                    <span className="sc-mono mr-1.5 text-[var(--sc-accent)]">{idx + 1}.</span>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.58] text-[var(--sc-muted)]">{step.body}</p>
                </li>
              ))}
            </ol>

            {(healthMeta?.demo_mode || healthMeta?.ephemeral_storage) && (
              <div className="mt-10 rounded-[10px] border border-[var(--sc-warn-border)] bg-[var(--sc-warn-bg)] px-4 py-3 text-[13px] text-[var(--sc-warn)]">
                <strong>Environment notice:</strong>{" "}
                {healthMeta?.ephemeral_storage
                  ? "This Vercel deployment uses temporary storage, so new bookings and stock edits may reset on cold starts."
                  : "Demo seed accounts are enabled for testing."}
                {" "}Payments use Razorpay Test Sandbox mode unless live keys are configured.
              </div>
            )}
          </div>
        </section>

        {/* Footer */}
        <footer className="sc-on-dark border-t border-[var(--sc-shell-line)] bg-[var(--sc-shell)] text-[var(--sc-shell-ink)]">
          <div className="sc-wrap flex flex-wrap items-center justify-between gap-6 py-8 text-[13px]">
            <div className="flex items-center gap-3">
              <BrandMark size={26} inverted />
              <div>
                <div className="font-semibold">SmartClinic India</div>
                <div className="text-[12px] text-[var(--sc-shell-muted)]">
                  2026 · DPDP Act 2023 consent, export &amp; erasure controls · Razorpay Sandbox
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <a
                href="#portals"
                className="sc-link-underline text-[var(--sc-shell-ink)]"
              >
                Role portals
              </a>
              <a
                href={`${api.baseUrl}/docs`}
                target="_blank"
                rel="noreferrer"
                className="sc-link-underline inline-flex items-center gap-1 text-[var(--sc-shell-ink)]"
              >
                API docs
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  const PortalIcon = portal.icon;
  const demoSeedMissing =
    apiOnline &&
    healthMeta &&
    !healthMeta.demo_mode &&
    healthCounts?.patients === 0 &&
    healthCounts?.doctors === 0;

  return (
    <div className="sc-wrap py-10 lg:py-14">
      <button type="button" onClick={goBackToPortals} className="sc-btn sc-btn-secondary sc-btn-sm mb-6">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to role selection
      </button>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left mineral-teal portal plaque */}
        <aside className="sc-board sc-on-dark p-6 sm:p-8 lg:col-span-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--sc-shell-line)] bg-white/12 text-[var(--sc-shell-ink)]">
            <PortalIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="sc-display mt-5 text-[28px] font-semibold leading-tight text-[var(--sc-shell-ink)]">
            {portal.title}
          </h1>
          <p className="mt-2.5 text-[14px] leading-[1.6] text-[var(--sc-shell-muted)]">{portal.summary}</p>

          <div className="mt-7 border-t border-[var(--sc-shell-line)] pt-5">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--sc-shell-ink)]">
              <KeyRound className="h-4 w-4 text-[var(--sc-shell-muted)]" aria-hidden="true" />
              Demo accounts (password: <span className="sc-mono">demo1234</span>)
            </div>
            <p className="mt-1 text-[12px] text-[var(--sc-shell-muted)]">Select an account to fill the sign-in form.</p>
            {demoSeedMissing && (
              <div className="mt-3 rounded-[6px] border border-[#e2cba0]/50 bg-[#864f0e]/30 px-3 py-2 text-[12px] leading-[1.45] text-[#f8f0df]">
                Demo seed data is disabled on this server. Set <span className="sc-mono">SMARTCLINIC_AUTO_SEED=true</span>{" "}
                and redeploy, or create a new account.
              </div>
            )}
            <div className="mt-3 flex flex-col gap-2">
              {portal.demos.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setAuthTab("login");
                    setIdentifier(d.id);
                    setPassword("demo1234");
                    setError("");
                  }}
                  className="sc-mono flex min-h-[42px] items-center justify-between rounded-[6px] border border-[var(--sc-shell-line)] bg-white/8 px-3 py-2 text-left text-[12px] text-[var(--sc-shell-ink)] transition hover:bg-white/16"
                >
                  <span>{d.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right sign-in / create account sheet */}
        <section className="sc-surface p-6 sm:p-8 lg:col-span-7">
          <div className="sc-tab-bar" role="tablist" aria-label="Account access mode">
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "login"}
              onClick={() => {
                setAuthTab("login");
                setError("");
              }}
              className="sc-tab"
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "register"}
              onClick={() => {
                setAuthTab("register");
                setError("");
              }}
              className="sc-tab"
            >
              Create account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-4 py-3 text-[13px] text-[var(--sc-danger)]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {authTab === "login" ? (
              <div>
                <label htmlFor="auth-identifier" className="sc-label">
                  Unique ID or email
                </label>
                <input
                  id="auth-identifier"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={portal.placeholderId}
                  className="sc-input"
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="auth-name" className="sc-label">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={
                      portal.role === "doctor"
                        ? "Dr. Sanjay Mohanty"
                        : portal.role === "pharmacy"
                          ? "Kalinga Chemist"
                          : "Riya Das"
                    }
                    className="sc-input"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="auth-email" className="sc-label">
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="sc-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="sc-label">
                      Phone number
                    </label>
                    <input
                      id="auth-phone"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="9876543210"
                      className="sc-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-city" className="sc-label">
                    City in India
                  </label>
                  <select
                    id="auth-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="sc-input"
                  >
                    {cityOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {portal.role === "doctor" && (
                  <div>
                    <label htmlFor="auth-specialty" className="sc-label">
                      Medical specialty
                    </label>
                    <input
                      id="auth-specialty"
                      required
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder="General Physician, Pediatrics"
                      className="sc-input"
                    />
                  </div>
                )}

                {portal.role === "patient" && (
                  <div>
                    <label htmlFor="auth-allergies" className="sc-label">
                      Known drug allergies (optional)
                    </label>
                    <input
                      id="auth-allergies"
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                      placeholder="Penicillin, Sulfa"
                      className="sc-input"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="auth-password" className="sc-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete={authTab === "login" ? "current-password" : "new-password"}
                  minLength={authTab === "register" ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authTab === "register" ? "At least 6 characters" : "Enter password"}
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
            </div>

            {authTab === "register" && (
              <label className="sc-inset flex cursor-pointer items-start gap-2.5 p-3.5 text-[13px] leading-[1.5] text-[var(--sc-ink)]">
                <input
                  type="checkbox"
                  required
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#0b4a52]"
                />
                <span>
                  I consent to SmartClinic storing my account and health visit details for queue, prescription, and
                  pharmacy workflows under the <strong>DPDP Act 2023</strong> privacy notice (export or delete anytime).
                </span>
              </label>
            )}

            <button type="submit" disabled={loading} className="sc-btn sc-btn-primary w-full">
              {loading
                ? "Please wait..."
                : authTab === "login"
                  ? portal.action
                  : `Create ${portal.role} account`}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
