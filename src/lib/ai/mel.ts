const SIZE = 400;
const HOP = 160;
const BANDS = 80;
const BINS = SIZE / 2 + 1;

const hann = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));

/** Slaney mel filters: narrow triangles up to 1 kHz, then wider and wider ones. */
const filters = (() => {
  const step = Math.log(6.4) / 27;
  const toMel = (hz: number) => (hz < 1000 ? (hz * 3) / 200 : 15 + Math.log(hz / 1000) / step);
  const toHz = (mel: number) => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp(step * (mel - 15)));
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => toHz((toMel(8000) * i) / (BANDS + 1)));
  return Array.from({ length: BANDS }, (_, band) => {
    const [low, mid, high] = edges.slice(band, band + 3);
    const weights: [number, number][] = [];
    for (let bin = 0; bin < BINS; bin++) {
      const hz = (bin * 16000) / SIZE;
      const weight = Math.min((hz - low) / (mid - low), (high - hz) / (high - mid));
      if (weight > 0) weights.push([bin, (weight * 2) / (high - low)]);
    }
    return weights;
  });
})();

const cos = Float64Array.from({ length: SIZE }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const sin = Float64Array.from({ length: SIZE }, (_, i) => Math.sin((2 * Math.PI * i) / SIZE));

/** Halves the problem while the length is even (400 to 25), then sums directly. */
function fft(input: Float64Array, offset: number, stride: number, length: number, re: Float64Array, im: Float64Array, at: number) {
  if (length % 2) {
    for (let k = 0; k < length; k++) {
      let r = 0;
      let i = 0;
      for (let n = 0; n < length; n++) {
        const angle = (((k * n) % length) * SIZE) / length;
        r += input[offset + n * stride] * cos[angle];
        i -= input[offset + n * stride] * sin[angle];
      }
      re[at + k] = r;
      im[at + k] = i;
    }
    return;
  }
  const half = length / 2;
  fft(input, offset, stride * 2, half, re, im, at);
  fft(input, offset + stride, stride * 2, half, re, im, at + half);
  for (let k = 0; k < half; k++) {
    const angle = (k * SIZE) / length;
    const r = re[at + half + k] * cos[angle] + im[at + half + k] * sin[angle];
    const i = im[at + half + k] * cos[angle] - re[at + half + k] * sin[angle];
    re[at + half + k] = re[at + k] - r;
    im[at + half + k] = im[at + k] - i;
    re[at + k] += r;
    im[at + k] += i;
  }
}

/** The picture of sound that Whisper reads: 80 pitch bands, 100 columns a second. `audio` is 16 kHz mono. */
export function logMel(audio: Float32Array): Float32Array {
  const frames = Math.floor(audio.length / HOP);
  const mel = new Float32Array(BANDS * frames);
  const frame = new Float64Array(SIZE);
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  let peak = -Infinity;
  for (let t = 0; t < frames; t++) {
    for (let n = 0; n < SIZE; n++) {
      let index = t * HOP + n - SIZE / 2;
      if (index < 0) index = -index;
      if (index >= audio.length) index = 2 * audio.length - 2 - index;
      frame[n] = (audio[index] ?? 0) * hann[n];
    }
    fft(frame, 0, 1, SIZE, re, im, 0);
    for (let band = 0; band < BANDS; band++) {
      let sum = 0;
      for (const [bin, weight] of filters[band]) sum += weight * (re[bin] ** 2 + im[bin] ** 2);
      const value = Math.log10(Math.max(sum, 1e-10));
      mel[band * frames + t] = value;
      if (value > peak) peak = value;
    }
  }
  for (let i = 0; i < mel.length; i++) mel[i] = (Math.max(mel[i], peak - 8) + 4) / 4;
  return mel;
}
