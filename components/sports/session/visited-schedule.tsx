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
import { RouteLink as Link } from "@/components/sports/route-navigation";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import SessionFilter from "./session-filter";

type Schedule = ComponentProps<typeof SessionFilter>;
const ScheduleContext = createContext<Schedule | null>(null);
const SaveScheduleContext = createContext<((schedule: Schedule | null) => void) | null>(null);
const OpenScheduleContext = createContext<((href: string) => boolean) | null>(null);

export function VisitedScheduleProvider({ children }: { children: ReactNode }) {
  const [schedule, saveSchedule] = useState<Schedule | null>(null);
  const [pending, startNavigation] = useTransition();
  const router = useRouter();
  function open(href: string) {
    if (!schedule || href !== `/${schedule.sport}`) return false;
    startNavigation(() => router.push(href));
    return true;
  }
  return (
    <SaveScheduleContext.Provider value={saveSchedule}>
      <ScheduleContext.Provider value={schedule}>
        <OpenScheduleContext.Provider value={open}>
          {pending && schedule && (
            <div className="max-w-4xl mx-auto mb-12">
              <SessionFilter {...schedule} />
            </div>
          )}
          <div hidden={pending && !!schedule}>{children}</div>
        </OpenScheduleContext.Provider>
      </ScheduleContext.Provider>
    </SaveScheduleContext.Provider>
  );
}

export function ScheduleReturnLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className: string;
}) {
  const open = useContext(OpenScheduleContext);
  return (
    <Link
      href={href}
      className={className}
      onNavigate={(event) => {
        if (open?.(href)) event.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}

export function ResolvedSchedule(props: Schedule) {
  const save = useContext(SaveScheduleContext);
  useLayoutEffect(() => {
    save?.(props);
  }, [save, props]);
  return <SessionFilter {...props} />;
}

export function ScheduleWhileLoading({ fallback }: { fallback: ReactNode }) {
  const schedule = useContext(ScheduleContext);
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  if (!schedule || path !== `/${schedule.sport}`) return fallback;
  const active =
    schedule.options.find((option) => option.value === tab)?.value ?? schedule.defaultValue;
  return <SessionFilter {...schedule} defaultValue={active} />;
}

export function useForgetSchedule() {
  const save = useContext(SaveScheduleContext);
  return () => save?.(null);
}
