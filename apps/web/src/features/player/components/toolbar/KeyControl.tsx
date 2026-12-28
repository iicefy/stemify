import { useEffect, useState } from "react";
import type { KeySection, MusicalKey } from "../../../../audio/keyDetection";
import type { SubscribeTime } from "../../hooks/usePlaybackEngine";
import { describeKeys, keyAt, keyName } from "../../lib/keyName";
import { TRANSPOSE } from "../../lib/limits";

function formatSemitones(semitones: number): string {
  if (semitones === 0) return "0";
  return semitones > 0 ? `+${semitones}` : `\u2212${-semitones}`;
}

/** The key at the playhead. Re-renders only when it changes, not every frame. */
function useCurrentKey(keys: KeySection[], subscribeTime: SubscribeTime): MusicalKey | null {
  const [key, setKey] = useState(() => keyAt(keys, 0));
  useEffect(() => subscribeTime((time) => setKey(keyAt(keys, time))), [keys, subscribeTime]);
  return key;
}

export function KeyControl({
  keys,
  semitones,
  subscribeTime,
  onChange,
}: {
  keys: KeySection[];
  semitones: number;
  subscribeTime: SubscribeTime;
  onChange: (semitones: number) => void;
}) {
  const key = useCurrentKey(keys, subscribeTime);
  const original = key
    ? `Original key: ${describeKeys(keys)} (detected from the audio, so it can be wrong).`
    : "Couldn't detect this song's key.";
  const reset = semitones === 0 ? "" : " Click to go back to it.";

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
          className="stepper-value stepper-reset key-value"
          // Not `disabled` at 0: that would hide the tooltip in some browsers.
          onClick={() => onChange(0)}
          title={original + reset}
        >
          {key && <span>{keyName(key, semitones)}</span>}
          {(!key || semitones !== 0) && <span className="key-offset">{formatSemitones(semitones)}</span>}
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
