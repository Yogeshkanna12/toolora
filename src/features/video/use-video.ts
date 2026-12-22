"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toUserMessage } from "@/lib/errors";

export interface LoadedVideo {
  file: File;
  url: string;
  duration: number;
  width: number;
  height: number;
  hasSound: boolean;
}

/** Opens one video and checks that this browser can read it. The media code loads only when it is needed. */
export function useVideo() {
  const [video, setVideo] = useState<LoadedVideo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const url = useRef<string | null>(null);
  const turn = useRef(0);

  const release = useCallback(() => {
    turn.current++;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  const clear = useCallback(() => {
    release();
    setVideo(null);
    setError(null);
    setOpening(false);
  }, [release]);

  const open = useCallback(async (file: File) => {
    clear();
    const mine = turn.current;
    setOpening(true);
    try {
      const { openVideo } = await import("./media");
      const { duration, width, height, audio, close } = await openVideo(file);
      close();
      if (mine !== turn.current) return;
      url.current = URL.createObjectURL(file);
      setVideo({ file, url: url.current, duration, width, height, hasSound: Boolean(audio) });
    } catch (cause) {
      if (mine === turn.current) setError(toUserMessage(cause));
    }
    if (mine === turn.current) setOpening(false);
  }, [clear]);

  useEffect(() => release, [release]);

  return { video, error, opening, open, clear };
}
