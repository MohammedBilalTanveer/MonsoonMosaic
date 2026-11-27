import { Html } from "@react-three/drei";
import { useState } from "react";
import { COLORS, type SceneNode } from "./sceneModel";

interface Props {
  item: SceneNode;
  selected: boolean;
  reportCount: number;
  onSelect: (id: string) => void;
}

export function DrainageNode({ item, selected, reportCount, onSelect }: Props) {
  const { node, pos, affected } = item;
  const [hover, setHover] = useState(false);
  const color =
    node.condition === "suspected_blocked" ? COLORS.blocked : node.condition === "constrained" ? COLORS.constrained : COLORS.normal;
  const glow = selected || hover ? 0.8 : affected ? 0.6 : 0.15;
  const fill = affected ? COLORS.affected : color;

  return (
    <group position={pos}>
      <mesh
        onClick={(e) => { e.stopPropagation(); onSelect(node.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        {node.node_type === "outfall" ? <boxGeometry args={[0.42, 0.3, 0.42]} /> : node.node_type === "manhole" ? <cylinderGeometry args={[0.17, 0.17, 0.26, 18]} /> : node.node_type === "inlet" ? <boxGeometry args={[0.24, 0.24, 0.24]} /> : <sphereGeometry args={[0.2, 18, 14]} />}
        <meshStandardMaterial color={selected ? COLORS.selected : fill} emissive={fill} emissiveIntensity={glow} roughness={0.45} />
      </mesh>
      {/* Riser to street level for inlets so the surface connection reads clearly. */}
      {node.node_type === "inlet" && (
        <mesh position={[0, -pos.y / 2, 0]}>
          <cylinderGeometry args={[0.02, 0.02, Math.abs(pos.y), 6]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.5} />
        </mesh>
      )}
      {(affected || selected) && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.34, 0.025, 8, 28]} />
          <meshBasicMaterial color={selected ? COLORS.selected : COLORS.affected} />
        </mesh>
      )}
      {(selected || hover) && (
        <Html position={[0, 0.55, 0]} center distanceFactor={12} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-ink shadow">
            {node.id} · {node.label}{reportCount ? ` · ${reportCount} report(s)` : ""}
          </div>
        </Html>
      )}
    </group>
  );
}
