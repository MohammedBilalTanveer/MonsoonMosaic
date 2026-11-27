import { Crosshair, Pause, Play, RotateCcw } from "lucide-react";
import type { Finding } from "../../types/api";
import { findingTitle } from "../../utils/formatters";
import type { SceneToggles } from "./DrainageScene";
import { COLORS } from "./sceneModel";

interface Props {
  toggles: SceneToggles;
  onToggle: (patch: Partial<SceneToggles>) => void;
  onReset: () => void;
  onFocus: () => void;
  canFocus: boolean;
  focusLabel: string;
  findings?: Finding[];
  findingId?: string;
  onSelectFinding?: (id: string) => void;
  compact?: boolean;
}

const SWITCHES: { key: keyof SceneToggles; label: string }[] = [
  { key: "surface", label: "Surface layer" },
  { key: "underground", label: "Underground network" },
  { key: "showReports", label: "Reports" },
  { key: "showCatchment", label: "Upstream catchment" },
  { key: "showDownstream", label: "Downstream path" },
  { key: "showFlow", label: "Flow particles" },
];

export function SceneLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-soft" aria-label="Legend">
      {[
        ["Pipe (core colour = role)", COLORS.normal],
        ["Constrained (synthetic)", COLORS.constrained],
        ["Candidate restriction", COLORS.candidate],
        ["Upstream catchment", COLORS.upstream],
        ["Downstream path", COLORS.downstream],
      ].map(([name, color]) => (
        <li key={name} className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-[3px] w-5 rounded-full" style={{ background: color }} />{name}</li>
      ))}
      <li className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: COLORS.particle }} />Flow particle (upstream → downstream)</li>
    </ul>
  );
}

export function SceneControls({ toggles, onToggle, onReset, onFocus, canFocus, focusLabel, findings, findingId, onSelectFinding, compact = false }: Props) {
  const switches = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {SWITCHES.map((s) => (
        <label key={s.key} className="flex cursor-pointer items-center gap-1.5 text-xs">
          <input type="checkbox" role="switch" className="h-3.5 w-3.5 accent-sky-500" checked={Boolean(toggles[s.key])} onChange={(e) => onToggle({ [s.key]: e.target.checked })} />
          {s.label}
        </label>
      ))}
    </div>
  );
  if (compact) {
    return (
      <div role="group" aria-label="3D scene controls" className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => onToggle({ paused: !toggles.paused })} aria-pressed={toggles.paused}>
          {toggles.paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />} {toggles.paused ? "Resume flow" : "Pause flow"}
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onFocus} disabled={!canFocus}><Crosshair size={13} aria-hidden /> {focusLabel}</button>
        <button type="button" className="btn-secondary btn-sm" onClick={onReset}><RotateCcw size={13} aria-hidden /> Reset camera</button>
        <details className="group w-full text-xs sm:ml-auto sm:w-auto">
          <summary className="btn-secondary btn-sm cursor-pointer list-none">Layers &amp; legend</summary>
          <div className="mt-2 space-y-2 rounded-lg border border-surface-line bg-surface p-2.5">{switches}<SceneLegend /></div>
        </details>
      </div>
    );
  }
  return (
    <div className="card-pad space-y-3" role="group" aria-label="3D scene controls">
      {switches}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => onToggle({ paused: !toggles.paused })} aria-pressed={toggles.paused}>
          {toggles.paused ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />} {toggles.paused ? "Resume flow" : "Pause flow"}
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onFocus} disabled={!canFocus}><Crosshair size={13} aria-hidden /> {focusLabel}</button>
        <button type="button" className="btn-secondary btn-sm" onClick={onReset}><RotateCcw size={13} aria-hidden /> Reset camera</button>
        {findings && onSelectFinding && (
          <label className="ml-auto flex items-center gap-2 text-xs text-ink-soft">
            Finding
            <select className="field w-auto py-1 text-xs" value={findingId ?? ""} onChange={(e) => onSelectFinding(e.target.value)}>
              <option value="">None</option>
              {findings.map((f) => <option key={f.cluster_id} value={f.cluster_id}>{f.cluster_id} · {findingTitle(f)} · {f.report_ids.length} reports</option>)}
            </select>
          </label>
        )}
      </div>
      <SceneLegend />
      {<p className="text-[11px] text-ink-mute">Drag to orbit, scroll to zoom, right-drag to pan, click a pipe or junction to inspect it. Illustrative scene built from synthetic data: not a hydraulic simulation or a flood prediction.</p>}
    </div>
  );
}
