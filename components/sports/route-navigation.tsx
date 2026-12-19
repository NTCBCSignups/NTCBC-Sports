"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import LayoutHeader from "./layout-header";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { BlankNavigation } from "./browse-progress";
import SportCatalog from "./public-sport-catalog";
import ChangelogPage from "./changelog-page";
import { ReloadSessionSummary, SessionPreviewProvider } from "./session/session-preview";
import {
  ScheduleFrameContext,
  ScheduleRoute,
  StoredSchedule,
  StoredSessionCard,
} from "./session/stored-schedule";
import { scheduleKey } from "@/lib/schedule-snapshot";

const NavigateContext = createContext<((url: URL) => void) | null>(null);
const PendingPath = createContext<string | null>(null);

function scheduleSport(path: string) {
  return path !== "/changelog" && /^\/([^/]+)\/?$/.exec(path)?.[1];
}

export function rememberScheduleScroll(sport: string) {
  if (scheduleSport(window.location.pathname) !== sport) return;
  try {
    window.history.replaceState(
      { ...window.history.state, participantScheduleScrollY: window.scrollY },
      "",
    );
  } catch (error) {
    console.warn("Could not save the schedule scroll position", error);
  }
}

export function RouteNavigation({
  children,
  viewer = null,
  headerActions,
}: {
  children: ReactNode;
  viewer?: string | null;
  headerActions?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [destination, setDestination] = useState<URL | null>(null);
  const [historyDestination, setHistoryDestination] = useState<URL | null>(null);
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (url: URL) => {
      setHistoryDestination(null);
      setDestination(url);
      startTransition(() => router.push(url.pathname + url.search + url.hash));
    },
    [router],
  );
  useLayoutEffect(() => {
    function restore(event: PopStateEvent) {
      const target = new URL(window.location.href);
      const schedule = event.state && scheduleSport(target.pathname);
      // The browser can restore its scroll offset as soon as popstate returns.
      flushSync(() => {
        setDestination(null);
        setHistoryDestination(schedule ? target : null);
      });
      const scrollY = event.state?.participantScheduleScrollY;
      if (schedule && typeof scrollY === "number" && Number.isFinite(scrollY)) {
        // The session preview can shrink the page before the browser records its scroll offset.
        requestAnimationFrame(() => {
          if (window.location.href === target.href)
            window.scrollTo({ top: scrollY, behavior: "instant" });
        });
      }
    }
    window.addEventListener("popstate", restore, true);
    return () => window.removeEventListener("popstate", restore, true);
  }, []);
  useLayoutEffect(() => {
    if (historyDestination?.pathname === pathname) setHistoryDestination(null);
  }, [historyDestination, pathname]);

  const historyPreview = historyDestination && historyDestination.pathname !== pathname;
  const preview = historyPreview ? historyDestination : pending ? destination : null;
  const [frame, setFrame] = useState<ComponentProps<typeof ScheduleRoute> | null>(null);
  const path = preview?.pathname ?? pathname;
  const sport = scheduleSport(path);
  const current =
    !preview && frame && frame.sport === sport && frame.userId === viewer ? frame : null;
  const session = preview && /^\/([^/]+)\/session\/([^/]+)\/?$/.exec(preview.pathname);
  return (
    <NavigateContext.Provider value={navigate}>
      <PendingPath.Provider value={preview?.pathname ?? null}>
        {headerActions && (
          <LayoutHeader pathname={preview?.pathname ?? pathname}>{headerActions}</LayoutHeader>
        )}
        {preview &&
          (preview.pathname === "/" ? (
            <SportCatalog navigationPreview signedIn={!!viewer} />
          ) : preview.pathname === "/changelog" ? (
            <ChangelogPage />
          ) : session?.[1] && session[2] ? (
            <SessionPreviewProvider
              key={scheduleKey(session[1], viewer)}
              sport={session[1]}
              userId={viewer}
            >
              <ReloadSessionSummary
                navigationPreview
                id={session[2]}
                fallback={<StoredSessionCard sport={session[1]} id={session[2]} userId={viewer} />}
              />
            </SessionPreviewProvider>
          ) : !sport ? (
            <BlankNavigation />
          ) : null)}
        {sport && (preview || current || historyDestination || destination?.pathname === path) && (
          <div hidden={!preview && !current && !historyDestination}>
            <SessionPreviewProvider key={scheduleKey(sport, viewer)} sport={sport} userId={viewer}>
              <StoredSchedule
                userId={viewer}
                sport={sport}
                live={current?.live}
                destinationSearch={(preview ?? historyDestination)?.search}
                historyRestore={!!historyDestination}
                onSelectTab={
                  preview
                    ? (value) => {
                        const target = new URL(preview);
                        target.searchParams.set("tab", value);
                        target.searchParams.delete("highlight");
                        navigate(target);
                      }
                    : undefined
                }
              />
            </SessionPreviewProvider>
          </div>
        )}
        <ScheduleFrameContext.Provider value={setFrame}>
          <div hidden={!!preview}>{children}</div>
        </ScheduleFrameContext.Provider>
      </PendingPath.Provider>
    </NavigateContext.Provider>
  );
}

export function RouteLink({ href, onNavigate, ...props }: ComponentProps<typeof Link>) {
  const navigate = useContext(NavigateContext);
  const pendingPath = useContext(PendingPath);
  return (
    <Link
      {...props}
      href={href}
      onNavigate={(event) => {
        if (onNavigate) return onNavigate(event);
        if (!navigate || typeof href !== "string" || props.replace || props.scroll === false)
          return;
        const target = new URL(href, window.location.href);
        if (
          target.origin !== window.location.origin ||
          target.pathname === (pendingPath ?? window.location.pathname)
        )
          return;
        event.preventDefault();
        navigate(target);
      }}
    />
  );
}
