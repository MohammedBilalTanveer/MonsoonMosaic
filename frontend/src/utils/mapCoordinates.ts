import type { Network, NetworkNode } from "../types/api";

type Bounds = Network["bounds"];

/** Map y grows north; SVG y grows down. Flip inside the bounds so north is up. */
export const flipY = (y: number, b: Bounds): number => b.min_y + b.max_y - y;

export function nearestNode(x: number, y: number, nodes: NetworkNode[]): { node: NetworkNode; distance: number } | null {
  let best: { node: NetworkNode; distance: number } | null = null;
  for (const node of nodes) {
    const d = Math.hypot(node.x - x, node.y - y);
    if (!best || d < best.distance) best = { node, distance: d };
  }
  return best;
}

/** Map metres -> three.js world units (x east, z south so north is "up" on screen). */
export const WORLD_SCALE = 0.01;
export const VERTICAL_SCALE = 0.25; // exaggerates pipe depth so the underground reads clearly

export function toWorld(
  x: number,
  y: number,
  z: number,
  bounds: Bounds,
): [number, number, number] {
  const cx = (bounds.min_x + bounds.max_x) / 2;
  const cy = (bounds.min_y + bounds.max_y) / 2;
  return [(x - cx) * WORLD_SCALE, z * VERTICAL_SCALE, -(y - cy) * WORLD_SCALE];
}

export function polygonHull(points: [number, number][]): [number, number][] {
  // Andrew's monotone chain; used to outline catchments on the schematic.
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
