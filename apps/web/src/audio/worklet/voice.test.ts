import { describe, expect, it } from "vitest";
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

/** Frequency from upward zero crossings; good to ~1 Hz over a second or more. */
function frequencyOf(samples: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return (crossings * SAMPLE_RATE) / samples.length;
}

function voiceAt(semitones: number, tempo = 1, pitched = true): Voice {
  const voice = new Voice(sine(440), pitched);
  voice.setTempo(tempo);
  voice.setTranspose(semitones);
  voice.reset(0);
  return voice;
}

const semitonesFrom440 = (hz: number) => 12 * Math.log2(hz / 440);

describe("Voice key change", () => {
  it.each([-12, -5, -1, 0, 1, 5, 12])("shifts the pitch by %i semitones", (semitones) => {
    expect(semitonesFrom440(frequencyOf(render(voiceAt(semitones), 2)))).toBeCloseTo(semitones, 1);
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
    const played = (voice.readPos - voice.buffered()) / SAMPLE_RATE;
    expect(Math.abs(played - 2 * tempo)).toBeLessThan(0.06);
  });

  it("leaves an unpitched stem alone", () => {
    expect(semitonesFrom440(frequencyOf(render(voiceAt(7, 1, false), 2)))).toBeCloseTo(0, 1);
  });

  it("changes key cleanly mid-song, in both directions", () => {
    const voice = voiceAt(3);
    render(voice, 0.5);
    for (const semitones of [-3, 0, 4]) {
      voice.setTranspose(semitones);
      voice.reset(SAMPLE_RATE);
      expect(semitonesFrom440(frequencyOf(render(voice, 2)))).toBeCloseTo(semitones, 1);
    }
  });
});
