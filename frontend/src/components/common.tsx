import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownUp,
  Check,
  TriangleAlert,
  Circle,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { download, errorText } from "../services/api";
export function Header({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">WORKSPACE / {title.toUpperCase()}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}
export function Card({
  title,
  description,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card-heading">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
export function State({
  loading,
  error,
  empty,
  onRetry,
}: {
  loading?: boolean;
  error?: string;
  empty?: string;
  onRetry?: () => void;
}) {
  if (loading)
    return (
      <div aria-label="Loading" className="skeleton-grid">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
    );
  if (error)
    return (
      <div role="alert" className="empty">
        <TriangleAlert size={24} />
        <h3>Unable to load this view</h3>
        <p>{error}</p>
        {onRetry && (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  return (
    <div className="empty">
      <Circle size={24} />
      <h3>{empty || "No records yet"}</h3>
      <p>Records appear here as you use your workspace.</p>
    </div>
  );
}
export function Status({ value }: { value: string }) {
  const Icon = ["critical", "attention", "overdue"].includes(value)
    ? TriangleAlert
    : ["operational", "completed"].includes(value)
      ? Check
      : Circle;
  return (
    <span className={`badge ${value === "critical" ? "badge-critical" : ""}`}>
      <Icon size={12} />
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Modal({
  title,
  description,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  description: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="modal">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          {children}
          <Dialog.Close asChild>
            <Button
              className="modal-close"
              variant="ghost"
              aria-label="Close dialog"
            >
              ×
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function DataTable<T extends object>({
  data,
  columns,
  search = true,
}: {
  data: T[];
  columns: ColumnDef<T, any>[];
  search?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState("");
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 8 } },
  });
  const total = table.getFilteredRowModel().rows.length;
  return (
    <div>
      {search && (
        <div className="table-toolbar">
          <input
            aria-label="Search table"
            placeholder="Search records…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <span className="muted">{total} records</span>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th key={h.id}>
                    <button
                      disabled={!h.column.getCanSort()}
                      onClick={h.column.getToggleSortingHandler()}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {h.column.getCanSort() && <ArrowDownUp size={12} />}
                    </button>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id}>
                {r.getVisibleCells().map((c) => (
                  <td key={c.id}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {total === 0 && <State empty="No matching records" />}
      </div>
      <div className="table-footer">
        <span>
          {total ? table.getState().pagination.pageIndex + 1 : 0} of{" "}
          {table.getPageCount()} pages
        </span>
        <div>
          <Button
            variant="ghost"
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={16} />
          </Button>
          <Button
            variant="ghost"
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
export function RecordTable({ rows }: { rows: Record<string, any>[] }) {
  const columns = useMemo<ColumnDef<Record<string, any>, any>[]>(
    () =>
      Object.keys(rows[0] || {}).map((k) => ({
        accessorKey: k,
        header: k.replaceAll("_", " "),
        cell: ({ getValue }) => {
          const v = getValue();
          return typeof v === "object" ? (
            <span className="truncate" title={JSON.stringify(v)}>
              {JSON.stringify(v)}
            </span>
          ) : (
            String(v ?? "—")
          );
        },
      })),
    [rows],
  );
  return <DataTable data={rows} columns={columns} />;
}
export function ExportButton({
  kind,
  format = "csv",
}: {
  kind: string;
  format?: "csv" | "pdf";
}) {
  return (
    <Button
      variant="outline"
      onClick={() =>
        download(
          `/reports/${kind}?format=${format}`,
          `maintenai-${kind}.${format}`,
        ).catch((e) => toast.error(errorText(e)))
      }
    >
      <Download size={15} />
      {format.toUpperCase()}
    </Button>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <TriangleAlert size={16} />
      <div>{children}</div>
    </div>
  );
}
