"use client";

import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TypeFilterProps {
  /** Every session type the sport has, in display order. */
  types: string[];
  /** The chosen types. Empty means "All types". */
  selected: string[];
  onChange: (selected: string[]) => void;
  typeLabel: (type: string) => string;
}

/**
 * Session type filter. "All types" is the default; choosing a type switches to
 * a multi-select where any number of types can be combined. Clearing the last
 * one returns to "All types".
 */
export default function TypeFilter({ types, selected, onChange, typeLabel }: TypeFilterProps) {
  const toggle = (type: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(type);
    else next.delete(type);
    // Keep the sport's own order, whatever order they were ticked in.
    onChange(types.filter((t) => next.has(t)));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Session types: ${summary(selected, typeLabel)}`}
          className="max-w-56 justify-between gap-2 font-normal"
        >
          <span className="truncate">{summary(selected, typeLabel)}</span>
          <ChevronDown className="opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuCheckboxItem
          checked={selected.length === 0}
          onCheckedChange={() => onChange([])}
        >
          All types
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {types.map((type) => (
          <DropdownMenuCheckboxItem
            key={type}
            checked={selected.includes(type)}
            onCheckedChange={(checked) => toggle(type, checked)}
            // Stay open so several types can be ticked in one go.
            onSelect={(event) => event.preventDefault()}
          >
            {typeLabel(type)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function summary(selected: string[], typeLabel: (type: string) => string): string {
  if (selected.length === 0) return "All types";
  if (selected.length <= 2) return selected.map(typeLabel).join(", ");
  return `${selected.length} types`;
}
