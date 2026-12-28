/** Messages between the main thread and the mixer AudioWorklet. */

/**
 * What a stem needs from time-stretching: drums have no key to change, and
 * bass notes are too low for the usual settings.
 */
export type StemKind = "drums" | "bass" | "other";

export interface LoopFrames {
  start: number;
  end: number;
}

export type MixerCommand =
  | { type: "load"; id: string; buffer: ArrayBuffer; byteOffset: number; length: number; kind: StemKind }
  | { type: "gain"; id: string; value: number }
  | { type: "tempo"; value: number }
  | { type: "transpose"; semitones: number }
  | { type: "loop"; loop: LoopFrames | null }
  | { type: "seek"; frame: number; epoch: number }
  | { type: "play" }
  | { type: "pause"; epoch: number };

export type MixerEvent =
  /** Audible position (already mapped into the loop) at context time `at`. */
  | { type: "pos"; frame: number; at: number; epoch: number }
  | { type: "ended" };
