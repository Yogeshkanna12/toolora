"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SortControls {
  isFirst: boolean;
  isLast: boolean;
  move: (step: -1 | 1) => void;
}

interface Props<T> {
  items: T[];
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  onReorder: (items: T[]) => void;
  renderItem: (item: T, index: number, controls: SortControls) => ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * Drag to reorder with a mouse; the item's own arrow buttons cover touch,
 * keyboard and screen readers.
 */
export function SortableList<T>({ items, getKey, getLabel, onReorder, renderItem, disabled, className }: Props<T>) {
  const [dragged, setDragged] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onReorder(next);
    setAnnouncement(`${getLabel(item)} moved to position ${to + 1} of ${items.length}`);
  };

  const stop = () => {
    setDragged(null);
    setTarget(null);
  };

  return (
    <>
      <ol className={className}>
        {items.map((item, index) => (
          <li
            key={getKey(item)}
            draggable={!disabled}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", ""); // Firefox needs data to start a drag.
              setDragged(index);
            }}
            onDragOver={(event) => {
              if (dragged === null) return;
              event.preventDefault();
              setTarget(index);
            }}
            onDrop={(event) => {
              if (dragged === null) return;
              event.preventDefault();
              moveTo(dragged, index);
              stop();
            }}
            onDragEnd={stop}
            className={cn(
              "rounded-card transition-opacity",
              !disabled && "cursor-grab active:cursor-grabbing",
              dragged === index && "opacity-40",
              dragged !== null && target === index && dragged !== index && "outline-2 outline-offset-2 outline-primary",
            )}
          >
            {renderItem(item, index, {
              isFirst: index === 0,
              isLast: index === items.length - 1,
              move: (step) => moveTo(index, index + step),
            })}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">{announcement}</p>
    </>
  );
}
