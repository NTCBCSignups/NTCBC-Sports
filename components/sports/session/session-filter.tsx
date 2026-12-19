"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import SessionTabPills from "@/components/sports/session/session-tab-pills";
import { replaceParticipantUrl } from "../participant-scroll";

interface FilterOption {
  value: string;
  label: string;
  content: ReactNode;
}

interface SessionFilterProps {
  defaultValue: string;
  options: FilterOption[];
  scrollTo?: string;
  showFilters?: boolean;
  scrollRestoration: "browser" | "pending" | "session";
  onSelectTab?: (value: string) => void;
}

export default function SessionFilter({
  defaultValue,
  options,
  scrollTo,
  showFilters = true,
  scrollRestoration,
  onSelectTab,
}: SessionFilterProps) {
  const searchParams = useSearchParams();
  const [value, setValue] = useState(defaultValue);
  const didRestoreScroll = useRef(false);

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  useEffect(() => {
    if (scrollRestoration === "pending" || didRestoreScroll.current) return;
    didRestoreScroll.current = true;
    if (!scrollTo || scrollRestoration === "browser") return;

    const frame = requestAnimationFrame(() => {
      const el = document.getElementById(`session-${scrollTo}`);
      if (el) {
        el.scrollIntoView({ block: "center" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollTo, scrollRestoration]);

  const handleChange = (next: string) => {
    setValue(next);
    if (onSelectTab) return onSelectTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    params.delete("highlight");
    replaceParticipantUrl(`?${params.toString()}`);
  };

  return (
    <div className="space-y-4">
      {showFilters && (
        <SessionTabPills
          tabs={options.map((opt) => ({ value: opt.value, label: opt.label }))}
          activeValue={value}
          onSelect={handleChange}
        />
      )}

      {options.map((opt) =>
        opt.value === value ? <div key={opt.value}>{opt.content}</div> : null,
      )}
    </div>
  );
}
