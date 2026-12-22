import { throwIfAborted, ToolError, toUserMessage, yieldToBrowser } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { loadZip, uniqueNames, zipFiles, type OutputFile } from "@/lib/zip";
import type { ImageJob, ImageResult } from "./types";

export interface BatchResult {
  images: ImageResult[];
  failed: { name: string; reason: string }[];
  download: OutputFile;
}

/** Runs one job over every image. A single bad file is reported, not allowed to stop the rest. */
export async function runBatch(files: File[], job: ImageJob, zipName: string, { report, signal }: TaskContext): Promise<BatchResult> {
  if (files.length > 1) await loadZip();
  const done: ImageResult[] = [];
  const failed: BatchResult["failed"] = [];
  for (const [index, file] of files.entries()) {
    report(files.length === 1 ? "Working on your image" : `Image ${index + 1} of ${files.length}`, files.length === 1 ? undefined : index / files.length);
    await yieldToBrowser();
    throwIfAborted(signal);
    try {
      done.push(await job(file, signal));
    } catch (error) {
      throwIfAborted(signal);
      failed.push({ name: file.name, reason: toUserMessage(error) });
    }
  }
  if (!done.length) throw new ToolError(failed.length === 1 ? failed[0].reason : `None of the images could be processed. ${failed[0].reason}`);
  const images = uniqueNames(done);
  if (images.length === 1) return { images, failed, download: images[0] };
  report("Packing the ZIP");
  return { images, failed, download: { name: zipName, blob: await zipFiles(images) } };
}
