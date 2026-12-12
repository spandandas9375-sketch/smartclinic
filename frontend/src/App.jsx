import { useEffect, useState } from "react";
import { api, getAuthToken, setAuthToken } from "./api/client";
import DoctorDashboard from "./components/DoctorDashboard";
import LoginView from "./components/LoginView";
import PatientDashboard from "./components/PatientDashboard";
import PharmacyDashboard from "./components/PharmacyDashboard";
import TopBar from "./components/TopBar";

export default function App() {
  const [user, setUser] = useState(null);
  const [healthCounts, setHealthCounts] = useState(null);
  const [apiOnline, setApiOnline] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let ignore = false;
    async function bootstrap() {
      try {
        const health = await api.getHealth();
        if (!ignore) {
          setApiOnline(true);
          setHealthCounts(health.counts || null);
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
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopBar user={user} apiOnline={apiOnline} onLogout={handleLogout} />

      {!apiOnline && !checkingSession && (
        <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <strong>Backend is not running at {api.baseUrl}.</strong> Start it in{" "}
          <code>Desktop/SMARTCLINIC/backend</code> with{" "}
          <code className="rounded bg-rose-100 px-1.5 py-0.5">.venv/bin/uvicorn main:app --reload</code>
        </div>
      )}

      {checkingSession ? (
        <div className="py-20 text-center text-sm text-slate-500">Connecting to SmartClinic...</div>
      ) : !user ? (
        <LoginView onAuthenticated={handleAuthenticated} healthCounts={healthCounts} />
      ) : user.role === "doctor" ? (
        <DoctorDashboard />
      ) : user.role === "pharmacy" ? (
        <PharmacyDashboard />
      ) : (
        <PatientDashboard user={user} onUserUpdated={setUser} />
      )}
    </div>
  );
}
