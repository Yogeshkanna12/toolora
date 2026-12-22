import type { RunModel } from "./worker";

export const VOICE_FRAME = 512; // 32 ms at 16 kHz

/** Silero VAD: how likely each 32 ms of sound is to contain a voice. */
export async function voiceActivity(run: RunModel, audio: Float32Array, report?: (value: number) => void): Promise<Float32Array> {
  const frames = Math.ceil(audio.length / VOICE_FRAME);
  const result = new Float32Array(frames);
  let h = new Float32Array(128);
  let c = new Float32Array(128);
  for (let i = 0; i < frames; i++) {
    const x = new Float32Array(VOICE_FRAME);
    x.set(audio.subarray(i * VOICE_FRAME, (i + 1) * VOICE_FRAME));
    const out = await run("voice", { x: { data: x, dims: [1, VOICE_FRAME] }, h: { data: h, dims: [2, 1, 64] }, c: { data: c, dims: [2, 1, 64] } }, ["prob", "new_h", "new_c"]);
    result[i] = Number(out.prob.data[0]);
    h = out.new_h.data as Float32Array<ArrayBuffer>;
    c = out.new_c.data as Float32Array<ArrayBuffer>;
    if (i % 256 === 0) report?.(i / frames);
  }
  return result;
}
