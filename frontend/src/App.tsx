import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { api } from "./services/api";
import type { User } from "./types";
import { State } from "./components/common";
import { Layout } from "./layouts/Layout";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Machines, MachineDetail } from "./pages/Machines";
import { PredictionPage } from "./pages/Prediction";
import { Monitoring } from "./pages/Monitoring";
import {
  Anomalies,
  RUL,
  Explainability,
  Models,
  Datasets,
} from "./pages/Analysis";
import {
  Maintenance,
  Notifications,
  Reports,
  SettingsPage,
} from "./pages/Operations";
const AuthContext = createContext<{
  user: User | null;
  setUser: (u: User | null) => void;
}>({ user: null, setUser: () => {} });
export function useAuth() {
  return useContext(AuthContext);
}
function Protected({ children }: { children: ReactNode }) {
  return useAuth().user ? children : <Navigate to="/login" replace />;
}
export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api
      .get("/auth/me")
      .then((r) => setUser(r.data))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = user?.preferences?.theme || "dark";
  }, [user]);
  if (loading) return <State loading />;
  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <Toaster
        theme={user?.preferences?.theme || "dark"}
        richColors={false}
        position="bottom-right"
      />
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/dashboard" replace /> : <Login />}
        />
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/machines" element={<Machines />} />
          <Route path="/machines/:id" element={<MachineDetail />} />
          <Route path="/prediction" element={<PredictionPage />} />
          <Route path="/monitoring" element={<Monitoring />} />
          <Route path="/anomalies" element={<Anomalies />} />
          <Route path="/rul" element={<RUL />} />
          <Route path="/explainability" element={<Explainability />} />
          <Route path="/models" element={<Models />} />
          <Route path="/datasets" element={<Datasets />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route
          path="*"
          element={<Navigate to={user ? "/dashboard" : "/login"} replace />}
        />
      </Routes>
    </AuthContext.Provider>
  );
}
