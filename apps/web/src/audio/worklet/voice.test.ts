import { describe, expect, it } from "vitest";
import type { StemKind } from "../mixerProtocol";
import { Voice } from "./voice";

const SAMPLE_RATE = 44100;
const SECONDS = 4;

function sine(hz: number): Int16Array {
  const samples = new Int16Array(SAMPLE_RATE * SECONDS * 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.sin((2 * Math.PI * hz * (i >> 1)) / SAMPLE_RATE) * 16000;
  }
  return samples;
}

/** Plays `seconds` of output and returns its left channel. */
function render(voice: Voice, seconds: number): Float32Array {
  const frames = Math.round(seconds * SAMPLE_RATE);
  while (voice.ready < frames && !voice.exhausted) voice.feed();
  const { vector, startIndex } = voice.output;
  const left = Float32Array.from({ length: frames }, (_, i) => vector[startIndex + i * 2]);
  voice.output.receive(frames);
  return left;
}

/**
 * Frequency from upward zero crossings; good to ~1 Hz over a second or more.
 * Skips the start, where a stretched voice is briefly silent.
 */
function frequencyOf(output: Float32Array): number {
  const samples = output.subarray(SAMPLE_RATE / 4);
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return (crossings * SAMPLE_RATE) / samples.length;
}

function voiceAt(semitones: number, tempo = 1, kind: StemKind = "other", samples = sine(440)): Voice {
  const voice = new Voice(samples, kind);
  voice.setStretch(tempo, semitones, 0);
  return voice;
}

const semitonesFrom440 = (hz: number) => 12 * Math.log2(hz / 440);

/** Share of the energy that isn't a steady tone at `hz`, in dB. A clean tone is far below zero. */
function impurity(samples: Float32Array, hz: number): number {
  let c = 0;
  let s = 0;
  let energy = 0;
  samples.forEach((v, i) => {
    const phase = (2 * Math.PI * hz * i) / SAMPLE_RATE;
    c += v * Math.cos(phase);
    s += v * Math.sin(phase);
    energy += v * v;
  });
  const tone = (2 * (c * c + s * s)) / samples.length;
  return 10 * Math.log10(Math.max(1e-9, (energy - tone) / energy));
}

/** When a sound that starts one second into the source is first heard. */
function onsetSeconds(kind: StemKind, semitones: number, tempo: number): number {
  const samples = sine(kind === "bass" ? 110 : 440).fill(0, 0, SAMPLE_RATE * 2);
  const out = render(voiceAt(semitones, tempo, kind, samples), 2.5);
  return out.findIndex((v) => Math.abs(v) > 0.2) / SAMPLE_RATE;
}

describe("Voice", () => {
  it.each(["drums", "bass", "other"] as const)("plays %s untouched at the original speed and key", (kind) => {
    const samples = sine(41.2);
    const out = render(voiceAt(0, 1, kind, samples), 2);
    expect(out.every((v, i) => v === Math.fround(samples[i * 2] / 32768))).toBe(true);
  });

  it.each([-12, -5, -1, 0, 1, 5, 12])("shifts the pitch by %i semitones", (semitones) => {
    expect(semitonesFrom440(frequencyOf(render(voiceAt(semitones), 2)))).toBeCloseTo(semitones, 1);
  });

  it.each([
    [0.5, 0],
    [0.75, 0],
    [1.25, 0],
    [1, 2],
    [1, -2],
  ])("keeps low bass notes clean at %fx and %i semitones", (tempo, semitones) => {
    for (const hz of [41.2, 55, 82.4]) {
      const out = render(voiceAt(semitones, tempo, "bass", sine(hz)), 2).subarray(SAMPLE_RATE);
      expect(impurity(out, hz * 2 ** (semitones / 12))).toBeLessThan(-20);
    }
  });

  it.each([
    [-12, 1],
    [7, 1],
    [12, 0.5],
    [-12, 1.5],
    [3, 1.5],
  ])("keeps the song position right at %i semitones and %fx speed", (semitones, tempo) => {
    const voice = voiceAt(semitones, tempo);
    render(voice, 2);
    expect(Math.abs(voice.audiblePos / SAMPLE_RATE - 2 * tempo)).toBeLessThan(0.02);
  });

  it.each([
    [0, 0.75],
    [0, 1.25],
    [3, 1],
    [-3, 1],
  ])("keeps every kind of stem in time at %i semitones and %fx speed", (semitones, tempo) => {
    for (const kind of ["drums", "bass", "other"] as const) {
      expect(Math.abs(onsetSeconds(kind, semitones, tempo) - 1 / tempo)).toBeLessThan(0.03);
    }
  });

  it("never changes the pitch of drums", () => {
    expect(semitonesFrom440(frequencyOf(render(voiceAt(7, 0.8, "drums"), 2)))).toBeCloseTo(0, 1);
  });

  it("changes key cleanly mid-song, in both directions", () => {
    const voice = voiceAt(3);
    render(voice, 0.5);
    for (const semitones of [-3, 0, 4]) {
      voice.setStretch(1, semitones, SAMPLE_RATE);
      expect(semitonesFrom440(frequencyOf(render(voice, 2)))).toBeCloseTo(semitones, 1);
    }
  });
});
