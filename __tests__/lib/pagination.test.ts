import { describe, expect, it } from "vitest";
import {
  clampPage,
  pageContaining,
  pageCount,
  pageRange,
  pageSlice,
  pageWindow,
  parsePage,
} from "@/lib/pagination";

describe("pageCount", () => {
  it("rounds up and never reports zero pages", () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
    expect(pageCount(-5, 10)).toBe(1);
  });
});

describe("parsePage", () => {
  it("accepts positive integers", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(["4", "9"])).toBe(4);
  });

  it("falls back to page 1 for anything else", () => {
    for (const value of [undefined, null, "", "0", "-2", "1.5", "abc", "2abc", "1e3", " 2"]) {
      expect(parsePage(value)).toBe(1);
    }
    expect(parsePage("99999999999999999999")).toBe(1);
  });
});

describe("clampPage", () => {
  it("keeps the page within the pages that exist", () => {
    expect(clampPage(0, 25, 10)).toBe(1);
    expect(clampPage(2, 25, 10)).toBe(2);
    expect(clampPage(9, 25, 10)).toBe(3);
    expect(clampPage(5, 0, 10)).toBe(1);
    expect(clampPage(Number.NaN, 25, 10)).toBe(1);
  });
});

describe("pageRange", () => {
  it("returns an inclusive zero-based range", () => {
    expect(pageRange(1, 10)).toEqual({ from: 0, to: 9 });
    expect(pageRange(3, 10)).toEqual({ from: 20, to: 29 });
  });
});

describe("pageSlice", () => {
  const items = Array.from({ length: 25 }, (_, index) => index);

  it("returns the rows for a page", () => {
    expect(pageSlice(items, 1, 10)).toEqual(items.slice(0, 10));
    expect(pageSlice(items, 3, 10)).toEqual([20, 21, 22, 23, 24]);
  });

  it("clamps a page past the end to the last page rather than showing nothing", () => {
    expect(pageSlice(items, 9, 10)).toEqual([20, 21, 22, 23, 24]);
    expect(pageSlice([], 2, 10)).toEqual([]);
  });
});

describe("pageContaining", () => {
  it("finds the page for a row index", () => {
    expect(pageContaining(0, 10)).toBe(1);
    expect(pageContaining(9, 10)).toBe(1);
    expect(pageContaining(10, 10)).toBe(2);
    expect(pageContaining(-1, 10)).toBe(1);
  });
});

describe("pageWindow", () => {
  it("lists every page when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("collapses distant pages behind gap markers", () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, "ellipsis-end", 10]);
    expect(pageWindow(5, 10)).toEqual([1, "ellipsis-start", 4, 5, 6, "ellipsis-end", 10]);
    expect(pageWindow(10, 10)).toEqual([1, "ellipsis-start", 9, 10]);
  });

  it("shows a single skipped page instead of a marker", () => {
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 10]);
    expect(pageWindow(7, 10)).toEqual([1, "ellipsis-start", 6, 7, 8, 9, 10]);
  });

  it("always includes the current page exactly once", () => {
    for (let count = 1; count <= 12; count++) {
      for (let current = 1; current <= count; current++) {
        const pages = pageWindow(current, count).filter((item) => typeof item === "number");
        expect(pages.filter((page) => page === current)).toHaveLength(1);
        expect(new Set(pages).size).toBe(pages.length);
        expect(pages).toEqual([...pages].sort((a, b) => a - b));
      }
    }
  });
});
