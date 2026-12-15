# SmartClinic India — Primary Web Application & Portal Entry

- **Scope:** Landing / role-selection entry (`LoginView`), portal sign-in & registration, `TopBar`, `PatientDashboard` (+ subcomponents), `DoctorDashboard`, `PharmacyDashboard`, and modals (`RazorpayCheckoutModal`, `AlternativesModal`, `PrivacyModal`).
- **Mode:** `operate` (task-oriented clinic portals with a clear, live-data entry home screen).
- **Audience:** Patients across 23 Indian cities (mobile & desktop), clinic doctors, and pharmacy counter staff.
- **Job:** Discover doctors by city/GPS, track live OPD queue tokens and emergency priority slots, issue/read digital prescriptions with QR PDFs, compare composition alternatives, and manage owner-scoped pharmacy stock & 30-minute holds.
- **Proof:** Real live `/api/health`, `/api/cities`, `/api/doctors`, and `/api/queue/live` data (no invented reviews or commercial claims).
- **Constraints:** Preserve all API routes, auth flows, Razorpay sandbox honesty, DPDP Act 2023 consent/export/erasure controls, demo accounts, and zero violet/indigo/lavender hues.

## Direction contract

- **THESIS:** Civic Hospital Wayfinding Plaque — SmartClinic India presents the calm clarity of modern mineral-teal hospital signage and live departure boards, replacing the generic blue-gradient university-portal grid and SaaS card soup.
- **OWN-WORLD:** Deep mineral-teal `#0b4a52` shell header and departure strips, cool alabaster `#f3f5f3` ground, recessed sage-stone `#e6ece9` toolbars, crisp `#ffffff` task sheets with `1px solid #ced8d4` hairlines, `Host Grotesk` UI/display typography paired strictly with `JetBrains Mono` tabular numerals for tokens (`T-01`, `E-01`), IDs, order numbers, and wait timers; semantic oxblood `#a83226` (emergency/error), ochre `#8a5410` (hold/sandbox/warning), forest `#216140` (open/paid/in stock), and slate-teal `#145a70` (active/info), always paired with text labels.
- **STORY:** A visitor immediately understands what SmartClinic covers (23 cities, 46 doctors, 72 medical stores), inspects live doctor/token availability right on the first screen, enters the exact Patient, Doctor, or Pharmacy portal, and completes queue, prescription, and store tasks without clutter or re-learning controls.
- **FIRST VIEWPORT:** Sticky mineral-teal `#0b4a52` top bar spanning equal container edges; clean 12-column split hero on `#f3f5f3` with category-first `Host Grotesk` headline, hard-fact lead, two verb-object actions on the left, and a live OPD Clinic Departure Board pulling real `/api/doctors` and `/api/queue/live` rows on the right — zero fold clipping, zero marketing slogans.
- **FORM:** Civic Hospital Wayfinding Plaque, candidate 5 of 7 (assigned), `seed:98ff49ac2f398237`. Raised by declined challengers: strict tabular numeric columns (`ikeda-datamatics`), text-paired semantic status coding (`brand-identity-canon-saville-catalog-sleeve`), single-grotesk weight steps and hairline spacing (`design-annual-s-plate-section`), and scaled priority badge hierarchy (`notation-diagram-systems-star-atlas`).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
