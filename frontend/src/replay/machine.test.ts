import { describe, expect, it } from "vitest";
import { buildStages, frameRequest, initialReplay, replayReducer, stageDurationMs, type ReplayState } from "./machine";

const run = (s: ReplayState, ...types: Parameters<typeof replayReducer>[1][]) => types.reduce(replayReducer, s);

describe("replay stages", () => {
  it("starts idle, adds one stage per report, then the analysis stages in order", () => {
    const stages = buildStages(3);
    expect(stages.map((s) => s.kind)).toEqual([
      "idle", "report", "report", "report", "analyse", "cluster", "candidate", "support", "network3d", "recommend",
    ]);
    expect(stages[2].reportIndex).toBe(1);
  });

  it("never requests analysis before every report has arrived", () => {
    const stages = buildStages(3);
    expect(frameRequest(stages[0], 3)).toEqual({ step: 0, analyse: false });
    expect(frameRequest(stages[1], 3)).toEqual({ step: 1, analyse: false });
    expect(frameRequest(stages[3], 3)).toEqual({ step: 3, analyse: false });
    for (const s of stages.slice(4)) expect(frameRequest(s, 3)).toEqual({ step: 3, analyse: true });
  });

  it("scales stage duration with speed", () => {
    expect(stageDurationMs("report", 2)).toBe(stageDurationMs("report", 1) / 2);
    expect(stageDurationMs("recommend", 1)).toBe(0);
  });
});

describe("replay controls", () => {
  const loaded = replayReducer(initialReplay(), { type: "load", total: 5 });

  it("play / pause / resume", () => {
    const playing = run(loaded, { type: "play" });
    expect(playing.playing).toBe(true);
    const paused = run(playing, { type: "tick" }, { type: "pause" });
    expect(paused).toMatchObject({ stage: 1, playing: false });
    expect(run(paused, { type: "tick" }).stage).toBe(1); // ticks are ignored while paused
    expect(run(paused, { type: "play" })).toMatchObject({ stage: 1, playing: true }); // resume where it stopped
  });

  it("step forward and back pause playback and stay in range", () => {
    const s = run(loaded, { type: "play" }, { type: "step" });
    expect(s).toMatchObject({ stage: 1, playing: false });
    expect(run(s, { type: "back" }, { type: "back" }).stage).toBe(0);
    expect(run(loaded, { type: "seek", stage: 99 }).stage).toBe(4);
  });

  it("stops at the last stage, and play/replay restart from the beginning", () => {
    let s = run(loaded, { type: "play" });
    for (let i = 0; i < 10; i++) s = replayReducer(s, { type: "tick" });
    expect(s).toMatchObject({ stage: 4, playing: false });
    const again = run(s, { type: "play" });
    expect(again).toMatchObject({ stage: 0, playing: true });
    expect(again.run).toBeGreaterThan(s.run);
    expect(run(s, { type: "replay" })).toMatchObject({ stage: 0, playing: true });
  });

  it("keeps the chosen speed across scenario loads", () => {
    const fast = run(loaded, { type: "speed", speed: 4 });
    expect(run(fast, { type: "load", total: 8, autoplay: true })).toMatchObject({ speed: 4, stage: 0, total: 8, playing: true });
  });
});
