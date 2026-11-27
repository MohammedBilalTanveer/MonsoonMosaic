import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { COLORS, type SceneEdge } from "./sceneModel";

interface Props {
  edges: SceneEdge[];
  paused: boolean;
}

const SPACING = 0.45; // one particle per ~0.45 world units of pipe
const SPEED = 0.85; // world units per second (illustrative, not hydraulic)
const BLOCK_STOP = 0.5; // particles on the candidate pipe stall at the obstruction half-way

/**
 * Particles travel ONLY along directed edges, from upstream node to downstream node.
 * On the candidate segment they slow and bunch up before the illustrative obstruction.
 * This is a visual aid, not a fluid simulation.
 */
export function FlowParticles({ edges, paused }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const hidden = useRef(false);
  const layout = useMemo(() => edges.map((e) => Math.max(2, Math.round(e.length / SPACING))), [edges]);
  const count = layout.reduce((s, n) => s + n, 0);

  useEffect(() => {
    const onVis = () => { hidden.current = document.visibilityState === "hidden"; };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Per-instance colour follows the pipe's role so the downstream route and catchment read clearly.
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    let i = 0;
    edges.forEach((e, ei) => {
      c.set(e.cls === "normal" || e.cls === "constrained" ? COLORS.particle : COLORS[e.cls]);
      for (let p = 0; p < layout[ei]; p++) m.setColorAt(i++, c);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    (m.material as THREE.Material).needsUpdate = true; // recompile with per-instance colour
  }, [edges, layout]);

  const place = (t: number) => {
    const m = mesh.current;
    if (!m) return;
    let i = 0;
    edges.forEach((e, ei) => {
      const blocked = e.cls === "candidate";
      const n = layout[ei];
      const phaseSpeed = SPEED / Math.max(e.length, 0.2);
      for (let p = 0; p < n; p++) {
        const phase = (t * phaseSpeed * (blocked ? 0.35 : 1) + p / n) % 1;
        const along = blocked ? BLOCK_STOP * (1 - Math.pow(1 - phase, 3)) : phase;
        dummy.position.lerpVectors(e.a, e.b, along);
        dummy.scale.setScalar(blocked && along > BLOCK_STOP * 0.88 ? 1.35 : 1);
        dummy.updateMatrix();
        m.setMatrixAt(i++, dummy.matrix);
      }
    });
    m.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => place(clock.current), [edges]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    if (paused || hidden.current) return;
    clock.current += Math.min(delta, 0.1);
    place(clock.current);
  });

  if (count === 0) return null;
  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[0.032, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
