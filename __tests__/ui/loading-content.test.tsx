// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LoadingAdminContent } from "@/components/sports/loading-content";

afterEach(cleanup);

/** A fingerprint of the placeholder's layout: its tags and classes, without text. */
function shape(tab: string) {
  const { container, unmount } = render(<LoadingAdminContent tab={tab} />);
  const html = container.innerHTML;
  unmount();
  return html;
}

function cardCount(tab: string) {
  const { container, unmount } = render(<LoadingAdminContent tab={tab} />);
  const count = container.querySelectorAll('[data-slot="card"]').length;
  unmount();
  return count;
}

describe("LoadingAdminContent", () => {
  it("announces loading to assistive technology", () => {
    render(<LoadingAdminContent tab="settings" />);

    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(status.textContent).toBe("Loading…");
  });

  it("gives each kind of tab its own placeholder", () => {
    const shapes = ["upcoming", "people", "settings", "create", "statistics", "ccsa"].map(shape);

    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it("uses the same session-list placeholder for Upcoming and Past", () => {
    expect(shape("past")).toBe(shape("upcoming"));
  });

  it("has a row for each of the six collapsed setting groups", () => {
    expect(cardCount("settings")).toBe(6);
  });

  it("has the four metric tiles, the chart and a page of player cards on Statistics", () => {
    expect(cardCount("statistics")).toBe(4 + 1 + 6);
  });

  it("falls back to a generic placeholder for a tab it does not know", () => {
    expect(shape("something-new")).toBe(shape("ccsa"));
    expect(cardCount("something-new")).toBe(1);
  });
});
