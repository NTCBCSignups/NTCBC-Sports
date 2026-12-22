// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import ParticipantLink from "@/components/sports/participant-link";
import { RouteNavigation } from "@/components/sports/route-navigation";
import SchedulePageView from "@/components/sports/session/schedule-page-view";
import { SaveSchedule, ScheduleRoute } from "@/components/sports/session/stored-schedule";
import { PillColor, Role } from "@/config/config-resolver";
import { scheduleKey, type SavedSchedule, type ScheduleCard } from "@/lib/schedule-snapshot";
import { parseOpenedSession, readOpenedSession, rememberOpenedSession } from "@/lib/sport-storage";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useParams: () => ({}),
  // The address bar is the router in these tests.
  usePathname: () => window.location.pathname,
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
        onNavigate?.(event);
        // happy-dom would otherwise follow the link itself.
        event.preventDefault();
      }}
    />
  ),
}));

const open = { overview: Role.anon, view: Role.anon, signup: Role.anon, admin: Role.admin };
const practice = {
  sessionPillColor: PillColor.blue,
  label: "Practice",
  value: "practice",
  permissions: open,
};
const game = { ...practice, label: "Game", value: "game" };

/** 25 practices on consecutive days, far enough ahead to always be upcoming: three pages. */
const cards: ScheduleCard[] = Array.from({ length: 25 }, (_, i) => ({
  id: `s${i + 1}`,
  sport: "volleyball",
  session_type: "practice",
  title: `Practice ${i + 1}`,
  date: `2099-01-${String(i + 1).padStart(2, "0")}`,
  time_start: "12:00",
  time_end: "14:00",
  location_name: "Gym",
  status: "active",
  player_cap: 10,
  signup_count: 0,
  signupStatus: null,
  signup_open: "2098-12-01T00:00Z",
  signup_close: "2099-02-01T00:00Z",
}));

const snapshot: SavedSchedule = {
  sportLabel: "Volleyball",
  userId: null,
  requestStatus: null,
  role: Role.anon,
  tabs: [practice, game],
  cards,
  expiresAt: null,
};

let scrolledTo: string[];
const address = () => window.location.pathname + window.location.search;
const opened = () => parseOpenedSession(readOpenedSession("volleyball"));
/** Lets the frame the schedule waits for (and anything it schedules) run. */
const nextFrame = () =>
  act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
const showing = (title: string) => screen.queryAllByText(title).length;

beforeEach(() => {
  window.history.replaceState(null, "", "/volleyball?tab=all");
  scrolledTo = [];
  // happy-dom has no layout; record which element was asked to scroll into view.
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolledTo.push(this.id);
  };
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  router.push.mockReset();
});

describe("the schedule view", () => {
  const view = (props: Partial<ComponentProps<typeof SchedulePageView>> = {}) => (
    <SchedulePageView sport="volleyball" snapshot={snapshot} query={{ tab: "all" }} {...props} />
  );

  it("comes back to the session opened from this tab: its page, its card, the URL", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    render(view());
    // The right page is there on the first render, before any effect has run.
    expect(showing("Practice 14")).toBe(1);
    expect(showing("Practice 1")).toBe(0);

    await nextFrame();
    expect(scrolledTo).toEqual(["session-s14"]);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    expect(opened()).toBeNull();
    // Forgetting the session does not move the list.
    expect(showing("Practice 14")).toBe(1);
  });

  it("uses the opened session for one return only", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    const first = render(view());
    await nextFrame();
    first.unmount();

    window.history.replaceState(null, "", "/volleyball?tab=all");
    scrolledTo = [];
    render(view());
    await nextFrame();
    expect(showing("Practice 1")).toBe(1);
    expect(scrolledTo).toEqual([]);
    expect(address()).toBe("/volleyball?tab=all");
  });

  it("ignores a session opened from another tab, and forgets it", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "practice" });
    render(view());
    expect(showing("Practice 1")).toBe(1);

    await nextFrame();
    expect(scrolledTo).toEqual([]);
    expect(opened()).toBeNull();
    // Switching to that tab later does not jump to the old session.
    fireEvent.click(screen.getByRole("radio", { name: "Practice" }));
    expect(showing("Practice 1")).toBe(1);
  });

  it("prefers a session named in the URL", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    render(view({ query: { tab: "all", session: "s25" } }));
    expect(showing("Practice 25")).toBe(1);
    await nextFrame();
    expect(scrolledTo).toEqual(["session-s25"]);
  });

  it("opens on the page in the URL and has nothing to come back to", async () => {
    render(view({ query: { tab: "all", page: "3" } }));
    expect(showing("Practice 21")).toBe(1);
    await nextFrame();
    expect(scrolledTo).toEqual([]);
  });

  it("as a stand-in shows the same page but scrolls, writes and forgets nothing", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    // While the schedule is a preview, the address bar still shows the page being left.
    window.history.replaceState(null, "", "/volleyball/session/s14");
    const standIn = render(view({ settled: false }));
    expect(showing("Practice 14")).toBe(1);
    await nextFrame();
    expect(scrolledTo).toEqual([]);
    expect(address()).toBe("/volleyball/session/s14");
    expect(opened()).toEqual({ sessionId: "s14", tab: "all" });

    // The navigation lands: same view, now settled.
    window.history.replaceState(null, "", "/volleyball?tab=all");
    standIn.rerender(view({ settled: true }));
    await nextFrame();
    expect(showing("Practice 14")).toBe(1);
    expect(scrolledTo).toEqual(["session-s14"]);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    expect(opened()).toBeNull();
  });

  it("never writes the page onto another page's URL", async () => {
    window.history.replaceState(null, "", "/volleyball/session/s14");
    render(view({ query: { tab: "all", page: "2" } }));
    await nextFrame();
    expect(address()).toBe("/volleyball/session/s14");
  });

  it("writes the page when the pagination is used, and drops it for page one", () => {
    window.history.replaceState(null, "", "/volleyball?tab=all&highlight=s3");
    render(view({ query: { tab: "all", highlight: "s3" } }));
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    expect(showing("Practice 11")).toBe(1);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    fireEvent.click(screen.getByRole("button", { name: "Go to page 1" }));
    expect(address()).toBe("/volleyball?tab=all");
  });

  it("remembers a session when its card is opened", () => {
    render(view());
    fireEvent.click(screen.getByRole("link", { name: "View Practice 3 details" }));
    expect(opened()).toEqual({ sessionId: "s3", tab: "all" });
  });
});

describe("the schedule route inside the navigation surface", () => {
  // The server's copy of the query: it has never seen a page the client wrote.
  const route = (
    <RouteNavigation>
      <ScheduleRoute sport="volleyball" userId={null} live={{ snapshot, query: { tab: "all" } }} />
    </RouteNavigation>
  );

  it("Back: the surface's schedule comes back to the opened session, once", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    render(route);
    // The route's own render has handed over; one schedule is on screen.
    expect(showing("Practice 14")).toBe(1);
    expect(showing("Practice 1")).toBe(0);

    await nextFrame();
    expect(scrolledTo).toEqual(["session-s14"]);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    expect(opened()).toBeNull();
  });

  it("Back: opens on the page in the address even when the server's query lacks it", async () => {
    window.history.replaceState(null, "", "/volleyball?tab=all&page=3");
    render(route);
    expect(showing("Practice 21")).toBe(1);
    await nextFrame();
    expect(address()).toBe("/volleyball?tab=all&page=3");
    expect(scrolledTo).toEqual([]);
  });

  it("a tab opened by a switch starts on its first page, not the page of the tab being left", async () => {
    // A new element each time, so a rerender reads the address again as the router would.
    const loaded = () => (
      <RouteNavigation>
        <ScheduleRoute
          sport="volleyball"
          userId={null}
          live={{ snapshot, query: { tab: "all" } }}
        />
      </RouteNavigation>
    );
    const mounted = render(loaded());
    await nextFrame();
    fireEvent.click(screen.getByRole("radio", { name: "Practice" }));
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    expect(address()).toBe("/volleyball?tab=practice&page=2");
    // The router tells the schedule about the rewritten address.
    mounted.rerender(loaded());
    expect(showing("Practice 11")).toBe(1);

    // Back to the tab the server rendered: its page is not the one in the address.
    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(showing("Practice 1")).toBe(1);
    expect(showing("Practice 11")).toBe(0);
    mounted.rerender(loaded());
    await nextFrame();
    expect(showing("Practice 1")).toBe(1);
    expect(address()).toBe("/volleyball?tab=all");
  });

  it("reload: hydrates the server's page, then comes back to the opened session", async () => {
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    const container = document.createElement("div");
    document.body.appendChild(container);
    // The server cannot see the browser's storage, so its HTML is page one.
    container.innerHTML = renderToString(route);
    expect(container.textContent).toContain("Practice 1");
    expect(container.textContent).not.toContain("Practice 14");

    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(route, { container, hydrate: true });
    await nextFrame();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();

    expect(showing("Practice 14")).toBe(1);
    expect(showing("Practice 1")).toBe(0);
    expect(scrolledTo).toEqual(["session-s14"]);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    expect(opened()).toBeNull();
  });

  it("reload: stays on the page in the URL", async () => {
    window.history.replaceState(null, "", "/volleyball?tab=all&page=3");
    const reloaded = (
      <RouteNavigation>
        <ScheduleRoute
          sport="volleyball"
          userId={null}
          live={{ snapshot, query: { tab: "all", page: "3" } }}
        />
      </RouteNavigation>
    );
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(reloaded);
    expect(container.textContent).toContain("Practice 21");

    render(reloaded, { container, hydrate: true });
    await nextFrame();
    expect(showing("Practice 21")).toBe(1);
    expect(address()).toBe("/volleyball?tab=all&page=3");
  });

  it("preview: shows the page at once, and settles only when the navigation lands", async () => {
    render(
      <SaveSchedule storageKey={scheduleKey("volleyball", null)} snapshot={snapshot} />,
    ).unmount();
    rememberOpenedSession("volleyball", { sessionId: "s14", tab: "all" });
    window.history.replaceState(null, "", "/volleyball/session/s14");
    let land!: () => void;
    router.push.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          land = resolve;
        }),
    );
    // The session page until the navigation lands, then the schedule route.
    function Pages() {
      return window.location.pathname === "/volleyball" ? (
        <ScheduleRoute
          sport="volleyball"
          userId={null}
          live={{ snapshot, query: { tab: "all" } }}
        />
      ) : (
        <ParticipantLink href="/volleyball?tab=all">Schedule</ParticipantLink>
      );
    }
    render(
      <RouteNavigation>
        <Pages />
      </RouteNavigation>,
    );

    fireEvent.click(screen.getByRole("link", { name: "Schedule" }));
    expect(showing("Practice 14")).toBe(1);
    await nextFrame();
    expect(scrolledTo).toEqual([]);
    expect(address()).toBe("/volleyball/session/s14");
    expect(opened()).toEqual({ sessionId: "s14", tab: "all" });

    await act(async () => {
      window.history.replaceState(null, "", "/volleyball?tab=all");
      land();
    });
    await nextFrame();
    expect(showing("Practice 14")).toBe(1);
    expect(showing("Practice 1")).toBe(0);
    expect(scrolledTo).toEqual(["session-s14"]);
    expect(address()).toBe("/volleyball?tab=all&page=2");
    expect(opened()).toBeNull();
  });
});
