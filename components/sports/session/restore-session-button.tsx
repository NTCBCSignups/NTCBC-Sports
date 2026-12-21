"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { RotateCcw } from "lucide-react";
import { restoreSession } from "@/lib/actions/sessions";
import { Hint } from "@/components/shared/hint";
import { colors } from "@/lib/styles";

interface RestoreSessionButtonProps {
  sport: string;
  sessionId: string;
  /** Render an icon-only button or a full labeled button. */
  variant?: "icon" | "full";
  /** Render as a dropdown menu item instead of a button. */
  asMenuItem?: boolean;
}

export default function RestoreSessionButton({
  sport,
  sessionId,
  variant = "icon",
  asMenuItem,
}: RestoreSessionButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const handleRestore = async () => {
    setPending(true);
    const result = await restoreSession(sport, sessionId);
    setPending(false);

    if ("error" in result) {
      toast.error(result.error);
      return;
    }

    toast("Session restored.");
    router.refresh();
  };

  if (asMenuItem) {
    return (
      <DropdownMenuItem onClick={handleRestore} disabled={pending}>
        <RotateCcw className="h-4 w-4 mr-2" />
        Restore
      </DropdownMenuItem>
    );
  }

  if (variant === "icon") {
    return (
      <Hint label="Restore session">
        <Button
          variant="ghost"
          size="icon"
          onClick={handleRestore}
          disabled={pending}
          aria-label="Restore session"
          className={`${colors.successHover} h-10 w-10`}
        >
          <RotateCcw className="h-4 w-4" />
        </Button>
      </Hint>
    );
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={handleRestore}
      disabled={pending}
      className="shrink-0"
    >
      <RotateCcw className="h-4 w-4 mr-1.5" />
      {pending ? "Restoring..." : "Restore Session"}
    </Button>
  );
}
