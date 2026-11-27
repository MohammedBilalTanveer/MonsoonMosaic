import { Html } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Network } from "../../types/api";
import { BLOCK_HEIGHT_SCALE, COLORS, type SceneModel } from "./sceneModel";

interface Props {
  network: Network;
  model: SceneModel;
  /** When the underground is visible the surface becomes a translucent cutaway. */
  cutaway: boolean;
}

function Blocks({ network, model, cutaway }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    network.blocks.forEach((b, i) => {
      const h = b.height_m * BLOCK_HEIGHT_SCALE;
      const p = model.worldOf(b.x, b.y, 0);
      dummy.position.set(p.x, h / 2, p.z);
      dummy.scale.set(b.width * 0.01, h, b.depth * 0.01);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(COLORS.block).offsetHSL(0, 0, ((i * 37) % 9) / 200);
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [network.blocks, model]);
  if (network.blocks.length === 0) return null;
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, network.blocks.length]} raycast={() => null}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.7} metalness={0.15} emissive="#0d1a2c" emissiveIntensity={0.6} transparent opacity={cutaway ? 0.6 : 0.97} depthWrite={!cutaway} />
    </instancedMesh>
  );
}

function Ribbon({ points, width, color, y, opacity = 1 }: { points: THREE.Vector3[]; width: number; color: string; y: number; opacity?: number }) {
  const segs = useMemo(() => points.slice(1).map((b, i) => {
    const a = points[i];
    const len = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const angle = Math.atan2(b.x - a.x, b.z - a.z);
    return { mid, len, angle };
  }), [points]);
  return (
    <group>
      {segs.map((s, i) => (
        <mesh key={i} position={[s.mid.x, y, s.mid.z]} rotation={[0, s.angle, 0]} raycast={() => null}>
          <boxGeometry args={[width, 0.012, s.len + width]} />
          <meshStandardMaterial color={color} roughness={0.9} transparent={opacity < 1} opacity={opacity} />
        </mesh>
      ))}
    </group>
  );
}

function Lake({ points }: { points: THREE.Vector3[] }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    points.forEach((p, i) => (i === 0 ? s.moveTo(p.x, -p.z) : s.lineTo(p.x, -p.z)));
    s.closePath();
    return s;
  }, [points]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} raycast={() => null}>
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial color={COLORS.water} metalness={0.6} roughness={0.15} emissive="#0b3550" emissiveIntensity={0.35} />
    </mesh>
  );
}

const LABELLED = new Set(["Market Gate", "Bus Stop", "Temple", "Government School", "Playground", "Pump House", "Footbridge"]);

export function SurfaceLayer({ network, model, cutaway }: Props) {
  const roads = useMemo(() => network.roads.map((r) => ({ name: r.name, pts: r.points.map(([x, y]) => model.worldOf(x, y, 0)) })), [network.roads, model]);
  const water = useMemo(() => network.water.map((w) => ({ ...w, pts: w.points.map(([x, y]) => model.worldOf(x, y, 0)) })), [network.water, model]);
  return (
    <group>
      {/* Street level: translucent in cutaway mode so the underground network stays visible. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[model.extent.w + 4, model.extent.d + 4]} />
        <meshStandardMaterial color={COLORS.ground} roughness={1} transparent opacity={cutaway ? 0.55 : 0.97} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {roads.map((r) => <Ribbon key={r.name} points={r.pts} width={0.13} color={COLORS.road} y={0.006} opacity={cutaway ? 0.85 : 1} />)}
      {water.map((w) => (w.kind === "lake" ? <Lake key={w.name} points={w.pts} /> : <Ribbon key={w.name} points={w.pts} width={0.26} color={COLORS.water} y={0.007} />))}
      <Blocks network={network} model={model} cutaway={cutaway} />
      {network.landmarks.map((l) => {
        const p = model.worldOf(l.x, l.y, 0);
        return (
          <group key={l.name} position={[p.x, 0, p.z]}>
            <mesh position={[0, 0.09, 0]} raycast={() => null}>
              <coneGeometry args={[0.045, 0.18, 4]} />
              <meshStandardMaterial color="#8aa0b8" emissive="#8aa0b8" emissiveIntensity={0.3} />
            </mesh>
            {LABELLED.has(l.name) && (
              <Html position={[0, 0.3, 0]} center distanceFactor={8} style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
                <div className="whitespace-nowrap rounded bg-[#060b13]/70 px-1.5 py-0.5 text-[10px] text-slate-300">{l.name}</div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
