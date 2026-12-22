"use client";

import { baseName } from "@/lib/download";
import { useTask } from "@/lib/use-task";
import { loadZip, zipFiles, type OutputFile } from "@/lib/zip";
import { clock } from "./time";
import type { Range } from "./media";
import type { LoadedVideo } from "./use-video";

/** Writes parts of a video to one file, or to a ZIP of separate clips. */
export function useExport() {
  const { state, run, reset } = useTask<{ file: OutputFile; duration: number }>();
  const save = (video: LoadedVideo, parts: Range[], suffix: string, separate = false) =>
    run(async (context) => {
      const { openVideo, cutVideo } = await import("./media");
      const source = await openVideo(video.file);
      const name = `${baseName(video.file.name)}-${suffix}`;
      const duration = parts.reduce((sum, part) => sum + part.end - part.start, 0);
      try {
        if (!separate || parts.length === 1) {
          const { blob, extension } = await cutVideo(source, parts, context);
          return { file: { name: `${name}.${extension}`, blob }, duration };
        }
        await loadZip();
        const files: OutputFile[] = [];
        for (const [index, part] of parts.entries()) {
          const { blob, extension } = await cutVideo(source, [part], context, `Writing clip ${index + 1} of ${parts.length}`);
          files.push({ name: `${name}-${index + 1}-at-${clock(part.start).replace(/:/g, "m")}s.${extension}`, blob });
        }
        return { file: { name: `${name}.zip`, blob: await zipFiles(files) }, duration };
      } finally {
        source.close();
      }
    });
  return { state, save, reset };
}
