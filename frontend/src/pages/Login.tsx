import { useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  ShieldCheck,
  Factory,
  ChartNoAxesCombined,
} from "lucide-react";
import { useAuth } from "../App";
import { api, errorText } from "../services/api";
import { Field, Notice } from "../components/common";
import { Button } from "../components/ui/button";
import { toast } from "sonner";
export function Login() {
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [register, setRegister] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      setUser(
        (await api.post(register ? "/auth/register" : "/auth/login", data))
          .data,
      );
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function demo() {
    setBusy(true);
    try {
      setUser((await api.post("/auth/demo")).data);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <section className="login-story">
        <div className="brand">
          <div className="brand-icon">
            <Activity />
          </div>
          <span>MaintenAI</span>
        </div>
        <div>
          <div className="eyebrow">MAINTENANCE, WITH FORESIGHT.</div>
          <h1>
            Understand your machines.
            <br />
            <span className="muted">Before they need you.</span>
          </h1>
          <p>
            A focused workspace for machine health, explainable predictions, and
            better maintenance decisions.
          </p>
          <div className="login-features">
            <span>
              <Factory />
              Connected machine registry
            </span>
            <span>
              <ChartNoAxesCombined />
              Evaluated machine learning
            </span>
            <span>
              <ShieldCheck />
              Explainable operating-point assessments
            </span>
          </div>
        </div>
        <small>Built for engineering. Grounded in data.</small>
      </section>
      <section className="login-form">
        <div className="login-box">
          <div className="eyebrow">YOUR ENGINEERING WORKSPACE</div>
          <h2>{register ? "Create your account" : "Welcome back"}</h2>
          <p className="muted">
            {register
              ? "Start a private maintenance workspace."
              : "Sign in to monitor, assess, and plan."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <Field label="Name">
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </Field>
            )}
            <Field label="Email address">
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="engineer@example.com"
                required
              />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={8}
                maxLength={128}
                placeholder="At least 8 characters"
              />
            </Field>
            <Button disabled={busy} type="submit">
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
              <ArrowRight size={16} />
            </Button>
          </form>
          <div className="divider">
            <span>or explore the platform</span>
          </div>
          <Button variant="outline" disabled={busy} onClick={demo}>
            Enter demo workspace
            <ArrowRight size={16} />
          </Button>
          <button
            className="text-button"
            onClick={() => setRegister(!register)}
          >
            {register
              ? "Already registered? Sign in"
              : "New here? Create an account"}
          </button>
          <Notice>
            Demo machines and tasks are examples. Live monitoring uses
            explicitly simulated readings.
          </Notice>
        </div>
      </section>
    </div>
  );
}
