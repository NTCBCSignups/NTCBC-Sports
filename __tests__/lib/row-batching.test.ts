import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { ROW_BATCH_SIZE, fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import {
  getSignupsForSessions,
  getUserPastSessionCounts,
  getUserPastSessions,
} from "@/lib/get-data";
import { getStatsData } from "@/lib/get-statistics";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/get-sport-config", () => ({
  getResolvedSportConfig: async () => ({ tabs: [{ value: "open", label: "Open gym" }] }),
}));

/** Rows `from`..`to` of a table of `total` rows, as one batch would return them. */
function batchOf<T>(total: number, from: number, to: number, row: (index: number) => T): T[] {
  const rows: T[] = [];
  for (let i = from; i <= Math.min(to, total - 1); i++) rows.push(row(i));
  return rows;
}

describe("fetchAllRows", () => {
  /** A table of `total` numbered rows behind a server that returns at most `limit` per request. */
  const table = (total: number, limit = ROW_BATCH_SIZE) =>
    vi.fn(async (from: number, to: number) => ({
      data: batchOf(total, from, Math.min(to, from + limit - 1), (i) => i),
      error: null,
      count: total,
    }));

  it("walks a result that is larger than one batch", async () => {
    const fetchBatch = table(2500);
    const rows = await fetchAllRows("Could not load rows", fetchBatch);
    expect(rows).toHaveLength(2500);
    expect(rows[0]).toBe(0);
    expect(rows[2499]).toBe(2499);
    expect(fetchBatch.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("stops at the counted total, without asking for a batch past the end", async () => {
    const fetchBatch = table(2 * ROW_BATCH_SIZE);
    await expect(fetchAllRows("Could not load rows", fetchBatch)).resolves.toHaveLength(2000);
    expect(fetchBatch).toHaveBeenCalledTimes(2);
  });

  it("reads everything when the server's row limit is below the batch size", async () => {
    const fetchBatch = table(1800, 500);
    const rows = await fetchAllRows("Could not load rows", fetchBatch);
    expect(rows).toEqual(Array.from({ length: 1800 }, (_, i) => i));
    expect(fetchBatch.mock.calls.map(([from]) => from)).toEqual([0, 500, 1000, 1500]);
  });

  it("makes one request for an empty result", async () => {
    const fetchBatch = table(0);
    await expect(fetchAllRows("Could not load rows", fetchBatch)).resolves.toEqual([]);
    expect(fetchBatch).toHaveBeenCalledTimes(1);
  });

  it("throws on a failed later batch instead of returning the rows it already has", async () => {
    const cause = { message: "connection reset" };
    const read = fetchAllRows("Could not load rows", async (from, to) =>
      from === 0
        ? { data: batchOf(2500, from, to, (i) => i), error: null, count: 2500 }
        : { data: null, error: cause, count: null },
    );
    await expect(read).rejects.toThrow("Could not load rows");
    await expect(read).rejects.toMatchObject({ cause });
  });

  it("refuses a query that did not ask for a count, since it cannot tell when it is done", async () => {
    const read = fetchAllRows("Could not load rows", async () => ({
      data: [1, 2, 3],
      error: null,
      count: null,
    }));
    await expect(read).rejects.toThrow("Could not load rows");
  });

  it("throws when the batches run out before the counted total", async () => {
    const read = fetchAllRows("Could not load rows", async (from) => ({
      data: from === 0 ? [1, 2, 3] : [],
      error: null,
      count: 10,
    }));
    await expect(read).rejects.toThrow("Could not load rows");
  });
});

describe("loaders that read in batches", () => {
  let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
  /** Table → handler for one request. `offset` is the first row asked for. */
  let tables: Record<string, (offset: number, url: URL, init?: RequestInit) => Response>;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-07-20T16:00:00.000Z") });
    tables = {};
    fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = new URL(String(input));
      const table = url.pathname.replace("/rest/v1/", "");
      const handler = tables[table];
      if (!handler) throw new Error(`Unexpected request to ${table}`);
      return handler(Number(url.searchParams.get("offset") ?? 0), url, init);
    });
    vi.mocked(createClient).mockResolvedValue(
      createSupabaseClient("http://localhost:54321", "test", { global: { fetch } }),
    );
  });
  afterEach(() => vi.useRealTimers());

  const requestsTo = (table: string) =>
    fetch.mock.calls
      .map(([input, init]) => ({ url: new URL(String(input)), init }))
      .filter(({ url }) => url.pathname === `/rest/v1/${table}`);
  const failure = () => Response.json({ message: "boom" }, { status: 500 });
  /** One batch as PostgREST answers a counted request: the rows, and the total in `Content-Range`. */
  const counted = <T>(rows: T[], total = rows.length, offset = 0) =>
    Response.json(rows, {
      headers: {
        "content-range": `${rows.length ? `${offset}-${offset + rows.length - 1}` : "*"}/${total}`,
      },
    });
  /** The batch starting at `offset` of a table of `total` rows. */
  const batchAt = <T>(total: number, offset: number, row: (index: number) => T) =>
    counted(batchOf(total, offset, offset + ROW_BATCH_SIZE - 1, row), total, offset);

  describe("getSignupsForSessions", () => {
    const signup = (i: number) => ({
      id: `signup-${i}`,
      session_id: i % 2 === 0 ? "even" : "odd",
      profiles: null,
    });

    it("returns every signup when a page of sessions holds more than one batch", async () => {
      tables.signups = (offset) => batchAt(1500, offset, signup);
      const grouped = await getSignupsForSessions(["even", "odd"]);
      expect(grouped.get("even")).toHaveLength(750);
      expect(grouped.get("odd")).toHaveLength(750);
      expect(requestsTo("signups")).toHaveLength(2);
      // A unique last sort key, so rows cannot shift between batches.
      expect(requestsTo("signups")[0]!.url.searchParams.get("order")).toBe("created_at.asc,id.asc");
    });

    it("fails when the second batch fails, rather than returning the first", async () => {
      tables.signups = (offset) => (offset === 0 ? batchAt(1500, 0, signup) : failure());
      await expect(getSignupsForSessions(["even", "odd"])).rejects.toThrow(
        "Could not load session signups",
      );
    });
  });

  describe("getStatsData", () => {
    const member = (i: number) => ({
      user_id: `user-${i}`,
      profiles: { id: `user-${i}`, full_name: `Member ${i}`, email: null },
    });
    const calendar = (i: number) => ({
      user_id: `user-${i}`,
      mode: "subscribe",
      created_at: "2026-07-01T00:00:00Z",
      last_used_at: "2026-07-02T00:00:00Z",
      profiles: { full_name: `Member ${i}`, email: null },
    });

    beforeEach(() => {
      tables.sessions = () => counted([]);
      tables.signups = () => counted([]);
      tables.sport_roles = () => counted([]);
      tables.calendar_tracking = () => counted([]);
    });

    it("reads members and calendar usage past the first batch", async () => {
      tables.sport_roles = (offset) => batchAt(1200, offset, member);
      tables.calendar_tracking = (offset) => batchAt(1100, offset, calendar);
      const data = await getStatsData("basketball");
      expect(data.users).toHaveLength(1200);
      expect(data.calendarUsage).toHaveLength(1100);
      expect(requestsTo("sport_roles")[0]!.url.searchParams.get("order")).toBe("user_id.asc");
      expect(requestsTo("calendar_tracking")[0]!.url.searchParams.get("order")).toBe(
        "user_id.asc,mode.asc",
      );
    });

    it.each([
      ["calendar_tracking", "Could not load calendar usage for statistics"],
      ["sport_roles", "Could not load members for statistics"],
      ["signups", "Could not load signups for statistics"],
      ["sessions", "Could not load sessions for statistics"],
    ])("fails when the %s query fails, instead of showing no activity", async (table, message) => {
      tables[table] = failure;
      await expect(getStatsData("basketball")).rejects.toThrow(message);
    });

    it("fails when a later batch of calendar usage fails", async () => {
      tables.calendar_tracking = (offset) =>
        offset === 0 ? batchAt(1100, 0, calendar) : failure();
      await expect(getStatsData("basketball")).rejects.toThrow(
        "Could not load calendar usage for statistics",
      );
    });

    it("does not read the member list for one player's own numbers", async () => {
      await getStatsData("basketball", "user-1");
      expect(requestsTo("sport_roles")).toHaveLength(0);
    });
  });

  describe("a user's past sessions", () => {
    /** The filters every past-session query must carry, as PostgREST writes them. */
    const eligibility = (url: URL) => ({
      date: url.searchParams.get("date"),
      user: url.searchParams.get("signups.user_id"),
      status: url.searchParams.get("signups.status"),
    });
    const eligible = {
      date: "lt.2026-07-20",
      user: "eq.user-1",
      status: "in.(confirmed,waitlisted)",
    };

    it("counts every sport in one request", async () => {
      tables.sessions = () =>
        counted([
          ...Array.from({ length: 7 }, () => ({ sport: "basketball" })),
          ...Array.from({ length: 3 }, () => ({ sport: "softball" })),
          { sport: "retired-sport" },
        ]);
      const counts = await getUserPastSessionCounts("user-1");
      expect([...counts]).toEqual([
        ["basketball", 7],
        ["softball", 3],
        ["retired-sport", 1],
      ]);
      expect(requestsTo("sessions")).toHaveLength(1);
      expect(eligibility(requestsTo("sessions")[0]!.url)).toEqual(eligible);
    });

    it("counts past the first batch", async () => {
      tables.sessions = (offset) => batchAt(1300, offset, () => ({ sport: "basketball" }));
      expect((await getUserPastSessionCounts("user-1")).get("basketball")).toBe(1300);
    });

    it("skips the count query when the total is already known", async () => {
      tables.sessions = () =>
        Response.json([
          { id: "s1", sport: "softball", date: "2026-07-01", signups: [{ status: "waitlisted" }] },
        ]);
      const result = await getUserPastSessions("softball", "user-1", 1, 10, 3);
      expect(result.total).toBe(3);
      expect(result.entries[0]!.signupStatus).toBe("waitlisted");
      const requests = requestsTo("sessions");
      expect(requests).toHaveLength(1);
      expect(requests[0]!.init?.method).toBe("GET");
      expect(eligibility(requests[0]!.url)).toEqual(eligible);
      expect(requests[0]!.url.searchParams.get("sport")).toBe("eq.softball");
    });

    it("counts with the same filters as the rows when no total is given", async () => {
      tables.sessions = (_offset, _url, init) =>
        init?.method === "HEAD"
          ? new Response(null, { headers: { "content-range": "0-0/1" } })
          : Response.json([
              {
                id: "s1",
                sport: "softball",
                date: "2026-07-01",
                signups: [{ status: "confirmed" }],
              },
            ]);
      const result = await getUserPastSessions(null, "user-1", 1, 10);
      expect(result.total).toBe(1);
      const [count, rows] = requestsTo("sessions");
      expect(count!.init?.method).toBe("HEAD");
      expect(eligibility(count!.url)).toEqual(eligible);
      expect(eligibility(rows!.url)).toEqual(eligible);
    });
  });
});
