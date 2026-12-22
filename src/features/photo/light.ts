/** Where the darkest and brightest usable tones of each channel lie, and the middle of the picture. */
export function measureLight(data: Uint8ClampedArray) {
  const counts = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  const luma = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    for (let c = 0; c < 3; c++) counts[c][data[i + c]]++;
    luma[Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)]++;
    total++;
  }
  const at = (histogram: Uint32Array, share: number) => {
    let sum = 0;
    for (let value = 0; value < 256; value++) {
      sum += histogram[value];
      if (sum >= total * share) return value;
    }
    return 255;
  };
  const range = (histogram: Uint32Array) => ({ low: at(histogram, 0.004), high: at(histogram, 0.996) });
  return { channels: counts.map(range), luma: { ...range(luma), middle: at(luma, 0.5) } };
}

/**
 * Stretches flat tones and lifts dark pictures, within limits, so a night
 * scene still looks like night. `fade` also corrects each colour on its own,
 * which undoes the yellowing of old prints.
 */
export function lightCurves(light: ReturnType<typeof measureLight>, fade: boolean): Uint8ClampedArray[] {
  return light.channels.map((channel) => {
    const { low, high } = fade ? channel : light.luma;
    const black = Math.min(low, fade ? 90 : 45);
    const white = Math.max(high, fade ? 130 : 120);
    const middle = Math.min(0.95, Math.max(0.02, (light.luma.middle - black) / (white - black)));
    const gamma = Math.min(1.12, Math.max(0.5, Math.log(0.42) / Math.log(middle)));
    const curve = new Uint8ClampedArray(256);
    for (let value = 0; value < 256; value++) {
      const x = Math.min(1, Math.max(0, (value - black) / (white - black)));
      const lifted = x ** (1 + (gamma - 1) * 0.85);
      curve[value] = 255 * (lifted + 0.12 * lifted * (1 - lifted) * (2 * lifted - 1)) + 0.5;
    }
    return curve;
  });
}

export function balanceLight(canvas: HTMLCanvasElement, fade = false): void {
  const context = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const small = document.createElement("canvas");
  const shrink = Math.min(1, 512 / Math.max(width, height));
  small.width = Math.max(1, Math.round(width * shrink));
  small.height = Math.max(1, Math.round(height * shrink));
  const view = small.getContext("2d", { willReadFrequently: true })!;
  view.drawImage(canvas, 0, 0, small.width, small.height);
  const curves = lightCurves(measureLight(view.getImageData(0, 0, small.width, small.height).data), fade);
  for (let y = 0; y < height; y += 256) {
    const strip = context.getImageData(0, y, width, Math.min(256, height - y));
    for (let i = 0; i < strip.data.length; i += 4) for (let c = 0; c < 3; c++) strip.data[i + c] = curves[c][strip.data[i + c]];
    context.putImageData(strip, 0, y);
  }
}
