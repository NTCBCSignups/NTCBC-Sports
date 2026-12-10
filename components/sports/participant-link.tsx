"use client";

import { RouteLink } from "./route-navigation";
import { useState, type ComponentProps } from "react";

export default function ParticipantLink({
  onIntent,
  ...props
}: Omit<ComponentProps<typeof RouteLink>, "prefetch"> & { onIntent?: () => void }) {
  const [intent, setIntent] = useState(false);
  function warm() {
    if (intent) return;
    setIntent(true);
    onIntent?.();
  }
  return (
    <RouteLink
      {...props}
      prefetch={intent}
      onMouseEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
    />
  );
}
