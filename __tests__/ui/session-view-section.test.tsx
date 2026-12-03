// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import SessionViewSection from "@/components/sports/session/session-view-section";
import { Role } from "@/config/config-resolver";
import type { StoredViewInstance } from "@/lib/supabase/types";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/components/sports/session/edit-views-dialog", () => ({ default: () => null }));
vi.mock("@/components/sports/session/session-views/attendance-view", () => ({
  default: () => <p>Attendance content</p>,
}));
vi.mock("@/components/sports/session/session-views/registry", () => ({
  DEFAULT_VIEW_TYPE: "attendanceView",
  getSessionView: (type: string) => ({
    requiredAccess: type === "devotionalView" ? Role.anon : Role.user,
    ViewComponent: () => (
      <p>{type === "devotionalView" ? "Devotional content" : "Attendance content"}</p>
    ),
  }),
}));

const attendance: StoredViewInstance = {
  id: 1,
  type: "attendanceView",
  label: "Attendance",
  data: null,
};
const devotional: StoredViewInstance = {
  id: 2,
  type: "devotionalView",
  label: "Devotional",
  data: null,
};

function section(preferDevotional: boolean, viewData = [attendance, devotional]) {
  return (
    <SessionViewSection
      sport="basketball"
      sessionId="session-1"
      signups={[]}
      teamMemberIds={new Set()}
      playerCap={null}
      currentUserId={null}
      viewData={viewData}
      preferDevotional={preferDevotional}
      isSessionAdmin={false}
      userRole={Role.user}
    />
  );
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

describe("session view selection", () => {
  it("defaults to the devotional without changing the URL, and honors a view in the URL", () => {
    const { rerender } = render(section(true));
    expect(screen.getByText("Devotional content")).toBeTruthy();
    expect(window.location.search).toBe("");

    window.history.replaceState(null, "", "?view=1");
    rerender(section(true));
    expect(screen.getByText("Attendance content")).toBeTruthy();
  });

  it("keeps the normal default outside the devotional window but honors devotional links", () => {
    const { rerender } = render(section(false));
    expect(screen.getByText("Attendance content")).toBeTruthy();

    window.history.replaceState(null, "", "?view=2");
    rerender(section(false));
    expect(screen.getByText("Devotional content")).toBeTruthy();
  });

  it("does not default to a disabled devotional", () => {
    render(section(true, [attendance, { ...devotional, enabled: false }]));
    expect(screen.getByText("Attendance content")).toBeTruthy();
  });
});
