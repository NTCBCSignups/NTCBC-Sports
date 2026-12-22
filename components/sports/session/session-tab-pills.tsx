"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

interface TabPill {
  value: string;
  label: string;
}

interface SessionTabPillsProps {
  tabs: TabPill[];
  activeValue: string;
  onSelect?: (value: string) => void;
  interactive?: boolean;
}

const pill = "rounded-full px-5 py-2.5 text-sm font-semibold whitespace-nowrap";
const selectedPill = "bg-primary text-primary-foreground shadow-sm";

export default function SessionTabPills({
  tabs,
  activeValue,
  onSelect,
  interactive = true,
}: SessionTabPillsProps) {
  // A preview (the settings page shows one): the same pills, with nothing to press.
  if (!interactive) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-1 sm:flex-wrap">
        {tabs.map((tab) => (
          <span
            key={tab.value}
            className={cn(
              pill,
              tab.value === activeValue ? selectedPill : "bg-muted text-foreground",
            )}
          >
            {tab.label}
          </span>
        ))}
      </div>
    );
  }

  return (
    <ToggleGroup
      type="single"
      spacing={3}
      value={activeValue}
      // Pressing the selected pill again asks to clear it; one is always selected.
      onValueChange={(next) => {
        if (next) onSelect?.(next);
      }}
      aria-label="Session filter"
      className="w-full overflow-x-auto pb-1 sm:flex-wrap"
    >
      {tabs.map((tab) => (
        <ToggleGroupItem
          key={tab.value}
          value={tab.value}
          className={cn(
            pill,
            "h-auto bg-muted text-foreground hover:bg-accent hover:text-accent-foreground",
            "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm",
            "data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground",
          )}
        >
          {tab.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
