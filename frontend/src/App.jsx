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
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-10 sm:px-6">
      <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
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

  return (
    <ErrorBoundary>
      <ToastProvider>
        <div className="min-h-screen bg-slate-50">
          <TopBar
            user={user}
            apiOnline={apiOnline}
            onLogout={handleLogout}
            onOpenPrivacy={() => setPrivacyOpen(true)}
          />

          {!apiOnline && !checkingSession && (
            <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              <strong>Backend is not running at {api.baseUrl || "this origin"}.</strong> Start the FastAPI server from{" "}
              <code>backend/</code> with{" "}
              <code className="rounded bg-rose-100 px-1.5 py-0.5">uvicorn main:app --reload</code>
            </div>
          )}

          {checkingSession ? (
            <div className="py-20 text-center text-sm text-slate-500">Connecting to SmartClinic...</div>
          ) : !user ? (
            <LoginView onAuthenticated={handleAuthenticated} healthCounts={healthCounts} healthMeta={healthMeta} />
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
