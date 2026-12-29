import { useState, type FormEvent } from "react";
import {
  Plus,
  Check,
  FileChartColumn,
  Bell,
  Wrench,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { useApi } from "../hooks/useApi";
import { useAuth } from "../App";
import { api, errorText, download } from "../services/api";
import {
  Header,
  Card,
  State,
  Field,
  Modal,
  Status,
  DataTable,
  Notice,
} from "../components/common";
import { Button } from "../components/ui/button";
import type { Machine } from "../types";
import type { ColumnDef } from "@tanstack/react-table";
export function Maintenance() {
  const tasks = useApi<any[]>("/maintenance");
  const machines = useApi<Machine[]>("/machines");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data: any = Object.fromEntries(new FormData(e.currentTarget));
    data.machine_id = Number(data.machine_id);
    try {
      await api.post("/maintenance", data);
      setOpen(false);
      toast.success("Maintenance scheduled");
      void tasks.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  async function update(id: number, status: string) {
    try {
      await api.patch(`/maintenance/${id}`, { status });
      toast.success("Task updated");
      void tasks.reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  const columns: ColumnDef<any, any>[] = [
    { accessorKey: "title", header: "Task" },
    {
      accessorKey: "machine_id",
      header: "Machine",
      cell: ({ getValue }) =>
        machines.data?.find((m) => m.id === getValue())?.name ||
        `#${getValue()}`,
    },
    {
      accessorKey: "priority",
      header: "Priority",
      cell: ({ getValue }) => <Status value={getValue()} />,
    },
    { accessorKey: "due_date", header: "Scheduled date" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Status
          value={row.original.overdue ? "overdue" : row.original.status}
        />
      ),
    },
    { accessorKey: "notes", header: "Notes" },
    {
      id: "action",
      header: "Update",
      cell: ({ row }) => (
        <select
          aria-label={`Status for ${row.original.title}`}
          value={row.original.status}
          onChange={(e) => void update(row.original.id, e.target.value)}
        >
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
        </select>
      ),
    },
  ];
  const attention =
    machines.data?.filter((m) =>
      ["critical", "attention"].includes(m.status),
    ) || [];
  return (
    <>
      <Header
        title="Maintenance"
        description="Turn machine insights into a practical inspection schedule."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={15} />
            Schedule maintenance
          </Button>
        }
      />
      {attention.length > 0 && (
        <Notice>
          {attention
            .map(
              (m) =>
                `${m.name}: inspect tool wear, coolant and lubrication based on the latest ${m.status} assessment.`,
            )
            .join(" ")}
        </Notice>
      )}
      <div className="grid-three">
        {[
          [
            "Scheduled",
            tasks.data?.filter((t) => t.status !== "completed").length || 0,
          ],
          ["Overdue", tasks.data?.filter((t) => t.overdue).length || 0],
          [
            "Completed",
            tasks.data?.filter((t) => t.status === "completed").length || 0,
          ],
        ].map(([l, v]) => (
          <Card key={l} title={String(l)}>
            <div className="kpi-number">{v}</div>
          </Card>
        ))}
      </div>
      <Card title="Maintenance history">
        <div className="filter-row">
          <select
            aria-label="Maintenance filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["all", "scheduled", "in_progress", "completed", "overdue"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </div>
        {tasks.loading || tasks.error ? (
          <State
            loading={tasks.loading}
            error={tasks.error}
            onRetry={tasks.reload}
          />
        ) : (
          <DataTable
            data={(tasks.data || []).filter(
              (t) =>
                filter === "all" ||
                (filter === "overdue" ? t.overdue : t.status === filter),
            )}
            columns={columns}
          />
        )}
      </Card>
      <Modal
        title="Schedule maintenance"
        description="Assign a priority and inspection date to a registered machine."
        open={open}
        onOpenChange={setOpen}
      >
        <form onSubmit={save} className="form-stack">
          <Field label="Machine">
            <select name="machine_id" required>
              <option value="">Select machine</option>
              {machines.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Task title">
            <input name="title" required maxLength={200} />
          </Field>
          <div className="form-grid">
            <Field label="Priority">
              <select name="priority">
                {["low", "medium", "high", "critical"].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Inspection date">
              <input name="due_date" type="date" required />
            </Field>
          </div>
          <Field label="Notes">
            <textarea name="notes" maxLength={2000} />
          </Field>
          <Button type="submit">
            <Wrench size={15} />
            Create task
          </Button>
        </form>
      </Modal>
    </>
  );
}
export function Notifications() {
  const { data, loading, error, reload } = useApi<any[]>("/notifications");
  const [filter, setFilter] = useState("all");
  async function mark(id: number) {
    try {
      await api.patch(`/notifications/${id}`);
      void reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  const filtered = (data || []).filter(
    (n) =>
      filter === "all" || (filter === "unread" ? !n.read : n.kind === filter),
  );
  return (
    <>
      <Header
        title="Notifications"
        description="Failure-risk signals, unusual conditions, and maintenance reminders."
        actions={
          <Button variant="outline" onClick={() => void reload()}>
            Refresh
          </Button>
        }
      />
      <Card title="Notification history">
        <div className="filter-row">
          <select
            value={filter}
            aria-label="Notification filter"
            onChange={(e) => setFilter(e.target.value)}
          >
            {["all", "unread", "failure", "anomaly", "maintenance", "info"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
          <span className="muted">
            {data?.filter((n) => !n.read).length || 0} unread
          </span>
        </div>
        {loading || error ? (
          <State loading={loading} error={error} onRetry={reload} />
        ) : filtered.length ? (
          <div className="list">
            {filtered.map((n) => (
              <div
                className={`list-item notification ${n.read ? "is-read" : ""}`}
                key={n.id}
              >
                <div className="icon-box">
                  <Bell size={17} />
                </div>
                <div>
                  <strong>
                    {n.kind} {!n.read && <span className="dot" />}
                  </strong>
                  <p>{n.message}</p>
                  <small>{new Date(n.created_at).toLocaleString()}</small>
                </div>
                {!n.read && (
                  <Button
                    variant="outline"
                    aria-label={`Mark notification ${n.id} read`}
                    onClick={() => void mark(n.id)}
                  >
                    <Check size={14} />
                    Mark read
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <State empty="No matching notifications" />
        )}
      </Card>
    </>
  );
}
export function Reports() {
  const [busy, setBusy] = useState("");
  async function generate(kind: string, format: string) {
    setBusy(`${kind}-${format}`);
    try {
      await download(
        `/reports/${kind}?format=${format}`,
        `maintenai-${kind}.${format}`,
      );
      toast.success("Report downloaded");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <Header
        title="Reports"
        description="Export a documented snapshot of your workspace and model evidence."
      />
      <Notice>
        Reports use persisted application records and actual saved evaluation
        outputs. They retain the synthetic-data and simulation limitations.
      </Notice>
      <div className="grid-two">
        {[
          {
            kind: "health",
            title: "Machine health",
            description:
              "Equipment inventory and the latest assessed machine condition.",
          },
          {
            kind: "predictions",
            title: "Failure predictions",
            description:
              "Saved inputs, assessed probability, model version, and timestamps.",
          },
          {
            kind: "maintenance",
            title: "Maintenance history",
            description:
              "Inspection schedules, task priorities, completion and overdue status.",
          },
          {
            kind: "models",
            title: "Model performance",
            description:
              "Validation comparisons and untouched-test metrics from actual training.",
          },
          {
            kind: "datasets",
            title: "Dataset analysis",
            description:
              "Schema, missing values, class balance, summary statistics and source.",
          },
        ].map((r) => (
          <Card key={r.kind}>
            <div className="report-icon">
              <FileChartColumn size={24} />
            </div>
            <h2>{r.title}</h2>
            <p>{r.description}</p>
            <div className="actions">
              {["pdf", "csv"].map((f) => (
                <Button
                  key={f}
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => void generate(r.kind, f)}
                >
                  <Download size={15} />
                  {busy === `${r.kind}-${f}` ? "Generating…" : f.toUpperCase()}
                </Button>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
export function SettingsPage() {
  const { user, setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v: any = Object.fromEntries(new FormData(e.currentTarget));
    v.notifications = v.notifications === "on";
    for (const k of [
      "simulation_interval",
      "alert_threshold",
      "anomaly_threshold",
    ])
      v[k] = Number(v[k]);
    setBusy(true);
    try {
      setUser((await api.put("/settings", v)).data);
      toast.success("Preferences saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="Settings"
        description="Make your workspace work the way you do."
      />
      <form onSubmit={submit}>
        <div className="grid-two">
          <Card
            title="Profile"
            description="Your private engineering workspace"
          >
            <div className="form-stack">
              <Field label="Display name">
                <input
                  name="name"
                  defaultValue={user?.name}
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Email">
                <input value={user?.email || ""} disabled />
              </Field>
            </div>
          </Card>
          <Card
            title="Appearance"
            description="A focused interface, day or night"
          >
            <Field label="Theme">
              <select
                name="theme"
                defaultValue={user?.preferences.theme || "dark"}
              >
                <option value="dark">Dark monochrome</option>
                <option value="light">Light monochrome</option>
              </select>
            </Field>
          </Card>
          <Card
            title="Simulation"
            description="Default settings for the sensor simulator"
          >
            <Field label="Simulation interval · seconds">
              <input
                name="simulation_interval"
                type="number"
                step={1}
                min={1}
                max={30}
                defaultValue={user?.preferences.simulation_interval || 2}
                required
              />
            </Field>
            <p>
              Monitoring is a generated simulation and does not connect to
              physical hardware.
            </p>
          </Card>
          <Card
            title="Alerts"
            description="Control notification generation and detection thresholds"
          >
            <div className="form-stack">
              <label className="checkbox">
                <input
                  name="notifications"
                  type="checkbox"
                  defaultChecked={user?.preferences.notifications !== false}
                />
                Enable workspace notifications
              </label>
              <Field
                label="High-risk alert probability"
                hint="Critical status uses the greater of this value and the model decision threshold."
              >
                <input
                  name="alert_threshold"
                  type="number"
                  step={0.01}
                  min={0.05}
                  max={0.99}
                  defaultValue={user?.preferences.alert_threshold ?? 0.5}
                  required
                />
              </Field>
              <Field
                label="Anomaly decision threshold"
                hint="Lower decision scores than this value are flagged."
              >
                <input
                  name="anomaly_threshold"
                  type="number"
                  step={0.01}
                  min={-0.5}
                  max={0.5}
                  defaultValue={user?.preferences.anomaly_threshold ?? 0}
                  required
                />
              </Field>
            </div>
          </Card>
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save preferences"}
        </Button>
      </form>
    </>
  );
}
