import { useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { Plus, Pencil, Archive, ArrowUpRight, Factory } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { useApi } from "../hooks/useApi";
import { api, errorText } from "../services/api";
import {
  Header,
  Card,
  State,
  Status,
  DataTable,
  Modal,
  Field,
  RecordTable,
  Notice,
} from "../components/common";
import { Button } from "../components/ui/button";
import { LinePlot } from "../components/charts";
import type { Machine } from "../types";
export function Machines() {
  const { data, loading, error, reload } = useApi<Machine[]>("/machines");
  const [edit, setEdit] = useState<Machine | null>(null);
  const [open, setOpen] = useState(false);
  const [archive, setArchive] = useState<Machine | null>(null);
  const [filter, setFilter] = useState("all");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const v = Object.fromEntries(new FormData(e.currentTarget));
      await (edit
        ? api.put(`/machines/${edit.id}`, v)
        : api.post("/machines", v));
      setOpen(false);
      toast.success("Machine saved");
      void reload();
    } catch (e) {
      toast.error(errorText(e));
    }
  }
  const columns = useMemo<ColumnDef<Machine, any>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Machine",
        cell: ({ row }) => (
          <Link className="machine-link" to={`/machines/${row.original.id}`}>
            <Factory size={16} />
            {row.original.name}
          </Link>
        ),
      },
      { accessorKey: "machine_type", header: "Type" },
      { accessorKey: "location", header: "Location" },
      {
        accessorKey: "status",
        header: "Condition",
        cell: ({ getValue }) => <Status value={getValue()} />,
      },
      {
        accessorKey: "model_available",
        header: "Trained model",
        cell: ({ getValue }) => (getValue() ? "AI4I · CNC" : "Unavailable"),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="actions">
            <Button
              variant="ghost"
              aria-label={`Edit ${row.original.name}`}
              onClick={() => {
                setEdit(row.original);
                setOpen(true);
              }}
            >
              <Pencil size={15} />
            </Button>
            <Button
              variant="ghost"
              aria-label={`Archive ${row.original.name}`}
              onClick={() => setArchive(row.original)}
            >
              <Archive size={15} />
            </Button>
            <Link aria-label="View details" to={`/machines/${row.original.id}`}>
              <ArrowUpRight size={16} />
            </Link>
          </div>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <Header
        title="Machines"
        description="Your equipment registry, organized and ready for assessment."
        actions={
          <Button
            onClick={() => {
              setEdit(null);
              setOpen(true);
            }}
          >
            <Plus size={16} />
            Register machine
          </Button>
        }
      />
      <Notice>
        Only CNC equipment can use the AI4I classifier. Other equipment stays
        unassessed until an appropriate model is trained and evaluated.
      </Notice>
      <Card title="Equipment registry">
        <div className="filter-row">
          <label>
            Condition{" "}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All conditions</option>
              {["unknown", "operational", "attention", "critical"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {loading || error ? (
          <State loading={loading} error={error} onRetry={reload} />
        ) : (
          <DataTable
            data={(data || []).filter(
              (m) => filter === "all" || m.status === filter,
            )}
            columns={columns}
          />
        )}
      </Card>
      <Modal
        title={edit ? "Edit machine" : "Register machine"}
        description="Machine IDs are assigned automatically. Choose the actual equipment type."
        open={open}
        onOpenChange={setOpen}
      >
        <form onSubmit={save} className="form-stack">
          <Field label="Machine name">
            <input
              name="name"
              defaultValue={edit?.name}
              required
              maxLength={100}
            />
          </Field>
          <Field label="Equipment type">
            <select
              name="machine_type"
              defaultValue={edit?.machine_type || "cnc"}
            >
              {[
                "cnc",
                "motor",
                "pump",
                "compressor",
                "conveyor",
                "aircraft_engine",
              ].map((t) => (
                <option value={t} key={t}>
                  {t.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <input
              name="location"
              defaultValue={edit?.location}
              maxLength={100}
            />
          </Field>
          <Button type="submit">Save machine</Button>
        </form>
      </Modal>
      <Modal
        title="Archive machine?"
        description={`${archive?.name || "This machine"} will leave the active fleet. Its assessment and maintenance history will be preserved.`}
        open={!!archive}
        onOpenChange={(v) => {
          if (!v) setArchive(null);
        }}
      >
        <Button
          onClick={async () => {
            try {
              await api.delete(`/machines/${archive?.id}`);
              setArchive(null);
              toast.success("Machine archived");
              void reload();
            } catch (e) {
              toast.error(errorText(e));
            }
          }}
        >
          Confirm archive
        </Button>
      </Modal>
    </>
  );
}
export function MachineDetail() {
  const { id } = useParams();
  const { data, loading, error, reload } = useApi(`/machines/${id}`);
  if (loading || error || !data)
    return <State loading={loading} error={error} onRetry={reload} />;
  const readings = data.readings.map((r: any) => ({
    ...r.values,
    time: new Date(r.created_at).toLocaleTimeString(),
  }));
  return (
    <>
      <Header
        title={data.name}
        description={`${data.machine_type.toUpperCase()} · ${data.location || "No location set"} · Machine #${data.id}`}
        actions={
          <Button asChild>
            <Link to={`/prediction?machine=${id}`}>Assess failure risk</Link>
          </Button>
        }
      />
      <div className="grid-three">
        <Card title="Latest condition">
          <Status value={data.status} />
        </Card>
        <Card title="Model availability">
          <p>
            {data.model_available
              ? "AI4I classifier available"
              : "No suitable classifier available"}
          </p>
        </Card>
        <Card title="Sensor history">
          <p>{readings.length} recent simulated readings</p>
        </Card>
      </div>
      <Notice>
        Sensor history below is generated by the local simulator. It does not
        represent physical sensor measurements.
      </Notice>
      <div className="grid-two">
        <Card title="Temperature history · K">
          {readings.length ? (
            <LinePlot
              data={readings}
              x="time"
              lines={[
                { key: "air_temperature", name: "Air temperature" },
                { key: "process_temperature", name: "Process temperature" },
              ]}
            />
          ) : (
            <State empty="Start monitoring to record sensor history" />
          )}
        </Card>
        <Card title="Speed history · rpm">
          {readings.length ? (
            <LinePlot
              data={readings}
              x="time"
              lines={[{ key: "rotational_speed", name: "Speed" }]}
            />
          ) : (
            <State empty="No sensor readings" />
          )}
        </Card>
      </div>
      <Card title="Assessment history">
        <RecordTable
          rows={data.predictions.map((p: any) => ({
            id: p.id,
            created_at: p.created_at,
            condition: p.result.condition,
            failure_probability: p.result.failure_probability,
            model_version: p.result.model_version,
          }))}
        />
      </Card>
    </>
  );
}
