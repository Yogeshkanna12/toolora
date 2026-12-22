"use client";

import { Brush, Eraser, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { Slider } from "@/components/ui/Slider";
import { cn } from "@/lib/cn";
import type { Photo } from "../use-photo";

const VIEW = 1200;
const COLOUR = "rgb(255 60 120)";

interface Props {
  photo: Photo;
  /** Holds the marks, solid where painted. Owned by the tool, so that it survives a run. */
  mask: HTMLCanvasElement;
  /** Changes whenever the tool itself has drawn on the mask. */
  revision?: number;
  disabled: boolean;
  onChange: (painted: boolean) => void;
}

/** Size of the mask for a photo: smaller than the photo, but the same shape. */
export function maskSize({ width, height }: { width: number; height: number }) {
  const scale = Math.min(1, VIEW / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function isPainted(mask: HTMLCanvasElement): boolean {
  const { data } = mask.getContext("2d")!.getImageData(0, 0, mask.width, mask.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] > 8) return true;
  return false;
}

/** Paint over a photo with a mouse, finger, pen or the keyboard. */
export function MaskEditor({ photo, mask, revision = 0, disabled, onChange }: Props) {
  const picture = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<"paint" | "erase">("paint");
  const [size, setSize] = useState(6);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [undoable, setUndoable] = useState(false);

  const { width, height } = maskSize(photo);
  const radius = (Math.min(width, height) * size) / 200;

  const refresh = () => {
    const view = marks.current;
    const context = view?.getContext("2d");
    if (!view || !context) return;
    context.clearRect(0, 0, view.width, view.height);
    context.drawImage(mask, 0, 0);
  };

  useEffect(() => {
    picture.current!.getContext("2d")!.drawImage(photo.canvas, 0, 0, width, height);
  }, [photo, width, height]);

  useEffect(refresh, [mask, revision]);

  const remember = () => {
    history.current.push(mask.getContext("2d")!.getImageData(0, 0, width, height));
    if (history.current.length > 15) history.current.shift();
    setUndoable(true);
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = mask.getContext("2d")!;
    context.globalCompositeOperation = mode === "paint" ? "source-over" : "destination-out";
    context.strokeStyle = COLOUR;
    context.lineWidth = radius * 2;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x + 0.01, to.y);
    context.stroke();
    context.globalCompositeOperation = "source-over";
    refresh();
  };

  const place = (event: PointerEvent) => {
    const box = marks.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height };
  };

  const finish = () => {
    if (!last.current) return;
    last.current = null;
    onChange(isPainted(mask));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (disabled) return;
    const at = cursor ?? { x: width / 2, y: height / 2 };
    const step = event.shiftKey ? radius * 4 : radius;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      setCursor({ x: Math.min(width, Math.max(0, at.x + dx)), y: Math.min(height, Math.max(0, at.y + dy)) });
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setCursor(at);
      remember();
      stroke(at, at);
      onChange(isPainted(mask));
    }
  };

  const undo = () => {
    const previous = history.current.pop();
    if (previous) mask.getContext("2d")!.putImageData(previous, 0, 0);
    setUndoable(history.current.length > 0);
    refresh();
    onChange(isPainted(mask));
  };

  const clear = () => {
    remember();
    mask.getContext("2d")!.clearRect(0, 0, width, height);
    refresh();
    onChange(false);
  };

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-3 py-2">
        <div className="flex" role="group" aria-label="Brush">
          <IconButton icon={Brush} label="Paint" aria-pressed={mode === "paint"} disabled={disabled} onClick={() => setMode("paint")} className={cn(mode === "paint" && "bg-primary/30 text-white")} />
          <IconButton icon={Eraser} label="Erase marks" aria-pressed={mode === "erase"} disabled={disabled} onClick={() => setMode("erase")} className={cn(mode === "erase" && "bg-primary/30 text-white")} />
        </div>
        <div className="min-w-36 flex-1"><Slider label="Brush size" value={size} min={1} max={30} display={`${size}`} disabled={disabled} onChange={setSize} /></div>
        <div className="flex">
          <IconButton icon={Undo2} label="Undo" disabled={disabled || !undoable} onClick={undo} />
          <IconButton icon={Trash2} label="Clear marks" disabled={disabled} onClick={clear} />
        </div>
      </div>
      <div className="grid place-items-center bg-background">
        <div className="relative" style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(70vh * ${width / height}))` }}>
          <canvas ref={picture} width={width} height={height} aria-hidden className="absolute inset-0 size-full" />
          <canvas
            ref={marks}
            width={width}
            height={height}
            role="application"
            tabIndex={0}
            aria-label={`Paint on ${photo.file.name}. Arrow keys move the brush, Space paints, Shift moves faster.`}
            className={cn("absolute inset-0 size-full touch-none opacity-60 focus-visible:outline-2 focus-visible:-outline-offset-2", disabled ? "cursor-not-allowed" : "cursor-crosshair")}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              if (disabled || event.button) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              remember();
              last.current = place(event);
              stroke(last.current, last.current);
            }}
            onPointerMove={(event) => {
              const next = place(event);
              setCursor(next);
              if (!last.current) return;
              stroke(last.current, next);
              last.current = next;
            }}
            onPointerUp={finish}
            onPointerCancel={finish}
            onPointerLeave={() => !last.current && setCursor(null)}
          />
          {cursor && !disabled && (
            <span aria-hidden className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border-2 border-white mix-blend-difference" style={{ left: `${(cursor.x / width) * 100}%`, top: `${(cursor.y / height) * 100}%`, width: `${((radius * 2) / width) * 100}%` }} />
          )}
        </div>
      </div>
    </div>
  );
}
