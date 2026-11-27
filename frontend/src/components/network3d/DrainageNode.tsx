import { Html } from "@react-three/drei";
import { useState } from "react";
import { COLORS, type SceneNode } from "./sceneModel";

interface Props {
  item: SceneNode;
  selected: boolean;
  reportCount: number;
  onSelect: (id: string) => void;
  showShafts: boolean;
}

/**
 * Inlets: a street grate with a riser. Manholes: a shaft up to a cover at street level.
 * Junctions: an underground chamber. Outfall: a headwall structure.
 */
export function DrainageNode({ item, selected, reportCount, onSelect, showShafts }: Props) {
  const { node, pos, cls, supporting } = item;
  const [hover, setHover] = useState(false);
  const accent = cls === "upstream" ? COLORS.upstream : cls === "downstream" ? COLORS.downstream : node.condition === "constrained" ? COLORS.constrained : "#5fb6e0";
  const glow = selected || hover ? 0.9 : cls !== "normal" ? 0.55 : 0.18;
  const depth = Math.abs(pos.y);
  const handlers = {
    onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); onSelect(node.id); },
    onPointerOver: (e: { stopPropagation: () => void }) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; },
    onPointerOut: () => { setHover(false); document.body.style.cursor = ""; },
  };

  return (
    <group position={pos}>
      <mesh {...handlers}>
        {node.node_type === "outfall" ? (
          <boxGeometry args={[0.46, 0.3, 0.3]} />
        ) : node.node_type === "junction" ? (
          <boxGeometry args={[0.26, 0.22, 0.26]} />
        ) : (
          <cylinderGeometry args={[0.13, 0.13, 0.22, 20]} />
        )}
        <meshStandardMaterial color={selected ? COLORS.selected : "#22344f"} emissive={accent} emissiveIntensity={glow} metalness={0.4} roughness={0.5} />
      </mesh>

      {/* Vertical access to street level */}
      {showShafts && (node.node_type === "inlet" || node.node_type === "manhole") && (
        <>
          <mesh position={[0, depth / 2, 0]} raycast={() => null}>
            <cylinderGeometry args={[node.node_type === "manhole" ? 0.075 : 0.035, node.node_type === "manhole" ? 0.075 : 0.035, depth, 12, 1, true]} />
            <meshStandardMaterial color="#3a4d68" transparent opacity={0.45} depthWrite={false} />
          </mesh>
          <mesh position={[0, depth + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} {...handlers}>
            {node.node_type === "manhole" ? <circleGeometry args={[0.13, 24]} /> : <planeGeometry args={[0.22, 0.14]} />}
            <meshStandardMaterial color={node.node_type === "manhole" ? "#55657c" : "#2b3a50"} emissive={accent} emissiveIntensity={cls !== "normal" || selected ? 0.5 : 0.08} metalness={0.7} roughness={0.35} />
          </mesh>
        </>
      )}

      {(cls !== "normal" || selected) && (
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[0.27, 0.018, 8, 32]} />
          <meshBasicMaterial color={selected ? COLORS.selected : accent} />
        </mesh>
      )}
      {supporting && (
        <mesh position={[0, 0.2, 0]} raycast={() => null}>
          <octahedronGeometry args={[0.055, 0]} />
          <meshBasicMaterial color={COLORS.upstream} />
        </mesh>
      )}

      {(selected || hover) && (
        <Html position={[0, 0.5, 0]} center distanceFactor={7} style={{ pointerEvents: "none" }} zIndexRange={[20, 0]}>
          <div className="whitespace-nowrap rounded-md border border-slate-500/50 bg-[#0f1724]/95 px-2 py-1 text-[11px] font-semibold text-slate-100 shadow-lg">
            {node.id} · {node.label}{reportCount ? ` · ${reportCount} report(s)` : ""}
          </div>
        </Html>
      )}
    </group>
  );
}
