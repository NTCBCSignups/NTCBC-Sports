"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { finishSportLogout, LOGOUT_EPOCH_KEY, syncTabLogout } from "@/lib/sport-storage";

export default function LogoutBoundary() {
  useEffect(() => {
    // A frozen history entry can miss both auth and storage events.
    const readEpoch = () => {
      try {
        return localStorage.getItem(LOGOUT_EPOCH_KEY);
      } catch (error) {
        console.warn("Logout history marker unavailable", error);
        return null;
      }
    };
    const epoch = readEpoch();
    const sync = () => {
      try {
        syncTabLogout(readEpoch());
      } catch (error) {
        console.warn("Could not clear this tab's sport history", error);
      }
    };
    sync();
    const reset = () => {
      sync();
      window.location.replace("/");
    };
    function onRestore(event: PageTransitionEvent) {
      if (event.persisted && readEpoch() !== epoch) reset();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === LOGOUT_EPOCH_KEY && event.newValue !== epoch) reset();
    }
    const { data } = createClient().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") finishSportLogout();
    });
    window.addEventListener("pageshow", onRestore);
    window.addEventListener("storage", onStorage);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("pageshow", onRestore);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}
