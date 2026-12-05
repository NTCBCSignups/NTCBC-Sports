// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Suspense, useState, type ComponentProps } from "react";
import { RouteLink, RouteNavigation } from "@/components/sports/route-navigation";
import ParticipantLink from "@/components/sports/participant-link";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import NavigationBoundary from "@/components/sports/navigation-boundary";
import {
  ResolvedSchedule,
  ScheduleWhileLoading,
  VisitedScheduleProvider,
  useForgetSchedule,
} from "@/components/sports/session/visited-schedule";
import { Role } from "@/config/config-resolver";
import {
  SessionPreviewProvider,
  useSelectSessionPreview,
  ResolvedSessionViews,
  ReconcileSessionAccess,
  SessionViewsLoading,
} from "@/components/sports/session/session-preview";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useParams: () => ({ id: "selected" }),
  usePathname: () => "/volleyball",
  useSearchParams: () => new URLSearchParams("tab=practice"),
}));
vi.mock("@/components/sports/session/session-view-section", () => ({
  default: ({ playerCap }: { playerCap: number }) => <p>Roster capacity: {playerCap}</p>,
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

it("switches to the destination shell while a cold route is suspended, then shows the resolved page", async () => {
  let resolve!: () => void;
  let ready = false;
  const response = new Promise<void>((done) => {
    resolve = done;
  });
  function Pages() {
    const [stats, setStats] = useState(false);
    router.push.mockImplementation(() => setStats(true));
    if (stats && !ready) throw response;
    return stats ? <p>Resolved stats</p> : <RouteLink href="/volleyball/stats">My stats</RouteLink>;
  }
  render(
    <Suspense>
      <RouteNavigation>
        <Pages />
      </RouteNavigation>
    </Suspense>,
  );
  fireEvent.click(screen.getByRole("link", { name: "My stats" }));
  expect(screen.getByRole("heading", { name: "Statistics" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "My stats" })).toBeNull();
  await act(async () => {
    ready = true;
    resolve();
  });
  expect(screen.getByText("Resolved stats")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Statistics" })).toBeNull();
});

it("keeps the requested schedule tab visible through a route miss, but not after invalidation", () => {
  function Forget() {
    const forget = useForgetSchedule();
    return <button onClick={forget}>Forget</button>;
  }
  const wrap = (content: React.ReactNode) => (
    <VisitedScheduleProvider>
      {content}
      <Forget />
    </VisitedScheduleProvider>
  );
  const fallback = <ScheduleWhileLoading fallback={<p>Cold schedule</p>} />;
  const { rerender } = render(
    wrap(
      <ResolvedSchedule
        sport="volleyball"
        defaultValue="all"
        options={[
          { value: "all", label: "All", content: <p>All sessions</p> },
          { value: "practice", label: "Practice", content: <p>Practice sessions</p> },
        ]}
      />,
    ),
  );
  rerender(wrap(fallback));
  expect(screen.getByText("Practice sessions")).toBeTruthy();
  expect(screen.queryByText("Cold schedule")).toBeNull();
  fireEvent.click(screen.getByText("Forget"));
  rerender(wrap(<ScheduleWhileLoading fallback={<p>Cold schedule</p>} />));
  expect(screen.getByText("Cold schedule")).toBeTruthy();
});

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
    <SessionPreviewProvider>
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

it("retains resolved views between visits, replaces refreshed data and forgets revoked access", async () => {
  const detail: ComponentProps<typeof ResolvedSessionViews>["detail"] = {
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
  };
  const renderView = (child: React.ReactNode) => (
    <SessionPreviewProvider>{child}</SessionPreviewProvider>
  );
  const { rerender } = render(renderView(<ResolvedSessionViews detail={detail} />));
  const loading = <SessionViewsLoading id="selected" role={Role.user} />;
  rerender(renderView(loading));
  expect(await screen.findByText("Roster capacity: 12")).toBeTruthy();
  rerender(renderView(<ResolvedSessionViews detail={{ ...detail, playerCap: 16 }} />));
  rerender(renderView(loading));
  expect(screen.getByText("Roster capacity: 16")).toBeTruthy();
  rerender(renderView(<ReconcileSessionAccess ids={[]} role={Role.user} />));
  rerender(renderView(loading));
  expect(screen.queryByText("Roster capacity: 16")).toBeNull();
});
