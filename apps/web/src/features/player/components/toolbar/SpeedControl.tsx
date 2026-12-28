import { PLAYBACK_RATE } from "../../lib/limits";

export function SpeedControl({
  rate,
  onChange,
}: {
  rate: number;
  onChange: (rate: number) => void;
}) {
  return (
    <div className="control-group" title="Playback speed (pitch stays the same)">
      <span className="control-label">Speed</span>
      <input
        className="control-slider"
        type="range"
        min={PLAYBACK_RATE.min}
        max={PLAYBACK_RATE.max}
        step={PLAYBACK_RATE.step}
        value={rate}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(1)}
        title="Double-click to reset to 1x"
      />
      <span className="control-value speed-value">{rate.toFixed(2)}x</span>
    </div>
  );
}
