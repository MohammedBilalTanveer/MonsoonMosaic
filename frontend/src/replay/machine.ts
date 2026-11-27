/**
 * Monsoon Event Replay state machine (pure, unit-tested).
 *
 * The machine only decides WHICH stage is shown and which backend frame that stage needs.
 * Every report, cluster, score and recommendation shown comes from the backend frame
 * (`GET /api/scenarios/{id}/frames/{step}`); nothing here invents data.
 */

export type StageKind = "idle" | "report" | "analyse" | "cluster" | "candidate" | "support" | "network3d" | "recommend";

export interface Stage {
  kind: StageKind;
  /** For "report" stages: 0-based index of the report that arrives. */
  reportIndex?: number;
  title: string;
}

export function buildStages(reportCount: number): Stage[] {
  const stages: Stage[] = [{ kind: "idle", title: "Idle city network" }];
  for (let i = 0; i < reportCount; i++) stages.push({ kind: "report", reportIndex: i, title: `Report ${i + 1} of ${reportCount} arrives` });
  stages.push(
    { kind: "analyse", title: "Run Hidden Pattern Discovery" },
    { kind: "cluster", title: "Independent reports form a cluster" },
    { kind: "candidate", title: "Candidate shared restriction" },
    { kind: "support", title: "Supporting reports and network connections" },
    { kind: "network3d", title: "Underground network: catchment and downstream path" },
    { kind: "recommend", title: "Inspection recommendation" },
  );
  return stages;
}

/** Which backend frame a stage needs. Analysis is only requested once all reports have arrived. */
export function frameRequest(stage: Stage, reportCount: number): { step: number; analyse: boolean } {
  if (stage.kind === "idle") return { step: 0, analyse: false };
  if (stage.kind === "report") return { step: (stage.reportIndex ?? 0) + 1, analyse: false };
  return { step: reportCount, analyse: true };
}

const BASE_MS: Record<StageKind, number> = {
  idle: 1800,
  report: 2300,
  analyse: 2200,
  cluster: 3400,
  candidate: 3400,
  support: 3600,
  network3d: 6500,
  recommend: 0,
};

export const SPEEDS = [0.5, 1, 2, 4] as const;

export function stageDurationMs(kind: StageKind, speed: number): number {
  return Math.round(BASE_MS[kind] / Math.max(0.25, speed));
}

export interface ReplayState {
  stage: number;
  total: number;
  playing: boolean;
  speed: number;
  /** Bumped on replay so views can restart animations. */
  run: number;
}

export type ReplayAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "toggle" }
  | { type: "step" }
  | { type: "back" }
  | { type: "tick" }
  | { type: "replay" }
  | { type: "seek"; stage: number }
  | { type: "speed"; speed: number }
  | { type: "load"; total: number; autoplay?: boolean };

export const initialReplay = (total = 1): ReplayState => ({ stage: 0, total, playing: false, speed: 1, run: 0 });

const clamp = (s: ReplayState, n: number) => Math.max(0, Math.min(s.total - 1, n));

export function replayReducer(s: ReplayState, a: ReplayAction): ReplayState {
  const last = s.total - 1;
  switch (a.type) {
    case "load":
      return { ...initialReplay(a.total), speed: s.speed, run: s.run + 1, playing: Boolean(a.autoplay) };
    case "play":
      // Pressing play at the end starts again from the beginning.
      return s.stage >= last ? { ...s, stage: 0, playing: true, run: s.run + 1 } : { ...s, playing: true };
    case "pause":
      return { ...s, playing: false };
    case "toggle":
      return replayReducer(s, { type: s.playing ? "pause" : "play" });
    case "tick": {
      if (!s.playing) return s;
      const next = clamp(s, s.stage + 1);
      return { ...s, stage: next, playing: next < last };
    }
    case "step":
      return { ...s, stage: clamp(s, s.stage + 1), playing: false };
    case "back":
      return { ...s, stage: clamp(s, s.stage - 1), playing: false };
    case "seek":
      return { ...s, stage: clamp(s, a.stage), playing: false };
    case "replay":
      return { ...s, stage: 0, playing: true, run: s.run + 1 };
    case "speed":
      return { ...s, speed: a.speed };
    default:
      return s;
  }
}
