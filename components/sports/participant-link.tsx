"use client";

import Link, { useLinkStatus } from "next/link";
import { useState, type ComponentProps } from "react";
import { BrowsePending } from "./browse-progress";

function LinkProgress() {
  return useLinkStatus().pending ? <BrowsePending delayed /> : null;
}

export default function ParticipantLink({
  onIntent,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "prefetch"> & { onIntent?: () => void }) {
  const [intent, setIntent] = useState(false);
  function warm() {
    if (intent) return;
    setIntent(true);
    onIntent?.();
  }
  return (
    <Link {...props} prefetch={intent} onMouseEnter={warm} onFocus={warm} onTouchStart={warm}>
      {children}
      {!props.onNavigate && <LinkProgress />}
    </Link>
  );
}
