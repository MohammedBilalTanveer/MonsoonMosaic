import { Crosshair, Pause, Play, RotateCcw } from "lucide-react";
import type { SceneToggles } from "./DrainageScene";
import { COLORS } from "./sceneModel";

interface Props {
  toggles: SceneToggles;
  onToggle: (patch: Partial<SceneToggles>) => void;
  onReset: () => void;
  onFocus: () => void;
  canFocus: boolean;
}

function Switch({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm">
      <input id={id} type="checkbox" role="switch" className="h-4 w-4 accent-water-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function SceneControls({ toggles, onToggle, onReset, onFocus, canFocus }: Props) {
  return (
    <div className="card-pad space-y-3" role="group" aria-label="3D scene controls">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Switch id="t-reports" label="Show reports" checked={toggles.showReports} onChange={(v) => onToggle({ showReports: v })} />
        <Switch id="t-catch" label="Show affected catchment" checked={toggles.showCatchment} onChange={(v) => onToggle({ showCatchment: v })} />
        <Switch id="t-flow" label="Show flow direction" checked={toggles.showFlow} onChange={(v) => onToggle({ showFlow: v })} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => onToggle({ paused: !toggles.paused })} aria-pressed={toggles.paused}>
          {toggles.paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />} {toggles.paused ? "Resume animation" : "Pause animation"}
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onFocus} disabled={!canFocus}>
          <Crosshair size={14} aria-hidden /> Focus on candidate
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onReset}><RotateCcw size={14} aria-hidden /> Reset camera</button>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft" aria-label="Legend">
        {[
          ["Normal", COLORS.normal],
          ["Constrained", COLORS.constrained],
          ["Suspected blocked (candidate)", COLORS.blocked],
          ["Affected upstream catchment", COLORS.affected],
        ].map(([name, color]) => (
          <li key={name} className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-2.5 w-5 rounded-full" style={{ background: color }} />{name}</li>
        ))}
        <li className="flex items-center gap-1.5"><span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-[#e0f7ff] ring-1 ring-slate-400" />Flow particle (upstream to downstream)</li>
      </ul>
      <p className="text-xs text-ink-mute">Drag to orbit, scroll to zoom, click a pipe or junction to select it. Illustrative network simulation using synthetic data; not a hydraulic forecast.</p>
    </div>
  );
}
