"use client";

import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * A hover and focus hint for an icon-only control, in place of the native
 * `title` attribute. Carries its own provider, so it works anywhere.
 *
 * The child must be a single element that accepts a ref and props (a shadcn
 * `Button`, or a Radix trigger wrapping one). The hint is extra: the control
 * still needs its own `aria-label` or sr-only text.
 */
export function Hint({ label, children }: { label?: string; children: ReactNode }) {
  if (!label) return children;
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
