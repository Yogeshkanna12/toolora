"use client";

import { Eraser, Hand, Paintbrush, RotateCcw, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Slider } from "@/components/ui/Slider";
import { cn } from "@/lib/cn";
import { CompareSlider } from "./CompareSlider";

export type Backdrop = "none" | "white" | "black";
type View = "side" | "slider" | "touch";
type Tool = "restore" | "remove" | "move";

/** Green keeps, red removes. See refineMask. */
const MARK = { restore: "rgb(0 255 0)", remove: "rgb(255 0 0)" } as const;

interface Props {
  name: string;
  /** The photo, small enough to work on quickly. */
  original: HTMLCanvasElement;
  /** The cut-out at the same size. Redrawn by the tool. */
  result: HTMLCanvasElement;
  /** Changes whenever `result` was redrawn. */
  revision: number;
  /** Brush marks. Owned by the tool. */
  touch: HTMLCanvasElement;
  backdrop: Backdrop;
  disabled: boolean;
  /** Called when a brush stroke is finished or undone. */
  onTouched: () => void;
}

const backdropClass: Record<Backdrop, string> = { none: "checkerboard", white: "bg-white", black: "bg-black" };

/** Shows the original beside the result, and lets people correct what the AI got wrong. */
export function CutoutEditor(props: Props) {
  const { name, original, result, revision, backdrop } = props;
  const [view, setView] = useState<View>("side");
  const wide = original.width > original.height * 1.1;
  return (
    <div className="space-y-4">
      <OptionGroup
        legend="View"
        hideLegend
        value={view}
        onChange={setView}
        options={[{ value: "side", label: "Side by side" }, { value: "slider", label: "Slider" }, { value: "touch", label: "Touch up" }]}
      />
      {view === "side" && (
        <div className={cn("grid gap-3", wide ? "sm:grid-cols-2" : "grid-cols-2")}>
          <figure>
            <Picture source={original} revision={0} label={`Original of ${name}`} className="rounded-card border border-line" />
            <figcaption className="mt-2 text-center text-sm text-muted">Original</figcaption>
          </figure>
          <figure>
            <Picture source={result} revision={revision} label={`${name} without its background`} className={cn("rounded-card border border-line", backdropClass[backdrop])} />
            <figcaption className="mt-2 text-center text-sm text-muted">Result</figcaption>
          </figure>
        </div>
      )}
      {view === "slider" && <Compare original={original} result={result} revision={revision} backdrop={backdrop} />}
      {view === "touch" && <TouchUp {...props} />}
    </div>
  );
}

function draw(target: HTMLCanvasElement, source: HTMLCanvasElement) {
  if (target.width !== source.width) target.width = source.width;
  if (target.height !== source.height) target.height = source.height;
  const context = target.getContext("2d")!;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

function Picture({ source, revision, label, className }: { source: HTMLCanvasElement; revision: number; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => draw(ref.current!, source), [source, revision]);
  return <canvas ref={ref} role="img" aria-label={label} className={cn("mx-auto block max-h-[70vh] max-w-full", className)} />;
}

/** The slider works with files, so it gets the pictures as they would be saved. */
function Compare({ original, result, revision, backdrop }: Pick<Props, "original" | "result" | "revision" | "backdrop">) {
  const [files, setFiles] = useState<{ before: Blob; after: Blob } | null>(null);
  useEffect(() => {
    let current = true;
    const canvas = document.createElement("canvas");
    const save = (source: HTMLCanvasElement, fill?: string) => {
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext("2d")!;
      if (fill) {
        context.fillStyle = fill;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(source, 0, 0);
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    };
    void (async () => {
      const before = await save(original);
      const after = await save(result, backdrop === "none" ? undefined : backdrop);
      if (current && before && after) setFiles({ before, after });
      canvas.width = canvas.height = 0;
    })();
    return () => {
      current = false;
    };
  }, [original, result, revision, backdrop]);
  return files ? <CompareSlider {...files} width={original.width} height={original.height} /> : <p className="py-20 text-center text-muted">Preparing the comparison…</p>;
}

function TouchUp({ name, original, result, revision, touch, backdrop, disabled, onTouched }: Props) {
  const { width, height } = original;
  const surface = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const history = useRef<ImageData[]>([]);
  const [tool, setTool] = useState<Tool>("restore");
  const [size, setSize] = useState(8);
  const [zoom, setZoom] = useState(1);
  const [undoable, setUndoable] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const radius = Math.max(1, (Math.min(width, height) * size) / 200);
  const painting = tool !== "move" && !disabled;

  useEffect(() => draw(surface.current!, result), [result, revision]);

  const marks = () => touch.getContext("2d")!;
  const remember = () => {
    history.current.push(marks().getImageData(0, 0, width, height));
    if (history.current.length > 10) history.current.shift();
    setUndoable(true);
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    if (tool === "move") return;
    const line = (context: CanvasRenderingContext2D, style: string | CanvasPattern) => {
      context.strokeStyle = style;
      context.lineWidth = radius * 2;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x + 0.01, to.y);
      context.stroke();
    };
    line(marks(), MARK[tool]);
    // Show it at once. The outline is worked out properly when the stroke ends.
    const shown = surface.current!.getContext("2d")!;
    shown.globalCompositeOperation = tool === "remove" ? "destination-out" : "source-over";
    line(shown, tool === "remove" ? "#000" : shown.createPattern(original, "no-repeat")!);
    shown.globalCompositeOperation = "source-over";
  };

  const place = (event: PointerEvent) => {
    const box = surface.current!.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height };
  };

  const finish = () => {
    if (!last.current) return;
    last.current = null;
    onTouched();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!painting) return;
    const at = cursor ?? { x: width / 2, y: height / 2 };
    const step = event.shiftKey ? radius * 4 : radius;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      setCursor({ x: Math.min(width, Math.max(0, at.x + moves[event.key][0])), y: Math.min(height, Math.max(0, at.y + moves[event.key][1])) });
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setCursor(at);
      remember();
      stroke(at, at);
      onTouched();
    }
  };

  const tools = [
    { id: "restore", icon: Paintbrush, label: "Restore subject" },
    { id: "remove", icon: Eraser, label: "Remove background" },
    { id: "move", icon: Hand, label: "Move around" },
  ] as const;

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-3 py-2">
        <div className="flex" role="group" aria-label="Brush">
          {tools.map(({ id, icon, label }) => (
            <IconButton key={id} icon={icon} label={id === "move" ? label : `${label} brush`} aria-pressed={tool === id} disabled={disabled} onClick={() => setTool(id)} className={cn(tool === id && "bg-primary/30 text-white")} />
          ))}
        </div>
        <div className="min-w-36 flex-1"><Slider label="Brush size" value={size} min={1} max={30} display={`${size}`} disabled={!painting} onChange={setSize} /></div>
        <div className="flex">
          <IconButton icon={ZoomOut} label="Zoom out" disabled={zoom === 1} onClick={() => setZoom(zoom / 2)} />
          <IconButton icon={ZoomIn} label="Zoom in" disabled={zoom === 4} onClick={() => setZoom(zoom * 2)} />
          <IconButton icon={Undo2} label="Undo" disabled={disabled || !undoable} onClick={() => {
            const previous = history.current.pop();
            if (previous) marks().putImageData(previous, 0, 0);
            setUndoable(history.current.length > 0);
            onTouched();
          }} />
          <IconButton icon={RotateCcw} label="Clear corrections" disabled={disabled} onClick={() => {
            remember();
            marks().clearRect(0, 0, width, height);
            onTouched();
          }} />
        </div>
      </div>
      <p className="border-b border-line px-4 py-2 text-sm text-muted">
        {tool === "restore" ? "Paint over parts of the subject that are missing. They show faintly." : tool === "remove" ? "Paint over background that was left behind." : "Drag or scroll to another part of the picture."}
      </p>
      <div className="max-h-[75vh] overflow-auto">
        <div className={cn("relative mx-auto", backdropClass[backdrop])} style={{ aspectRatio: `${width} / ${height}`, width: `calc(min(100%, 70vh * ${width / height}) * ${zoom})` }}>
          <Ghost source={original} />
          <Surface
            ref={surface}
            role="application"
            tabIndex={0}
            aria-label={`Correct the cut-out of ${name}. Arrow keys move the brush, Space paints, Shift moves faster.`}
            className={cn("absolute inset-0 size-full focus-visible:outline-2 focus-visible:-outline-offset-2", painting ? "cursor-crosshair touch-none" : "cursor-grab")}
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              if (!painting || event.button) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              remember();
              last.current = place(event);
              stroke(last.current, last.current);
            }}
            onPointerMove={(event) => {
              if (!painting) {
                // Touch screens scroll by themselves.
                if (event.buttons && event.pointerType === "mouse") event.currentTarget.parentElement!.parentElement!.scrollBy(-event.movementX, -event.movementY);
                return;
              }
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
          {cursor && painting && (
            <span aria-hidden className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border-2 border-white mix-blend-difference" style={{ left: `${(cursor.x / width) * 100}%`, top: `${(cursor.y / height) * 100}%`, width: `${((radius * 2) / width) * 100}%` }} />
          )}
        </div>
      </div>
    </div>
  );
}

/** What was removed stays faintly visible, so that people can see what to bring back. */
function Ghost({ source }: { source: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => draw(ref.current!, source), [source]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full opacity-30" />;
}

function Surface({ ref, ...props }: React.ComponentProps<"canvas"> & { ref: Ref<HTMLCanvasElement> }) {
  return <canvas ref={ref} {...props} />;
}
