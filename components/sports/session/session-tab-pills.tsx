"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { pill } from "@/lib/styles";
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
              pill.base,
              "inline-flex items-center",
              tab.value === activeValue ? pill.selected : "bg-muted text-foreground",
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
            pill.base,
            pill.unselected,
            // `pill.selected`, written against the toggle's own "on" styles.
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
