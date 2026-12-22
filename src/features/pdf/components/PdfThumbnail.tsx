"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { releaseCanvas } from "@/lib/canvas";
import { renderPage } from "../utils/pdfjs";

interface Props {
  document: PDFDocumentProxy;
  page: number;
  className?: string;
}

/**
 * Draws a page only while it is near the viewport and frees the bitmap when it
 * scrolls away, so that a 1,000-page document does not exhaust memory.
 */
export function PdfThumbnail({ document, page, className }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "drawn" | "failed">("waiting");

  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let controller: AbortController | null = null;

    const draw = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const proxy = await document.getPage(page);
        if (current.signal.aborted) return;
        const base = proxy.getViewport({ scale: 1 });
        const box = element.getBoundingClientRect();
        const scale = Math.min(box.width / base.width, box.height / base.height) * Math.min(window.devicePixelRatio || 1, 2);
        const { canvas } = await renderPage(proxy, scale, current.signal);
        if (current.signal.aborted) return releaseCanvas(canvas);
        canvas.className = "max-h-full max-w-full bg-white shadow-md";
        canvas.style.width = `${Math.min(box.width, (box.height * base.width) / base.height)}px`;
        element.replaceChildren(canvas);
        setState("drawn");
      } catch {
        if (!current.signal.aborted) setState("failed");
      }
    };

    const clear = () => {
      controller?.abort();
      element.querySelectorAll("canvas").forEach(releaseCanvas);
      element.replaceChildren();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void draw();
        else {
          clear();
          setState("waiting");
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      clear();
    };
  }, [document, page]);

  return (
    <div className={cn("relative aspect-[3/4] w-full", className)}>
      <div ref={holder} aria-hidden data-state={state} className="absolute inset-0 flex items-center justify-center" />
      {state === "waiting" && <div className="absolute inset-[12%] animate-pulse rounded-xs bg-white/10" />}
      {state === "failed" && <p className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-muted">No preview</p>}
    </div>
  );
}
