import { Layers, Maximize2, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import type { Selection } from "../../app/AppContext";
import type { Finding, Network, NetworkEdge, NetworkNode, Report, ReportLink } from "../../types/api";
import { CATEGORY_LABELS, severityColor } from "../../utils/formatters";
import { flipY, polygonHull } from "../../utils/mapCoordinates";
import { PALETTE, findingPaths } from "../../utils/networkPaths";
import { MapLegend } from "./MapLegend";

export interface MapLayers {
  surface: boolean;
  network: boolean;
  reports: boolean;
  clusters: boolean;
  paths: boolean;
  flow: boolean;
}

export const DEFAULT_LAYERS: MapLayers = { surface: true, network: true, reports: true, clusters: true, paths: true, flow: true };
const LAYER_LABELS: Record<keyof MapLayers, string> = {
  surface: "Streets & blocks",
  network: "Drainage network",
  reports: "Reports",
  clusters: "Clusters",
  paths: "Catchment & path",
  flow: "Flow direction",
};

interface Props {
  network: Network;
  reports?: Report[];
  findings?: Finding[];
  selection?: Selection;
  onSelectReport?: (id: string) => void;
  onSelectCluster?: (id: string) => void;
  onSelectNode?: (id: string) => void;
  onSelectEdge?: (id: string) => void;
  onClearSelection?: () => void;
  /** Click-to-place mode used by the report form. */
  pickMode?: boolean;
  picked?: { x: number; y: number } | null;
  onPick?: (x: number, y: number) => void;
  className?: string;
  height?: number | string;
  showFlow?: boolean;
  /** Finding to highlight; defaults to the selected cluster among `findings`. */
  highlight?: Finding | null;
  /** Draw the "why linked" lines between a highlighted finding's reports. */
  showLinks?: boolean;
  links?: ReportLink[];
  /** Report that just arrived (replay): animated ping. */
  freshReportId?: string | null;
  /** Report -> node snapping lines (replay). */
  snapLines?: { report_id: string; node_id: string | null }[];
  /** Hide the candidate marker until analysis has produced one (replay). */
  revealCandidate?: boolean;
  /** Inspection area marker. */
  inspection?: { x: number; y: number; label: string } | null;
  layers?: Partial<MapLayers>;
  showLayerControls?: boolean;
  overlay?: ReactNode;
  ariaLabel?: string;
}

interface ViewBox { x: number; y: number; w: number; h: number }
const CATEGORY_GLYPH: Record<string, string> = { waterlogging: "W", blocked_inlet: "B", overflow: "O", slow_drainage: "S", other: "?" };
const ALWAYS_LABELLED = new Set(["Market Gate", "Government School", "Pump House", "Temple"]);

const keyActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fn();
  }
};

export function SchematicMap({
  network, reports = [], findings = [], selection = {}, onSelectReport, onSelectCluster, onSelectNode, onSelectEdge,
  onClearSelection, pickMode = false, picked, onPick, className = "", height = 460, showFlow = true, highlight,
  showLinks = false, links, freshReportId, snapLines, revealCandidate = true, inspection, layers: layerOverride,
  showLayerControls = !pickMode, overlay, ariaLabel,
}: Props) {
  const { bounds } = network;
  const fit = useMemo<ViewBox>(
    () => ({ x: bounds.min_x, y: bounds.min_y, w: bounds.max_x - bounds.min_x, h: bounds.max_y - bounds.min_y }),
    [bounds],
  );
  const [vb, setVb] = useState<ViewBox>(fit);
  const [width, setWidth] = useState(800);
  const [layers, setLayers] = useState<MapLayers>({ ...DEFAULT_LAYERS, flow: showFlow, ...layerOverride });
  const [layerMenu, setLayerMenu] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ px: number; py: number; vb: ViewBox; moved: boolean } | null>(null);

  useEffect(() => setVb(fit), [fit]);
  useEffect(() => {
    if (layerOverride) setLayers((l) => ({ ...l, ...layerOverride }));
  }, [layerOverride?.surface, layerOverride?.network, layerOverride?.reports, layerOverride?.clusters, layerOverride?.paths, layerOverride?.flow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 800));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const k = vb.w / Math.max(width, 200); // map metres per screen pixel
  const zoomedIn = vb.w < fit.w * 0.7;
  const nodeById = useMemo(() => new Map(network.nodes.map((n) => [n.id, n])), [network.nodes]);
  const sel = highlight === undefined ? findings.find((f) => f.cluster_id === selection.clusterId) : highlight ?? undefined;
  const paths = useMemo(() => findingPaths(network, layers.paths && revealCandidate ? sel : null), [network, sel, layers.paths, revealCandidate]);
  const candidateEdge = revealCandidate ? sel?.candidate_edge_id ?? null : null;
  const inFinding = new Set(sel?.report_ids ?? []);
  const Y = (y: number) => flipY(y, bounds);
  const reportById = useMemo(() => new Map(reports.map((r) => [r.id, r])), [reports]);

  const toMap = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const m = svg.getScreenCTM();
      if (!m) return null;
      const p = pt.matrixTransform(m.inverse());
      return { x: p.x, y: bounds.min_y + bounds.max_y - p.y };
    },
    [bounds],
  );

  const zoom = (factor: number, cx?: number, cy?: number) =>
    setVb((v) => {
      const nw = Math.min(fit.w * 1.5, Math.max(fit.w / 8, v.w * factor));
      const nh = nw * (fit.h / fit.w);
      const fx = cx ?? v.x + v.w / 2;
      const fy = cy ?? v.y + v.h / 2;
      return { x: fx - ((fx - v.x) / v.w) * nw, y: fy - ((fy - v.y) / v.h) * nh, w: nw, h: nh };
    });

  const onWheel = (e: React.WheelEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
    const cy = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, cx, cy);
  };

  const onPointerDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    drag.current = { px: e.clientX, py: e.clientY, vb, moved: false };
  };
  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    const rect = svgRef.current!.getBoundingClientRect();
    setVb({ ...d.vb, x: d.vb.x - (dx / rect.width) * d.vb.w, y: d.vb.y - (dy / rect.height) * d.vb.h });
  };
  const onPointerUp = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const target = e.target as Element;
    if (target.closest("[data-hit]")) return;
    if (pickMode && onPick) {
      const p = toMap(e.clientX, e.clientY);
      if (p) onPick(Math.round(p.x), Math.round(p.y));
    } else onClearSelection?.();
  };

  const edgeColor = (e: NetworkEdge) => {
    if (e.id === candidateEdge) return PALETTE.candidate;
    if (paths.upstreamEdges.has(e.id)) return PALETTE.upstream;
    if (paths.downstreamEdges.has(e.id)) return PALETTE.downstream;
    if (e.condition === "suspected_blocked") return "#c45a5a";
    if (e.condition === "constrained") return PALETTE.constrained;
    return PALETTE.pipe;
  };

  const arrow = (e: NetworkEdge, a: NetworkNode, b: NetworkNode, color: string) => {
    const mx = a.x + (b.x - a.x) * 0.62;
    const my = a.y + (b.y - a.y) * 0.62;
    const ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI; // svg y is flipped
    const s = 5.5 * k;
    return <polygon key={`ah-${e.id}`} points={`${s},0 ${-s},${-s * 0.75} ${-s * 0.4},0 ${-s},${s * 0.75}`} transform={`translate(${mx},${Y(my)}) rotate(${-ang})`} fill={color} pointerEvents="none" />;
  };

  const catchmentHulls = useMemo(() => network.catchments.map((c) => {
    const pts = c.node_ids.map((id) => nodeById.get(id)).filter(Boolean).map((n) => [n!.x, n!.y] as [number, number]);
    if (pts.length < 2) return null;
    const padded = pts.flatMap(([x, y]) => [[x - 70, y - 70], [x + 70, y - 70], [x + 70, y + 70], [x - 70, y + 70]] as [number, number][]);
    const hull = polygonHull(padded);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = Math.min(...hull.map((p) => p[1]));
    return { id: c.id, name: c.name, hull, cx, cy };
  }), [network.catchments, nodeById]);

  const gridLines: number[] = [];
  for (let gx = Math.ceil(bounds.min_x / 100) * 100; gx <= bounds.max_x; gx += 100) gridLines.push(gx);
  const gridLinesY: number[] = [];
  for (let gy = Math.ceil(bounds.min_y / 100) * 100; gy <= bounds.max_y; gy += 100) gridLinesY.push(gy);

  const located = reports.filter((r) => r.x !== null && r.y !== null);
  const drawLinks = showLinks ? links ?? sel?.links ?? [] : [];
  const candEdgeObj = candidateEdge ? network.edges.find((e) => e.id === candidateEdge) : undefined;

  return (
    <div className={`relative overflow-hidden rounded-xl border border-surface-line bg-surface-deep ${className}`}>
      <svg
        ref={svgRef}
        role="img"
        aria-label={ariaLabel ?? `Operational map of the simulated drainage network with ${located.length} located reports`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ height, width: "100%", touchAction: "none", cursor: pickMode ? "crosshair" : drag.current ? "grabbing" : "grab", display: "block" }}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => (drag.current = null)}
      >
        <defs>
          <radialGradient id="mm-vignette" cx="50%" cy="45%" r="75%">
            <stop offset="0%" stopColor="#0d1828" />
            <stop offset="100%" stopColor="#060b13" />
          </radialGradient>
          <filter id="mm-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={4 * k} result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <rect x={bounds.min_x - 800} y={bounds.min_y - 800} width={fit.w + 1600} height={fit.h + 1600} fill="url(#mm-vignette)" />
        {gridLines.map((gx) => <line key={`gx${gx}`} x1={gx} x2={gx} y1={bounds.min_y} y2={bounds.max_y} stroke="#13213a" strokeWidth={k} />)}
        {gridLinesY.map((gy) => <line key={`gy${gy}`} x1={bounds.min_x} x2={bounds.max_x} y1={Y(gy)} y2={Y(gy)} stroke="#13213a" strokeWidth={k} />)}

        {/* ---------- surface layer: water, catchments, blocks, roads, landmarks ---------- */}
        {layers.surface && (
          <g aria-hidden>
            {network.water.map((w) =>
              w.kind === "lake" ? (
                <polygon key={w.name} points={w.points.map(([x, y]) => `${x},${Y(y)}`).join(" ")} fill={PALETTE.water} stroke={PALETTE.waterEdge} strokeWidth={1.5 * k} />
              ) : (
                <polyline key={w.name} points={w.points.map(([x, y]) => `${x},${Y(y)}`).join(" ")} fill="none" stroke={PALETTE.water} strokeWidth={26 * k} strokeLinecap="round" strokeLinejoin="round" />
              ),
            )}
            {network.water.map((w) => {
              const [x, y] = w.kind === "lake"
                ? [w.points.reduce((s, p) => s + p[0], 0) / w.points.length, w.points.reduce((s, p) => s + p[1], 0) / w.points.length]
                : w.points[w.points.length - 2];
              return <text key={`wl-${w.name}`} x={x} y={Y(y) + 3 * k} textAnchor="middle" fontSize={10 * k} fill="#3f86b0" fontStyle="italic">{w.name}</text>;
            })}
            {catchmentHulls.map((h) => h && (
              <g key={h.id}>
                <polygon points={h.hull.map(([x, y]) => `${x},${Y(y)}`).join(" ")} fill="#1b3350" opacity={0.16} stroke="#2a4566" strokeWidth={k} strokeDasharray={`${4 * k} ${5 * k}`} />
                <text x={h.cx} y={Y(h.cy) + 14 * k} textAnchor="middle" fontSize={10 * k} fill="#56708f" letterSpacing={0.6 * k}>{h.name.toUpperCase()}</text>
              </g>
            ))}
            {network.blocks.map((b) => (
              <rect key={b.id} x={b.x - b.width / 2} y={Y(b.y) - b.depth / 2} width={b.width} height={b.depth} rx={3 * k}
                fill={PALETTE.block} stroke={PALETTE.blockEdge} strokeWidth={k} opacity={0.55 + Math.min(0.35, b.height_m / 60)} />
            ))}
            {network.roads.map((r) => {
              const pts = r.points.map(([x, y]) => `${x},${Y(y)}`).join(" ");
              return (
                <g key={r.name}>
                  <polyline points={pts} fill="none" stroke={PALETTE.roadEdge} strokeWidth={15 * k} strokeLinecap="round" strokeLinejoin="round" />
                  <polyline points={pts} fill="none" stroke={PALETTE.road} strokeWidth={12 * k} strokeLinecap="round" strokeLinejoin="round" />
                  <polyline points={pts} fill="none" stroke="#2b3a50" strokeWidth={0.8 * k} strokeDasharray={`${8 * k} ${8 * k}`} />
                  <text x={r.points[0][0]} y={Y(r.points[0][1]) - 12 * k} fontSize={9.5 * k} fill="#6c829c" fontWeight={500}>{r.name}</text>
                </g>
              );
            })}
            {network.landmarks.map((l) => (
              <g key={l.name}>
                <rect x={l.x - 4 * k} y={Y(l.y) - 4 * k} width={8 * k} height={8 * k} rx={2 * k} transform={`rotate(45 ${l.x} ${Y(l.y)})`} fill="#0f1a2b" stroke="#8aa0b8" strokeWidth={1.2 * k} />
                {(zoomedIn || ALWAYS_LABELLED.has(l.name)) && (
                  <text x={l.x + 8 * k} y={Y(l.y) + 3.5 * k} fontSize={9.5 * k} fill="#a6b5c7" stroke="#060b13" strokeWidth={3 * k} paintOrder="stroke">{l.name}</text>
                )}
              </g>
            ))}
          </g>
        )}

        {/* ---------- cluster areas (under the network) ---------- */}
        {layers.clusters && findings.map((f) => {
          const active = sel?.cluster_id === f.cluster_id;
          return (
            <g key={`area-${f.cluster_id}`} data-hit role="button" tabIndex={0} aria-label={`Cluster ${f.cluster_id} with ${f.report_ids.length} reports`}
              style={{ cursor: "pointer" }} onClick={() => onSelectCluster?.(f.cluster_id)} onKeyDown={keyActivate(() => onSelectCluster?.(f.cluster_id))}>
              <circle cx={f.centroid_x} cy={Y(f.centroid_y)} r={f.radius_m + 60} fill={PALETTE.cluster} fillOpacity={active ? 0.08 : 0.04}
                stroke={PALETTE.cluster} strokeOpacity={active ? 0.9 : 0.45} strokeWidth={(active ? 1.8 : 1.2) * k} strokeDasharray={`${7 * k} ${5 * k}`} />
              {!active && (
                <g transform={`translate(${f.centroid_x},${Y(f.centroid_y) - f.radius_m - 60})`}>
                  <rect x={-34 * k} y={-10 * k} width={68 * k} height={17 * k} rx={8.5 * k} fill="#2a1f0a" stroke={PALETTE.cluster} strokeWidth={k} />
                  <text textAnchor="middle" y={2.5 * k} fontSize={9.5 * k} fontWeight={600} fill="#fcd369">{f.cluster_id} · {f.report_ids.length} rpt</text>
                </g>
              )}
            </g>
          );
        })}

        {/* ---------- underground drainage network ---------- */}
        {layers.network && (
          <g>
            {sel && paths.upstreamNodes.size > 0 && network.edges.filter((e) => paths.upstreamEdges.has(e.id) || e.id === candidateEdge).map((e) => {
              const a = nodeById.get(e.from_node_id)!;
              const b = nodeById.get(e.to_node_id)!;
              return <line key={`halo-${e.id}`} x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke={e.id === candidateEdge ? PALETTE.candidate : PALETTE.upstream} strokeWidth={14 * k} opacity={0.16} strokeLinecap="round" />;
            })}
            {network.edges.map((e) => {
              const a = nodeById.get(e.from_node_id);
              const b = nodeById.get(e.to_node_id);
              if (!a || !b) return null;
              const isCand = candidateEdge === e.id;
              const isSel = selection.edgeId === e.id;
              const color = edgeColor(e);
              const w = 1.6 + (Math.min(e.capacity_lps, 350) / 350) * 2.6;
              const select = () => onSelectEdge?.(e.id);
              return (
                <g key={e.id}>
                  <line x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="#050a12" strokeWidth={(w + 2.4) * k} strokeLinecap="round" />
                  <line x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke={color} strokeWidth={(isCand || isSel ? w + 1.6 : w) * k} strokeLinecap="round" filter={isCand ? "url(#mm-glow)" : undefined} />
                  {layers.flow && !isCand && (
                    <line className="flow-dash" x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="#e0f7ff" strokeOpacity={0.55} strokeWidth={0.9 * k} style={{ strokeDasharray: `${4 * k} ${9 * k}` }} pointerEvents="none" />
                  )}
                  {arrow(e, a, b, color)}
                  {isSel && <line x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke={PALETTE.selected} strokeWidth={1.2 * k} strokeDasharray={`${3 * k} ${3 * k}`} pointerEvents="none" />}
                  <line data-hit role="button" tabIndex={0} aria-label={`Pipe ${e.id} from ${a.id} to ${b.id}, ${e.condition.replace("_", " ")}${isCand ? ", candidate restriction" : ""}`}
                    x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="transparent" strokeWidth={16 * k} style={{ cursor: "pointer" }} onClick={select} onKeyDown={keyActivate(select)} />
                  {(isSel || zoomedIn || paths.upstreamEdges.has(e.id) || paths.downstreamEdges.has(e.id)) && !isCand && (
                    <text x={(a.x + b.x) / 2} y={Y((a.y + b.y) / 2) - 8 * k} fontSize={9 * k} fontWeight={600} textAnchor="middle" fill="#cfe7f7" stroke="#060b13" strokeWidth={3 * k} paintOrder="stroke" pointerEvents="none">{e.id}</text>
                  )}
                </g>
              );
            })}

            {network.nodes.map((n) => {
              const isSel = selection.nodeId === n.id;
              const up = paths.upstreamNodes.has(n.id);
              const down = paths.downstreamNodes.has(n.id);
              const ring = up ? PALETTE.upstream : down ? PALETTE.downstream : null;
              const stroke = n.condition === "constrained" ? PALETTE.constrained : n.condition === "suspected_blocked" ? PALETTE.candidate : "#5fb6e0";
              const r = (n.node_type === "outfall" ? 7.5 : n.node_type === "junction" ? 5.8 : 4.8) * k;
              const select = () => onSelectNode?.(n.id);
              return (
                <g key={n.id} data-hit role="button" tabIndex={0} style={{ cursor: "pointer" }} aria-label={`${n.node_type} ${n.id} ${n.label}`} onClick={select} onKeyDown={keyActivate(select)}>
                  {ring && <circle cx={n.x} cy={Y(n.y)} r={r + 5 * k} fill="none" stroke={ring} strokeWidth={2 * k} opacity={0.9} />}
                  {n.node_type === "outfall" ? (
                    <rect x={n.x - r} y={Y(n.y) - r} width={r * 2} height={r * 2} rx={1.5 * k} fill="#0a2536" stroke={PALETTE.downstream} strokeWidth={2 * k} />
                  ) : n.node_type === "manhole" ? (
                    <rect x={n.x - r} y={Y(n.y) - r} width={r * 2} height={r * 2} rx={2 * k} fill="#0b1626" stroke={stroke} strokeWidth={2 * k} />
                  ) : (
                    <circle cx={n.x} cy={Y(n.y)} r={r} fill={n.node_type === "inlet" ? "#0b1626" : stroke} stroke={stroke} strokeWidth={2 * k} />
                  )}
                  {isSel && <circle cx={n.x} cy={Y(n.y)} r={r + 8 * k} fill="none" stroke={PALETTE.selected} strokeWidth={1.4 * k} />}
                  <text x={n.x} y={Y(n.y) + r + 11 * k} textAnchor="middle" fontSize={9 * k} fill="#8fa6bf" stroke="#060b13" strokeWidth={3 * k} paintOrder="stroke" pointerEvents="none">{n.id}</text>
                </g>
              );
            })}

            {/* Candidate restriction marker (only once analysis has produced one). */}
            {candEdgeObj && (() => {
              const a = nodeById.get(candEdgeObj.from_node_id)!;
              const b = nodeById.get(candEdgeObj.to_node_id)!;
              const mx = (a.x + b.x) / 2;
              const my = Y((a.y + b.y) / 2);
              const s = 9 * k;
              const select = () => onSelectEdge?.(candEdgeObj.id);
              return (
                <g data-hit role="button" tabIndex={0} aria-label={`Candidate restriction on pipe ${candEdgeObj.id}`} onClick={select} onKeyDown={keyActivate(select)} style={{ cursor: "pointer" }}>
                  <circle className="pulse-soft" cx={mx} cy={my} r={s * 2.2} fill={PALETTE.candidate} opacity={0.18} />
                  <rect x={mx - s} y={my - s} width={s * 2} height={s * 2} transform={`rotate(45 ${mx} ${my})`} fill="#2d0f14" stroke={PALETTE.candidate} strokeWidth={2 * k} />
                  <text x={mx} y={my + 3.6 * k} textAnchor="middle" fontSize={11 * k} fontWeight={800} fill="#fca5a5">!</text>
                  <g transform={`translate(${mx},${my - s * 2.7})`}>
                    <rect x={-46 * k} y={-10 * k} width={92 * k} height={17 * k} rx={4 * k} fill="#2d0f14" stroke={PALETTE.candidate} strokeWidth={k} />
                    <text textAnchor="middle" y={2.6 * k} fontSize={9.5 * k} fontWeight={700} fill="#fca5a5">{candEdgeObj.id} · candidate</text>
                  </g>
                </g>
              );
            })()}
          </g>
        )}

        {/* Report -> node snapping (replay) */}
        {layers.reports && snapLines?.map((s) => {
          const r = reportById.get(s.report_id);
          const n = s.node_id ? nodeById.get(s.node_id) : undefined;
          if (!r || r.x === null || r.y === null || !n) return null;
          return <line key={`snap-${s.report_id}`} x1={r.x} y1={Y(r.y)} x2={n.x} y2={Y(n.y)} stroke="#8aa0b8" strokeWidth={k} strokeDasharray={`${2 * k} ${3 * k}`} opacity={0.7} pointerEvents="none" />;
        })}

        {/* Why reports were linked */}
        {layers.reports && drawLinks.map((l) => {
          const a = reportById.get(l.report_a);
          const b = reportById.get(l.report_b);
          if (!a || !b || a.x === null || b.x === null || a.y === null || b.y === null) return null;
          return <line key={`ln-${l.report_a}-${l.report_b}`} className="fade-up" x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke={PALETTE.cluster} strokeWidth={1.3 * k} strokeOpacity={0.75} pointerEvents="none" />;
        })}

        {layers.reports && located.map((r) => {
          const isSel = selection.reportId === r.id;
          const inSel = inFinding.has(r.id);
          const rad = (5.5 + r.severity * 0.9) * k;
          const select = () => onSelectReport?.(r.id);
          const color = severityColor(r.severity);
          return (
            <g key={r.id} data-hit role="button" tabIndex={0} style={{ cursor: "pointer" }}
              aria-label={`Report ${r.id}, ${CATEGORY_LABELS[r.category]}, severity ${r.severity}`} onClick={select} onKeyDown={keyActivate(select)}>
              {freshReportId === r.id && <circle className="ping-once" cx={r.x!} cy={Y(r.y!)} r={rad * 1.6} fill="none" stroke={color} strokeWidth={2 * k} />}
              {(isSel || inSel) && <circle cx={r.x!} cy={Y(r.y!)} r={rad + 4.5 * k} fill="none" stroke={isSel ? PALETTE.selected : PALETTE.cluster} strokeWidth={1.6 * k} />}
              <circle cx={r.x!} cy={Y(r.y!)} r={rad} fill={color} fillOpacity={0.92} stroke="#060b13" strokeWidth={1.5 * k} />
              <text x={r.x!} y={Y(r.y!) + 3.2 * k} textAnchor="middle" fontSize={8.5 * k} fontWeight={800} fill="#060b13" pointerEvents="none">{CATEGORY_GLYPH[r.category]}</text>
              {(isSel || freshReportId === r.id) && (
                <text x={r.x! + rad + 4 * k} y={Y(r.y!) - rad} fontSize={9.5 * k} fontWeight={700} fill="#e6edf5" stroke="#060b13" strokeWidth={3 * k} paintOrder="stroke" pointerEvents="none">{r.id}</text>
              )}
            </g>
          );
        })}

        {inspection && (
          <g pointerEvents="none" aria-label={`Inspection area: ${inspection.label}`}>
            <circle cx={inspection.x} cy={Y(inspection.y)} r={34 * k} fill="none" stroke="#e6edf5" strokeWidth={1.4 * k} strokeDasharray={`${3 * k} ${4 * k}`} />
            {[0, 90, 180, 270].map((deg) => (
              <line key={deg} x1={inspection.x} y1={Y(inspection.y) - 28 * k} x2={inspection.x} y2={Y(inspection.y) - 40 * k} stroke="#e6edf5" strokeWidth={1.6 * k} transform={`rotate(${deg} ${inspection.x} ${Y(inspection.y)})`} />
            ))}
            <text x={inspection.x} y={Y(inspection.y) + 50 * k} textAnchor="middle" fontSize={9.5 * k} fontWeight={600} fill="#e6edf5" stroke="#060b13" strokeWidth={3 * k} paintOrder="stroke">{inspection.label}</text>
          </g>
        )}

        {picked && (
          <g aria-label="Selected location" pointerEvents="none">
            <circle cx={picked.x} cy={Y(picked.y)} r={13 * k} fill="none" stroke="#7dd3fc" strokeWidth={2.5 * k} />
            <line x1={picked.x - 20 * k} x2={picked.x + 20 * k} y1={Y(picked.y)} y2={Y(picked.y)} stroke="#7dd3fc" strokeWidth={1.5 * k} />
            <line y1={Y(picked.y) - 20 * k} y2={Y(picked.y) + 20 * k} x1={picked.x} x2={picked.x} stroke="#7dd3fc" strokeWidth={1.5 * k} />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-attn-500/50 bg-attn-50/90 px-2 py-0.5 text-[11px] font-semibold text-attn-700 backdrop-blur">SIMULATED · {network.area_name}</span>
        {overlay}
      </div>
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <button type="button" className="btn-secondary btn-sm" aria-label="Zoom in" onClick={() => zoom(1 / 1.3)}><Plus size={14} aria-hidden /></button>
        <button type="button" className="btn-secondary btn-sm" aria-label="Zoom out" onClick={() => zoom(1.3)}><Minus size={14} aria-hidden /></button>
        <button type="button" className="btn-secondary btn-sm" aria-label="Reset map to fit" title="Reset to fit" onClick={() => setVb(fit)}><Maximize2 size={14} aria-hidden /></button>
        {showLayerControls && (
          <button type="button" className="btn-secondary btn-sm" aria-label="Map layers" aria-expanded={layerMenu} aria-controls="map-layers" onClick={() => setLayerMenu((v) => !v)}><Layers size={14} aria-hidden /></button>
        )}
      </div>
      {showLayerControls && layerMenu && (
        <fieldset id="map-layers" className="fade-up absolute right-12 top-3 w-48 space-y-1.5 rounded-lg border border-surface-line bg-surface/95 p-3 text-xs shadow-panel backdrop-blur">
          <legend className="kicker mb-1">Map layers</legend>
          {(Object.keys(LAYER_LABELS) as (keyof MapLayers)[]).map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-3.5 w-3.5 accent-sky-500" checked={layers[key]} onChange={(e) => setLayers((l) => ({ ...l, [key]: e.target.checked }))} />
              {LAYER_LABELS[key]}
            </label>
          ))}
        </fieldset>
      )}
      <MapLegend pickMode={pickMode} />
    </div>
  );
}
