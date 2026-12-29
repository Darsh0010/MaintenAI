import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Factory,
  Activity,
  TriangleAlert,
  OctagonAlert,
  ArrowUpRight,
  Plus,
  CalendarDays,
} from "lucide-react";
import { useApi } from "../hooks/useApi";
import {
  Header,
  Card,
  State,
  Status,
  DataTable,
  ExportButton,
} from "../components/common";
import { Button } from "../components/ui/button";
import { LinePlot, Bars } from "../components/charts";
import type { ColumnDef } from "@tanstack/react-table";
import type { Machine } from "../types";
const columns: ColumnDef<Machine, any>[] = [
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
  { accessorKey: "machine_type", header: "Equipment type" },
  { accessorKey: "location", header: "Location" },
  {
    accessorKey: "status",
    header: "Condition",
    cell: ({ getValue }) => <Status value={getValue()} />,
  },
  {
    accessorKey: "model_available",
    header: "Prediction model",
    cell: ({ getValue }) => (
      <span className="muted">
        {getValue() ? "AI4I classifier" : "Unavailable"}
      </span>
    ),
  },
  {
    id: "action",
    header: "",
    cell: ({ row }) => (
      <Link
        aria-label={`Open ${row.original.name}`}
        to={`/machines/${row.original.id}`}
      >
        <ArrowUpRight size={16} />
      </Link>
    ),
  },
];
export function Dashboard() {
  const [days, setDays] = useState("30");
  const { data, loading, error, reload } = useApi(`/dashboard?days=${days}`);
  return (
    <>
      <Header
        title="Dashboard"
        description="A clear view of your equipment. Smarter decisions start here."
        actions={
          <>
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
            <ExportButton kind="health" />
          </>
        }
      />
      {loading || error || !data ? (
        <State loading={loading} error={error} onRetry={reload} />
      ) : (
        <>
          <div className="section-label">
            <span>
              <span className="dot" />
              WORKSPACE OVERVIEW
            </span>
            <span>Updated from persisted records</span>
          </div>
          <div className="kpi-grid">
            {[
              {
                label: "Total machines",
                value: data.total,
                Icon: Factory,
                note: `${data.unknown} awaiting assessment`,
              },
              {
                label: "Operational",
                value: data.operational,
                Icon: Activity,
                note: "Latest assessment below threshold",
              },
              {
                label: "Needs attention",
                value: data.attention,
                Icon: TriangleAlert,
                note: "Inspection recommended",
              },
              {
                label: "Critical",
                value: data.critical,
                Icon: OctagonAlert,
                note: "High assessed failure risk",
              },
            ].map((k) => (
              <Card key={k.label}>
                <div className="kpi-label">
                  {k.label}
                  <k.Icon size={17} />
                </div>
                <div className="kpi-number">
                  {k.value.toString().padStart(2, "0")}
                </div>
                <div className="kpi-note">{k.note}</div>
              </Card>
            ))}
          </div>
          <div className="grid-two-wide">
            <Card
              title="Machine health trend"
              description="100 × (1 − mean assessed failure probability), by day"
            >
              {data.trend.length ? (
                <LinePlot
                  data={data.trend}
                  x="date"
                  lines={[
                    { key: "health", name: "Dataset-domain health index" },
                  ]}
                  yDomain={[0, 100]}
                />
              ) : (
                <State empty="Run your first assessment to see a trend" />
              )}
              <div className="card-footnote">
                An illustrative index, not a calibrated physical health
                measurement.
              </div>
            </Card>
            <Card
              title="Failure risk distribution"
              description="Operating-point predictions in the selected period"
            >
              {data.distribution.some((d: any) => d.value) ? (
                <Bars data={data.distribution} />
              ) : (
                <State empty="No assessments in this period" />
              )}
            </Card>
          </div>
          <div className="grid-two">
            <Card
              title="Recent alerts"
              description="The latest signals from your workspace"
            >
              <div className="list">
                {data.alerts.length ? (
                  data.alerts.map((a: any) => (
                    <div className="list-item" key={a.id}>
                      <div className="icon-box">
                        <TriangleAlert size={17} />
                      </div>
                      <div>
                        <strong>{a.kind.replaceAll("_", " ")}</strong>
                        <p>{a.message}</p>
                        <small>{new Date(a.created_at).toLocaleString()}</small>
                      </div>
                      <ArrowUpRight size={14} />
                    </div>
                  ))
                ) : (
                  <State empty="All quiet for now" />
                )}
              </div>
              <Link className="card-link" to="/notifications">
                View all notifications
                <ArrowUpRight size={14} />
              </Link>
            </Card>
            <Card
              title="Upcoming maintenance"
              description="Keep your next inspections in view"
            >
              <div className="list">
                {data.maintenance.length ? (
                  data.maintenance.map((t: any) => (
                    <div className="list-item" key={t.id}>
                      <div className="icon-box">
                        <CalendarDays size={17} />
                      </div>
                      <div>
                        <strong>{t.title}</strong>
                        <p>
                          Machine #{t.machine_id} · {t.due_date}
                        </p>
                      </div>
                      <Status value={t.overdue ? "overdue" : t.status} />
                    </div>
                  ))
                ) : (
                  <State empty="No maintenance scheduled" />
                )}
              </div>
              <Link className="card-link" to="/maintenance">
                Manage maintenance
                <ArrowUpRight size={14} />
              </Link>
            </Card>
          </div>
          <Card
            title="Machine fleet"
            description="Latest operating condition across registered equipment"
          >
            <div className="card-inline-action">
              <Button asChild variant="outline">
                <Link to="/machines">
                  <Plus size={14} />
                  Manage machines
                </Link>
              </Button>
            </div>
            <DataTable data={data.machines} columns={columns} />
          </Card>
        </>
      )}
    </>
  );
}
