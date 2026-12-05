// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ChangelogWidget } from "@/components/sports/changelog-widget";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { getSession } }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const entries = [{ id: 2, date: "2026-09-17", title: "Update", description: "Release notes" }];

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

async function visit(created_at: string) {
  vi.useFakeTimers();
  getSession.mockResolvedValue({ data: { session: { user: { id: "member", created_at } } } });
  await act(async () => {
    render(<ChangelogWidget entries={entries} userId="member" />);
  });
  await act(() => vi.advanceTimersByTimeAsync(600));
}

it("keeps signup-day and earlier announcements manual for a new user", async () => {
  await visit("2026-09-17T18:00:00Z");
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "What's new" }));
  expect(screen.getByText("Release notes")).toBeTruthy();
});

it("announces a later release to an existing user only until it is read", async () => {
  await visit("2026-09-01T18:00:00Z");
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
  cleanup();
  await visit("2026-09-01T18:00:00Z");
  expect(screen.queryByRole("dialog")).toBeNull();
});
