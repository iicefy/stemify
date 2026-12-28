import { SoundTouch } from "soundtouchjs";
import { PcmSource } from "./pcmSource";

/** Input frames fed to SoundTouch per step. */
const CHUNK_FRAMES = 1024;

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

  /** `pitched: false` is for stems with no key to change (drums). */
  constructor(
    samples: Int16Array,
    private readonly pitched: boolean
  ) {
    this.source = new PcmSource(samples);
  }

  get output() {
    return this.st.outputBuffer;
  }

  get ready(): number {
    return this.output.frameCount;
  }

  setTempo(tempo: number): void {
    this.tempo = tempo;
    this.st.tempo = tempo;
  }

  /** Call `reset` afterwards: audio already buffered isn't valid at the new pitch. */
  setTranspose(semitones: number): void {
    this.pitch = this.pitched ? 2 ** (semitones / 12) : 1;
    this.st.pitch = this.pitch;
  }

  feed(): void {
    const n = this.source.extract(this.scratch, CHUNK_FRAMES, this.readPos);
    if (n === 0) {
      this.exhausted = true;
      return;
    }
    this.readPos += n;
    this.st.inputBuffer.putSamples(this.scratch, 0, n);
    this.st.process();
  }

  /** Source frames still buffered inside SoundTouch (not yet audible). */
  buffered(): number {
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

  reset(frame: number): void {
    this.st.clear();
    this.readPos = frame;
    this.exhausted = false;
  }
}
