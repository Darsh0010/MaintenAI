import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ScanLine, Upload, Download, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import {
  Header,
  Card,
  State,
  Field,
  Status,
  DataTable,
  Notice,
} from "../components/common";
import { Button } from "../components/ui/button";
import { useApi } from "../hooks/useApi";
import { api, errorText, downloadJSONRows } from "../services/api";
import type { Machine, Prediction } from "../types";
import type { ColumnDef } from "@tanstack/react-table";
export function PredictionPage() {
  const [params] = useSearchParams();
  const machines = useApi<Machine[]>("/machines");
  const history = useApi<Prediction[]>("/predictions");
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [unit, setUnit] = useState("K");
  const [batch, setBatch] = useState<any[]>([]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v: any = Object.fromEntries(new FormData(e.currentTarget));
    for (const key of [
      "machine_id",
      "air_temperature",
      "process_temperature",
      "rotational_speed",
      "torque",
      "tool_wear",
    ])
      v[key] = Number(v[key]);
    if (unit === "C") {
      v.air_temperature += 273.15;
      v.process_temperature += 273.15;
    }
    setBusy(true);
    try {
      setResult((await api.post("/predictions", v)).data);
      toast.success("Assessment saved");
      void history.reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    const data = new FormData();
    data.append("file", file);
    setBusy(true);
    try {
      setBatch((await api.post("/predictions/batch", data)).data);
      toast.success("Batch assessment complete");
      void history.reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const columns: ColumnDef<Prediction, any>[] = [
    { accessorKey: "id", header: "Assessment" },
    { accessorKey: "machine_id", header: "Machine ID" },
    {
      accessorKey: "created_at",
      header: "Timestamp",
      cell: ({ getValue }) => new Date(getValue()).toLocaleString(),
    },
    {
      id: "condition",
      header: "Condition",
      accessorFn: (r) => r.result.condition,
      cell: ({ getValue }) => <Status value={getValue()} />,
    },
    {
      id: "probability",
      header: "Failure probability",
      accessorFn: (r) => r.result.failure_probability,
      cell: ({ getValue }) => (getValue() * 100).toFixed(1) + "%",
    },
    {
      id: "explain",
      header: "",
      cell: ({ row }) => (
        <Link to={`/explainability?prediction=${row.original.id}`}>
          Explain
          <ArrowUpRight size={14} />
        </Link>
      ),
    },
  ];
  return (
    <>
      <Header
        title="Failure prediction"
        description="Assess an operating point with the evaluated AI4I classification model."
      />
      <Notice>
        These probabilities describe synthetic AI4I conditions. They do not
        predict failure within a future time horizon or establish real CNC
        reliability. Random failures cannot reliably be inferred.
      </Notice>
      <div className="grid-two">
        <Card
          title="Operating conditions"
          description="Six model inputs. Machine identity is never a predictive feature."
        >
          <form onSubmit={submit} className="form-grid">
            <Field label="Machine">
              <select
                name="machine_id"
                defaultValue={params.get("machine") || ""}
                required
              >
                <option value="" disabled>
                  Select a supported machine
                </option>
                {machines.data
                  ?.filter((m) => m.model_available)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · #{m.id}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Product quality">
              <select name="quality">
                <option value="L">Low</option>
                <option value="M">Medium</option>
                <option value="H">High</option>
              </select>
            </Field>
            <Field label="Temperature unit">
              <select
                aria-label="Temperature unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              >
                <option value="K">Kelvin (K)</option>
                <option value="C">Celsius (°C)</option>
              </select>
            </Field>
            <div />
            <Field label={`Air temperature · ${unit}`}>
              <input
                key={`air-${unit}`}
                name="air_temperature"
                type="number"
                step="0.01"
                required
                min={unit === "K" ? 280 : 6.85}
                max={unit === "K" ? 330 : 56.85}
                defaultValue={unit === "K" ? 300 : 26.85}
              />
            </Field>
            <Field label={`Process temperature · ${unit}`}>
              <input
                key={`process-${unit}`}
                name="process_temperature"
                type="number"
                step="0.01"
                required
                min={unit === "K" ? 290 : 16.85}
                max={unit === "K" ? 360 : 86.85}
                defaultValue={unit === "K" ? 310 : 36.85}
              />
            </Field>
            <Field label="Rotational speed · rpm">
              <input
                name="rotational_speed"
                type="number"
                min={500}
                max={3500}
                required
                defaultValue={1500}
              />
            </Field>
            <Field label="Torque · Nm">
              <input
                name="torque"
                type="number"
                min={0}
                max={100}
                step="0.1"
                required
                defaultValue={40}
              />
            </Field>
            <Field label="Tool wear · min">
              <input
                name="tool_wear"
                type="number"
                min={0}
                max={300}
                step="0.1"
                required
                defaultValue={100}
              />
            </Field>
            <div className="form-span">
              <Button
                type="submit"
                disabled={
                  busy || !machines.data?.some((m) => m.model_available)
                }
              >
                <ScanLine size={16} />
                {busy ? "Assessing…" : "Run assessment"}
              </Button>
            </div>
          </form>
          {machines.error && <p role="alert">{machines.error}</p>}
        </Card>
        <Card
          title="Assessment result"
          description="Saved with model version and input context"
        >
          {result ? (
            <div className="result">
              <Status value={result.condition} />
              <div className="result-number">
                {(result.failure_probability * 100).toFixed(1)}
                <span>%</span>
              </div>
              <p className="muted">Dataset-domain failure probability</p>
              <div className="risk-track">
                <div
                  style={{ width: `${result.failure_probability * 100}%` }}
                />
              </div>
              <h3>Potential failure modes</h3>
              {result.failure_modes.map((m: any) => (
                <div className="metric-row" key={m.mode}>
                  <span>{m.mode}</span>
                  <span>
                    {m.detected ? "Flagged" : "Not flagged"} ·{" "}
                    {(m.score * 100).toFixed(1)}% score
                  </span>
                </div>
              ))}
              <small>
                Mode scores are uncalibrated indicators; RNF is excluded.
              </small>
              <h3>Suggested inspection</h3>
              {result.actions.map((a: string) => (
                <p key={a}>{a}</p>
              ))}
              <p className="muted">
                {result.model_version}
                <br />
                {new Date(result.timestamp).toLocaleString()}
              </p>
              <Button asChild variant="outline">
                <Link to={`/explainability?prediction=${result.id}`}>
                  View contributing factors
                  <ArrowUpRight size={14} />
                </Link>
              </Button>
            </div>
          ) : (
            <State empty="Ready when you are" />
          )}
        </Card>
      </div>
      <Card
        title="Batch assessment"
        description="Upload up to 500 rows. Temperatures must be Kelvin; columns must match the API schema."
      >
        <div className="upload-row">
          <Button
            variant="outline"
            onClick={() =>
              downloadJSONRows(
                [
                  {
                    machine_id:
                      machines.data?.find((m) => m.model_available)?.id || 1,
                    quality: "M",
                    air_temperature: 300,
                    process_temperature: 310,
                    rotational_speed: 1500,
                    torque: 40,
                    tool_wear: 100,
                  },
                ],
                "prediction-template.csv",
              )
            }
          >
            <Download size={15} />
            CSV template
          </Button>
          <label className="btn btn-outline">
            <Upload size={15} />
            Upload CSV
            <input
              aria-label="Upload prediction CSV"
              type="file"
              accept=".csv"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                if (e.target.files?.[0]) void upload(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </label>
          {batch.length > 0 && (
            <Button
              onClick={() => downloadJSONRows(batch, "batch-predictions.csv")}
            >
              <Download size={15} />
              Download {batch.length} results
            </Button>
          )}
        </div>
      </Card>
      <Card title="Prediction history">
        <div className="card-inline-action">
          <Button
            variant="outline"
            onClick={() =>
              downloadJSONRows(
                (history.data || []).map((p) => ({
                  id: p.id,
                  machine_id: p.machine_id,
                  ...p.result,
                })),
                "predictions.csv",
              )
            }
          >
            Export CSV
          </Button>
        </div>
        {history.loading || history.error ? (
          <State
            loading={history.loading}
            error={history.error}
            onRetry={history.reload}
          />
        ) : (
          <DataTable data={history.data || []} columns={columns} />
        )}
      </Card>
    </>
  );
}
