import { describe, expect, it } from "vitest";
import { messageFromBody } from "../services/apiClient";
import type { NetworkNode } from "../types/api";
import { formatTimeRange, label, pct, relativeTime, CATEGORY_LABELS } from "./formatters";
import { flipY, nearestNode, polygonHull, toWorld } from "./mapCoordinates";

const node = (id: string, x: number, y: number): NetworkNode => ({
  id, label: id, x, y, z: -1, node_type: "inlet", elevation_m: 5, capacity_lps: 1,
  sample_flow_lps: 1, condition: "normal", catchment: "A", report_ids: [],
});
const bounds = { min_x: 0, max_x: 1000, min_y: 0, max_y: 800 };

describe("api error messages", () => {
  it("reads string and validation-list details", () => {
    expect(messageFromBody({ detail: "Report R-9 not found" }, "x")).toBe("Report R-9 not found");
    expect(messageFromBody({ detail: [{ msg: "too short" }, { msg: "bad" }] }, "x")).toBe("too short; bad");
    expect(messageFromBody(null, "fallback")).toBe("fallback");
  });
});

describe("formatters", () => {
  it("labels known and unknown keys", () => {
    expect(label(CATEGORY_LABELS, "overflow")).toBe("Overflow");
    expect(label(CATEGORY_LABELS, "some_new_value")).toBe("some new value");
  });
  it("formats relative time and percentages", () => {
    const now = Date.parse("2026-07-01T12:00:00Z");
    expect(relativeTime("2026-07-01T11:00:00Z", now)).toBe("1 h ago");
    expect(relativeTime("2026-07-01T11:59:50Z", now)).toBe("just now");
    expect(relativeTime(null)).toBe("never");
    expect(pct(0.756)).toBe("76%");
  });
  it("formats time ranges", () => {
    expect(formatTimeRange("2026-07-01T10:00:00Z", "2026-07-01T10:20:00Z")).toContain("under 1 h");
  });
});

describe("map coordinates", () => {
  it("flips y so north is up and finds the nearest node", () => {
    expect(flipY(100, bounds)).toBe(700);
    const near = nearestNode(10, 10, [node("a", 0, 0), node("b", 500, 500)]);
    expect(near?.node.id).toBe("a");
    expect(nearestNode(0, 0, [])).toBeNull();
  });
  it("maps world coordinates with north up and depth below ground", () => {
    const [wx, wy, wz] = toWorld(500, 400, -3, bounds);
    expect(wx).toBe(0);
    expect(wz).toBeCloseTo(0);
    expect(wy).toBeLessThan(0);
    expect(toWorld(500, 800, -3, bounds)[2]).toBeLessThan(0); // further north = -z
  });
  it("computes a convex hull", () => {
    const hull = polygonHull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]]);
    expect(hull).toHaveLength(4);
  });
});
