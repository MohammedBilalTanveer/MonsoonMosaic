import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { COLORS, type SceneEdge } from "./sceneModel";

interface Props {
  item: SceneEdge;
  selected: boolean;
  onSelect: (id: string) => void;
  dimmed: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Debris pieces inside the candidate pipe: an ILLUSTRATIVE obstruction, not observed data. */
const DEBRIS: [number, number, number, number][] = [
  [0, 0, 0, 1], [0.05, 0.03, 0.02, 0.8], [-0.05, -0.02, 0.03, 0.75], [0.02, -0.04, -0.03, 0.7], [-0.03, 0.04, -0.02, 0.65],
];

export function PipeSegment({ item, selected, onSelect, dimmed }: Props) {
  const { a, b, length, edge, cls, isCandidate } = item;
  const [hover, setHover] = useState(false);
  const ring = useRef<THREE.Mesh>(null);
  const { mid, quat } = useMemo(() => {
    const dir = b.clone().sub(a).normalize();
    return { mid: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(UP, dir) };
  }, [a, b]);

  useFrame(({ clock }) => {
    if (ring.current) {
      const s = 1 + Math.sin(clock.elapsedTime * 3) * 0.12;
      ring.current.scale.set(s, s, s);
    }
  });

  const radius = 0.045 + (Math.min(edge.capacity_lps, 350) / 350) * 0.075;
  const color = COLORS[cls];
  const highlight = selected || hover;
  const coreIntensity = cls === "normal" ? 0.25 + edge.utilisation * 0.5 : 0.9;

  return (
    <group>
      {/* Pipe wall: translucent so the flow core and particles stay visible. */}
      <mesh
        position={mid}
        quaternion={quat}
        onClick={(e) => { e.stopPropagation(); onSelect(edge.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <cylinderGeometry args={[radius * (highlight ? 1.25 : 1), radius * (highlight ? 1.25 : 1), length, 20, 1, true]} />
        <meshStandardMaterial color={highlight ? COLORS.selected : "#2a3f5c"} emissive={color} emissiveIntensity={highlight ? 0.55 : dimmed ? 0.05 : 0.18}
          metalness={0.55} roughness={0.32} transparent opacity={dimmed ? 0.25 : 0.55} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Water core coloured by the pipe's role (normal / constrained / candidate / upstream / downstream). */}
      <mesh position={mid} quaternion={quat} raycast={() => null}>
        <cylinderGeometry args={[radius * 0.55, radius * 0.55, length * 0.995, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={dimmed ? 0.1 : coreIntensity} transparent opacity={dimmed ? 0.3 : 0.85} />
      </mesh>
      {/* Joint collars at both ends. */}
      {[a, b].map((p, i) => (
        <mesh key={i} position={p} quaternion={quat} raycast={() => null}>
          <cylinderGeometry args={[radius * 1.18, radius * 1.18, 0.05, 16]} />
          <meshStandardMaterial color="#3b5274" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}

      {isCandidate && (
        <group position={mid} quaternion={quat}>
          {DEBRIS.map(([x, y, z, s], i) => (
            <mesh key={i} position={[x, y, z]} rotation={[i, i * 0.7, i * 1.3]} raycast={() => null}>
              <dodecahedronGeometry args={[radius * 0.62 * s, 0]} />
              <meshStandardMaterial color="#5a3b2a" roughness={0.95} emissive="#7f1d1d" emissiveIntensity={0.35} />
            </mesh>
          ))}
          <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
            <torusGeometry args={[radius * 2.1, 0.012, 8, 40]} />
            <meshBasicMaterial color={COLORS.candidate} transparent opacity={0.9} />
          </mesh>
        </group>
      )}

      {(isCandidate || highlight) && (
        <Html position={[mid.x, mid.y + 0.42, mid.z]} center distanceFactor={7} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className={`whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold shadow-lg ${isCandidate ? "border-red-400/60 bg-[#2d0f14]/95 text-red-200" : "border-slate-500/50 bg-[#0f1724]/95 text-slate-100"}`}>
            {edge.id}{isCandidate ? " · candidate restriction (unverified)" : ` · ${Math.round(edge.utilisation * 100)}% of synthetic capacity`}
          </div>
        </Html>
      )}
    </group>
  );
}
