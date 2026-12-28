import { SpeakerIcon } from "../../../../components/icons";
import { MASTER_VOLUME } from "../../lib/limits";

export function MasterVolume({
  volume,
  onChange,
}: {
  volume: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="control-group master-volume">
      <SpeakerIcon />
      <input
        className="control-slider"
        type="range"
        min={MASTER_VOLUME.min}
        max={MASTER_VOLUME.max}
        step={MASTER_VOLUME.step}
        value={volume}
        onChange={(e) => onChange(Number(e.target.value))}
        title="Master volume"
      />
      <span className="control-value master-volume-value">{Math.round(volume * 100)}</span>
    </div>
  );
}
