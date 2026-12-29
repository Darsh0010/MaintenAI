import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { Status, DataTable, Modal, State } from "./common";
describe("shared UI", () => {
  it("communicates condition with text", () => {
    render(<Status value="critical" />);
    expect(screen.getByText("critical")).toBeInTheDocument();
  });
  it("filters a data table", () => {
    render(
      <DataTable
        data={[{ name: "CNC Mill" }, { name: "Pump" }]}
        columns={[{ accessorKey: "name", header: "Name" }]}
      />,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "CNC" } });
    expect(screen.getByText("CNC Mill")).toBeInTheDocument();
    expect(screen.queryByText("Pump")).not.toBeInTheDocument();
  });
  it("shows actionable error state", () => {
    const retry = vi.fn();
    render(<State error="API unavailable" onRetry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert")).toHaveTextContent("API unavailable");
  });
  it("renders an accessible dialog", () => {
    render(
      <Modal
        title="Archive machine?"
        description="History stays available"
        open
        onOpenChange={() => {}}
      >
        <button>Confirm</button>
      </Modal>,
    );
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Archive machine?");
  });
});
