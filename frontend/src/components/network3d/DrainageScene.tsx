import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Finding, Network, Report } from "../../types/api";
import { severityColor } from "../../utils/formatters";
import { DrainageNode } from "./DrainageNode";
import { FlowParticles } from "./FlowParticles";
import { PipeSegment } from "./PipeSegment";
import { COLORS, buildSceneModel } from "./sceneModel";
import { SurfaceLayer } from "./SurfaceLayer";

export interface SceneToggles {
  surface: boolean;
  underground: boolean;
  showReports: boolean;
  showCatchment: boolean;
  showDownstream: boolean;
  showFlow: boolean;
  paused: boolean;
}

export const DEFAULT_TOGGLES: SceneToggles = {
  surface: true, underground: true, showReports: true, showCatchment: true, showDownstream: true, showFlow: true, paused: false,
};

interface Props {
  network: Network;
  finding?: Finding | null;
  reports: Report[];
  selectedNodeId?: string;
  selectedEdgeId?: string;
  selectedReportId?: string;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClear: () => void;
  toggles: SceneToggles;
  /** Bump to re-focus the camera on `focus`; bump `resetToken` to restore the default view. */
  focusToken: number;
  resetToken: number;
  focus?: THREE.Vector3;
}

const HOME_POS = new THREE.Vector3(0.5, 8.2, 11.5);
const HOME_TARGET = new THREE.Vector3(0, -0.5, 0.4);

/** Eases the camera toward a target for ~1.4 s whenever a focus/reset token changes. */
function CameraRig({ focusToken, resetToken, focus, controls }: { focusToken: number; resetToken: number; focus?: THREE.Vector3; controls: React.RefObject<OrbitControlsImpl> }) {
  const { camera } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; until: number } | null>(null);

  useEffect(() => {
    if (resetToken > 0) goal.current = { pos: HOME_POS.clone(), target: HOME_TARGET.clone(), until: performance.now() + 1400 };
  }, [resetToken]);
  useEffect(() => {
    if (focusToken > 0 && focus) {
      const target = focus.clone();
      goal.current = { pos: target.clone().add(new THREE.Vector3(3.0, 4.0, 5.4)), target, until: performance.now() + 1400 };
    }
  }, [focusToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    camera.position.lerp(g.pos, 0.08);
    c.target.lerp(g.target, 0.08);
    c.update();
    if (performance.now() > g.until) goal.current = null;
  });
  return null;
}

/** ILLUSTRATIVE ponding above upstream inlets that have reports. Not a flood prediction. */
function Ponding({ points }: { points: THREE.Vector3[] }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    group.current?.children.forEach((m, i) => {
      const s = 1 + Math.sin(clock.elapsedTime * 1.2 + i) * 0.06;
      m.scale.set(s, 1, s);
    });
  });
  if (points.length === 0) return null;
  return (
    <group>
      <group ref={group}>
        {points.map((p, i) => (
          <mesh key={i} position={[p.x, 0.02, p.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <circleGeometry args={[0.42, 40]} />
            <meshStandardMaterial color="#1c6e9e" emissive="#0f4c70" emissiveIntensity={0.6} transparent opacity={0.5} depthWrite={false} />
          </mesh>
        ))}
      </group>
      <Html position={[points[0].x, 0.65, points[0].z]} center distanceFactor={8} style={{ pointerEvents: "none" }} zIndexRange={[15, 0]}>
        <div className="whitespace-nowrap rounded border border-amber-300/40 bg-[#291e0a]/90 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">Illustrative ponding · not a flood prediction</div>
      </Html>
    </group>
  );
}

export function DrainageScene({ network, finding, reports, selectedNodeId, selectedEdgeId, selectedReportId, onSelectNode, onSelectEdge, onClear, toggles, focusToken, resetToken, focus }: Props) {
  const model = useMemo(
    () => buildSceneModel(network, finding, { upstream: toggles.showCatchment, downstream: toggles.showDownstream }),
    [network, finding, toggles.showCatchment, toggles.showDownstream],
  );
  const controls = useRef<OrbitControlsImpl>(null);
  const reportCountByNode = useMemo(() => new Map(network.nodes.map((n) => [n.id, n.report_ids.length])), [network.nodes]);
  const highlight = new Set(finding?.report_ids ?? []);
  const hasFinding = Boolean(finding?.candidate_edge_id || finding?.candidate_node_id);

  const ponding = useMemo(() => {
    if (!finding || !toggles.showCatchment || !toggles.surface) return [];
    const supporting = new Set(finding.supporting_node_ids.length ? finding.supporting_node_ids : finding.matched_node_ids);
    return model.nodes.filter((n) => n.cls === "upstream" && supporting.has(n.node.id)).map((n) => new THREE.Vector3(n.pos.x, 0, n.pos.z));
  }, [finding, model, toggles.showCatchment, toggles.surface]);

  const candidate = model.edges.find((e) => e.isCandidate);

  return (
    <Canvas camera={{ position: HOME_POS.toArray(), fov: 42, near: 0.1, far: 120 }} dpr={[1, 1.75]} onPointerMissed={onClear}
      gl={{ antialias: true, powerPreference: "high-performance" }} aria-label="Interactive 3D view of the simulated drainage network">
      <color attach="background" args={["#060b13"]} />
      <fog attach="fog" args={["#060b13", 18, 40]} />
      <hemisphereLight args={["#b5d6ee", "#0a1220", 0.95]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[6, 11, 7]} intensity={1.5} color="#e6f0ff" />
      <directionalLight position={[-7, 4, -6]} intensity={0.35} color="#38bdf8" />
      {candidate && <pointLight position={candidate.a.clone().add(candidate.b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.4, 0))} color={COLORS.candidate} intensity={2.2} distance={3.2} />}

      {toggles.surface && <SurfaceLayer network={network} model={model} cutaway={toggles.underground} />}
      {toggles.underground && (
        <group>
          {/* Depth reference grid below street level */}
          <gridHelper args={[Math.max(model.extent.w, model.extent.d) + 4, 28, "#173049", "#0e1d30"]} position={[0, -1.65, 0]} />
          {model.edges.map((item) => (
            <PipeSegment key={item.edge.id} item={item} selected={selectedEdgeId === item.edge.id} onSelect={onSelectEdge}
              dimmed={hasFinding && item.cls === "normal" && selectedEdgeId !== item.edge.id} />
          ))}
          {model.nodes.map((item) => (
            <DrainageNode key={item.node.id} item={item} selected={selectedNodeId === item.node.id} reportCount={reportCountByNode.get(item.node.id) ?? 0}
              onSelect={onSelectNode} showShafts={toggles.surface} />
          ))}
          {toggles.showFlow && <FlowParticles edges={model.edges} paused={toggles.paused} />}
        </group>
      )}
      <Ponding points={ponding} />

      {toggles.showReports &&
        reports.filter((r) => r.x !== null && r.y !== null).map((r) => {
          const p = model.worldOf(r.x as number, r.y as number, 0);
          const inFinding = highlight.has(r.id);
          const color = severityColor(r.severity);
          return (
            <group key={r.id} position={[p.x, 0, p.z]}>
              <mesh position={[0, 0.35, 0]} raycast={() => null}>
                <cylinderGeometry args={[0.008, 0.008, 0.7, 6]} />
                <meshBasicMaterial color={color} transparent opacity={0.6} />
              </mesh>
              <mesh position={[0, 0.72, 0]} raycast={() => null}>
                <sphereGeometry args={[0.06 + r.severity * 0.012, 16, 12]} />
                <meshStandardMaterial color={color} emissive={color} emissiveIntensity={inFinding ? 1.1 : 0.35} />
              </mesh>
              {(inFinding || selectedReportId === r.id) && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} raycast={() => null}>
                  <ringGeometry args={selectedReportId === r.id ? [0.24, 0.29, 32] : [0.16, 0.2, 28]} />
                  <meshBasicMaterial color={selectedReportId === r.id ? COLORS.selected : COLORS.upstream} side={THREE.DoubleSide} />
                </mesh>
              )}
              {selectedReportId === r.id && (
                <Html position={[0, 1.0, 0]} center distanceFactor={7} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
                  <div className="whitespace-nowrap rounded-md border border-slate-400/60 bg-[#0f1724]/95 px-2 py-1 text-[11px] font-semibold text-slate-100 shadow-lg">{r.id} · {r.location_label || "report location"}</div>
                </Html>
              )}
            </group>
          );
        })}

      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={2} maxDistance={30} maxPolarAngle={Math.PI * 0.62} target={HOME_TARGET.toArray()} />
      <CameraRig focusToken={focusToken} resetToken={resetToken} focus={focus} controls={controls} />
    </Canvas>
  );
}

/** Catches WebGL/runtime failures so the same data stays available in the 2D and table views. */
export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("3D scene failed", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
