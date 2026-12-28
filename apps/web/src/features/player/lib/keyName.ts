import type { KeySection, MusicalKey } from "../../../audio/keyDetection";
import { formatTime } from "../../../lib/formatTime";

// The usual spelling of each key, which differs between major and minor
// (Db major, but C# minor).
const NAMES = {
  major: ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"],
  minor: ["Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm"],
} as const;

/** The key's name after moving it by `semitones`, e.g. "F#" or "Am". */
export function keyName({ tonic, mode }: MusicalKey, semitones = 0): string {
  return NAMES[mode][(((tonic + semitones) % 12) + 12) % 12];
}

/** The key being played at `time`, or null if the song has no clear key. */
export function keyAt(keys: KeySection[], time: number): MusicalKey | null {
  return (keys.filter((section) => section.start <= time).at(-1) ?? keys[0])?.key ?? null;
}

/** e.g. "E, then F# from 2:35". */
export function describeKeys(keys: KeySection[]): string {
  return keys
    .map(({ start, key }, i) => (i === 0 ? keyName(key) : `then ${keyName(key)} from ${formatTime(start)}`))
    .join(", ");
}
