import { Html } from "@react-three/drei";
import { useMemo, useState } from "react";
import * as THREE from "three";
import { COLORS, type SceneEdge } from "./sceneModel";

interface Props {
  item: SceneEdge;
  selected: boolean;
  showLabel: boolean;
  onSelect: (id: string) => void;
}

const UP = new THREE.Vector3(0, 1, 0);

export function PipeSegment({ item, selected, showLabel, onSelect }: Props) {
  const { a, b, length, edge, state, isCandidate } = item;
  const [hover, setHover] = useState(false);
  const { mid, quat } = useMemo(() => {
    const dir = b.clone().sub(a).normalize();
    return { mid: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(UP, dir) };
  }, [a, b]);

  const radius = 0.05 + Math.min(edge.capacity_lps, 350) / 350 * 0.1;
  const color = COLORS[state];
  const emissive = selected || hover ? 0.7 : state === "blocked" ? 0.45 : state === "affected" ? 0.35 : 0.12;

  return (
    <group>
      <mesh
        position={mid}
        quaternion={quat}
        onClick={(e) => { e.stopPropagation(); onSelect(edge.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <cylinderGeometry args={[radius * (selected ? 1.35 : 1), radius * (selected ? 1.35 : 1), length, 14]} />
        <meshStandardMaterial color={selected ? COLORS.selected : color} emissive={color} emissiveIntensity={emissive} transparent opacity={0.88} roughness={0.4} />
      </mesh>
      {/* Visual "plug" on the suspected bottleneck; illustrative only. */}
      {state === "blocked" && (
        <mesh position={mid} quaternion={quat}>
          <cylinderGeometry args={[radius * 1.5, radius * 1.5, 0.12, 16]} />
          <meshStandardMaterial color="#7f1d1d" emissive="#ef4444" emissiveIntensity={0.6} />
        </mesh>
      )}
      {(showLabel || selected || isCandidate) && (
        <Html position={[mid.x, mid.y + 0.45, mid.z]} center distanceFactor={12} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-ink shadow">
            {edge.id}{isCandidate ? " · candidate" : ""}
          </div>
        </Html>
      )}
    </group>
  );
}
