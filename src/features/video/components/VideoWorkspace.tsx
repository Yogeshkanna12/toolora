"use client";

import { useCallback, useId, type ReactNode } from "react";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import type { AiEngine } from "@/lib/ai/engine";
import { useEngine } from "@/lib/ai/use-engine";
import { useTask, type TaskContext, type TaskState } from "@/lib/use-task";
import type { OpenVideo } from "../media";
import { clock } from "../time";
import { useVideo, type LoadedVideo } from "../use-video";

export interface VideoTools<T> {
  video: LoadedVideo;
  state: TaskState<T>;
  working: boolean;
  /** Runs a job on the opened file, and closes the file afterwards. */
  run: (job: (source: OpenVideo, engine: AiEngine, context: TaskContext) => Promise<T>) => Promise<T | undefined>;
  reset: () => void;
  startOver: () => void;
  /** Plays from a moment. With an end, stops there. */
  play: (from: number, to?: number) => void;
}

interface Props<T> {
  /** Captions to show on the player, as the address of a VTT file. */
  track?: string;
  settings: (tools: VideoTools<T>) => ReactNode;
  /** Below the player: what was found, and what can be done with it. */
  children?: (tools: VideoTools<T>) => ReactNode;
  onClear?: () => void;
}

function Slot<T>({ render, tools }: { render: (tools: VideoTools<T>) => ReactNode; tools: VideoTools<T> }) {
  return render(tools);
}

/** The workspace all AI video tools share: add a video, watch it, run the tool, act on the result. */
export function VideoWorkspace<T>({ track, settings, children, onClear }: Props<T>) {
  const { video, error, opening, open, clear } = useVideo();
  const engine = useEngine();
  const task = useTask<T>();
  const playerId = useId();

  const { run: runTask, reset } = task;
  const file = video?.file;
  const run = useCallback(
    (job: Parameters<VideoTools<T>["run"]>[0]) =>
      runTask(async (context) => {
        (document.getElementById(playerId) as HTMLVideoElement | null)?.pause();
        const { openVideo } = await import("../media");
        const source = await openVideo(file!);
        try {
          return await job(source, engine, context);
        } finally {
          source.close();
        }
      }),
    [runTask, file, engine, playerId],
  );

  const startOver = () => {
    reset();
    onClear?.();
    engine.release();
    clear();
  };

  const play = (from: number, to?: number) => {
    const element = document.getElementById(playerId) as HTMLVideoElement | null;
    if (!element) return;
    element.dataset.stopAt = to === undefined ? "" : String(to);
    element.currentTime = from;
    element.play().catch(() => {});
    element.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  if (!video) {
    return (
      <div className="space-y-4">
        {opening ? <ProcessingStatus state={{ status: "working", label: "Opening your video" }} /> : <FileDropzone kind="video" onFiles={([next]) => void open(next)} />}
        {error && <ProcessingStatus state={{ status: "error", message: error }} />}
      </div>
    );
  }

  const tools: VideoTools<T> = { video, state: task.state, working: task.state.status === "working", run, reset, startOver, play };
  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={video.file.name} size={video.file.size} detail={`${clock(video.duration)} · ${video.width} × ${video.height}${video.hasSound ? "" : " · no sound"}`} onRemove={startOver} disabled={tools.working} />
          <video
            id={playerId}
            src={video.url}
            controls
            playsInline
            preload="metadata"
            aria-label={`Player for ${video.file.name}`}
            onTimeUpdate={({ currentTarget: player }) => {
              if (!player.dataset.stopAt || player.currentTime < Number(player.dataset.stopAt)) return;
              player.dataset.stopAt = "";
              player.pause();
            }}
            className="aspect-video max-h-[60vh] w-full scroll-mt-24 rounded-card border border-line bg-black"
          >
            {track && <track key={track} kind="captions" src={track} label="Your subtitles" default />}
          </video>
          <ProcessingStatus state={task.state} onCancel={reset} />
          {tools.working && video.duration > 600 && <p className="text-sm text-muted">A video this long can take many minutes. Keep this tab open and in front.</p>}
          {children && <Slot render={children} tools={tools} />}
        </>
      }
      settings={<Slot render={settings} tools={tools} />}
    />
  );
}
