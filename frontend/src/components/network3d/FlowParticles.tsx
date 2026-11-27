import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { SceneEdge } from "./sceneModel";

interface Props {
  edges: SceneEdge[];
  paused: boolean;
}

const PER_EDGE = 4;
const SPEED = 0.9; // world units per second (illustrative, not hydraulic)
const BLOCK_STOP = 0.5; // particles on a suspected-blocked pipe stop half-way, at the "plug"

/**
 * Particles travel ONLY along directed edges, from upstream node to downstream node.
 * On the candidate/suspected blocked segment they slow down and stall before the plug, which
 * is a simplified visual state, not a fluid simulation.
 */
export function FlowParticles({ edges, paused }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const hidden = useRef(false);
  const count = edges.length * PER_EDGE;

  useEffect(() => {
    const onVis = () => { hidden.current = document.visibilityState === "hidden"; };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const place = (t: number) => {
    const m = mesh.current;
    if (!m) return;
    let i = 0;
    for (const e of edges) {
      const blocked = e.state === "blocked";
      const phaseSpeed = SPEED / Math.max(e.length, 0.2);
      for (let p = 0; p < PER_EDGE; p++) {
        const phase = (t * phaseSpeed * (blocked ? 0.35 : 1) + p / PER_EDGE) % 1;
        const along = blocked ? BLOCK_STOP * (1 - Math.pow(1 - phase, 3)) : phase;
        dummy.position.lerpVectors(e.a, e.b, along);
        dummy.scale.setScalar(blocked && along > BLOCK_STOP * 0.9 ? 1.25 : 1);
        dummy.updateMatrix();
        m.setMatrixAt(i++, dummy.matrix);
      }
    }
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
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[0.05, 8, 8]} />
      <meshBasicMaterial color="#e0f7ff" />
    </instancedMesh>
  );
}
