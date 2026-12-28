import { TRANSPOSE } from "../../lib/limits";

function formatSemitones(semitones: number): string {
  if (semitones === 0) return "0";
  return semitones > 0 ? `+${semitones}` : `\u2212${-semitones}`;
}

export function KeyControl({
  semitones,
  onChange,
}: {
  semitones: number;
  onChange: (semitones: number) => void;
}) {
  return (
    <div className="control-group">
      <span className="control-label">Key</span>
      <div className="stepper">
        <button
          className="stepper-btn"
          disabled={semitones <= TRANSPOSE.min}
          onClick={() => onChange(semitones - 1)}
          title="Key down a semitone"
        >
          &minus;
        </button>
        <button
          className="stepper-value stepper-reset"
          disabled={semitones === 0}
          onClick={() => onChange(0)}
          title="Key change in semitones (speed and drums stay the same). Click to reset."
        >
          {formatSemitones(semitones)}
        </button>
        <button
          className="stepper-btn"
          disabled={semitones >= TRANSPOSE.max}
          onClick={() => onChange(semitones + 1)}
          title="Key up a semitone"
        >
          +
        </button>
      </div>
    </div>
  );
}
