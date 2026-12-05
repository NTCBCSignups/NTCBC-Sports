// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import ParticipantLink from "@/components/sports/participant-link";
import ParticipantFreshness from "@/components/sports/participant-freshness";
import {
  SessionPreviewLoading,
  SessionPreviewProvider,
  useSelectSessionPreview,
} from "@/components/sports/session/session-preview";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useParams: () => ({ id: "selected" }),
}));
vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch: boolean | null }) => (
    <a {...props} data-prefetch={prefetch ? "full" : "auto"} />
  ),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  router.refresh.mockClear();
});

it.each(["focus", "mouseEnter", "touchStart"] as const)(
  "warms only the intended card on %s",
  (event) => {
    render(
      <>
        <ParticipantLink href="/a">A</ParticipantLink>
        <ParticipantLink href="/b">B</ParticipantLink>
      </>,
    );
    expect(screen.getByText("A").dataset.prefetch).toBe("auto");
    fireEvent[event](screen.getByText("A"));
    expect(screen.getByText("A").dataset.prefetch).toBe("full");
    expect(screen.getByText("B").dataset.prefetch).toBe("auto");
  },
);

it("rechecks a stale prefetched view but not a fresh return or simultaneous focus", () => {
  vi.useFakeTimers();
  const now = Date.now();
  const { rerender } = render(<ParticipantFreshness fetchedAt={now} />);
  fireEvent.focus(window);
  expect(router.refresh).not.toHaveBeenCalled();
  rerender(<ParticipantFreshness fetchedAt={now - 31_000} />);
  fireEvent.focus(window);
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("only displays a card preview for the matching destination", () => {
  function Select({ id }: { id: string }) {
    const select = useSelectSessionPreview();
    return (
      <button
        onClick={() =>
          select?.({ id, title: "Morning practice", when: "Saturday", location: "Gym" })
        }
      >
        {id}
      </button>
    );
  }
  render(
    <SessionPreviewProvider>
      <Select id="other" />
      <Select id="selected" />
      <SessionPreviewLoading />
    </SessionPreviewProvider>,
  );
  fireEvent.click(screen.getByText("other"));
  expect(screen.queryByRole("heading")).toBeNull();
  fireEvent.click(screen.getByText("selected"));
  expect(screen.getByRole("heading").textContent).toBe("Morning practice");
});
