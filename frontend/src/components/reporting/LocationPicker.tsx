import { MapPin, Wand2, X } from "lucide-react";
import type { LocationSuggestion, Network } from "../../types/api";
import { nearestNode } from "../../utils/mapCoordinates";
import { SchematicMap } from "../map/SchematicMap";

interface Props {
  network: Network;
  label: string;
  onLabel: (s: string) => void;
  point: { x: number; y: number } | null;
  onPoint: (p: { x: number; y: number } | null) => void;
  suggestion: LocationSuggestion | null | undefined;
}

export function LocationPicker({ network, label, onLabel, point, onPoint, suggestion }: Props) {
  const near = point ? nearestNode(point.x, point.y, network.nodes) : null;
  const usable = suggestion && suggestion.x !== null && suggestion.y !== null;

  return (
    <section aria-labelledby="loc-heading" className="card-pad space-y-3">
      <div>
        <h2 id="loc-heading">Where is it?</h2>
        <p className="text-sm text-ink-soft">
          Give a nearby landmark and/or click the demo map. We do not collect GPS or your address.
        </p>
      </div>

      <div>
        <label htmlFor="landmark" className="field-label">Landmark or street</label>
        <input id="landmark" className="field" value={label} onChange={(e) => onLabel(e.target.value)} placeholder="e.g. Bus stop on Market Road" maxLength={160} />
      </div>

      {usable && !point && (
        <button type="button" className="btn-secondary btn-sm" onClick={() => {
          onPoint({ x: suggestion!.x as number, y: suggestion!.y as number });
          if (!label.trim()) onLabel(suggestion!.label);
        }}>
          <Wand2 size={14} aria-hidden /> Use suggested demo point: {suggestion!.label}
        </button>
      )}

      <SchematicMap network={network} pickMode picked={point} onPick={(x, y) => onPoint({ x, y })} height={330} showFlow={false} />

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
        {point ? (
          <>
            <span className="flex items-center gap-1 text-ink">
              <MapPin size={14} aria-hidden className="text-water-600" />
              Point placed (synthetic map {point.x}, {point.y})
              {near && <span className="text-ink-soft"> · nearest node {near.node.id} {near.node.label}, ~{Math.round(near.distance)} m</span>}
            </span>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onPoint(null)}><X size={14} aria-hidden /> Clear point</button>
          </>
        ) : (
          <span className="text-attn-700">No map point yet. You can still submit, but the report will be marked &ldquo;Needs review&rdquo; and left out of location patterns.</span>
        )}
      </div>
    </section>
  );
}
