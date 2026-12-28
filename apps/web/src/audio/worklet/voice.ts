import { SoundTouch } from "soundtouchjs";
import type { StemKind } from "../mixerProtocol";
import { PcmSource } from "./pcmSource";

/** Input frames fed to SoundTouch per step. */
const CHUNK_FRAMES = 1024;

/**
 * SoundTouch stretches by cutting the sound into pieces and crossfading them.
 * Its default 8ms crossfade is shorter than a single cycle of a bass note
 * (24ms at low E), so the pieces join out of step and the note breaks up.
 * These lengths fit whole cycles. They'd smear sharper sounds, so only bass
 * uses them.
 */
const BASS_STRETCH = { sampleRate: 44100, sequenceMs: 120, seekWindowMs: 30, overlapMs: 40 };

/** One stem: its samples, its own SoundTouch, and its gain. */
export class Voice {
  readonly source: PcmSource;
  private readonly st = new SoundTouch();
  private readonly scratch = new Float32Array(CHUNK_FRAMES * 2);
  private tempo = 1;
  private pitch = 1;
  /** Virtual source position of the next frame to feed. */
  readPos = 0;
  gain = 1;
  target = 1;
  exhausted = false;

  constructor(
    samples: Int16Array,
    private readonly kind: StemKind
  ) {
    this.source = new PcmSource(samples);
    if (kind === "bass") {
      const { sampleRate, sequenceMs, seekWindowMs, overlapMs } = BASS_STRETCH;
      this.st.stretch.setParameters(sampleRate, sequenceMs, seekWindowMs, overlapMs);
    }
    this.reset(0);
  }

  get output() {
    return this.st.outputBuffer;
  }

  get ready(): number {
    return this.output.frameCount;
  }

  /** Restarts the voice at `frame`: audio already buffered isn't valid at a new speed or pitch. */
  setStretch(tempo: number, semitones: number, frame: number): void {
    this.tempo = tempo;
    this.pitch = this.kind === "drums" ? 1 : 2 ** (semitones / 12);
    this.st.tempo = this.tempo;
    this.st.pitch = this.pitch;
    this.reset(frame);
  }

  /** At the original speed and pitch the samples are played untouched. */
  private get bypassed(): boolean {
    return this.tempo === 1 && this.pitch === 1;
  }

  /** Source frames per frame inside the stretch stage, which runs after resampling when pitching down. */
  private get stretchScale(): number {
    return Math.min(1, this.pitch);
  }

  feed(): void {
    const n = this.source.extract(this.scratch, CHUNK_FRAMES, this.readPos);
    if (n === 0) {
      this.exhausted = true;
      return;
    }
    this.readPos += n;
    if (this.bypassed) {
      this.output.putSamples(this.scratch, 0, n);
      return;
    }
    this.st.inputBuffer.putSamples(this.scratch, 0, n);
    this.st.process();
  }

  /** The source position being heard now (virtual, like readPos). */
  get audiblePos(): number {
    return this.readPos - this.buffered() + this.seekLead;
  }

  /** Source frames still buffered inside SoundTouch (not yet audible). */
  private buffered(): number {
    const { st, tempo, pitch } = this;
    // Between the stages, audio is already stretched when pitching up
    // (stretch runs first) but only resampled when pitching down.
    const intermediateScale = pitch > 1 ? tempo / pitch : pitch;
    return (
      st.inputBuffer.frameCount +
      st._intermediateBuffer.frameCount * intermediateScale +
      st.outputBuffer.frameCount * tempo
    );
  }

  /** SoundTouch picks each piece from a search window, so it plays this far ahead on average. */
  private get seekLead(): number {
    return this.bypassed ? 0 : (this.st.stretch.seekLength / 2) * this.stretchScale;
  }

  reset(frame: number): void {
    this.st.clear();
    // Start early by as much as SoundTouch will run ahead (the search window
    // plus the first crossfade, which it swallows). It differs per stem, so
    // without this the stems would play out of time with each other.
    const swallowed = this.bypassed ? 0 : this.st.stretch.overlapLength * this.stretchScale;
    this.readPos = Math.round(frame - this.seekLead - swallowed);
    this.exhausted = false;
  }
}
