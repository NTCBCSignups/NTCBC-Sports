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
import { participantScrollY, useParticipantScroll } from "./participant-scroll";

type Navigation = { url: URL; restore: boolean; source: "link" | "history" };
const NavigateContext = createContext<((url: URL, custom?: boolean) => void) | null>(null);
const PendingPath = createContext<string | null>(null);
const sessionPath = /^\/([^/]+)\/session\/([^/]+)\/?$/;

function scheduleSport(path: string) {
  return path !== "/changelog" && /^\/([^/]+)\/?$/.exec(path)?.[1];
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
  const [navigation, setNavigation] = useState<Navigation | null>(null);
  const [pending, startTransition] = useTransition();
  const { leave, restore, cancel } = useParticipantScroll(pathname);
  const preview =
    navigation && (navigation.source === "history" ? navigation.url.pathname !== pathname : pending)
      ? navigation.url
      : null;
  const navigate = useCallback(
    (url: URL, custom = false) => {
      const y = leave(url, preview ?? undefined);
      const sport = scheduleSport(url.pathname);
      // Next's route element sits below the layout-owned schedule. Scrolling it
      // into view would jump past every card when the live route arrives.
      const startAtTop = !url.hash && (sport || sessionPath.test(url.pathname));
      if (startAtTop && y === undefined && preview?.pathname !== url.pathname) restore(0);
      if (custom) {
        setNavigation(null);
        return;
      }
      const returning =
        sport &&
        window.location.pathname.startsWith(`/${sport}/session/`) &&
        new URLSearchParams(window.location.search).get("fromTab");
      if (returning && !url.search) {
        url.searchParams.set("tab", returning);
      }
      const push = () => {
        setNavigation({ url, source: "link", restore: y !== undefined });
        startTransition(() =>
          router.push(
            url.pathname + url.search + url.hash,
            startAtTop || y !== undefined ? { scroll: false } : undefined,
          ),
        );
      };
      if (y === undefined) push();
      else {
        flushSync(push);
        restore(y);
      }
    },
    [router, leave, restore, preview],
  );
  useLayoutEffect(() => {
    function onHistory(event: PopStateEvent) {
      cancel();
      const target = new URL(window.location.href);
      const y = participantScrollY(event.state);
      // The browser can restore its scroll offset as soon as popstate returns.
      flushSync(() => {
        setNavigation(y !== undefined ? { url: target, source: "history", restore: true } : null);
      });
      if (y !== undefined) restore(y);
    }
    window.addEventListener("popstate", onHistory, true);
    return () => window.removeEventListener("popstate", onHistory, true);
  }, [cancel, restore]);
  useLayoutEffect(() => {
    if (navigation && !preview) setNavigation(null);
  }, [navigation, preview]);
  const [frame, setFrame] = useState<ComponentProps<typeof ScheduleRoute> | null>(null);
  const path = preview?.pathname ?? pathname;
  const sport = scheduleSport(path);
  const [lastSchedule, setLastSchedule] = useState<string | null>(null);
  const detail = sessionPath.exec(path);
  const current =
    !preview && frame && frame.sport === sport && frame.userId === viewer ? frame : null;
  const mountedSport =
    sport && (preview || current || navigation?.url.pathname === path)
      ? sport
      : detail?.[1] === lastSchedule
        ? lastSchedule
        : null;
  if (lastSchedule !== mountedSport) setLastSchedule(mountedSport);
  const session = preview && detail;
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
        {/* Keep only the originating schedule laid out, outside the session's scroll height. */}
        {mountedSport && (
          <div inert={!sport} className={!sport ? "invisible h-0 overflow-clip" : undefined}>
            <SessionPreviewProvider
              key={scheduleKey(mountedSport, viewer)}
              sport={mountedSport}
              userId={viewer}
            >
              <StoredSchedule
                userId={viewer}
                sport={mountedSport}
                inactive={!sport}
                live={current?.live}
                destinationSearch={sport ? preview?.search : undefined}
                historyRestore={navigation?.restore}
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
        if (onNavigate && !pendingPath) {
          if (typeof href === "string") navigate?.(new URL(href, window.location.href), true);
          return onNavigate(event);
        }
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
