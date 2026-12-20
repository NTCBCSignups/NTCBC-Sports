// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CalendarExportButton from "@/components/sports/session/calendar-export-button";

vi.mock("@/lib/actions/calendar", () => ({ trackCalendarDownload: vi.fn() }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function openDialog() {
  render(
    <CalendarExportButton
      sport="volleyball"
      userId="member"
      tabs={[{ value: "practice", label: "Practice" }]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Calendar Export" }));
}

const mode = (name: string) => screen.getByRole("radio", { name });

it("switches the export mode and always keeps one mode selected", () => {
  openDialog();
  expect(mode("Subscribe").getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByRole("button", { name: "Download .ics" })).toBeNull();

  fireEvent.click(mode("Download"));
  expect(mode("Download").getAttribute("aria-checked")).toBe("true");
  expect(mode("Subscribe").getAttribute("aria-checked")).toBe("false");
  expect(screen.getByRole("button", { name: "Download .ics" })).toBeTruthy();

  // Pressing the active mode again must not clear the selection.
  fireEvent.click(mode("Download"));
  expect(mode("Download").getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("button", { name: "Download .ics" })).toBeTruthy();
});
