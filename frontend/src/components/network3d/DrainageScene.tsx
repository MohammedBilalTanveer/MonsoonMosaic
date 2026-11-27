import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Finding, Network, Report } from "../../types/api";
import { severityColor } from "../../utils/formatters";
import { DrainageNode } from "./DrainageNode";
import { FlowParticles } from "./FlowParticles";
import { PipeSegment } from "./PipeSegment";
import { COLORS, buildSceneModel } from "./sceneModel";

export interface SceneToggles {
  showReports: boolean;
  showCatchment: boolean;
  showFlow: boolean;
  paused: boolean;
}

interface Props {
  network: Network;
  finding?: Finding;
  reports: Report[];
  selectedNodeId?: string;
  selectedEdgeId?: string;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClear: () => void;
  toggles: SceneToggles;
  /** Bump to re-focus the camera on `focus`; bump `resetToken` to restore the default view. */
  focusToken: number;
  resetToken: number;
  focus?: THREE.Vector3;
}

const HOME_POS = new THREE.Vector3(0, 10.5, 12.5);
const HOME_TARGET = new THREE.Vector3(0, -0.6, 0);

/** Eases the camera toward a target for ~1.2 s whenever a focus/reset token changes. */
function CameraRig({ focusToken, resetToken, focus, controls }: { focusToken: number; resetToken: number; focus?: THREE.Vector3; controls: React.RefObject<OrbitControlsImpl> }) {
  const { camera } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; until: number } | null>(null);

  useEffect(() => {
    if (resetToken > 0) goal.current = { pos: HOME_POS.clone(), target: HOME_TARGET.clone(), until: performance.now() + 1200 };
  }, [resetToken]);
  useEffect(() => {
    if (focusToken > 0 && focus) {
      const target = focus.clone();
      goal.current = { pos: target.clone().add(new THREE.Vector3(3.6, 4.6, 6.4)), target, until: performance.now() + 1200 };
    }
  }, [focusToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    camera.position.lerp(g.pos, 0.09);
    c.target.lerp(g.target, 0.09);
    c.update();
    if (performance.now() > g.until) goal.current = null;
  });
  return null;
}

export function DrainageScene({ network, finding, reports, selectedNodeId, selectedEdgeId, onSelectNode, onSelectEdge, onClear, toggles, focusToken, resetToken, focus }: Props) {
  const model = useMemo(() => buildSceneModel(network, toggles.showCatchment ? finding : finding && { ...finding, upstream_catchment_node_ids: [] }), [network, finding, toggles.showCatchment]);
  const controls = useRef<OrbitControlsImpl>(null);
  const reportCountByNode = useMemo(() => new Map(network.nodes.map((n) => [n.id, n.report_ids.length])), [network.nodes]);
  const highlight = new Set(finding?.report_ids ?? []);

  return (
    <Canvas camera={{ position: HOME_POS.toArray(), fov: 45, near: 0.1, far: 120 }} dpr={[1, 1.6]} onPointerMissed={onClear}
      gl={{ antialias: true, powerPreference: "low-power" }} aria-label="Interactive 3D view of the simulated drainage network">
      <color attach="background" args={["#10283b"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[6, 12, 8]} intensity={1.1} />

      {/* Street level: translucent so the underground network stays visible (cutaway). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[model.extent.w + 3, model.extent.d + 3]} />
        <meshStandardMaterial color={COLORS.ground} transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <gridHelper args={[Math.max(model.extent.w, model.extent.d) + 3, 20, "#3b6a8a", "#244a66"]} position={[0, 0.001, 0]} />
      {network.roads.map((r) => (
        <Line key={r.name} points={r.points.map(([x, y]) => model.worldOf(x, y, 0))} color="#7aa3bd" lineWidth={2} transparent opacity={0.55} />
      ))}

      {model.edges.map((item) => (
        <PipeSegment key={item.edge.id} item={item} selected={selectedEdgeId === item.edge.id} showLabel={false} onSelect={onSelectEdge} />
      ))}
      {model.nodes.map((item) => (
        <DrainageNode key={item.node.id} item={item} selected={selectedNodeId === item.node.id} reportCount={reportCountByNode.get(item.node.id) ?? 0} onSelect={onSelectNode} />
      ))}

      {toggles.showFlow && <FlowParticles edges={model.edges} paused={toggles.paused} />}

      {toggles.showReports &&
        reports.filter((r) => r.x !== null && r.y !== null).map((r) => {
          const p = model.worldOf(r.x as number, r.y as number, 0);
          const inFinding = highlight.has(r.id);
          return (
            <group key={r.id} position={[p.x, 0.02, p.z]}>
              <mesh position={[0, 0.3, 0]}>
                <coneGeometry args={[0.12 + r.severity * 0.015, 0.4, 10]} />
                <meshStandardMaterial color={severityColor(r.severity)} emissive={severityColor(r.severity)} emissiveIntensity={inFinding ? 0.8 : 0.2} />
              </mesh>
              {inFinding && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
                  <ringGeometry args={[0.28, 0.34, 24]} />
                  <meshBasicMaterial color={COLORS.affected} side={THREE.DoubleSide} />
                </mesh>
              )}
            </group>
          );
        })}

      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={2.5} maxDistance={32} maxPolarAngle={Math.PI * 0.49} target={HOME_TARGET.toArray()} />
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
