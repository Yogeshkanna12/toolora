import {
  ALL_FORMATS, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSink, Conversion, Input,
  Mp4OutputFormat, Output, Quality, QUALITY_HIGH, VideoSampleSink, VideoSampleSource, WavOutputFormat, WebMOutputFormat,
  type AudioCodec, type InputAudioTrack, type InputVideoTrack, type VideoCodec,
} from "mediabunny";
import { LIMITS } from "@/lib/constants";
import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";

export const SOUND_RATE = 16000;

export interface Range {
  start: number;
  end: number;
}

export interface OpenVideo {
  input: Input;
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  /** Seconds, counted from the first picture or sound. */
  duration: number;
  width: number;
  height: number;
  close: () => void;
}

const UNREADABLE = "This video is damaged, or stored in a way this browser cannot read. Playing it in a video app and exporting it as MP4 usually helps.";

export async function openVideo(file: File): Promise<OpenVideo> {
  if (typeof VideoDecoder === "undefined" || typeof AudioDecoder === "undefined") {
    throw new ToolError("This browser cannot process video yet. Use a current version of Chrome, Edge, Firefox or Safari.");
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new ToolError("No picture was found in this file.");
    const audio = await input.getPrimaryAudioTrack();
    if (!(await video.canDecode())) throw new ToolError(`This browser cannot play the ${(await video.getCodec())?.toUpperCase() ?? "video"} format inside this file. Try another browser, or export it as H.264 MP4.`);
    const duration = await input.computeDuration(audio ? [video, audio] : [video]);
    if (!(duration > 0)) throw new ToolError(UNREADABLE);
    if (duration > LIMITS.videoSeconds) throw new ToolError(`This video is ${Math.round(duration / 60)} minutes long. The limit is ${LIMITS.videoSeconds / 60} minutes.`);
    const [width, height] = [await video.getDisplayWidth(), await video.getDisplayHeight()];
    return { input, video, audio: audio && (await audio.canDecode()) ? audio : null, duration, width, height, close: () => input.dispose() };
  } catch (error) {
    input.dispose();
    throw error instanceof ToolError ? error : new ToolError(UNREADABLE);
  }
}

/** The soundtrack as 16 kHz mono, which is what the speech models expect. */
export async function readSound({ input, audio }: OpenVideo, { signal, report }: TaskContext): Promise<Float32Array> {
  if (!audio) throw new ToolError("This video has no sound that this browser can read.");
  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new WavOutputFormat(), target }),
    tracks: "primary",
    video: { discard: true },
    audio: { codec: "pcm-s16", numberOfChannels: 1, sampleRate: SOUND_RATE, forceTranscode: true },
    showWarnings: false,
  });
  if (!conversion.isValid) throw new ToolError("The sound in this video could not be read by this browser.");
  conversion.onProgress = (value) => report("Reading the sound", value);
  const abort = () => void conversion.cancel();
  signal.addEventListener("abort", abort, { once: true });
  try {
    await conversion.execute();
  } finally {
    signal.removeEventListener("abort", abort);
    throwIfAborted(signal);
  }
  const view = new DataView(target.buffer!);
  // Skip the header: chunks are named, and the one we want is called "data".
  let at = 12;
  while (at + 8 < view.byteLength && view.getUint32(at) !== 0x64617461) at += 8 + view.getUint32(at + 4, true) + (view.getUint32(at + 4, true) % 2);
  const samples = new Int16Array(target.buffer!, at + 8, Math.floor((view.byteLength - at - 8) / 2));
  const sound = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) sound[i] = samples[i] / 32768;
  return sound;
}

/** Small pictures from the video, as image addresses that need no clean-up. */
export async function readFrames({ video }: OpenVideo, times: number[], { signal }: Pick<TaskContext, "signal">): Promise<(string | null)[]> {
  const sink = new CanvasSink(video, { width: 320, poolSize: 1 });
  const first = Math.max(0, await video.getFirstTimestamp());
  const frames: (string | null)[] = [];
  for await (const frame of sink.canvasesAtTimestamps(times.map((time) => Math.max(first, time)))) {
    throwIfAborted(signal);
    const canvas = frame?.canvas;
    if (!canvas) frames.push(null);
    else {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext("2d")!.drawImage(canvas, 0, 0);
      frames.push(copy.toDataURL("image/jpeg", 0.72));
    }
  }
  return frames;
}

export interface VisualChange {
  time: number;
  /** From 0, the same picture, to 1. */
  amount: number;
}

/** How much the picture changes, looking about once a second. */
export async function readChanges({ video, duration }: OpenVideo, { signal, report }: TaskContext): Promise<VisualChange[]> {
  const sink = new CanvasSink(video, { width: 48, height: 27, fit: "fill", poolSize: 1 });
  const step = Math.max(1, duration / 400);
  const first = Math.max(0, await video.getFirstTimestamp());
  const times = Array.from({ length: Math.max(1, Math.floor(duration / step)) }, (_, i) => first + i * step);
  const changes: VisualChange[] = [];
  let before: Uint8ClampedArray | null = null;
  let index = 0;
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    throwIfAborted(signal);
    if (frame) {
      const { data } = (frame.canvas.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, 48, 27);
      if (before) {
        let sum = 0;
        for (let i = 0; i < data.length; i++) if (i % 4 !== 3) sum += Math.abs(data[i] - before[i]);
        changes.push({ time: times[index], amount: sum / (48 * 27 * 3 * 255) });
      }
      before = data;
    }
    report("Watching for scene changes", ++index / times.length);
  }
  return changes;
}

interface Recipe {
  video: VideoCodec;
  audio: AudioCodec | null;
  extension: "mp4" | "webm";
}

/** MP4 where the browser can write both halves of it, otherwise WebM. */
async function chooseRecipe(width: number, height: number, sound: { rate: number; channels: number } | null): Promise<Recipe> {
  const size = { width, height, bitrate: QUALITY_HIGH };
  const audio = (codec: AudioCodec) => (sound ? canEncodeAudio(codec, { sampleRate: sound.rate, numberOfChannels: sound.channels, bitrate: 128_000 }) : Promise.resolve(true));
  if ((await canEncodeVideo("avc", size)) && (await audio("aac"))) return { video: "avc", audio: sound && "aac", extension: "mp4" };
  if (await audio("opus")) {
    for (const video of ["vp9", "vp8"] as const) if (await canEncodeVideo(video, size)) return { video, audio: sound && "opus", extension: "webm" };
    if (await canEncodeVideo("avc", size)) return { video: "avc", audio: sound && "opus", extension: "mp4" };
  }
  throw new ToolError("This browser can play video but cannot write it. Use a current version of Chrome or Edge on a computer.");
}

/** Joins the chosen parts of a video into a new one, frame by frame. */
export async function cutVideo(source: OpenVideo, parts: Range[], { signal, report }: TaskContext, label = "Writing the video"): Promise<{ blob: Blob; extension: string }> {
  const { video, audio } = source;
  // Encoders want even sizes.
  const rotated = (await video.getRotation()) % 180 !== 0;
  const even = (value: number) => Math.max(2, value - (value % 2));
  const width = even(rotated ? source.height : source.width);
  const height = even(rotated ? source.width : source.height);
  const channels = audio ? Math.min(2, await audio.getNumberOfChannels()) : 0;
  const rate = audio ? await audio.getSampleRate() : 0;
  // Opus only knows a few rates; the library converts to one of them.
  const recipe = await chooseRecipe(width, height, audio ? { rate: 48_000, channels } : null);
  const target = new BufferTarget();
  const output = new Output({ format: recipe.extension === "mp4" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(), target });
  const measured = (await video.computePacketStats(200)).averageBitrate;
  const bitrate = Math.min(20_000_000, Math.max(400_000, measured * (recipe.video === "avc" ? 1.25 : 1)));
  const pictures = new VideoSampleSource({ codec: recipe.video, quality: new Quality({ bitrate }), keyFrameInterval: 2, transform: { width, height, fit: "fill" } });
  output.addVideoTrack(pictures, { rotation: await video.getRotation() });
  const sounds = recipe.audio ? new AudioSampleSource({ codec: recipe.audio, quality: new Quality({ bitrate: 64_000 * channels }), transform: { sampleRate: 48_000, numberOfChannels: channels } }) : null;
  if (sounds) output.addAudioTrack(sounds);
  const total = parts.reduce((sum, part) => sum + part.end - part.start, 0);

  const writePictures = async () => {
    const sink = new VideoSampleSink(video);
    let offset = 0;
    let latest = -1;
    for (const part of parts) {
      for await (const sample of sink.samples(part.start, part.end)) {
        try {
          throwIfAborted(signal);
          const start = Math.max(part.start, sample.timestamp);
          const end = Math.min(part.end, sample.timestamp + (sample.duration || 1 / 30));
          const time = offset + start - part.start;
          if (end - start < 0.001 || time <= latest) continue;
          latest = time;
          sample.setTimestamp(time);
          sample.setDuration(end - start);
          sample.setRotation(0);
          await pictures.add(sample);
          report(label, Math.min(1, time / total));
        } finally {
          sample.close();
        }
      }
      offset += part.end - part.start;
    }
    pictures.close();
  };

  const writeSounds = async () => {
    if (!sounds || !audio) return;
    const sink = new AudioSampleSink(audio);
    let written = 0; // In samples, so that no rounding adds up over many cuts.
    let offset = 0;
    for (const part of parts) {
      for await (const sample of sink.samples(part.start, part.end)) {
        throwIfAborted(signal);
        const from = Math.max(0, Math.round((part.start - sample.timestamp) * rate));
        const to = Math.min(sample.numberOfFrames, Math.round((part.end - sample.timestamp) * rate));
        if (to > from) {
          const piece = from === 0 && to === sample.numberOfFrames ? sample.clone() : sample.trim(from, to);
          const wanted = Math.round((offset + Math.max(part.start, sample.timestamp) - part.start) * rate);
          // Follow the source over real gaps, otherwise stay seamless.
          if (wanted > written + rate * 0.02) written = wanted;
          piece.setTimestamp(written / rate);
          written += to - from;
          await sounds.add(piece);
          piece.close();
        }
        sample.close();
      }
      offset += part.end - part.start;
    }
    sounds.close();
  };

  try {
    await output.start();
    await Promise.all([writePictures(), writeSounds()]);
    report("Finishing the file");
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  return { blob: new Blob([target.buffer!], { type: recipe.extension === "mp4" ? "video/mp4" : "video/webm" }), extension: recipe.extension };
}
