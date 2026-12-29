import { useEffect, useRef, useState } from "react";
import { Play, Square, Radio } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "../hooks/useApi";
import { useAuth } from "../App";
import type { Machine } from "../types";
import {
  Header,
  Card,
  Field,
  Notice,
  Status,
  State,
} from "../components/common";
import { LinePlot } from "../components/charts";
import { Button } from "../components/ui/button";
export function Monitoring() {
  const { user } = useAuth();
  const machines = useApi<Machine[]>("/machines");
  const [selected, setSelected] = useState("");
  const [interval, setIntervalValue] = useState(
    user?.preferences.simulation_interval || 2,
  );
  const [running, setRunning] = useState(false);
  const [connected, setConnected] = useState(false);
  const [readings, setReadings] = useState<any[]>([]);
  const socket = useRef<WebSocket | null>(null);
  useEffect(() => {
    if (!running || !selected) return;
    const ws = new WebSocket(
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws/monitoring/${selected}?interval=${interval}`,
    );
    socket.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onmessage = (e) => {
      const r = JSON.parse(e.data);
      setReadings((prev) => [
        ...prev.slice(-59),
        { ...r, time: new Date(r.timestamp).toLocaleTimeString() },
      ]);
    };
    ws.onerror = () => {
      toast.error(
        "Simulation connection failed. Check the API and model availability.",
      );
      setRunning(false);
    };
    ws.onclose = () => {
      setConnected(false);
      setRunning(false);
    };
    return () => {
      ws.close();
      socket.current = null;
    };
  }, [running, selected, interval]);
  const latest = readings.at(-1);
  return (
    <>
      <Header
        title="Live monitoring"
        description="Explore sensor behavior through a clearly labeled, persistent simulator."
        actions={
          <Status
            value={connected ? "simulation running" : "simulation stopped"}
          />
        }
      />
      <Notice>
        <strong>SIMULATED DATA.</strong> Every reading is generated locally and
        stored with a simulation flag. No physical sensors are connected. Stop
        the simulation when finished.
      </Notice>
      <Card>
        <div className="monitor-controls">
          <Field label="Machine">
            <select
              aria-label="Monitoring machine"
              value={selected}
              disabled={running}
              onChange={(e) => {
                setSelected(e.target.value);
                setReadings([]);
              }}
            >
              <option value="">Select a CNC machine</option>
              {machines.data
                ?.filter((m) => m.model_available)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Interval · seconds">
            <input
              aria-label="Simulation interval"
              type="number"
              min={1}
              max={30}
              step={1}
              value={interval}
              disabled={running}
              onChange={(e) => setIntervalValue(Number(e.target.value))}
            />
          </Field>
          <Button
            disabled={!selected || interval < 1 || interval > 30}
            variant={running ? "outline" : "default"}
            onClick={() => setRunning(!running)}
          >
            {running ? <Square size={15} /> : <Play size={15} />}
            {running ? "Stop simulation" : "Start simulation"}
          </Button>
          <span className="muted">
            <Radio size={14} /> {readings.length} readings this session
          </span>
        </div>
        {machines.error && <p role="alert">{machines.error}</p>}
      </Card>
      <div className="kpi-grid">
        {[
          { label: "Air temperature", key: "air_temperature", unit: "K" },
          { label: "Speed", key: "rotational_speed", unit: "rpm" },
          { label: "Torque", key: "torque", unit: "Nm" },
          { label: "Tool wear", key: "tool_wear", unit: "min" },
        ].map((s) => (
          <Card key={s.key}>
            <div className="kpi-label">{s.label}</div>
            <div className="sensor-number">
              {latest ? Number(latest[s.key]).toFixed(1) : "—"}{" "}
              <small>{s.unit}</small>
            </div>
            <small className="muted">Simulated reading</small>
          </Card>
        ))}
      </div>
      {latest && (
        <Card title="Latest machine assessment">
          <div className="actions">
            <Status value={latest.result.condition} />
            <span>
              Failure probability{" "}
              {(latest.result.failure_probability * 100).toFixed(1)}%
            </span>
            <span className="muted">
              Anomaly score {latest.result.anomaly_score.toFixed(4)}
            </span>
          </div>
        </Card>
      )}
      <div className="grid-two">
        {[
          {
            title: "Temperature · K",
            lines: [
              { key: "air_temperature", name: "Air" },
              { key: "process_temperature", name: "Process" },
            ],
          },
          {
            title: "Rotational speed · rpm",
            lines: [{ key: "rotational_speed", name: "Speed" }],
          },
          { title: "Torque · Nm", lines: [{ key: "torque", name: "Torque" }] },
          {
            title: "Tool wear · min",
            lines: [{ key: "tool_wear", name: "Wear" }],
          },
        ].map((c) => (
          <Card
            key={c.title}
            title={c.title}
            description="Simulated sensor stream"
          >
            {readings.length ? (
              <LinePlot data={readings} x="time" lines={c.lines} />
            ) : (
              <State empty="Start simulation to stream readings" />
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
