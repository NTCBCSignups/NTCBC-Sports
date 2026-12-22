import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { cancelSignup, declineSession, signUpForSession } from "@/lib/actions/signups";
import { PAST_SESSION_LOCKED } from "@/lib/signup-capacity";
import { isPastSessionDate } from "@/lib/timezone";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/user", () => ({
  getUser: async () => ({ id: "user-1" }),
  getUserSportRole: async () => ({ role: 1 }),
  requireSessionAdminOrFacilitator: async () => ({ success: false, error: "Not authorized" }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

describe("isPastSessionDate", () => {
  // Toronto is UTC-4 in July, so its midnight is 04:00 UTC.
  it.each([
    ["2026-07-18T12:00:00.000Z", false, "during the session's own day"],
    ["2026-07-19T03:59:59.999Z", false, "at the last moment of the session's day in Toronto"],
    ["2026-07-19T04:00:00.000Z", true, "from Toronto midnight"],
    ["2026-07-17T12:00:00.000Z", false, "before the session's day"],
  ])("at %s is %s (%s)", (timestamp, expected) => {
    expect(isPastSessionDate("2026-07-18", new Date(timestamp))).toBe(expected);
  });
});

describe("participants cannot change a response to a past session", () => {
  const session = {
    sport: "basketball",
    session_type: "open",
    status: "active",
    signup_open: "2020-01-01T00:00:00Z",
    // A window that is still open proves the date, not the window, blocks the change.
    signup_close: "2999-01-01T00:00:00Z",
  };
  let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-07-20T16:00:00.000Z") });
    fetch = vi.fn<typeof globalThis.fetch>();
    vi.mocked(createClient).mockResolvedValue(
      createSupabaseClient("http://localhost:54321", "test", { global: { fetch } }),
    );
  });
  afterEach(() => vi.useRealTimers());

  function sessionOn(date: string) {
    fetch.mockResolvedValue(Response.json({ ...session, date }));
  }
  function writes() {
    return fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");
  }

  it.each([
    ["sign up", () => signUpForSession("session-1")],
    ["cancel", () => cancelSignup("session-1")],
    ["decline", () => declineSession("session-1")],
  ])("rejects %s and writes nothing", async (_name, action) => {
    sessionOn("2026-07-19");
    await expect(action()).resolves.toEqual({ error: PAST_SESSION_LOCKED });
    expect(writes()).toHaveLength(0);
    for (const [url] of fetch.mock.calls) {
      expect(new URL(String(url)).pathname).toBe("/rest/v1/sessions");
    }
  });

  it("does not apply the lock on the session's own day", async () => {
    sessionOn("2026-07-20");
    const result = await cancelSignup("session-1");
    expect(result).not.toEqual({ error: PAST_SESSION_LOCKED });
  });
});
