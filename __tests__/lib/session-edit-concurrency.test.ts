import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { updateSession } from "@/lib/actions/sessions";
import { VALID_SESSION_INPUT } from "../fixtures/session";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/user", () => ({
  requireSessionAdminOrFacilitator: async () => ({ success: true, isAdmin: false }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it("conditions a facilitator's PATCH on the loaded row revision and rejects a losing edit", async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json([{ revision: 12 }]))
    .mockResolvedValueOnce(Response.json([]));
  vi.mocked(createClient).mockResolvedValue(
    createSupabaseClient("http://localhost:54321", "test", { global: { fetch } }),
  );
  const input = {
    ...VALID_SESSION_INPUT,
    facilitator_id: "00000000-0000-4000-8000-000000000001",
  };
  await expect(updateSession("soccer", "session-id", input, 11)).resolves.toEqual({
    success: true,
    revision: 12,
  });
  vi.mocked(revalidatePath).mockClear();
  await expect(updateSession("soccer", "session-id", input, 11)).resolves.toEqual({
    error: expect.stringMatching(/out of date.*reload/i),
  });
  expect(revalidatePath).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [url, init] of fetch.mock.calls) {
    const request = new URL(String(url));
    expect(request.pathname).toBe("/rest/v1/sessions");
    expect(Object.fromEntries(request.searchParams)).toMatchObject({
      id: "eq.session-id",
      sport: "eq.soccer",
      revision: "eq.11",
    });
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("facilitator_id");
  }
});
