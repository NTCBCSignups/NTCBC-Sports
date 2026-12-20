"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import LayoutHeader from "./layout-header";
import {
  createContext,
  useCallback,
  useContext,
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
  const [pending, startTransition] = useTransition();
  const navigate = useCallback(
    (url: URL) => {
      setDestination(url);
      startTransition(() => router.push(url.pathname + url.search + url.hash));
    },
    [router],
  );
  const preview = pending ? destination : null;
  const [frame, setFrame] = useState<ComponentProps<typeof ScheduleRoute> | null>(null);
  const path = preview?.pathname ?? pathname;
  const sport = path !== "/changelog" && /^\/([^/]+)\/?$/.exec(path)?.[1];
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
            <SportCatalog key={viewer} navigationPreview userId={viewer} />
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
        {sport && (preview || current || destination?.pathname === path) && (
          <div hidden={!preview && !current}>
            <SessionPreviewProvider key={scheduleKey(sport, viewer)} sport={sport} userId={viewer}>
              <StoredSchedule
                userId={viewer}
                sport={sport}
                live={current?.live}
                destinationSearch={preview?.search}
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
