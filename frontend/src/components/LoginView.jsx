import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Globe2,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
  Zap,
} from "lucide-react";
import { api } from "../api/client";

const FALLBACK_CITY_LIST = ["Bhubaneswar"];

const PORTAL_CARDS = [
  {
    role: "patient",
    title: "Patient",
    tagline: "Switch cities across India, book slots, emergency priority & Rx map",
    topBorder: "border-t-4 border-t-blue-600",
    circleBg: "bg-gradient-to-br from-blue-600 to-indigo-700",
    buttonBg: "bg-blue-600 hover:bg-blue-700",
    accentBadge: "bg-blue-50 text-blue-700 border-blue-200",
    icon: UserRound,
    placeholderId: "PAT-101 or email",
    demos: [
      { id: "PAT-101", label: "PAT-101 • Aarav Patel (Penicillin allergy)" },
      { id: "PAT-102", label: "PAT-102 • Priya Nair (In consultation)" },
    ],
  },
  {
    role: "doctor",
    title: "Doctor",
    tagline: "Manage daily capacity, emergency slots, queue & digital Rx uploads",
    topBorder: "border-t-4 border-t-emerald-600",
    circleBg: "bg-gradient-to-br from-emerald-600 to-teal-700",
    buttonBg: "bg-emerald-600 hover:bg-emerald-700",
    accentBadge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: Stethoscope,
    placeholderId: "DOC-101 or email",
    demos: [
      { id: "DOC-101", label: "DOC-101 • Dr. Ananya (Bhubaneswar)" },
      { id: "DOC-103", label: "DOC-103 • Dr. Kavya (Bengaluru)" },
      { id: "DOC-105", label: "DOC-105 • Dr. Vikram (Delhi)" },
    ],
  },
  {
    role: "pharmacy",
    title: "Pharmacy",
    tagline: "Update medicine stock, prices & view 30-min holds across India",
    topBorder: "border-t-4 border-t-amber-500",
    circleBg: "bg-gradient-to-br from-amber-500 to-orange-600",
    buttonBg: "bg-amber-600 hover:bg-amber-700",
    accentBadge: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Building2,
    placeholderId: "PHM-101 or email",
    demos: [{ id: "PHM-101", label: "PHM-101 • Apollo Care Pharmacy" }],
  },
];

export default function LoginView({ onAuthenticated, healthCounts, healthMeta }) {
  const [selectedRole, setSelectedRole] = useState(null);
  const [authTab, setAuthTab] = useState("login");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [cityOptions, setCityOptions] = useState(FALLBACK_CITY_LIST);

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

  const portal = PORTAL_CARDS.find((c) => c.role === selectedRole) || null;

  function choosePortal(role) {
    setSelectedRole(role);
    setAuthTab("login");
    setIdentifier("");
    setPassword("");
    setError("");
  }

  function goBackToPortals() {
    setSelectedRole(null);
    setError("");
    setIdentifier("");
    setPassword("");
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
    return (
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-blue-800 sm:text-3xl">
            SmartClinic translates to &ldquo;Care Across India Without Waiting&rdquo;
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
            Switch to any of <strong>{healthCounts?.cities ?? 23} cities across India</strong> (Bhubaneswar, Bengaluru,
            Delhi, Mumbai, Hyderabad, Chennai, Kolkata, Pune &amp; 15+ more) to discover doctors, track live queues,
            receive digital prescriptions, and locate the best pharmacy.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-3">
          {PORTAL_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.role}
                type="button"
                onClick={() => choosePortal(card.role)}
                className={`group flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-8 text-center shadow-sm transition hover:-translate-y-1 hover:shadow-md ${card.topBorder}`}
              >
                <div
                  className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-md transition group-hover:scale-105 ${card.circleBg}`}
                >
                  <Icon className="h-10 w-10" />
                </div>
                <span className="mt-4 text-lg font-bold text-slate-900">{card.title}</span>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{card.tagline}</p>
                <span className="mt-4 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 transition group-hover:bg-slate-900 group-hover:text-white">
                  Sign In / Create Account &rarr;
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-rose-800">SmartClinic All-India Care Network</h3>
            </div>
            <ul className="divide-y divide-slate-100 px-5 text-xs text-slate-700">
              <li className="flex items-start gap-3 py-3.5">
                <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>{healthCounts?.cities ?? 23} Indian Cities</strong> supported live — change your city or
                  use GPS anytime to view local doctors and nearby pharmacies.
                </span>
              </li>
              <li className="flex items-start gap-3 py-3.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>{healthCounts?.doctors ?? 46} Specialist Doctors</strong> active with normal slots, reserved
                  emergency priority slots, and live digital Rx scan attachments.
                </span>
              </li>
              <li className="flex items-start gap-3 py-3.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>{healthCounts?.medical_stores ?? 72} Mapped Medical Stores</strong> stocking{" "}
                  <strong>{healthCounts?.medicines ?? 18} indexed medicines</strong> by active chemical composition.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-bold text-rose-800">Spotlight</h3>
              <span className="text-[11px] font-medium text-slate-400">Live Platform Notices</span>
            </div>
            <ul className="divide-y divide-slate-100 px-5 text-xs text-slate-700">
              <li className="flex items-start gap-3 py-3.5">
                <Zap className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  <strong>PAN-INDIA CITY SWITCHING:</strong> Patients can switch cities in one click or tap{" "}
                  <strong>Use My Current GPS</strong> to check local doctors and nearby pharmacies.
                </span>
              </li>
              <li className="flex items-start gap-3 py-3.5">
                <Zap className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  <strong>EMERGENCY PRIORITY SLOTS:</strong> Urgent cases receive <code>E-xx</code> tokens ahead of
                  standard waiting queues.
                </span>
              </li>
              <li className="flex items-start gap-3 py-3.5">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <strong>DEMO IDS (Password: <code>demo1234</code>):</strong> Patient <code>PAT-101</code> • Doctor{" "}
                  <code>DOC-101</code> (Bhubaneswar), <code>DOC-103</code> (Bengaluru), <code>DOC-105</code> (Delhi) •
                  Pharmacy <code>PHM-101</code>.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {(healthMeta?.demo_mode || healthMeta?.ephemeral_storage) && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-xs text-amber-900">
            <strong>Demo Environment Notice:</strong>{" "}
            {healthMeta?.ephemeral_storage
              ? "This deployment uses ephemeral storage — sample bookings and stock changes may reset on cold starts."
              : "Seeded demo accounts are enabled for testing."}
            {" "}Payments run in Razorpay Sandbox mode unless live keys are configured.
          </div>
        )}
      </div>
    );
  }

  const PortalIcon = portal.icon;

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={goBackToPortals}
        className="mb-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Role Selection
      </button>

      <div className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 ${portal.topBorder}`}>
        <div className="flex items-center gap-3.5">
          <div className={`flex h-12 w-12 items-center justify-center rounded-full text-white ${portal.circleBg}`}>
            <PortalIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{portal.title} Portal</h2>
            <p className="text-xs text-slate-500">
              Sign in with your {portal.title} Unique ID &amp; password or create a new {portal.title.toLowerCase()}{" "}
              account.
            </p>
          </div>
        </div>

        <div className="mt-6 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setAuthTab("login");
              setError("");
            }}
            className={`flex-1 rounded-lg py-2 transition ${
              authTab === "login" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
            }`}
          >
            {portal.title} Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab("register");
              setError("");
            }}
            className={`flex-1 rounded-lg py-2 transition ${
              authTab === "register" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
            }`}
          >
            Create {portal.title} Account
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {authTab === "login" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {portal.title} Unique ID or Email
              </label>
              <input
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={portal.placeholderId}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={
                    portal.role === "doctor"
                      ? "e.g., Dr. Sanjay Mohanty"
                      : portal.role === "pharmacy"
                        ? "e.g., Kalinga Chemist"
                        : "e.g., Riya Das"
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">City in India</label>
                <select
                  aria-label="City in India"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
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
                  <label className="mb-1 block text-xs font-medium text-slate-700">Medical Specialty</label>
                  <input
                    required
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    placeholder="e.g., General Physician, Pediatrics"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {portal.role === "patient" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Known Drug Allergies (optional)
                  </label>
                  <input
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g., Penicillin, Sulfa"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={authTab === "register" ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authTab === "register" ? "At least 6 characters" : "Enter password"}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>

          {authTab === "register" && (
            <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                required
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>
                I consent to SmartClinic storing my account and health visit details strictly for queue, prescription,
                and pharmacy workflows under the <strong>DPDP Act 2023</strong> privacy notice (export or erase anytime).
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${portal.buttonBg}`}
          >
            {loading
              ? "Please wait..."
              : authTab === "login"
                ? `Sign In to ${portal.title} Dashboard`
                : `Create ${portal.title} Account & Enter`}
          </button>
        </form>

        {authTab === "login" && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Demo {portal.title} Accounts (Password: demo1234 — click to autofill)
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {portal.demos.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setIdentifier(d.id);
                    setPassword("demo1234");
                    setError("");
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition hover:opacity-80 ${portal.accentBadge}`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
