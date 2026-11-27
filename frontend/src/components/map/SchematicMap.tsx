import { Minus, Plus, Maximize2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from "react";
import type { Selection } from "../../app/AppContext";
import type { Finding, Network, NetworkEdge, NetworkNode, Report } from "../../types/api";
import { CATEGORY_LABELS, severityColor } from "../../utils/formatters";
import { flipY, polygonHull } from "../../utils/mapCoordinates";
import { MapLegend } from "./MapLegend";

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
  height?: number;
  showFlow?: boolean;
}

interface ViewBox { x: number; y: number; w: number; h: number }
const CATEGORY_GLYPH: Record<string, string> = { waterlogging: "W", blocked_inlet: "B", overflow: "O", slow_drainage: "S", other: "?" };
const CATCHMENT_FILL: Record<string, string> = { A: "#e0f2fe", B: "#ecfccb", C: "#fae8ff", T: "#f1f5f9" };
const NODE_COLOR = { normal: "#0e8fc4", constrained: "#d98300", suspected_blocked: "#d13b3b" } as const;

const keyActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fn();
  }
};

export function SchematicMap({
  network, reports = [], findings = [], selection = {}, onSelectReport, onSelectCluster, onSelectNode, onSelectEdge,
  onClearSelection, pickMode = false, picked, onPick, className = "", height = 460, showFlow = true,
}: Props) {
  const { bounds } = network;
  const fit = useMemo<ViewBox>(
    () => ({ x: bounds.min_x, y: bounds.min_y, w: bounds.max_x - bounds.min_x, h: bounds.max_y - bounds.min_y }),
    [bounds],
  );
  const [vb, setVb] = useState<ViewBox>(fit);
  const [width, setWidth] = useState(800);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ px: number; py: number; vb: ViewBox; moved: boolean } | null>(null);

  useEffect(() => setVb(fit), [fit]);
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 800));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const k = vb.w / Math.max(width, 200); // map metres per screen pixel
  const nodeById = useMemo(() => new Map(network.nodes.map((n) => [n.id, n])), [network.nodes]);
  const sel = findings.find((f) => f.cluster_id === selection.clusterId);
  const catchment = new Set(sel?.upstream_catchment_node_ids ?? []);
  const candidateEdge = sel?.candidate_edge_id ?? null;
  const matchedReports = new Set(sel?.report_ids ?? []);
  const Y = (y: number) => flipY(y, bounds);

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
    // A click on empty map: place a point (pick mode) or clear the selection.
    const target = e.target as Element;
    if (target.closest("[data-hit]")) return;
    if (pickMode && onPick) {
      const p = toMap(e.clientX, e.clientY);
      if (p) onPick(Math.round(p.x), Math.round(p.y));
    } else onClearSelection?.();
  };

  const arrow = (e: NetworkEdge, a: NetworkNode, b: NetworkNode, color: string) => {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI; // svg y is flipped
    const s = 7 * k;
    return (
      <polygon
        key={`ah-${e.id}`}
        points={`${s},0 ${-s},${-s * 0.7} ${-s},${s * 0.7}`}
        transform={`translate(${mx},${Y(my)}) rotate(${-ang})`}
        fill={color}
      />
    );
  };

  const catchmentHulls = network.catchments.map((c) => {
    const pts = c.node_ids.map((id) => nodeById.get(id)).filter(Boolean).map((n) => [n!.x, n!.y] as [number, number]);
    if (pts.length < 2) return null;
    // Pad the hull by sampling a ring of offsets around every node.
    const padded = pts.flatMap(([x, y]) => [[x - 70, y - 70], [x + 70, y - 70], [x + 70, y + 70], [x - 70, y + 70]] as [number, number][]);
    const hull = polygonHull(padded);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = Math.min(...hull.map((p) => p[1])); // label sits just under the hull, clear of the nodes
    return { id: c.id, name: c.name, d: hull.map(([x, y]) => `${x},${Y(y)}`).join(" "), cx, cy };
  });

  const gridLines: number[] = [];
  for (let gx = Math.ceil(bounds.min_x / 100) * 100; gx <= bounds.max_x; gx += 100) gridLines.push(gx);
  const gridLinesY: number[] = [];
  for (let gy = Math.ceil(bounds.min_y / 100) * 100; gy <= bounds.max_y; gy += 100) gridLinesY.push(gy);

  const located = reports.filter((r) => r.x !== null && r.y !== null);

  return (
    <div className={`relative overflow-hidden rounded-xl border border-surface-line bg-white ${className}`}>
      <svg
        ref={svgRef}
        role="img"
        aria-label={`Schematic map of the simulated drainage network with ${located.length} located reports`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ height, width: "100%", touchAction: "none", cursor: pickMode ? "crosshair" : drag.current ? "grabbing" : "grab" }}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => (drag.current = null)}
      >
        <rect x={bounds.min_x - 500} y={bounds.min_y - 500} width={fit.w + 1000} height={fit.h + 1000} fill="#f8fafc" />
        {gridLines.map((gx) => (
          <line key={`gx${gx}`} x1={gx} x2={gx} y1={bounds.min_y} y2={bounds.max_y} stroke="#e8eef3" strokeWidth={k} />
        ))}
        {gridLinesY.map((gy) => (
          <line key={`gy${gy}`} x1={bounds.min_x} x2={bounds.max_x} y1={Y(gy)} y2={Y(gy)} stroke="#e8eef3" strokeWidth={k} />
        ))}

        {catchmentHulls.map(
          (h) =>
            h && (
              <g key={h.id}>
                <polygon points={h.d} fill={CATCHMENT_FILL[h.id] ?? "#f1f5f9"} opacity={0.55} stroke="#cbd5e1" strokeWidth={k} strokeDasharray={`${4 * k} ${4 * k}`} />
                <text x={h.cx} y={Y(h.cy) + 14 * k} textAnchor="middle" fontSize={11 * k} fill="#64788c">
                  {h.name}
                </text>
              </g>
            ),
        )}

        {network.roads.map((r) => (
          <g key={r.name} aria-hidden>
            <polyline points={r.points.map(([x, y]) => `${x},${Y(y)}`).join(" ")} fill="none" stroke="#cbd5e1" strokeWidth={9 * k} strokeLinecap="round" strokeLinejoin="round" />
            <text x={r.points[0][0]} y={Y(r.points[0][1]) - 10 * k} fontSize={10 * k} fill="#94a3b8">{r.name}</text>
          </g>
        ))}

        {/* Upstream catchment (potential backwater) of the selected finding */}
        {sel &&
          network.edges
            .filter((e) => catchment.has(e.from_node_id) && (catchment.has(e.to_node_id) || e.id === candidateEdge))
            .map((e) => {
              const a = nodeById.get(e.from_node_id)!;
              const b = nodeById.get(e.to_node_id)!;
              return <line key={`c-${e.id}`} x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="#f5b942" strokeWidth={11 * k} opacity={0.45} strokeLinecap="round" />;
            })}

        {network.edges.map((e) => {
          const a = nodeById.get(e.from_node_id);
          const b = nodeById.get(e.to_node_id);
          if (!a || !b) return null;
          const isCand = candidateEdge === e.id;
          const isSel = selection.edgeId === e.id;
          const color = isCand || e.condition === "suspected_blocked" ? "#d13b3b" : e.condition === "constrained" ? "#d98300" : "#0e8fc4";
          const select = () => onSelectEdge?.(e.id);
          return (
            <g key={e.id}>
              <line x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke={color} strokeWidth={(isCand || isSel ? 5 : 3) * k} strokeLinecap="round" />
              {showFlow && !isCand && e.condition !== "suspected_blocked" && (
                <line className="flow-dash" x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="#ffffff" strokeOpacity={0.85} strokeWidth={1.4 * k} style={{ strokeDasharray: `${5 * k} ${7 * k}` }} />
              )}
              {arrow(e, a, b, color)}
              {isSel && <line x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="#0f1f2e" strokeWidth={1.5 * k} strokeDasharray={`${3 * k} ${3 * k}`} />}
              <line
                data-hit
                role="button"
                tabIndex={0}
                aria-label={`Pipe ${e.id} from ${a.id} to ${b.id}, ${e.condition.replace("_", " ")}`}
                x1={a.x} y1={Y(a.y)} x2={b.x} y2={Y(b.y)} stroke="transparent" strokeWidth={16 * k}
                style={{ cursor: "pointer" }} onClick={select} onKeyDown={keyActivate(select)}
              />
              {(isCand || isSel) && (
                <text x={(a.x + b.x) / 2} y={Y((a.y + b.y) / 2) - 9 * k} fontSize={11 * k} fontWeight={700} textAnchor="middle" fill="#0f1f2e" stroke="#fff" strokeWidth={3 * k} paintOrder="stroke">
                  {e.id}
                </text>
              )}
            </g>
          );
        })}

        {sel && sel.radius_m >= 0 && (
          <circle cx={sel.centroid_x} cy={Y(sel.centroid_y)} r={sel.radius_m + 55} fill="#d98300" fillOpacity={0.06} stroke="#d98300" strokeWidth={2 * k} strokeDasharray={`${6 * k} ${4 * k}`} />
        )}
        {findings.filter((f) => f.cluster_id !== selection.clusterId).map((f) => (
          <g key={f.cluster_id} data-hit role="button" tabIndex={0} aria-label={`Cluster ${f.cluster_id} with ${f.report_ids.length} reports`}
            style={{ cursor: "pointer" }} onClick={() => onSelectCluster?.(f.cluster_id)} onKeyDown={keyActivate(() => onSelectCluster?.(f.cluster_id))}>
            <circle cx={f.centroid_x} cy={Y(f.centroid_y)} r={f.radius_m + 55} fill="#d98300" fillOpacity={0.05} stroke="#d98300" strokeWidth={1.5 * k} strokeDasharray={`${6 * k} ${4 * k}`} />
            <g transform={`translate(${f.centroid_x},${Y(f.centroid_y) - f.radius_m - 55})`}>
              <rect x={-30 * k} y={-10 * k} width={60 * k} height={16 * k} rx={8 * k} fill="#fff7e6" stroke="#d98300" strokeWidth={k} />
              <text textAnchor="middle" y={2 * k} fontSize={10 * k} fontWeight={600} fill="#8a5300">{f.cluster_id} · {f.report_ids.length}</text>
            </g>
          </g>
        ))}

        {network.nodes.map((n) => {
          const inCatch = catchment.has(n.id);
          const isSel = selection.nodeId === n.id;
          const color = NODE_COLOR[n.condition];
          const r = (n.node_type === "outfall" ? 9 : n.node_type === "junction" ? 7 : 6) * k;
          const select = () => onSelectNode?.(n.id);
          return (
            <g key={n.id} data-hit role="button" tabIndex={0} style={{ cursor: "pointer" }}
              aria-label={`${n.node_type} ${n.id} ${n.label}`} onClick={select} onKeyDown={keyActivate(select)}>
              {inCatch && <circle cx={n.x} cy={Y(n.y)} r={r + 7 * k} fill="none" stroke="#f5b942" strokeWidth={3 * k} />}
              {n.node_type === "outfall" ? (
                <rect x={n.x - r} y={Y(n.y) - r} width={r * 2} height={r * 2} fill="#0b3a52" stroke="#fff" strokeWidth={1.5 * k} />
              ) : n.node_type === "manhole" ? (
                <rect x={n.x - r} y={Y(n.y) - r} width={r * 2} height={r * 2} rx={2 * k} fill="#fff" stroke={color} strokeWidth={2.5 * k} />
              ) : (
                <circle cx={n.x} cy={Y(n.y)} r={r} fill={n.node_type === "inlet" ? "#fff" : color} stroke={color} strokeWidth={2.5 * k} />
              )}
              {isSel && <circle cx={n.x} cy={Y(n.y)} r={r + 4 * k} fill="none" stroke="#0f1f2e" strokeWidth={1.5 * k} />}
              <text x={n.x} y={Y(n.y) + r + 12 * k} textAnchor="middle" fontSize={10 * k} fill="#3b4f63" stroke="#fff" strokeWidth={3 * k} paintOrder="stroke">
                {n.id}
              </text>
            </g>
          );
        })}

        {located.map((r) => {
          const isSel = selection.reportId === r.id;
          const inSel = matchedReports.has(r.id);
          const rad = (8 + r.severity) * k;
          const select = () => onSelectReport?.(r.id);
          return (
            <g key={r.id} data-hit role="button" tabIndex={0} style={{ cursor: "pointer" }}
              aria-label={`Report ${r.id}, ${CATEGORY_LABELS[r.category]}, severity ${r.severity}`} onClick={select} onKeyDown={keyActivate(select)}>
              {(isSel || inSel) && <circle cx={r.x!} cy={Y(r.y!)} r={rad + 5 * k} fill="none" stroke={isSel ? "#0f1f2e" : "#d98300"} strokeWidth={2 * k} />}
              <circle cx={r.x!} cy={Y(r.y!)} r={rad} fill={severityColor(r.severity)} fillOpacity={0.88} stroke="#fff" strokeWidth={1.5 * k} />
              <text x={r.x!} y={Y(r.y!) + 3.5 * k} textAnchor="middle" fontSize={10 * k} fontWeight={700} fill="#fff" pointerEvents="none">
                {CATEGORY_GLYPH[r.category]}
              </text>
            </g>
          );
        })}

        {picked && (
          <g aria-label="Selected location" pointerEvents="none">
            <circle cx={picked.x} cy={Y(picked.y)} r={13 * k} fill="none" stroke="#0f1f2e" strokeWidth={2.5 * k} />
            <line x1={picked.x - 20 * k} x2={picked.x + 20 * k} y1={Y(picked.y)} y2={Y(picked.y)} stroke="#0f1f2e" strokeWidth={1.5 * k} />
            <line y1={Y(picked.y) - 20 * k} y2={Y(picked.y) + 20 * k} x1={picked.x} x2={picked.x} stroke="#0f1f2e" strokeWidth={1.5 * k} />
          </g>
        )}
      </svg>

      <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-attn-500/50 bg-attn-50 px-2 py-0.5 text-xs font-semibold text-attn-700">
        SIMULATED DATA · {network.area_name}
      </span>
      <div className="absolute right-3 top-3 flex flex-col gap-1">
        <button type="button" className="btn-secondary btn-sm" aria-label="Zoom in" onClick={() => zoom(1 / 1.3)}><Plus size={14} aria-hidden /></button>
        <button type="button" className="btn-secondary btn-sm" aria-label="Zoom out" onClick={() => zoom(1.3)}><Minus size={14} aria-hidden /></button>
        <button type="button" className="btn-secondary btn-sm" aria-label="Reset map to fit" title="Reset to fit" onClick={() => setVb(fit)}><Maximize2 size={14} aria-hidden /></button>
      </div>
      <MapLegend pickMode={pickMode} />
    </div>
  );
}
