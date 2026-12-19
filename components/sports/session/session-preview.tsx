"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { BrowsePending } from "../browse-progress";
import ParticipantFreshness from "../participant-freshness";
import { StatusBadge } from "@/components/sports/badges";
import {
  createSessionDetailCache,
  sessionDetailSnapshot,
  type SessionDetail as Detail,
} from "@/lib/session-detail-cache";
import { getSessionPath } from "@/lib/session-route";
import { isSignupOpen } from "@/lib/signup-capacity";
import type { ScheduleCard } from "@/lib/schedule-snapshot";
import { canSignup } from "@/lib/tab-access";
import type { SessionTab } from "@/config/config-resolver";
import type { Role } from "@/config/config-resolver";
import SessionScreen from "./session-screen";
import SessionPageView from "./session-page-view";
import type { SessionSummary } from "@/lib/session-summary";

const SessionViewSection = dynamic(() => import("./session-view-section"));

const DetailsContext = createContext<ReturnType<typeof createSessionDetailCache> | null>(null);
const WarmContext = createContext(false);
type Frame = { id: string; content: ReactNode };
const FrameContext = createContext<React.Dispatch<React.SetStateAction<Frame | null>> | null>(null);
const SelectContext = createContext<
  | ((
      preview: SessionSummary,
      navigation: { href: string; role?: Role; counts?: ReactNode; preventDefault: () => void },
    ) => void)
  | null
>(null);

export function SessionPreviewProvider({
  children,
  sport,
  userId,
}: {
  children: ReactNode;
  sport: string;
  userId: string | null;
}) {
  const [preview, select] = useState<{
    summary: SessionSummary;
    detail?: Detail;
    counts?: ReactNode;
  } | null>(null);
  const [details] = useState(() => createSessionDetailCache(sport, userId));
  const [pending, startNavigation] = useTransition();
  const [frame, setFrame] = useState<Frame | null>(null);
  const routeId = useParams()?.id;
  const router = useRouter();
  const open = useCallback<NonNullable<React.ContextType<typeof SelectContext>>>(
    (next, navigation) => {
      select({
        summary: next,
        detail: details.get(next.id, navigation.role),
        counts: navigation.counts,
      });
      navigation.preventDefault();
      startNavigation(() => router.push(navigation.href, { scroll: false }));
    },
    [details, router],
  );
  const selected = preview && (pending || routeId === preview.summary.id) ? preview : null;
  const current = !pending && frame?.id === routeId ? frame : null;
  useLayoutEffect(() => {
    if (!pending && preview) select(null);
  }, [pending, preview]);
  return (
    <DetailsContext.Provider value={details}>
      <SelectContext.Provider value={open}>
        {current
          ? current.content
          : selected &&
            (selected.detail ? (
              <DetailPage
                key={selected.summary.id}
                detail={selected.detail}
                summary={selected.detail.summary ?? selected.summary}
              />
            ) : (
              <SessionScreen summary={selected.summary}>
                {selected.counts}
                <BrowsePending />
              </SessionScreen>
            ))}
        <WarmContext.Provider value={!pending}>
          <FrameContext.Provider value={setFrame}>
            <div hidden={!!current || !!selected}>{children}</div>
          </FrameContext.Provider>
        </WarmContext.Provider>
      </SelectContext.Provider>
    </DetailsContext.Provider>
  );
}

export function useWarmSessionDetails(
  cards: { session: ScheduleCard; tab: SessionTab }[],
  role?: Role,
) {
  const cache = useContext(DetailsContext);
  const enabled = useContext(WarmContext);
  useEffect(() => {
    if (!cache || !enabled || role === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      const candidates = cards
        .filter(
          ({ session, tab }) =>
            session.status === "active" && isSignupOpen(session) && canSignup(tab, role),
        )
        .slice(0, 3);
      for (const { session } of candidates) {
        if (signal.aborted) return;
        if (!isSignupOpen(session) || cache.get(session.id, role)) continue;
        try {
          const response = await fetch(`${getSessionPath(session.sport, session.id)}/preview`, {
            signal,
            cache: "no-store",
          });
          if (response.status === 204) continue;
          if (!response.ok) throw new Error(`Session preview failed (${response.status})`);
          const detail = sessionDetailSnapshot.parse(await response.json());
          if (
            !signal.aborted &&
            detail.sessionId === session.id &&
            detail.userRole === role &&
            !cache.get(session.id, role)
          )
            cache.save({ ...detail, teamMemberIds: new Set(detail.teamMemberIds) });
        } catch (error) {
          if (!signal.aborted) console.warn("Could not preload session detail", error);
        }
      }
    };
    const timer = setTimeout(() => void run(), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cards, role, cache, enabled]);
}

export function ResolvedSessionViews({ detail, live = true }: { detail: Detail; live?: boolean }) {
  const details = useContext(DetailsContext);
  useLayoutEffect(() => {
    if (live) details?.save(detail);
  }, [detail, details, live]);
  return <SessionViewSection {...detail} />;
}

export function ReconcileSessionAccess({ ids, role }: { ids: string[]; role: Role }) {
  const details = useContext(DetailsContext);
  useLayoutEffect(() => {
    details?.reconcile(ids, role);
  }, [details, ids, role]);
  return null;
}

export function useSessionDetailCache() {
  return useContext(DetailsContext);
}

export function useSelectSessionPreview() {
  return useContext(SelectContext);
}

const subscribe = () => () => {};
function useRestoredDetail(id: string, role?: Role) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const cache = useContext(DetailsContext);
  if (hydrated) return role === undefined ? cache?.lastSeen(id) : cache?.get(id, role);
}

export function ReloadSessionSummary({
  id,
  role,
  fallback,
  navigationPreview = false,
}: {
  id: string;
  role?: Role;
  fallback?: ReactNode;
  navigationPreview?: boolean;
}) {
  const detail = useRestoredDetail(id, role);
  const content =
    detail?.summary && detail.summary.id === id && detail.summary.sport === detail.sport ? (
      <DetailPage key={id} detail={detail} summary={detail.summary} />
    ) : (
      (fallback ?? <BrowsePending />)
    );
  return navigationPreview ? content : <SessionFrame id={id}>{content}</SessionFrame>;
}

// Suspense fallbacks and the live route publish to one layout-owned mount point.
function SessionFrame({ id, children }: { id: string; children: ReactNode }) {
  const publish = useContext(FrameContext);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  useLayoutEffect(() => {
    if (!hydrated || !publish) return;
    const frame = { id, content: children };
    publish(frame);
    return () => publish((current) => (current === frame ? null : current));
  }, [children, hydrated, id, publish]);
  return hydrated && publish ? null : children;
}

export function LiveSessionDetail({
  detail,
  summary,
  fetchedAt,
}: {
  detail: Detail;
  summary: SessionSummary;
  fetchedAt: number;
}) {
  return (
    <SessionFrame id={detail.sessionId}>
      <DetailPage key={detail.sessionId} detail={detail} summary={summary} fetchedAt={fetchedAt} />
    </SessionFrame>
  );
}

function DetailPage({
  detail,
  summary,
  fetchedAt,
}: {
  detail: Detail;
  summary: SessionSummary;
  fetchedAt?: number;
}) {
  return (
    <SessionPageView detail={detail} summary={summary}>
      {fetchedAt !== undefined ? (
        <ParticipantFreshness fetchedAt={fetchedAt} restoreStaleTimeMs={0} />
      ) : (
        <BrowsePending />
      )}
      {!detail.page && detail.signupStatus && detail.signupStatus !== "cancelled" && (
        <StatusBadge status={detail.signupStatus} />
      )}
      <ResolvedSessionViews detail={detail} live={fetchedAt !== undefined} />
    </SessionPageView>
  );
}
