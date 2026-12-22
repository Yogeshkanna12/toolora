"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { drawImage } from "@/features/image/render";
import { releaseCanvas } from "@/lib/canvas";
import { toUserMessage } from "@/lib/errors";
import { openImage, type ImageFormat } from "@/lib/image-info";

export interface Photo {
  file: File;
  format: ImageFormat;
  /** The picture, upright and at full size. */
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

/** Opens one photo, and releases its memory when it is replaced or the visitor leaves. */
export function usePhoto() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const current = useRef<HTMLCanvasElement | null>(null);
  const turn = useRef(0);

  const clear = useCallback(() => {
    turn.current++;
    setPhoto(null);
    setError(null);
    setOpening(false);
    if (current.current) releaseCanvas(current.current);
    current.current = null;
  }, []);

  const open = useCallback(async (file: File) => {
    clear();
    const mine = ++turn.current;
    setOpening(true);
    try {
      const { bitmap, info } = await openImage(file);
      if (mine !== turn.current) return bitmap.close();
      const canvas = drawImage(bitmap, { width: bitmap.width, height: bitmap.height });
      bitmap.close();
      current.current = canvas;
      setPhoto({ file, format: info.format, canvas, width: canvas.width, height: canvas.height });
    } catch (cause) {
      if (mine === turn.current) setError(toUserMessage(cause));
    }
    if (mine === turn.current) setOpening(false);
  }, [clear]);

  useEffect(() => () => {
    turn.current++;
    if (current.current) releaseCanvas(current.current);
  }, []);

  return { photo, error, opening, open, clear };
}
