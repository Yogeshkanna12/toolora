"use client";

import { useEffect, useRef, useState } from "react";
import { canvasToBlob, createCanvas, releaseCanvas } from "./canvas";
import { DAMAGED, openImage } from "./image-info";
import { ToolError } from "./errors";

export interface ImageItem {
  id: string;
  file: File;
  /** These are missing while the image is being opened. */
  thumbnail?: string;
  width?: number;
  height?: number;
  /** Why the image cannot be used. */
  error?: string;
}

/** A small copy, because holding dozens of full-size photos in memory crashes phones. */
async function preview(file: File) {
  const { bitmap, info } = await openImage(file);
  try {
    const scale = Math.min(1, 360 / Math.max(info.width, info.height));
    const { canvas, context } = createCanvas(Math.max(1, Math.round(info.width * scale)), Math.max(1, Math.round(info.height * scale)));
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // WebP keeps transparency. Browsers that cannot write it fall back to PNG, which does too.
    const blob = await canvasToBlob(canvas, "image/webp", 0.8);
    releaseCanvas(canvas);
    return { thumbnail: URL.createObjectURL(blob), width: info.width, height: info.height };
  } finally {
    bitmap.close();
  }
}

/** The list of images a tool is working on, with previews that clean up after themselves. */
export function useImageFiles() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const nextId = useRef(0);
  const urls = useRef(new Map<string, string>());
  const removed = useRef(new Set<string>());
  const mounted = useRef(true);

  useEffect(() => {
    const active = urls.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.forEach((url) => URL.revokeObjectURL(url));
      active.clear();
    };
  }, []);

  const add = async (files: File[]) => {
    const added = files.map((file) => ({ id: String(nextId.current++), file }));
    setItems((current) => [...current, ...added]);
    // One at a time: decoding many large photos in parallel can exhaust memory.
    for (const { id, file } of added) {
      if (removed.current.has(id)) continue;
      const result: Partial<ImageItem> = await preview(file).catch((error: unknown) => ({
        error: error instanceof ToolError ? error.message : DAMAGED,
      }));
      if (!mounted.current || removed.current.has(id)) {
        if (result.thumbnail) URL.revokeObjectURL(result.thumbnail);
        if (!mounted.current) return;
        continue;
      }
      if (result.thumbnail) urls.current.set(id, result.thumbnail);
      setItems((current) => current.map((item) => (item.id === id ? { ...item, ...result } : item)));
    }
  };

  const remove = (id: string) => {
    removed.current.add(id);
    const url = urls.current.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.current.delete(id);
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const clear = () => items.forEach((item) => remove(item.id));

  return { items, setItems, add, remove, clear };
}
