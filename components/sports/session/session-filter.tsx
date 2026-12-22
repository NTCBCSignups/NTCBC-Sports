"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import SessionTabPills from "@/components/sports/session/session-tab-pills";

interface FilterOption {
  value: string;
  label: string;
  content: ReactNode;
}

interface SessionFilterProps {
  defaultValue: string;
  options: FilterOption[];
  showFilters?: boolean;
  onSelectTab?: (value: string) => void;
}

export default function SessionFilter({
  defaultValue,
  options,
  showFilters = true,
  onSelectTab,
}: SessionFilterProps) {
  const searchParams = useSearchParams();
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  const handleChange = (next: string) => {
    setValue(next);
    if (onSelectTab) return onSelectTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    params.delete("highlight");
    params.delete("page");
    window.history.replaceState(null, "", `?${params.toString()}`);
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
