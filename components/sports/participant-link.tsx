"use client";

import { RouteLink as Link } from "./route-navigation";
import { useState, type ComponentProps } from "react";

export default function ParticipantLink({
  onIntent,
  ...props
}: Omit<ComponentProps<typeof Link>, "prefetch"> & { onIntent?: () => void }) {
  const [intent, setIntent] = useState(false);
  function warm() {
    if (intent) return;
    setIntent(true);
    onIntent?.();
  }
  return (
    <Link {...props} prefetch={intent} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} />
  );
}
