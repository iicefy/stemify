/** A key: tonic as a pitch class (0 = C ... 11 = B) plus mode. */
export interface MusicalKey {
  tonic: number;
  mode: "major" | "minor";
}

/** The key from `start` (seconds) until the next section, or the end of the song. */
export interface KeySection {
  start: number;
  key: MusicalKey;
}

/** How much of each pitch a stem contains, one histogram per time block. */
export interface PitchContent {
  blockSeconds: number;
  blocks: Float64Array[];
}

const FFT_SIZE = 8192;
// Notes only matter up to ~2 kHz, so analyse at about 11 kHz: a quarter of
// the work and four times the pitch resolution for the same FFT size.
const ANALYSIS_RATE = 11025;
const MIN_HZ = 55;
const MAX_HZ = 2000;
/** Histogram bins per semitone, fine enough to measure how far off A440 a song is tuned. */
const BINS_PER_SEMITONE = 10;
const HISTOGRAM_BINS = 12 * BINS_PER_SEMITONE;
/** Peaks quieter than this share of the frame's loudest one are mostly leakage and noise. */
const PEAK_FLOOR = 0.05;

// How strongly each scale degree is felt in a key (Temperley's
// revision of the Krumhansl-Kessler profiles).
const PROFILES = {
  major: [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4],
  minor: [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4],
} as const;

/** FFT windows per block (about 6s): long enough to hear several chords. */
const WINDOWS_PER_BLOCK = 8;
/**
 * How much better (in summed correlation) a different key must fit before it
 * counts as a key change. High enough that a passing chord or a drift to a
 * closely related key doesn't, low enough to catch a chorus that moves up.
 */
const KEY_CHANGE_COST = 3;
/** Below this fit there's no clear key (e.g. speech or pure percussion). */
const MIN_FIT = 0.5;

const HANN = Float64Array.from({ length: FFT_SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE));
const COS = Float64Array.from({ length: FFT_SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT_SIZE));
const SIN = Float64Array.from({ length: FFT_SIZE / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / FFT_SIZE));

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 1, j = 0; i < FFT_SIZE; i++) {
    let bit = FFT_SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const half = size >> 1;
    const stride = FFT_SIZE / size;
    for (let start = 0; start < FFT_SIZE; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = COS[k * stride];
        const wi = -SIN[k * stride];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/**
 * Measures which pitches (octaves folded together) a stem plays over time.
 * `samples` is interleaved stereo.
 */
export function analyzePitches(samples: Int16Array, sampleRate: number): PitchContent {
  const blocks: Float64Array[] = [];
  const step = Math.max(1, Math.round(sampleRate / ANALYSIS_RATE));
  const hzPerBin = sampleRate / step / FFT_SIZE;
  const minBin = Math.ceil(MIN_HZ / hzPerBin);
  const maxBin = Math.floor(MAX_HZ / hzPerBin);
  const windowFrames = FFT_SIZE * step;
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  const mag = new Float64Array(maxBin + 2);

  const windows = Math.floor(samples.length / 2 / windowFrames);
  for (let w = 0; w < windows; w++) {
    if (w % WINDOWS_PER_BLOCK === 0) blocks.push(new Float64Array(HISTOGRAM_BINS));
    const histogram = blocks[blocks.length - 1];
    // Averaging each group of `step` frames downsamples with enough
    // low-pass filtering for this purpose.
    let s = w * windowFrames * 2;
    for (let i = 0; i < FFT_SIZE; i++) {
      let sum = 0;
      for (let k = 0; k < step; k++, s += 2) sum += samples[s] + samples[s + 1];
      re[i] = sum * HANN[i];
      im[i] = 0;
    }
    fft(re, im);

    let loudest = 0;
    for (let b = minBin - 1; b <= maxBin + 1; b++) {
      mag[b] = Math.hypot(re[b], im[b]);
      if (mag[b] > loudest) loudest = mag[b];
    }
    const floor = loudest * PEAK_FLOOR;
    for (let b = minBin; b <= maxBin; b++) {
      const m = mag[b];
      if (m <= floor || m < mag[b - 1] || m <= mag[b + 1]) continue;
      // Parabolic fit through the peak: pitch far finer than one FFT bin.
      const offset = (0.5 * (mag[b - 1] - mag[b + 1])) / (mag[b - 1] - 2 * m + mag[b + 1]);
      const semitone = 12 * Math.log2(((b + offset) * hzPerBin) / 440) + 9; // 0 = C
      const bin = Math.round(semitone * BINS_PER_SEMITONE);
      histogram[((bin % HISTOGRAM_BINS) + HISTOGRAM_BINS) % HISTOGRAM_BINS] += m;
    }
  }
  return { blockSeconds: (WINDOWS_PER_BLOCK * windowFrames) / sampleRate, blocks };
}

/** How far the song is tuned from A440, in semitones (-0.5..0.5). */
function estimateTuning(blocks: Float64Array[]): number {
  let x = 0;
  let y = 0;
  for (const block of blocks) {
    block.forEach((weight, bin) => {
      const angle = (2 * Math.PI * bin) / BINS_PER_SEMITONE;
      x += weight * Math.cos(angle);
      y += weight * Math.sin(angle);
    });
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/** Folds a fine histogram into the 12 pitch classes. */
function toPitchClasses(histogram: Float64Array, tuning: number): number[] {
  const classes = new Array<number>(12).fill(0);
  histogram.forEach((weight, bin) => {
    classes[(Math.round(bin / BINS_PER_SEMITONE - tuning) + 12) % 12] += weight;
  });
  return classes;
}

function correlation(a: readonly number[], b: readonly number[]): number {
  const meanA = a.reduce((s, v) => s + v, 0) / a.length;
  const meanB = b.reduce((s, v) => s + v, 0) / b.length;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((v, i) => {
    ab += (v - meanA) * (b[i] - meanB);
    aa += (v - meanA) ** 2;
    bb += (b[i] - meanB) ** 2;
  });
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

const KEYS: MusicalKey[] = (["major", "minor"] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode }))
);

/** How well each of KEYS explains these pitches, -1..1. */
function fitKeys(classes: number[]): number[] {
  return KEYS.map(({ tonic, mode }) =>
    correlation(
      classes.map((_, degree) => classes[(degree + tonic) % 12]),
      PROFILES[mode]
    )
  );
}

/**
 * The song's key, as sections so that key changes show up: the sequence of
 * keys that best fits all blocks, where every change has a cost (Viterbi).
 * Pass the pitched stems only; drums just add noise. Empty if there's no
 * clear key.
 */
export function detectKeys(stems: PitchContent[]): KeySection[] {
  const blockCount = Math.max(0, ...stems.map((s) => s.blocks.length));
  if (blockCount === 0) return [];
  const blocks = Array.from({ length: blockCount }, (_, b) => {
    const sum = new Float64Array(HISTOGRAM_BINS);
    for (const stem of stems) stem.blocks[b]?.forEach((weight, bin) => (sum[bin] += weight));
    return sum;
  });
  const tuning = estimateTuning(blocks);
  const fits = blocks.map((block) => fitKeys(toPitchClasses(block, tuning)));

  let totals = fits[0];
  const cameFrom: number[][] = [];
  for (const fit of fits.slice(1)) {
    const best = totals.indexOf(Math.max(...totals));
    const switched = totals[best] - KEY_CHANGE_COST;
    cameFrom.push(totals.map((total, k) => (total >= switched ? k : best)));
    totals = totals.map((total, k) => Math.max(total, switched) + fit[k]);
  }

  let key = totals.indexOf(Math.max(...totals));
  const path = [key];
  for (const from of cameFrom.reverse()) path.unshift((key = from[key]));

  const meanFit = path.reduce((sum, k, b) => sum + fits[b][k], 0) / path.length;
  if (meanFit < MIN_FIT) return [];

  const { blockSeconds } = stems[0];
  return path.flatMap((k, b) => (b > 0 && k === path[b - 1] ? [] : [{ start: b * blockSeconds, key: KEYS[k] }]));
}
