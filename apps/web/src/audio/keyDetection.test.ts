import { describe, expect, it } from "vitest";
import { analyzePitches, detectKeys } from "./keyDetection";

const SAMPLE_RATE = 11025;
const CHORD_SECONDS = 2;

type Chord = [root: number, quality: "major" | "minor"];

/** Interleaved stereo: each chord as a bass note plus a triad, with overtones like a real instrument. */
function play(chords: Chord[], tuning = 0): Int16Array {
  const frames = CHORD_SECONDS * SAMPLE_RATE;
  const samples = new Int16Array(chords.length * frames * 2);
  chords.forEach(([root, quality], c) => {
    const notes = [root - 12, root, root + (quality === "major" ? 4 : 3), root + 7];
    const partials = notes.flatMap((note) => {
      const hz = 261.63 * 2 ** ((note + tuning) / 12);
      return [1, 2, 3].map((n) => ({ step: (2 * Math.PI * hz * n) / SAMPLE_RATE, gain: 2000 / n }));
    });
    for (let i = 0; i < frames; i++) {
      const v = partials.reduce((sum, p) => sum + p.gain * Math.sin(p.step * i), 0);
      samples[(c * frames + i) * 2] = samples[(c * frames + i) * 2 + 1] = v;
    }
  });
  return samples;
}

const repeat = (chords: Chord[], times: number) => Array.from({ length: times }, () => chords).flat();
const keysOf = (samples: Int16Array) => detectKeys([analyzePitches(samples, SAMPLE_RATE)]);

// I-vi-IV-V in C, and i-iv-v-i in A minor.
const C_MAJOR: Chord[] = [[0, "major"], [9, "minor"], [5, "major"], [7, "major"]];
const A_MINOR: Chord[] = [[9, "minor"], [2, "minor"], [4, "minor"], [9, "minor"]];
const up = (chords: Chord[], semitones: number) => chords.map(([root, q]): Chord => [root + semitones, q]);

describe("detectKeys", () => {
  it("tells a major key from its relative minor", () => {
    expect(keysOf(play(repeat(C_MAJOR, 4)))).toEqual([{ start: 0, key: { tonic: 0, mode: "major" } }]);
    expect(keysOf(play(repeat(A_MINOR, 4)))).toEqual([{ start: 0, key: { tonic: 9, mode: "minor" } }]);
  });

  it("copes with a song that isn't tuned to A440", () => {
    expect(keysOf(play(repeat(up(C_MAJOR, 3), 4), -0.35))).toEqual([{ start: 0, key: { tonic: 3, mode: "major" } }]);
  });

  it("finds a key change partway through", () => {
    const sections = keysOf(play([...repeat(C_MAJOR, 8), ...repeat(up(C_MAJOR, 2), 8)]));
    expect(sections.map((s) => s.key)).toEqual([
      { tonic: 0, mode: "major" },
      { tonic: 2, mode: "major" },
    ]);
    expect(Math.abs(sections[1].start - 64)).toBeLessThan(7);
  });

  it("combines stems", () => {
    const stem = (chords: Chord[]) => analyzePitches(play(chords), SAMPLE_RATE);
    const silent = analyzePitches(new Int16Array(SAMPLE_RATE * 64), SAMPLE_RATE);
    expect(detectKeys([silent, stem(repeat(C_MAJOR, 4))])[0].key).toEqual({ tonic: 0, mode: "major" });
  });

  it("gives no key for silence or a song too short to tell", () => {
    expect(keysOf(new Int16Array(SAMPLE_RATE * 60))).toEqual([]);
    expect(keysOf(new Int16Array(100))).toEqual([]);
    expect(detectKeys([])).toEqual([]);
  });
});
