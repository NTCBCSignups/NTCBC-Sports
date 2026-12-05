"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { LoadingContent } from "@/components/sports/loading-content";
import { StatusBadge } from "@/components/sports/badges";
import type { SignupStatus } from "@/lib/supabase/types";
import type { Role } from "@/config/config-resolver";
import { VisitedScheduleProvider, useForgetSchedule } from "./visited-schedule";
import SessionScreen from "./session-screen";
import type { SessionSummary } from "@/lib/session-summary";
import { CurrentRouteShell } from "@/components/sports/route-navigation";

const SessionViewSection = dynamic(() => import("./session-view-section"));

type Preview = SessionSummary;

const PreviewContext = createContext<Preview | null>(null);
type Detail = ComponentProps<typeof SessionViewSection> & { signupStatus: SignupStatus | null };
const DetailsContext = createContext<Map<string, Detail> | null>(null);
const SelectContext = createContext<
  | ((
      preview: Preview,
      navigation?: { href: string; role?: Role; preventDefault: () => void },
    ) => void)
  | null
>(null);

export function SessionPreviewProvider({ children }: { children: ReactNode }) {
  const [preview, select] = useState<Preview | null>(null);
  const [details] = useState(() => new Map<string, Detail>());
  const [pending, startNavigation] = useTransition();
  const router = useRouter();
  const open: NonNullable<React.ContextType<typeof SelectContext>> = (next, navigation) => {
    select(next);
    if (!navigation) return;
    const detail = details.get(next.id);
    if (detail && detail.userRole !== navigation.role) {
      details.delete(next.id);
    }
    navigation.preventDefault();
    startNavigation(() => router.push(navigation.href));
  };
  const pendingDetail = pending && preview ? details.get(preview.id) : undefined;
  return (
    <VisitedScheduleProvider>
      <DetailsContext.Provider value={details}>
        <SelectContext.Provider value={open}>
          <PreviewContext.Provider value={preview}>
            {pending && preview && <PreviewContent preview={preview} detail={pendingDetail} />}
            <div hidden={pending && !!preview}>{children}</div>
          </PreviewContext.Provider>
        </SelectContext.Provider>
      </DetailsContext.Provider>
    </VisitedScheduleProvider>
  );
}

export function ResolvedSessionViews({ detail }: { detail: Detail }) {
  const details = useContext(DetailsContext);
  useLayoutEffect(() => {
    if (!details) return;
    details.delete(detail.sessionId);
    details.set(detail.sessionId, detail);
    const oldest = details.keys().next();
    if (details.size > 20 && !oldest.done) details.delete(oldest.value);
  }, [detail, details]);
  return <SessionViewSection {...detail} />;
}

export function ReconcileSessionAccess({ ids, role }: { ids: string[]; role: Role }) {
  const details = useContext(DetailsContext);
  useLayoutEffect(() => {
    if (!details) return;
    const allowed = new Set(ids);
    for (const [id, entry] of details) {
      if (entry.userRole !== role || !allowed.has(id)) details.delete(id);
    }
  }, [details, ids, role]);
  return null;
}

export function useForgetSessionDetail() {
  const details = useContext(DetailsContext);
  const forgetSchedule = useForgetSchedule();
  return (id: string) => {
    details?.delete(id);
    forgetSchedule();
  };
}

export function useSelectSessionPreview() {
  return useContext(SelectContext);
}

export function SessionPreviewLoading() {
  const preview = useContext(PreviewContext);
  const details = useContext(DetailsContext);
  const { id } = useParams();
  return (
    <PreviewContent
      preview={preview?.id === id ? preview : null}
      detail={typeof id === "string" ? details?.get(id) : undefined}
    />
  );
}

export function SessionViewsLoading({ id, role }: { id: string; role: Role }) {
  const detail = useContext(DetailsContext)?.get(id);
  return detail?.userRole === role ? <CachedViews detail={detail} /> : <LoadingContent />;
}

function CachedViews({ detail }: { detail: Detail }) {
  return (
    <div className="space-y-4" aria-busy="true">
      <p role="status" className="text-sm text-muted-foreground">
        Updating session details...
      </p>
      {detail.signupStatus && detail.signupStatus !== "cancelled" && (
        <StatusBadge status={detail.signupStatus} />
      )}
      <fieldset disabled className="min-w-0">
        <SessionViewSection {...detail} isSessionAdmin={false} />
      </fieldset>
    </div>
  );
}

function PreviewContent({ preview, detail }: { preview: Preview | null; detail?: Detail }) {
  const content = detail ? (
    <CachedViews detail={detail} />
  ) : (
    <p role="status" className="text-sm text-muted-foreground">
      Loading session views...
    </p>
  );
  return preview ? (
    <SessionScreen summary={preview}>{content}</SessionScreen>
  ) : detail ? (
    <div className="max-w-4xl mx-auto">{content}</div>
  ) : (
    <CurrentRouteShell />
  );
}
