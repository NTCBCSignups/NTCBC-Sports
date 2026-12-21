// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { SessionCardGrid } from "@/components/sports/session/session-card";
import { PillColor, Role } from "@/config/config-resolver";
import type { ScheduleCard } from "@/lib/schedule-snapshot";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/volleyball",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({
    prefetch: _prefetch,
    onNavigate,
    ...props
  }: ComponentProps<"a"> & {
    prefetch?: boolean | null;
    onNavigate?: (event: { preventDefault(): void }) => void;
  }) => (
    <a
      {...props}
      onClick={(event) => {
        // The test only needs what the card does on the way out, not a navigation.
        event.preventDefault();
        onNavigate?.(event);
      }}
    />
  ),
}));

const practice = {
  sessionPillColor: PillColor.blue,
  label: "Practice",
  value: "practice",
  permissions: { overview: Role.user, view: Role.user, signup: Role.user, admin: Role.admin },
};

/** 25 sessions on consecutive days: three pages of ten. */
const cards = Array.from({ length: 25 }, (_, i) => {
  const session: ScheduleCard = {
    id: `s${i + 1}`,
    sport: "volleyball",
    session_type: "practice",
    title: `Practice ${i + 1}`,
    date: `2026-07-${String(i + 1).padStart(2, "0")}`,
    time_start: "12:00",
    time_end: "14:00",
    location_name: "Gym",
    status: "active",
    player_cap: 10,
    signup_count: 0,
    signupStatus: null,
    signup_open: "2026-06-01T00:00Z",
    signup_close: "2026-08-01T00:00Z",
  };
  return { session, tab: practice };
});

function grid(props: Partial<ComponentProps<typeof SessionCardGrid>> = {}) {
  return (
    <SessionCardGrid
      cards={cards}
      sport="volleyball"
      returnTab="all"
      userRole={Role.user}
      {...props}
    />
  );
}

const openedSession = (sessionId: string, tab = "all") =>
  sessionStorage.setItem("last-session:volleyball", JSON.stringify({ sessionId, tab }));

beforeEach(() => {
  window.history.replaceState(null, "", "/volleyball?tab=all");
  // happy-dom has no layout, so scrolling to the top of the list is a no-op.
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

it("writes the page it restores from the last opened session into the URL", () => {
  openedSession("s14");
  render(grid());
  expect(screen.getByText("Practice 14")).toBeTruthy();
  expect(screen.queryByText("Practice 1")).toBeNull();
  expect(window.location.search).toBe("?tab=all&page=2");
});

it("leaves the URL alone when there is nothing to restore", () => {
  render(grid());
  expect(screen.getByText("Practice 1")).toBeTruthy();
  expect(window.location.search).toBe("?tab=all");

  cleanup();
  // A session opened from another tab's list does not move this one.
  openedSession("s14", "practice");
  render(grid());
  expect(screen.getByText("Practice 1")).toBeTruthy();
  expect(window.location.search).toBe("?tab=all");
});

it("opens on the page in the URL, which is what a reload or the Back button gives it", () => {
  render(grid({ requestedPage: "3" }));
  expect(screen.getByText("Practice 21")).toBeTruthy();
  expect(window.location.search).toBe("?tab=all");
});

it("waits until a navigation preview is the real page before writing the URL", () => {
  openedSession("s14");
  // While the schedule is a preview, the address bar still shows the page being left.
  window.history.replaceState(null, "", "/volleyball/session/s14");
  const view = render(grid({ syncUrl: false }));
  expect(screen.getByText("Practice 14")).toBeTruthy();
  expect(window.location.pathname + window.location.search).toBe("/volleyball/session/s14");

  window.history.replaceState(null, "", "/volleyball?tab=all");
  view.rerender(grid({ syncUrl: true }));
  expect(screen.getByText("Practice 14")).toBeTruthy();
  expect(window.location.search).toBe("?tab=all&page=2");
});

it("keeps a page picked during a preview, and never writes it onto another page's URL", () => {
  window.history.replaceState(null, "", "/volleyball/session/s14");
  const view = render(grid({ syncUrl: false }));
  fireEvent.click(screen.getByRole("button", { name: "Go to page 3" }));
  expect(screen.getByText("Practice 21")).toBeTruthy();
  expect(window.location.pathname + window.location.search).toBe("/volleyball/session/s14");

  // Still not on a schedule URL: nothing is written even once syncing is on.
  view.rerender(grid({ syncUrl: true }));
  expect(window.location.pathname + window.location.search).toBe("/volleyball/session/s14");
});

it("writes the page when the pagination is used, and drops it for page one", () => {
  window.history.replaceState(null, "", "/volleyball?tab=all&highlight=s3");
  render(grid());
  fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
  expect(window.location.search).toBe("?tab=all&page=2");
  fireEvent.click(screen.getByRole("button", { name: "Go to page 1" }));
  expect(window.location.search).toBe("?tab=all");
});
