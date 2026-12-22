import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSessionAdminOrFacilitator } from "@/lib/supabase/user";
import { adminUpdateSignupStatus } from "@/lib/actions/signups";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/user", () => ({
  getUser: vi.fn(),
  getUserSportRole: vi.fn(),
  requireSessionAdminOrFacilitator: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

type Fetch = ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
const user = { id: "user-1" } as never;

describe("correcting someone's signup on a session", () => {
  /** Requests made as the signed-in user, which the row policies apply to. */
  let asUser: Fetch;
  /** Requests made with the service role, which bypasses the row policies. */
  let asService: Fetch;
  let signup: { session_id: string; status: string };

  beforeEach(() => {
    signup = { session_id: "session-1", status: "waitlisted" };
    const respond: typeof globalThis.fetch = async (_input, init) =>
      (init?.method ?? "GET") === "GET"
        ? Response.json(signup)
        : new Response(null, { status: 204 });
    asUser = vi.fn(respond);
    asService = vi.fn(respond);
    vi.mocked(createClient).mockResolvedValue(
      createSupabaseClient("http://localhost:54321", "user", { global: { fetch: asUser } }),
    );
    vi.mocked(createAdminClient)
      .mockReset()
      .mockReturnValue(
        createSupabaseClient("http://localhost:54321", "service", { global: { fetch: asService } }),
      );
  });

  const writes = (fetch: Fetch) =>
    fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");
  const promote = () => adminUpdateSignupStatus("basketball", "signup-1", "confirmed", "session-1");

  it("lets the session's facilitator promote a player, through the service role", async () => {
    vi.mocked(requireSessionAdminOrFacilitator).mockResolvedValue({
      success: true,
      user,
      isAdmin: false,
    });
    await expect(promote()).resolves.toEqual({ success: true });
    expect(vi.mocked(requireSessionAdminOrFacilitator).mock.calls[0]!.slice(1)).toEqual([
      "basketball",
      "session-1",
    ]);
    // The row policies would silently skip a facilitator's own write.
    expect(writes(asUser)).toHaveLength(0);
    expect(writes(asService)).toHaveLength(1);
    const [url, init] = writes(asService)[0]!;
    expect(new URL(String(url)).searchParams.get("id")).toBe("eq.signup-1");
    expect(JSON.parse(String(init!.body))).toEqual({ status: "confirmed" });
  });

  it("refuses a facilitator a signup that belongs to another session", async () => {
    vi.mocked(requireSessionAdminOrFacilitator).mockResolvedValue({
      success: true,
      user,
      isAdmin: false,
    });
    signup.session_id = "someone-elses-session";
    await expect(promote()).resolves.toEqual({ error: "Not authorized" });
    expect(writes(asUser)).toHaveLength(0);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("has a sport admin write as themselves, under the row policies", async () => {
    vi.mocked(requireSessionAdminOrFacilitator).mockResolvedValue({
      success: true,
      user,
      isAdmin: true,
    });
    await expect(promote()).resolves.toEqual({ success: true });
    expect(writes(asUser)).toHaveLength(1);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("refuses everyone else before reading anything", async () => {
    vi.mocked(requireSessionAdminOrFacilitator).mockResolvedValue({
      success: false,
      error: "Not authorized",
    });
    await expect(promote()).resolves.toEqual({ error: "Not authorized" });
    expect(asUser).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});
