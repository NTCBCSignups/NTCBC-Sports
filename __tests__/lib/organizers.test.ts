import { describe, expect, it } from "vitest";
import { formatOrganizers } from "@/lib/get-organizers";

describe("formatOrganizers", () => {
  it("joins names in the order given", () => {
    expect(formatOrganizers(["Alice Wong", "Bob Lee"])).toBe("Alice Wong, Bob Lee");
  });

  it("skips people without a name instead of exposing anything else", () => {
    expect(formatOrganizers(["Alice Wong", null, undefined, "  "])).toBe("Alice Wong");
  });

  it("removes duplicate names", () => {
    expect(formatOrganizers(["Alice Wong", " Alice Wong "])).toBe("Alice Wong");
  });

  it("returns undefined when a sport has no named admins, so the line is hidden", () => {
    expect(formatOrganizers([])).toBeUndefined();
    expect(formatOrganizers([null])).toBeUndefined();
  });
});
