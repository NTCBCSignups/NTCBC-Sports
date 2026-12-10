"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogIn, LogOut } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { finishSportLogout } from "@/lib/sport-storage";
import { toast } from "sonner";

interface AuthButtonProps {
  user: User | null;
}

export default function AuthButton({ user }: AuthButtonProps) {
  const supabase = createClient();
  const viewerId = user?.id;
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user.id !== viewerId) {
        if (viewerId) {
          finishSportLogout();
          return;
        }
        // Drop in-memory route payloads when another tab switches accounts.
        const sport = window.location.pathname.split("/")[1];
        window.location.replace(sport && sport !== "changelog" ? `/${sport}` : "/");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, viewerId]);

  const handleSignIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${window.location.pathname}`,
      },
    });
  };

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(`Could not sign out: ${error.message}`);
      return;
    }
    finishSportLogout();
  };

  if (!user) {
    return (
      <Button variant="ghost" size="sm" onClick={handleSignIn}>
        <LogIn className="h-4 w-4" />
        Sign in
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 px-2"
          aria-label={user.user_metadata?.full_name ?? user.email ?? "User menu"}
        >
          {user.user_metadata?.avatar_url && (
            // eslint-disable-next-line @next/next/no-img-element -- external OAuth avatar, domains vary
            <img
              src={user.user_metadata.avatar_url}
              alt=""
              className="h-7 w-7 rounded-full"
              referrerPolicy="no-referrer"
            />
          )}
          <span className="text-sm text-muted-foreground hidden sm:inline">
            {user.user_metadata?.full_name ?? user.email}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={handleSignOut}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
