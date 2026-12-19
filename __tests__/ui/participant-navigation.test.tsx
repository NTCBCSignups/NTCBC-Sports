// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Suspense, useState, type ComponentProps } from "react";
import { RouteLink, RouteNavigation } from "@/components/sports/route-navigation";
import ParticipantLink from "@/components/sports/participant-link";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import NavigationBoundary from "@/components/sports/navigation-boundary";
import BreadcrumbNav from "@/components/sports/breadcrumb-nav";
import { PillColor, Role } from "@/config/config-resolver";
import SignupButton from "@/components/sports/signup/signup-button";
import SessionPageView from "@/components/sports/session/session-page-view";
import { VALID_SESSION_INPUT } from "../fixtures/session";
import { getFacilitatorOptions } from "@/lib/actions/sessions";
import { signUpForSession, type SignupActionResult } from "@/lib/actions/signups";
import { purgeSportStorage } from "@/lib/sport-storage";
import { createSessionDetailCache, type SessionDetail } from "@/lib/session-detail-cache";
import { getTodayInSportTimezone } from "@/lib/timezone";
import {
  nextSignupOpening,
  scheduleFilters,
  scheduleKey,
  scheduleSnapshot,
  type ScheduleCard,
} from "@/lib/schedule-snapshot";
import {
  SaveSchedule,
  ScheduleRoute,
  StoredSchedule,
  StoredSessionCard,
  StoredSignupCounts,
} from "@/components/sports/session/stored-schedule";
import {
  SessionPreviewProvider,
  useSelectSessionPreview,
  useWarmSessionDetails,
  ResolvedSessionViews,
  ReloadSessionSummary,
  ReconcileSessionAccess,
  LiveSessionDetail,
} from "@/components/sports/session/session-preview";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
const route = vi.hoisted(() => ({ pathname: "/volleyball" }));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("@/lib/actions/signups", () => ({ signUpForSession: vi.fn() }));
vi.mock("@/lib/actions/sessions", async (original) => ({
  ...(await original<typeof import("@/lib/actions/sessions")>()),
  getFacilitatorOptions: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useParams: () => ({ id: "selected" }),
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search || "tab=practice"),
}));
vi.mock("@/components/sports/session/session-view-section", () => ({
  default: ({ playerCap, signups }: { playerCap: number; signups: unknown[] }) => (
    <>
      <p>Roster capacity: {playerCap}</p>
      <p>{signups.length} attendees</p>
    </>
  ),
}));
vi.mock("next/link", () => ({
  default: ({
    prefetch,
    onNavigate,
    ...props
  }: ComponentProps<"a"> & {
    prefetch: boolean | null;
    onNavigate?: (event: { preventDefault(): void }) => void;
  }) => <a {...props} onClick={(event) => onNavigate?.(event)} data-prefetch={String(prefetch)} />,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.scrollTo(0, 0);
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  route.pathname = "/volleyball";
  vi.useRealTimers();
  router.refresh.mockClear();
  router.push.mockReset();
  requestHeaders.delete("sec-fetch-dest");
});

it.each(["document", "empty"])(
  "only streams a loading fallback on in-app fetches (%s)",
  async (dest) => {
    requestHeaders.set("sec-fetch-dest", dest);
    function Waiting(): never {
      throw new Promise<void>(() => {});
    }
    const boundary = await NavigationBoundary({
      children: <Waiting />,
      fallback: <p>Navigation preview</p>,
    });
    render(<Suspense fallback={<p>Waiting for document</p>}>{boundary}</Suspense>);
    expect(
      screen.getByText(dest === "empty" ? "Navigation preview" : "Waiting for document"),
    ).toBeTruthy();
  },
);

it.each([
  ["My stats", () => <RouteLink href="/volleyball/stats">My stats</RouteLink>],
  ["Volleyball", () => <ParticipantLink href="/volleyball">Volleyball</ParticipantLink>],
  [
    "Schedule",
    () => (
      <BreadcrumbNav
        current="Session details"
        items={[{ label: "Schedule", href: "/volleyball", schedule: true }]}
      />
    ),
  ],
] as const)(
  "leaves the page blank while a cold destination is suspended (link: %s)",
  async (label, source) => {
    let resolve!: () => void;
    let ready = false;
    const response = new Promise<void>((done) => {
      resolve = done;
    });
    function Pages() {
      const [navigated, setNavigated] = useState(false);
      router.push.mockImplementation(() => setNavigated(true));
      if (navigated && !ready) throw response;
      return navigated ? <p>Resolved page</p> : source();
    }
    render(
      <Suspense>
        <RouteNavigation>
          <Pages />
        </RouteNavigation>
      </Suspense>,
    );
    const link = screen.getByRole("link", { name: label });
    if (label === "Schedule") expect(link.dataset.prefetch).toBe("true");
    fireEvent.click(link);
    expect(screen.getByRole("status", { name: "Loading" }).textContent).toBe("");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("link", { name: label })).toBeNull();
    await act(async () => {
      ready = true;
      resolve();
    });
    expect(screen.getByText("Resolved page")).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  },
);

it.each(["focus", "mouseEnter", "touchStart"] as const)(
  "warms only the intended card on %s",
  (event) => {
    render(
      <>
        <ParticipantLink href="/a">A</ParticipantLink>
        <ParticipantLink href="/b">B</ParticipantLink>
      </>,
    );

    expect(screen.getByText("A").dataset.prefetch).toBe("false");
    fireEvent[event](screen.getByText("A"));
    expect(screen.getByText("A").dataset.prefetch).toBe("true");
    expect(screen.getByText("B").dataset.prefetch).toBe("false");
  },
);

it("rechecks a stale prefetched view but not a fresh return or simultaneous focus", () => {
  vi.useFakeTimers();
  const now = Date.now();
  const { rerender } = render(<ParticipantFreshness fetchedAt={now} />);
  fireEvent.focus(window);
  expect(router.refresh).not.toHaveBeenCalled();
  rerender(<ParticipantFreshness fetchedAt={now - 31_000} />);
  fireEvent.focus(window);
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("does not poll idle attendance, but refreshes it on focus at the 30-second boundary", () => {
  vi.useFakeTimers();
  render(<ParticipantFreshness fetchedAt={Date.now()} />);
  vi.advanceTimersByTime(29_999);
  fireEvent.focus(window);
  expect(router.refresh).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(router.refresh).not.toHaveBeenCalled();
  fireEvent.focus(window);
  expect(router.refresh).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(120_000);
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it.each([0, 30_000])(
  "honors a restore stale time of %i without refetching a fresh document",
  (restoreStaleTimeMs) => {
    vi.useFakeTimers();
    render(<ParticipantFreshness fetchedAt={Date.now()} restoreStaleTimeMs={restoreStaleTimeMs} />);
    const pageShow = (persisted: boolean) =>
      fireEvent(window, Object.assign(new Event("pageshow"), { persisted }));
    pageShow(false);
    expect(router.refresh).not.toHaveBeenCalled();
    pageShow(true);
    expect(router.refresh).toHaveBeenCalledTimes(restoreStaleTimeMs === 0 ? 1 : 0);
  },
);

const practice = {
  sessionPillColor: PillColor.blue,
  label: "Practice",
  value: "practice",
  permissions: {
    overview: Role.user,
    view: Role.user,
    signup: Role.user,
    admin: Role.admin,
  },
};

function practiceCard(overrides: Partial<ScheduleCard> = {}): ScheduleCard {
  return {
    id: "1",
    sport: "volleyball",
    session_type: "practice",
    title: null,
    date: "2026-07-19",
    time_start: "12:00",
    time_end: "14:00",
    location_name: "Gym",
    status: "active",
    player_cap: 10,
    signup_count: 0,
    signupStatus: null,
    signup_open: "2026-07-17T00:00Z",
    signup_close: "2026-07-19T12:00Z",
    ...overrides,
  };
}

it("opens a sport at the top without letting Next scroll past the schedule", () => {
  route.pathname = "/";
  window.history.replaceState({}, "", "/");
  window.scrollTo(0, 470);
  render(
    <RouteNavigation>
      <RouteLink href="/volleyball">Volleyball</RouteLink>
    </RouteNavigation>,
  );
  fireEvent.click(screen.getByRole("link", { name: "Volleyball" }));
  expect(window.history.state.participantScrollY).toBe(470);
  expect(window.scrollY).toBe(0);
  expect(router.push).toHaveBeenCalledWith("/volleyball", { scroll: false });
});

it.each([
  ["/", "/softball"],
  ["/changelog", "/"],
  ["/volleyball", "/volleyball/stats"],
  ["/volleyball/stats", "/volleyball"],
  ["/volleyball/session/1", "/"],
])("saves %s before navigating to %s and restores the exact offset on Back", (from, to) => {
  route.pathname = from;
  window.history.replaceState({ existing: "keep" }, "", from);
  window.scrollTo(0, 671);
  const { rerender } = render(
    <RouteNavigation>
      <RouteLink href={to}>Navigate</RouteLink>
    </RouteNavigation>,
  );
  fireEvent.click(screen.getByRole("link", { name: "Navigate" }));
  const state = window.history.state;
  expect(state).toMatchObject({ existing: "keep", participantScrollY: 671 });
  expect(window.history.scrollRestoration).toBe("manual");

  route.pathname = to;
  window.history.pushState({}, "", to);
  rerender(<RouteNavigation>Shorter destination</RouteNavigation>);
  window.scrollTo(0, 0);
  window.history.replaceState(state, "", from);
  fireEvent.popState(window, { state });
  expect(window.scrollY).toBe(671);
});

it.each([false, true])(
  "restores a late stats page unless the user scrolled (input: %s)",
  (input) => {
    let resize!: () => void;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(
      window.innerHeight + 900,
    );
    render(<RouteNavigation>Previous page</RouteNavigation>);
    const state = { participantScrollY: 860 };
    window.history.replaceState(state, "", "/volleyball/stats");
    fireEvent.popState(window, { state });
    if (input) fireEvent.wheel(window);
    resize();
    resize();
    expect(scroll).toHaveBeenCalledTimes(input ? 1 : 2);
    expect(scroll).toHaveBeenLastCalledWith({ top: 860, behavior: "instant" });
  },
);

it("shows the history entry's schedule before popstate completes, without recentering on a card", () => {
  vi.useFakeTimers({ toFake: ["Date", "requestAnimationFrame", "cancelAnimationFrame"] });
  vi.setSystemTime(new Date("2026-07-18T12:00Z"));
  const game = { ...practice, value: "game", label: "Game" };
  const snapshot = {
    sportLabel: "Volleyball",
    userId: "viewer",
    requestStatus: null,
    role: Role.user,
    tabs: [practice, game],
    cards: [practiceCard({ session_type: "game", title: "Cached match" })],
    expiresAt: null,
  };
  render(
    <SaveSchedule storageKey={scheduleKey("volleyball", "viewer")} snapshot={snapshot} />,
  ).unmount();
  window.history.replaceState({}, "", "/volleyball?tab=game");
  const { rerender } = render(
    <RouteNavigation viewer="viewer">
      <ScheduleRoute
        sport="volleyball"
        userId="viewer"
        live={{ snapshot, query: { tab: "game" } }}
      />
    </RouteNavigation>,
  );
  const card = screen.getByRole("link", { name: "View Cached match details" });
  route.pathname = "/volleyball/session/1";
  window.history.pushState({}, "", `${route.pathname}?fromTab=game`);
  rerender(
    <RouteNavigation viewer="viewer">
      <h1>Session detail</h1>
    </RouteNavigation>,
  );
  expect(card.isConnected).toBe(true);
  expect(card.closest("[inert]")).not.toBeNull();
  expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  const observed = vi.fn(() => ({
    card: screen.queryByRole("link", { name: "View Cached match details" }),
    detail: screen.queryByRole("heading", { name: "Session detail" }),
  }));
  window.addEventListener("popstate", observed, { once: true });
  const state = { participantScrollY: 680 };
  window.history.replaceState(state, "", "/volleyball?tab=game");
  const scroll = vi.spyOn(window, "scrollTo");
  fireEvent.popState(window, { state });
  expect(scroll).toHaveBeenCalledWith({ top: 680, behavior: "instant" });
  expect(observed).toHaveBeenCalledOnce();
  expect(router.push).not.toHaveBeenCalled();

  expect(card.closest("[inert]")).toBeNull();
  expect(observed.mock.results[0]?.value.card).toBe(card);
  expect(observed.mock.results[0]?.value).toEqual({ card, detail: null });
  route.pathname = "/volleyball";
  rerender(
    <RouteNavigation viewer="viewer">
      <ScheduleRoute
        sport="volleyball"
        userId="viewer"
        live={{ snapshot, query: { tab: "practice" } }}
      />
    </RouteNavigation>,
  );
  expect(screen.getByRole("link", { name: "View Cached match details" })).toBe(card);
  expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  vi.advanceTimersToNextFrame();
  const calls = [...scroll.mock.calls];
  scroll.mockRestore();
  expect(calls).toEqual([[{ top: 680, behavior: "instant" }]]);
});

it("restores the originating schedule after reloading a session", () => {
  window.history.replaceState({}, "", "/volleyball?tab=game");
  window.scrollTo(0, 732);
  const view = render(
    <RouteNavigation>
      <RouteLink href="/volleyball/session/1?fromTab=game">Open match</RouteLink>
    </RouteNavigation>,
  );
  fireEvent.click(screen.getByText("Open match"));
  expect(window.scrollY).toBe(0);
  route.pathname = "/volleyball/session/1";
  window.history.pushState({}, "", `${route.pathname}?fromTab=game`);
  view.rerender(<RouteNavigation>Match</RouteNavigation>);
  view.unmount();
  window.scrollTo(0, 0);
  render(
    <RouteNavigation>
      <RouteLink href="/volleyball">Schedule</RouteLink>
    </RouteNavigation>,
  );
  fireEvent.click(screen.getByText("Schedule"));
  expect(router.push).toHaveBeenLastCalledWith("/volleyball?tab=game", { scroll: false });
  expect(window.scrollY).toBe(732);
});

it("lets a second session supersede a pending schedule return", async () => {
  vi.setSystemTime(new Date("2026-07-18T12:00Z"));
  render(
    <SaveSchedule
      storageKey={scheduleKey("volleyball", "viewer")}
      snapshot={{
        sportLabel: "Volleyball",
        userId: "viewer",
        requestStatus: null,
        role: Role.user,
        tabs: [practice],
        cards: [practiceCard({ id: "2", title: "Next match" })],
        expiresAt: null,
      }}
    />,
  ).unmount();
  route.pathname = "/volleyball/session/1";
  window.history.replaceState({}, "", route.pathname);
  const { rerender } = render(<RouteNavigation viewer="viewer">First session</RouteNavigation>);
  const state = { participantScrollY: 200 };
  window.history.replaceState(state, "", "/volleyball?tab=practice");
  fireEvent.popState(window, { state });
  fireEvent.click(screen.getByRole("link", { name: "View Next match details" }));
  expect(router.push.mock.calls.at(-1)?.[0]).toBe("/volleyball/session/2?fromTab=practice");
  route.pathname = "/volleyball/session/2";
  window.history.pushState({}, "", `${route.pathname}?fromTab=practice`);
  rerender(
    <RouteNavigation viewer="viewer">
      <h1>Second session</h1>
    </RouteNavigation>,
  );
  await screen.findByRole("heading", { name: "Second session" });
  expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
});

it("shows sessions in the requested, configured, or automatic schedule tab", () => {
  const game = { ...practice, value: "game" };
  const cards = [{ session: practiceCard(), tab: practice }];
  const selected = (tabs: (typeof practice)[], defaultTab: string, requested?: string) => {
    const { filters, active } = scheduleFilters({ tabs, defaultTab }, cards, requested);
    return filters.find((filter) => filter.value === active);
  };
  expect(selected([practice], "")?.rows).toEqual(cards);
  expect(selected([practice, game], "")?.value).toBe("all");
  expect(selected([practice, game], "removed")?.rows).toEqual(cards);
  expect(selected([practice, game], "game")?.value).toBe("game");
  expect(selected([practice, game], "game", "practice")?.value).toBe("practice");
});

it.each([
  ["viewer", "game", true],
  ["viewer", "practice", false],
  ["another-account", "game", false],
] as const)(
  "restores the %s's complete schedule for tab %s, including its empty state",
  async (viewer, tab, hasCards) => {
    vi.setSystemTime(new Date("2026-07-18T12:00Z"));
    const game = { ...practice, value: "game", label: "Game" };
    const storageKey = scheduleKey("volleyball", "viewer");
    render(
      <SaveSchedule
        storageKey={storageKey}
        snapshot={{
          sportLabel: "Saved volleyball",
          notes: ["Bring shoes"],
          waiverLink: "https://example.org/waiver",
          userId: "viewer",
          requestStatus: null,
          role: Role.admin,
          tabs: [practice, game],
          cards: [practiceCard({ session_type: "game", title: "Cached match" })],
          expiresAt: null,
        }}
      />,
    ).unmount();
    let finish!: () => void;
    router.push.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <RouteNavigation viewer={viewer} headerActions={<button>User menu</button>}>
        <ParticipantLink href={`/volleyball?tab=${tab}`}>Open schedule</ParticipantLink>
      </RouteNavigation>,
    );
    const userMenu = screen.getByRole("button", { name: "User menu" });
    const logo = screen.getByRole("img", { name: "NTCBC" });
    fireEvent.click(screen.getByRole("link", { name: "Open schedule" }));
    expect(screen.getByRole("button", { name: "User menu" })).toBe(userMenu);
    expect(screen.getByRole("img", { name: "NTCBC" })).toBe(logo);
    if (hasCards) {
      expect(screen.getByRole("heading", { name: "Saved volleyball" })).toBeTruthy();
      expect(screen.getByText("Cached match")).toBeTruthy();
      expect(screen.getByText("Cached match").closest("[inert]")).toBeNull();
      expect(screen.queryByRole("heading", { name: "Volleyball schedule" })).toBeNull();
    } else if (viewer === "viewer") {
      expect(screen.getByText("No upcoming practice.")).toBeTruthy();
      expect(screen.getByRole("link", { name: /My Stats/i })).toBeTruthy();
      expect(screen.getByRole("link", { name: "Admin" }).getAttribute("href")).toBe(
        "/volleyball/admin",
      );
      expect(screen.getByRole("button", { name: "Calendar Export" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Important Notes/ }));
      expect(screen.getByText("Bring shoes")).toBeTruthy();
      expect(screen.getByRole("link", { name: /waiver/i }).getAttribute("href")).toBe(
        "https://example.org/waiver",
      );
    } else {
      expect(screen.queryByRole("heading")).toBeNull();
      expect(screen.queryByRole("tablist")).toBeNull();
      expect(screen.getByRole("status", { name: "Loading" }).textContent).toBe("");
      expect(screen.queryByText("Cached match")).toBeNull();
    }
    await act(async () => finish());
  },
);

it("restores only current, authorized schedule cards for the same viewer and drops the preview on logout", () => {
  vi.setSystemTime(new Date("2026-07-18T12:00:00Z"));
  const restricted = {
    ...practice,
    value: "restricted",
    permissions: { ...practice.permissions, overview: Role.admin },
  };
  const storageKey = scheduleKey("volleyball", "viewer");
  const session = {
    ...practiceCard(),
    date: "2026-07-18",
    location_address: "10 Main St",
    location_maps_link: "https://maps.example/gym",
    signup_count: 7,
    signup_open: "2026-07-01T00:00:00Z",
    signup_close: "2026-07-17T00:00:00Z",
    signupStatus: "confirmed",
    alt_session_views: ["not card data"],
  };
  const cards = scheduleSnapshot.parse([
    { ...session, id: "1", title: "Today's practice" },
    { ...session, id: "2", title: "Yesterday", date: "2026-07-17" },
    { ...session, id: "3", title: "Restricted", session_type: "restricted" },
    {
      ...session,
      id: "4",
      title: "Empty practice",
      signup_count: 0,
      signupStatus: null,
      showsAttendance: true,
    },
  ]);
  const current = {
    sportLabel: "Volleyball",
    organizers: "Practice leaders",
    role: Role.user,
    tabs: [practice, restricted],
  };
  const snapshot = { ...current, userId: "viewer", requestStatus: null, cards, expiresAt: null };
  render(<SaveSchedule storageKey={storageKey} snapshot={snapshot} />).unmount();
  expect(localStorage.getItem(storageKey)).not.toContain("alt_session_views");
  const preview = (userId: string) => render(<StoredSchedule userId={userId} sport="volleyball" />);
  const other = preview("other");
  expect(screen.queryByText("Today's practice")).toBeNull();
  other.unmount();
  const early = preview("viewer");
  expect(screen.getByText("Today's practice").closest("[inert]")).toBeNull();
  expect(screen.queryByText("Loading...")).toBeNull();
  early.unmount();
  const detail = render(<StoredSessionCard sport="volleyball" id="1" userId="viewer" />);
  expect(screen.getByRole("heading", { name: "Today's practice" })).toBeTruthy();
  expect(screen.getByText("Practice leaders")).toBeTruthy();
  expect(screen.getByRole("link", { name: /10 Main St/ }).getAttribute("href")).toBe(
    "https://maps.example/gym",
  );
  expect(screen.getByText("Sign-ups open from")).toBeTruthy();
  expect(screen.queryByText("Loading...")).toBeNull();
  detail.unmount();
  const zero = render(<StoredSessionCard sport="volleyball" id="4" userId="viewer" />);
  expect(screen.getByText("Confirmed").nextElementSibling?.textContent).toBe("0 / 10");
  expect(screen.getByText("Waitlist").nextElementSibling?.textContent).toBe("0");
  zero.unmount();
  const counts = (id: string, role = Role.user) => (
    <StoredSignupCounts storageKey={storageKey} id={id} role={role} />
  );
  const partial = render(counts("4"));
  expect(screen.getByText("Confirmed").nextElementSibling?.textContent).toBe("0 / 10");
  expect(screen.getByText("Waitlist").nextElementSibling?.textContent).toBe("0");
  expect(screen.queryByText("No sign-ups yet.")).toBeNull();
  partial.rerender(counts("1"));
  expect(screen.queryByText("Confirmed")).toBeNull();
  partial.rerender(counts("4", Role.anon));
  expect(screen.queryByText("Waitlist")).toBeNull();
  partial.unmount();
  const own = preview("viewer");
  fireEvent.click(screen.getByRole("tab", { name: "All" }));
  expect(screen.getByRole("link", { name: "View Today's practice details" })).toBeTruthy();
  expect(screen.getByText("7 / 10")).toBeTruthy();
  expect(screen.queryByText("Yesterday")).toBeNull();
  expect(screen.queryByText("Restricted")).toBeNull();
  own.unmount();
  purgeSportStorage();
  preview("viewer");
  expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  expect(screen.queryByText("Loading...")).toBeNull();
});

it("refreshes once when signup opens and keeps the schedule without inferring an empty roster", () => {
  vi.useFakeTimers();
  const opens = "2026-07-18T16:00:00Z";
  const before = Date.parse(opens) - 1000;
  vi.setSystemTime(before);
  const cards = [
    practiceCard({ signup_open: opens, showsAttendance: true, title: "Opening practice" }),
  ];
  const expiresAt = nextSignupOpening(cards, before);
  const storageKey = scheduleKey("volleyball", "viewer");
  const snapshot = {
    cards,
    expiresAt,
    sportLabel: "Volleyball",
    userId: "viewer",
    requestStatus: null,
    role: Role.user,
    tabs: [practice],
  };
  const live = render(<SaveSchedule storageKey={storageKey} snapshot={snapshot} />);
  act(() => vi.advanceTimersByTime(999));
  expect(router.refresh).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(router.refresh).toHaveBeenCalledTimes(1);
  live.unmount();
  render(<StoredSchedule userId="viewer" sport="volleyball" />);
  expect(screen.getByText("Opening practice")).toBeTruthy();
  expect(screen.queryByText("0 / 10")).toBeNull();
  render(<StoredSignupCounts id={cards[0]!.id} role={Role.user} storageKey={storageKey} />);
  expect(screen.queryByText("Confirmed")).toBeNull();
  expect(nextSignupOpening(cards, Date.now())).toBeNull();
});

it("displays the selected card's summary while its route is suspended", async () => {
  let finish!: () => void;
  router.push.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  function Select({ id }: { id: string }) {
    const select = useSelectSessionPreview();
    return (
      <button
        onClick={() =>
          select?.(
            {
              id,
              sport: "volleyball",
              sportLabel: "Volleyball",
              title: `${id} practice`,
              date: "Saturday",
              time: "10 AM",
              location: "Gym",
              tabLabel: "Practice",
              tabClass: "",
              cancelled: false,
            },
            { href: `/volleyball/session/${id}`, preventDefault: () => {} },
          )
        }
      >
        {id}
      </button>
    );
  }
  render(
    <SessionPreviewProvider sport="volleyball" userId={null}>
      <Select id="other" />
      <Select id="selected" />
    </SessionPreviewProvider>,
  );
  fireEvent.click(screen.getByText("selected"));
  expect(screen.getByRole("heading").textContent).toBe("selected practice");
  expect(screen.getByRole("status", { name: "Loading" }).textContent).toBe("");
  expect(screen.queryByRole("heading", { name: "other practice" })).toBeNull();
  await act(async () => finish());
});

const practiceSummary = {
  id: "selected",
  sport: "basketball",
  sportLabel: "Basketball",
  title: "Practice",
  tabLabel: "Open",
  tabClass: "",
  cancelled: false,
  date: "Today",
  time: "Noon",
  location: "Gym",
};

function sessionDetail(overrides: Partial<SessionDetail> = {}): SessionDetail {
  return {
    summary: practiceSummary,
    sessionDate: getTodayInSportTimezone(),
    sport: "basketball",
    sessionId: "selected",
    currentUserId: "viewer",
    signupStatus: "confirmed",
    signups: [],
    teamMemberIds: new Set(),
    playerCap: 12,
    viewData: [],
    preferDevotional: false,
    isSessionAdmin: false,
    userRole: Role.user,
    ...overrides,
  };
}

function renderView(
  child: React.ReactNode,
  userId: string | null = "viewer",
  sport = "basketball",
) {
  return (
    <SessionPreviewProvider sport={sport} userId={userId}>
      {child}
    </SessionPreviewProvider>
  );
}

it("warms only the first three eligible open sessions in order, skipping saved details", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-07-18T12:00Z"));
  const cards = [
    "future",
    "closed",
    "cancelled",
    "restricted",
    "cached",
    "first",
    "second",
    "fourth",
  ].map((id) => ({
    tab:
      id === "restricted"
        ? { ...practice, permissions: { ...practice.permissions, signup: Role.admin } }
        : practice,
    session: practiceCard({
      id,
      sport: "basketball",
      ...(id === "future" && { signup_open: "2026-07-19T00:00Z" }),
      ...(id === "closed" && { signup_close: "2026-07-18T00:00Z" }),
      status: id === "cancelled" ? "cancelled" : "active",
    }),
  }));
  const cache = createSessionDetailCache("basketball", "viewer");
  cache.save(sessionDetail({ sessionId: "cached" }));
  let finish!: (response: Response) => void;
  const fetchPreview = vi
    .spyOn(globalThis, "fetch")
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  function Grid() {
    useWarmSessionDetails(cards, Role.user);
    return null;
  }
  try {
    render(renderView(<Grid />));
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(fetchPreview.mock.calls.map(([url]) => url)).toEqual([
      "/basketball/session/first/preview",
    ]);
    await act(async () =>
      finish(Response.json({ ...sessionDetail({ sessionId: "first" }), teamMemberIds: [] })),
    );
    expect(cache.get("first", Role.user)?.playerCap).toBe(12);
    expect(fetchPreview.mock.calls.map(([url]) => url)).toEqual([
      "/basketball/session/first/preview",
      "/basketball/session/second/preview",
    ]);
  } finally {
    fetchPreview.mockRestore();
  }
});

it("submits from the cached session before the live page arrives and honors the server response", async () => {
  const summary = {
    ...practiceSummary,
    signup_open: new Date(Date.now() - 60_000).toISOString(),
    signup_close: new Date(Date.now() + 60_000).toISOString(),
  };
  const page = {
    admin: true,
    facilitator: false,
    notes: "Bring shoes",
    cancellationReason: null,
    signupRole: Role.user,
    requestStatus: null,
    facilitatorName: "Coach",
    editor: {
      session: { ...VALID_SESSION_INPUT, id: "selected", facilitator_id: null, revision: 1 },
      tabs: [{ value: "regular", label: "Regular" }],
    },
  };
  const detail = sessionDetail({
    summary,
    page,
    userRole: Role.admin,
    isSessionAdmin: true,
    signupStatus: null,
  });
  const cache = createSessionDetailCache("basketball", "viewer");
  cache.save(detail);
  const view = render(renderView(<ReloadSessionSummary id="selected" fallback={null} />));
  for (const name of ["Sign up", "Unable to join", "Edit", "Cancel"]) {
    expect(screen.getByRole("button", { name }).closest("[inert],fieldset[disabled]")).toBeNull();
  }
  vi.mocked(signUpForSession).mockResolvedValueOnce({ error: "Sign-ups closed" });
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  expect(signUpForSession).toHaveBeenCalledWith("selected", undefined);
  expect(await screen.findByText("Sign-ups closed")).toBeTruthy();
  expect(cache.get("selected", Role.admin)?.signupStatus).toBeNull();
  expect(screen.getAllByText("Coach").length).toBeGreaterThan(0);
  expect(screen.getByText("Bring shoes")).toBeTruthy();
  vi.mocked(getFacilitatorOptions).mockResolvedValueOnce({ users: [] });
  const edit = screen.getByRole("button", { name: "Edit" });
  fireEvent.focus(edit);
  expect(getFacilitatorOptions).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(edit));
  expect(getFacilitatorOptions).toHaveBeenCalledExactlyOnceWith("basketball");
  view.rerender(
    renderView(
      <SessionPageView
        summary={summary}
        detail={{
          ...detail,
          page: { ...page, admin: false },
          userRole: Role.user,
          isSessionAdmin: false,
        }}
      >
        {null}
      </SessionPageView>,
    ),
  );
  expect(screen.queryByText("Edit")).toBeNull();
  expect(screen.getByRole("button", { name: "Sign up" }).closest("fieldset[disabled]")).toBeNull();
});
it("shows saved attendance on reload until the in-flight live roster replaces it", async () => {
  const prior = sessionDetail({
    playerCap: 8,
    signupStatus: null,
    page: {
      admin: false,
      facilitator: false,
      signupRole: Role.user,
      notes: null,
      cancellationReason: null,
      requestStatus: null,
      confirmation: {
        maxRole: Role.user,
        message: "Confirm eligibility",
        rejectedMessage: "Not eligible",
      },
    },
  });
  const summary = { ...prior.summary!, signup_open: "2020-01-01", signup_close: "2099-01-01" };
  prior.summary = summary;
  render(renderView(<ResolvedSessionViews detail={prior} />)).unmount();
  let live: SessionDetail | undefined;
  let resolve!: () => void;
  const pending = new Promise<void>((done) => {
    resolve = done;
  });
  function LiveAttendance() {
    if (!live) throw pending;
    return <LiveSessionDetail detail={live} summary={summary} fetchedAt={Date.now()} />;
  }
  render(
    renderView(
      <Suspense fallback={<ReloadSessionSummary id={prior.sessionId} role={prior.userRole} />}>
        <LiveAttendance />
      </Suspense>,
    ),
  );
  expect(await screen.findByText("Roster capacity: 8")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  const confirm = screen.getByRole("button", { name: "Yes" });
  await act(async () => {
    live = { ...prior, playerCap: 12 };
    resolve();
  });
  expect(screen.getByText("Roster capacity: 12")).toBeTruthy();
  expect(screen.queryByText("Roster capacity: 8")).toBeNull();
  expect(screen.getByRole("button", { name: "Yes" })).toBe(confirm);
  vi.mocked(signUpForSession)
    .mockClear()
    .mockResolvedValueOnce({ success: true, status: "confirmed", position: 1, playerCap: 12 });
  await act(async () => fireEvent.click(confirm));
  expect(signUpForSession).toHaveBeenCalledTimes(1);
});

it("retains resolved views between visits, replaces refreshed data and forgets revoked access", async () => {
  const detail = sessionDetail();
  const { rerender } = render(renderView(<ResolvedSessionViews detail={detail} />));
  const loading = <ReloadSessionSummary id="selected" role={Role.user} />;
  rerender(renderView(loading));
  expect(await screen.findByText("Roster capacity: 12")).toBeTruthy();
  rerender(renderView(<ResolvedSessionViews detail={{ ...detail, playerCap: 16 }} />));
  rerender(renderView(loading));
  expect(screen.getByText("Roster capacity: 16")).toBeTruthy();
  rerender(renderView(<ReconcileSessionAccess ids={[]} role={Role.user} />));
  rerender(renderView(loading));
  expect(screen.queryByText("Roster capacity: 16")).toBeNull();
});

it("restores a signed-in roster after eight days, only for its viewer, sport and role, until logout", async () => {
  vi.setSystemTime(new Date("2026-07-10T12:00:00Z"));
  const detail = sessionDetail({
    sessionDate: "2026-07-18",
    teamMemberIds: new Set(["member"]),
    playerCap: 18,
    summary: {
      ...practiceSummary,
      title: "Friday practice",
      location_address: "10 Main St",
      location_maps_link: "https://maps.example/gym",
      organizers: "Session leaders",
      signup_open: "2026-07-12T12:00:00Z",
      signup_close: "2026-07-17T12:00:00Z",
    },
  });
  const mount = (child: React.ReactNode, userId: string | null = "viewer", sport = "basketball") =>
    render(renderView(child, userId, sport));
  mount(<ResolvedSessionViews detail={detail} />).unmount();
  vi.setSystemTime(new Date(Date.now() + 8 * 86400_000));
  const loading = <ReloadSessionSummary id="selected" role={Role.user} />;
  const reload = <ReloadSessionSummary id="selected" fallback={<p>Cold shell</p>} />;
  const cold = mount(reload, "other");
  expect(screen.getByText("Cold shell")).toBeTruthy();
  cold.unmount();
  const warm = mount(reload);
  expect(screen.getByRole("heading", { name: "Friday practice" })).toBeTruthy();
  expect(screen.getByRole("link", { name: /10 Main St/ }).getAttribute("href")).toBe(
    "https://maps.example/gym",
  );
  expect(screen.getByText("Session leaders")).toBeTruthy();
  expect(screen.getByText("Sign-ups open from")).toBeTruthy();
  expect(await screen.findByText("Roster capacity: 18")).toBeTruthy();
  warm.rerender(renderView(<ReloadSessionSummary id="selected" role={Role.anon} />));
  expect(screen.queryByText("Roster capacity: 18")).toBeNull();
  warm.unmount();
  for (const [userId, sport] of [
    ["other", "basketball"],
    [null, "basketball"],
    ["viewer", "soccer"],
  ] as const) {
    const view = mount(loading, userId, sport);
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    view.unmount();
  }
  const lowerRole = mount(<ReloadSessionSummary id="selected" role={Role.anon} />);
  expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  lowerRole.unmount();
  const restored = mount(loading);
  expect(await screen.findByText("Roster capacity: 18")).toBeTruthy();
  restored.unmount();
  purgeSportStorage();
  mount(loading);
  expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
});

it.each(["viewer", null])(
  "expires the %s preview exactly at Toronto midnight, even on a DST change",
  (userId) => {
    const midnight = Date.parse("2026-11-02T05:00:00Z");
    vi.setSystemTime(midnight - 1);
    const detail = sessionDetail({
      sessionDate: "2026-11-01",
      currentUserId: userId,
      userRole: userId ? Role.user : Role.anon,
    });
    const cache = createSessionDetailCache(detail.sport, userId);
    cache.save(detail);
    const restored = createSessionDetailCache(detail.sport, userId);
    expect(restored.get(detail.sessionId, detail.userRole)).toBeDefined();
    vi.setSystemTime(midnight);
    expect(restored.get(detail.sessionId, detail.userRole)).toBeUndefined();
    expect(localStorage.length).toBe(0);
    cache.save(detail);
    expect(cache.get(detail.sessionId, detail.userRole)).toBeUndefined();
    expect(localStorage.length).toBe(0);
  },
);

it("persists only publicly visible session data for an anonymous reload", () => {
  const detail = sessionDetail({
    currentUserId: null,
    userRole: Role.anon,
    teamMemberIds: new Set(["private-member"]),
    viewData: [
      { id: 1, type: "customOrderedView", label: "Team", data: ["private-lineup"] },
      {
        id: 2,
        type: "devotionalView",
        label: "Devotional",
        data: {
          title: "Today",
          sections: [
            {
              id: "s",
              type: "discussion",
              items: [
                { id: "1", content: "public-reading", indent: 0, facilitatorOnly: false },
                { id: "2", content: "private-prompt", indent: 0, facilitatorOnly: true },
              ],
            },
          ],
        },
      },
    ],
  });
  createSessionDetailCache(detail.sport, null).save(detail);
  const raw = localStorage.getItem(localStorage.key(0)!)!;
  expect(raw).toContain("public-reading");
  expect(raw).not.toMatch(/private-member|private-lineup|private-prompt/);
  expect(
    createSessionDetailCache(detail.sport, "viewer").get(detail.sessionId, Role.anon),
  ).toBeUndefined();
});

it("keeps schedule mutations in scoped memory when storage is full and clears them on logout", () => {
  vi.setSystemTime(new Date("2026-07-18T12:00Z"));
  const key = scheduleKey("volleyball", "viewer");
  const snapshot = {
    sportLabel: "Volleyball",
    userId: "viewer",
    requestStatus: null,
    role: Role.user,
    tabs: [practice],
    expiresAt: null,
    cards: [practiceCard({ title: "Memory practice" })],
  };
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Quota exceeded", "QuotaExceededError");
  });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    render(<SaveSchedule snapshot={snapshot} storageKey={key} />).unmount();
    const cache = createSessionDetailCache("volleyball", "viewer");
    cache.recordSignup(snapshot.cards[0]!.id, "waitlisted");
    const own = render(<StoredSchedule sport="volleyball" userId="viewer" />);
    expect(screen.getByText("Memory practice")).toBeTruthy();
    expect(screen.getByText("Waitlist")).toBeTruthy();
    own.unmount();
    purgeSportStorage();
    render(<StoredSchedule sport="volleyball" userId="viewer" />);
    expect(screen.queryByText("Memory practice")).toBeNull();
  } finally {
    write.mockRestore();
    warn.mockRestore();
  }
});

it("updates saved access banners for the requesting account and sport only", () => {
  const page = {
    admin: false,
    facilitator: false,
    notes: null,
    cancellationReason: null,
    signupRole: Role.teamUser,
    requestStatus: "rejected" as const,
  };
  for (const [sport, viewer] of [
    ["basketball", "viewer"],
    ["soccer", "viewer"],
    ["basketball", "other"],
  ] as const) {
    createSessionDetailCache(sport, viewer).save(
      sessionDetail({ sport, currentUserId: viewer, page }),
    );
  }
  const key = scheduleKey("basketball", "viewer");
  render(
    <SaveSchedule
      storageKey={key}
      snapshot={{
        sportLabel: "Basketball",
        userId: "viewer",
        role: Role.user,
        cards: [],
        tabs: [practice],
        expiresAt: null,
        requestStatus: "rejected",
      }}
    />,
  ).unmount();
  for (const status of [null, "pending"] as const) {
    createSessionDetailCache("basketball", "viewer").recordAccessRequest(status);
    expect(JSON.parse(localStorage.getItem(key)!).requestStatus).toBe(status);
    expect(
      createSessionDetailCache("basketball", "viewer").lastSeen("selected")?.page?.requestStatus,
    ).toBe(status);
    expect(
      createSessionDetailCache("soccer", "viewer").lastSeen("selected")?.page?.requestStatus,
    ).toBe("rejected");
    expect(
      createSessionDetailCache("basketball", "other").lastSeen("selected")?.page?.requestStatus,
    ).toBe("rejected");
  }
});

it("keeps the refreshed roster when a signup returns waitlisted despite an open cached spot", async () => {
  let finish!: (result: SignupActionResult) => void;
  vi.mocked(signUpForSession).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const detail = sessionDetail({ signupStatus: null, playerCap: 1 });
  const key = scheduleKey(detail.sport, "viewer");
  const other = practiceCard({ id: "other", sport: detail.sport, signup_count: 7 });
  const selected = practiceCard({ id: "selected", sport: detail.sport, showsAttendance: true });
  render(
    <SaveSchedule
      storageKey={key}
      snapshot={{
        sportLabel: "Basketball",
        userId: "viewer",
        role: Role.user,
        requestStatus: null,
        tabs: [practice],
        cards: [other, selected],
        expiresAt: null,
      }}
    />,
  ).unmount();
  const button = <SignupButton sessionId="selected" isEligible isOpen userSignupStatus={null} />;
  const { rerender } = render(
    renderView(
      <>
        {button}
        <ResolvedSessionViews detail={detail} />
      </>,
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
  const signups = [
    {
      id: "1",
      user_id: "other",
      status: "confirmed" as const,
      profiles: null,
      created_at: "2026-12-09",
    },
    {
      id: "2",
      user_id: "viewer",
      status: "waitlisted" as const,
      profiles: null,
      created_at: "2026-12-09",
    },
  ];
  rerender(
    renderView(
      <>
        {button}
        <ResolvedSessionViews detail={{ ...detail, signups, signupStatus: "waitlisted" }} />
      </>,
    ),
  );
  await act(async () =>
    finish({ success: true, status: "waitlisted", position: 1, playerCap: null }),
  );
  expect(screen.getByText("on the waitlist")).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(key)!).cards).toEqual([
    other,
    { ...selected, signupStatus: "waitlisted", countStale: true },
  ]);
  rerender(renderView(<ReloadSessionSummary id="selected" role={Role.user} />));
  expect(screen.getByText("Roster capacity: 1")).toBeTruthy();
  expect(screen.getByText("2 attendees")).toBeTruthy();
});
