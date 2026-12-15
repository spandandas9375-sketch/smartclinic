import { Suspense, lazy, useEffect, useState } from "react";
import { api, getAuthToken, setAuthToken } from "./api/client";
import ErrorBoundary from "./components/ErrorBoundary";
import LoginView from "./components/LoginView";
import PrivacyModal from "./components/PrivacyModal";
import { ToastProvider } from "./components/ToastProvider";
import TopBar from "./components/TopBar";

const PatientDashboard = lazy(() => import("./components/PatientDashboard"));
const DoctorDashboard = lazy(() => import("./components/DoctorDashboard"));
const PharmacyDashboard = lazy(() => import("./components/PharmacyDashboard"));

function PortalLoadingFallback() {
  return (
    <div className="sc-wrap space-y-4 py-8">
      <div className="h-24 animate-pulse rounded-[14px] border border-[var(--sc-border)] bg-[var(--sc-surface)]" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-44 animate-pulse rounded-[14px] border border-[var(--sc-border)] bg-[var(--sc-surface)]" />
        <div className="h-44 animate-pulse rounded-[14px] border border-[var(--sc-border)] bg-[var(--sc-surface)]" />
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [healthCounts, setHealthCounts] = useState(null);
  const [healthMeta, setHealthMeta] = useState(null);
  const [apiOnline, setApiOnline] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function bootstrap() {
      try {
        const health = await api.getHealth();
        if (!ignore) {
          setApiOnline(true);
          setHealthCounts(health.counts || null);
          setHealthMeta({
            demo_mode: Boolean(health.demo_mode),
            ephemeral_storage: Boolean(health.ephemeral_storage),
          });
        }
        if (getAuthToken()) {
          const me = await api.me();
          if (!ignore) setUser(me.user);
        }
      } catch {
        setAuthToken("");
      } finally {
        if (!ignore) setCheckingSession(false);
      }
    }
    bootstrap();
    return () => {
      ignore = true;
    };
  }, []);

  function handleAuthenticated(authResponse) {
    setAuthToken(authResponse.access_token);
    setUser(authResponse.user);
    setApiOnline(true);
  }

  function handleLogout() {
    setAuthToken("");
    setUser(null);
    setPrivacyOpen(false);
  }

  function handleGoHome() {
    if (!user) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
        <div className="flex min-h-screen flex-col bg-[var(--sc-bg)] text-[var(--sc-ink)]">
          <TopBar
            user={user}
            apiOnline={apiOnline}
            onLogout={handleLogout}
            onOpenPrivacy={() => setPrivacyOpen(true)}
            onGoHome={handleGoHome}
          />

          {!apiOnline && !checkingSession && (
            <div className="sc-wrap mt-5">
              <div
                role="alert"
                className="rounded-[10px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-4 py-3 text-[13px] text-[var(--sc-danger)]"
              >
                <strong>Backend offline at {api.baseUrl || "this origin"}.</strong> Start the FastAPI server from{" "}
                <code className="sc-mono rounded bg-white/70 px-1.5 py-0.5">backend/</code> with{" "}
                <code className="sc-mono rounded bg-white/70 px-1.5 py-0.5">uvicorn main:app --reload</code>.
              </div>
            </div>
          )}

          <main id="main-content" className="flex-1">
            {checkingSession ? (
              <PortalLoadingFallback />
            ) : !user ? (
              <LoginView
                onAuthenticated={handleAuthenticated}
                healthCounts={healthCounts}
                healthMeta={healthMeta}
                apiOnline={apiOnline}
              />
            ) : (
              <Suspense fallback={<PortalLoadingFallback />}>
                {user.role === "doctor" ? (
                  <DoctorDashboard />
                ) : user.role === "pharmacy" ? (
                  <PharmacyDashboard />
                ) : (
                  <PatientDashboard user={user} onUserUpdated={setUser} />
                )}
              </Suspense>
            )}
          </main>

          <PrivacyModal
            open={privacyOpen}
            user={user}
            onClose={() => setPrivacyOpen(false)}
            onDeleted={handleLogout}
          />
        </div>
      </ToastProvider>
    </ErrorBoundary>
  );
}
