import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useApi } from "../hooks/useApi";
import {
  Header,
  Card,
  State,
  RecordTable,
  Notice,
  Field,
  ExportButton,
} from "../components/common";
import { LinePlot, Bars } from "../components/charts";
import { Button } from "../components/ui/button";
import { api, errorText, download } from "../services/api";
import type { Machine, Prediction } from "../types";
export function Anomalies() {
  const [machine, setMachine] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const ms = useApi<Machine[]>("/machines");
  const query = new URLSearchParams();
  if (machine) query.set("machine_id", machine);
  if (start) query.set("start", start);
  if (end) query.set("end", end);
  const { data, loading, error, reload } = useApi<any[]>(`/anomalies?${query}`);
  return (
    <>
      <Header
        title="Anomaly detection"
        description="Isolation Forest identifies operating points outside learned patterns."
      />
      <Notice>
        Scores below your configured anomaly threshold create records. An
        unusual reading is not proof of a failure. Threshold changes are
        available in Settings.
      </Notice>
      <Card>
        <div className="filter-row">
          <Field label="Machine">
            <select
              value={machine}
              onChange={(e) => setMachine(e.target.value)}
            >
              <option value="">All machines</option>
              {ms.data?.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From">
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Field>
          <Field label="To">
            <input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </Field>
          <Button variant="outline" onClick={() => void reload()}>
            Refresh
          </Button>
        </div>
      </Card>
      <Card
        title="Anomaly scores"
        description="Lower Isolation Forest decision scores indicate more unusual observations"
      >
        {loading || error ? (
          <State loading={loading} error={error} />
        ) : data?.length ? (
          <LinePlot
            data={[...data].reverse().map((d) => ({
              ...d,
              time: new Date(d.created_at).toLocaleTimeString(),
            }))}
            x="time"
            lines={[
              { key: "score", name: "Decision score" },
              { key: "threshold", name: "Configured threshold" },
            ]}
          />
        ) : (
          <State empty="No anomalous readings recorded" />
        )}
      </Card>
      <Card title="Anomaly history">
        <RecordTable
          rows={(data || []).map((a) => ({
            id: a.id,
            machine_id: a.machine_id,
            score: a.score,
            threshold: a.threshold,
            created_at: a.created_at,
            ...a.values,
          }))}
        />
      </Card>
    </>
  );
}
export function RUL() {
  const { data, loading, error } = useApi("/rul");
  const history = useApi<any[]>("/rul/history");
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [cycle, setCycle] = useState("");
  const [snapshot, setSnapshot] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const values = JSON.parse(String(form.values));
      setBusy(true);
      setResult(
        (await api.post("/rul", { cycle: Number(form.cycle), ...values })).data,
      );
      void history.reload();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="Remaining useful life"
        description="A separate prognostics task for NASA C-MAPSS FD001 turbofan engines."
      />
      <Notice>
        AI4I cannot supply CNC remaining useful life. This module uses
        independent run-to-failure engine trajectories with engine-level
        validation.
      </Notice>
      {loading || error ? (
        <State loading={loading} error={error} />
      ) : !data?.available ? (
        <Card title="C-MAPSS model not available">
          <p>{data?.reason}</p>
          <pre>python -m ml.rul.train</pre>
          <p>
            See datasets/README.md for the source, expected files, and manual
            download instructions.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid-three">
            {[
              ["Test MAE", data.test_mae],
              ["Test RMSE", data.test_rmse],
              ["Validation MAE", data.validation_mae],
            ].map(([l, v]) => (
              <Card key={l} title={l}>
                <div className="sensor-number">
                  {Number(v).toFixed(2)} <small>cycles</small>
                </div>
              </Card>
            ))}
          </div>
          <Card
            title="Actual versus predicted RUL"
            description={`${data.engine_count} independent official test engines`}
          >
            <LinePlot
              data={data.curve}
              x="unit"
              lines={[
                { key: "actual", name: "Actual cycles" },
                { key: "predicted", name: "Predicted cycles" },
              ]}
            />
            <p>{data.limitations}</p>
          </Card>
          {data.degradation && (
            <Card
              title="Equipment degradation · test engine 1"
              description="True remaining cycles versus estimates across the observed run"
            >
              <LinePlot
                data={data.degradation}
                x="cycle"
                lines={[
                  { key: "actual", name: "Actual RUL" },
                  { key: "predicted", name: "Estimated RUL" },
                ]}
              />
            </Card>
          )}
          <Card
            title="Estimate engine RUL"
            description="Supply an FD001 sensor snapshot: 3 settings and 21 sensor readings in NASA column order."
          >
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.get("/rul/example");
                  setCycle(String(r.data.cycle));
                  setSnapshot(
                    JSON.stringify({
                      settings: r.data.settings,
                      sensors: r.data.sensors,
                    }),
                  );
                  toast.success(r.data.source);
                } catch (e) {
                  toast.error(errorText(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Load official test engine 1 snapshot
            </Button>
            <form className="form-stack" onSubmit={submit}>
              <Field label="Operating cycle">
                <input
                  name="cycle"
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  type="number"
                  min={1}
                  max={10000}
                  required
                />
              </Field>
              <Field label="Settings and sensors JSON">
                <textarea
                  name="values"
                  value={snapshot}
                  onChange={(e) => setSnapshot(e.target.value)}
                  rows={5}
                  required
                  placeholder={
                    '{"settings":[...3 values],"sensors":[...21 values]}'
                  }
                />
              </Field>
              <Button disabled={busy}>
                {busy ? "Estimating…" : "Estimate remaining cycles"}
              </Button>
            </form>
            {result && (
              <div className="result-number">
                {result.remaining_cycles.toFixed(1)} <small>cycles</small>
              </div>
            )}
          </Card>
        </>
      )}
      <Card title="RUL prediction history">
        <RecordTable
          rows={(history.data || []).map((r) => ({
            id: r.id,
            created_at: r.created_at,
            ...r.result,
          }))}
        />
      </Card>
    </>
  );
}
export function Explainability() {
  const [params] = useSearchParams();
  const [id, setId] = useState(params.get("prediction") || "");
  const history = useApi<Prediction[]>("/predictions");
  const global = useApi("/explanations");
  const individual = useApi(id ? `/explanations/${id}` : "/explanations");
  const chart = (d: any, key: string) =>
    d?.features.map((n: string, i: number) => ({
      name: n.replace("numeric__", "").replace("quality__", ""),
      value: d[key][i],
    }));
  return (
    <>
      <Header
        title="Explainable AI"
        description="Inspect model behavior through SHAP feature attribution."
      />
      <Notice>
        SHAP explains the underlying base classifier. The deployed prediction is
        a separately calibrated ensemble, so contributions do not add up to its
        displayed probability. Attribution is not causation.
      </Notice>
      <Card
        title="Global feature importance"
        description="Mean absolute SHAP contribution across 40 held-out samples"
      >
        {global.loading || global.error ? (
          <State
            loading={global.loading}
            error={global.error}
            onRetry={global.reload}
          />
        ) : (
          <Bars data={chart(global.data, "global_importance") || []} />
        )}
      </Card>
      <Card title="Individual prediction">
        <Field label="Assessment">
          <select value={id} onChange={(e) => setId(e.target.value)}>
            <option value="">Choose a saved prediction</option>
            {history.data?.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} · Machine {p.machine_id} · {p.result.condition}
              </option>
            ))}
          </select>
        </Field>
        {id ? (
          individual.loading || individual.error ? (
            <State loading={individual.loading} error={individual.error} />
          ) : (
            <>
              <Bars
                signed
                data={chart(individual.data, "contributions") || []}
              />
              <p>
                Base probability: {individual.data?.base_value.toFixed(4)}.
                Light bars increase assessed risk; dark bars decrease it.
              </p>
              <p>
                {chart(individual.data, "contributions")
                  ?.sort(
                    (a: any, b: any) => Math.abs(b.value) - Math.abs(a.value),
                  )
                  .slice(0, 3)
                  .map(
                    (f: any) =>
                      `${f.name} ${f.value >= 0 ? "increases" : "decreases"} the base classifier output by ${Math.abs(f.value).toFixed(4)}`,
                  )
                  .join("; ")}
                .
              </p>
            </>
          )
        ) : (
          <State empty="Choose an assessment to explain" />
        )}
      </Card>
      {global.data && (
        <Card
          title="SHAP summary"
          description="Per-feature spread of contributions across the held-out explanation sample"
        >
          <div
            className="shap-summary"
            role="img"
            aria-label="SHAP contribution distribution"
          >
            {global.data.features.map((n: string, i: number) => (
              <div className="shap-row" key={n}>
                <span>
                  {n.replace("numeric__", "").replace("quality__", "")}
                </span>
                <div className="shap-axis">
                  {global.data.summary.map((r: number[], j: number) => (
                    <i
                      key={j}
                      title={`Contribution ${r[i].toFixed(4)}`}
                      style={{
                        left: `${Math.max(1, Math.min(99, 50 + r[i] * 90))}%`,
                        top: `${8 + (j % 5) * 4}px`,
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="muted">
            Center is zero contribution; left lowers risk, right raises risk.
          </p>
        </Card>
      )}
    </>
  );
}
export function Models() {
  const { data, loading, error, reload } = useApi("/models");
  if (loading || error)
    return <State loading={loading} error={error} onRetry={reload} />;
  if (!data?.test)
    return (
      <>
        <Header
          title="Model performance"
          description="Evaluation records from reproducible training."
        />
        <State empty="No saved evaluation available" />
      </>
    );
  const test = data.test;
  return (
    <>
      <Header
        title="Model performance"
        description={`Selected model: ${data.best_model} · ${data.version}`}
        actions={
          <>
            <ExportButton kind="models" />
            <ExportButton kind="models" format="pdf" />
          </>
        }
      />
      <Notice>
        {data.selection}. Comparison metrics below use the validation set. Only
        the selected model is evaluated on the untouched final test set.
      </Notice>
      <div className="kpi-grid">
        {[
          ["Test PR-AUC", test.pr_auc],
          ["Test recall", test.recall],
          ["Test F1", test.f1],
          ["Test ROC-AUC", test.roc_auc],
        ].map(([l, v]) => (
          <Card key={l} title={l}>
            <div className="kpi-number">{Number(v).toFixed(3)}</div>
          </Card>
        ))}
      </div>
      <Card title="Algorithm comparison · validation split">
        <RecordTable
          rows={data.validation.map((m: any) => ({
            model: m.name,
            accuracy: m.accuracy.toFixed(4),
            precision: m.precision.toFixed(4),
            recall: m.recall.toFixed(4),
            f1: m.f1.toFixed(4),
            roc_auc: m.roc_auc.toFixed(4),
            pr_auc: m.pr_auc.toFixed(4),
            training_seconds: m.training_seconds.toFixed(2),
            inference_ms: m.inference_ms_per_record?.toFixed(4),
            cv_pr_auc: m.cv_pr_auc.toFixed(4),
          }))}
        />
      </Card>
      <div className="grid-two">
        <Card title="ROC curve · final test">
          <LinePlot
            data={test.roc_curve.x.map((x: number, i: number) => ({
              fpr: x,
              tpr: test.roc_curve.y[i],
            }))}
            x="fpr"
            lines={[{ key: "tpr", name: "True positive rate" }]}
            yDomain={[0, 1]}
          />
        </Card>
        <Card title="Precision-recall · final test">
          <LinePlot
            data={test.pr_curve.x.map((x: number, i: number) => ({
              recall: x,
              precision: test.pr_curve.y[i],
            }))}
            x="recall"
            lines={[{ key: "precision", name: "Precision" }]}
            yDomain={[0, 1]}
          />
        </Card>
        <Card title="Confusion matrix · final test">
          <div className="confusion">
            <span />
            <span>Predicted normal</span>
            <span>Predicted failure</span>
            <span>Actual normal</span>
            <strong>{test.confusion_matrix[0][0]}</strong>
            <strong>{test.confusion_matrix[0][1]}</strong>
            <span>Actual failure</span>
            <strong>{test.confusion_matrix[1][0]}</strong>
            <strong>{test.confusion_matrix[1][1]}</strong>
          </div>
        </Card>
        <Card title="Evaluation context">
          {[
            ["Training records", data.split.train],
            ["Validation records", data.split.validation],
            ["Test records", data.split.test],
            ["Decision threshold", data.threshold],
            ["Test accuracy", test.accuracy.toFixed(4)],
            ["Test precision", test.precision.toFixed(4)],
            ["Test Brier score", test.brier.toFixed(4)],
            ["Inference ms / record", test.inference_ms_per_record.toFixed(4)],
          ].map(([k, v]) => (
            <div key={k} className="metric-row">
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
          <p>{data.calibration}</p>
        </Card>
      </div>
      <Card title="Classification report">
        <RecordTable
          rows={Object.entries(test.classification_report)
            .filter(([, v]) => typeof v === "object")
            .map(([label, v]) => ({ label, ...(v as object) }))}
        />
      </Card>
      <Card title="Failure mode evaluation · final test">
        <RecordTable
          rows={Object.entries(data.modes).map(([name, v]) => ({
            mode: name,
            precision: (v as any).precision,
            recall: (v as any).recall,
            f1: (v as any).f1,
            pr_auc: (v as any).pr_auc,
          }))}
        />
        <p>
          Independent output classifiers allow overlapping failure modes. Rare
          tool wear failures remain difficult; genuinely random failures are
          excluded.
        </p>
      </Card>
    </>
  );
}
export function Datasets() {
  const { data, loading, error, reload } = useApi("/datasets");
  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    try {
      const r = await api.post("/datasets/import", form);
      toast.success(`${r.data.records} records validated. ${r.data.message}`);
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  return (
    <>
      <Header
        title="Dataset management"
        description="Understand the evidence behind your models."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                download("/datasets/export", "ai4i2020.csv").catch((e) =>
                  toast.error(errorText(e)),
                )
              }
            >
              Export CSV
            </Button>
            <label className="btn btn-primary">
              Import CSV
              <input
                className="sr-only"
                aria-label="Import dataset CSV"
                type="file"
                accept=".csv"
                onChange={(e) => {
                  if (e.target.files?.[0]) void upload(e.target.files[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </>
        }
      />
      {loading || error ? (
        <State loading={loading} error={error} onRetry={reload} />
      ) : data?.available ? (
        <>
          <Notice>
            AI4I is synthetic industrial data. Imports are validated and
            quarantined separately; they never silently replace a deployed model
            or its evaluation.
          </Notice>
          <div className="kpi-grid">
            {[
              ["Dataset", data.name],
              ["Records", data.records.toLocaleString()],
              ["Missing values", data.missing],
              ["Duplicate rows", data.duplicates],
            ].map(([l, v]) => (
              <Card key={l} title={l}>
                <div className="sensor-number">{v}</div>
              </Card>
            ))}
          </div>
          <Card title="Source and license">
            <p>
              <a href={data.source} target="_blank" rel="noreferrer">
                UCI AI4I 2020 · DOI 10.24432/C5HS5C ↗
              </a>
            </p>
            <p>
              License: {data.license}. Features: product quality, air and
              process temperatures (K), speed (rpm), torque (Nm), and wear
              (min). IDs and target columns are excluded from inputs.
            </p>
            <p>
              Feature-level duplicates excluding identifiers:{" "}
              {data.feature_duplicates}. Dataset attribution is separate from
              the MIT code license.
            </p>
          </Card>
          <div className="grid-two">
            <Card title="Class distribution">
              <Bars
                data={Object.entries(data.class_distribution).map(([k, v]) => ({
                  name: k === "0" ? "Normal" : "Failure",
                  value: v,
                }))}
              />
            </Card>
            <Card title="Failure modes · overlapping labels">
              <Bars
                data={Object.entries(data.failure_modes).map(([k, v]) => ({
                  name: k,
                  value: v,
                }))}
              />
            </Card>
          </div>
          <Card title="Schema and missing-value analysis">
            <RecordTable rows={data.features} />
          </Card>
          <Card title="Numeric exploratory summary">
            <RecordTable
              rows={Object.entries(data.summary).map(([feature, v]) => ({
                feature,
                ...(v as object),
              }))}
            />
          </Card>
          <Card title="Original dataset preview · first 30 records">
            <RecordTable rows={data.preview} />
          </Card>
        </>
      ) : (
        <State empty="Download the original AI4I dataset to begin" />
      )}
    </>
  );
}
