"use client";

import type { Ref } from "react";
import type { Diagram } from "../protocol";
import { LINE, SMALL, TEXT, type Box, type Picture } from "../diagram-layout";
import { SANS } from "../wrap";

export const LOOKS = {
  dark: { back: "#171321", box: "#2b2344", line: "#8f7fc0", text: "#ffffff", soft: "#c9c2dc", group: "#1f1930", accent: "#7b39fc", branches: ["#5b2bbd", "#1f6f78", "#8a3f6e", "#7a5a1e", "#2f5fa8", "#3f7040", "#8a4632", "#54508f"] },
  light: { back: "#ffffff", box: "#f1ecfd", line: "#7d6fa8", text: "#1b1530", soft: "#5a5368", group: "#faf8ff", accent: "#6a2be8", branches: ["#e5d9ff", "#d2eef0", "#f9dcec", "#faebc8", "#d9e6fb", "#dcf0db", "#fbded4", "#e1e0f8"] },
} as const;
export type Look = keyof typeof LOOKS;

interface Props {
  diagram: Diagram;
  picture: Picture;
  look: Look;
  ref?: Ref<SVGSVGElement>;
  /** 1 is actual size. */
  zoom: number;
}

function Outline({ box, fill, line, accent }: { box: Box; fill: string; line: string; accent: string }) {
  const { x, y, width, height, kind } = box;
  const [left, top] = [x - width / 2, y - height / 2];
  const shared = { fill, stroke: line, strokeWidth: 1.5 };
  if (kind === "centre") return <rect x={left} y={top} width={width} height={height} rx={height / 2} fill={accent} />;
  if (kind === "decision") return <path d={`M${x},${top}L${left + width},${y}L${x},${top + height}L${left},${y}Z`} {...shared} />;
  if (kind === "start" || kind === "end") return <rect x={left} y={top} width={width} height={height} rx={height / 2} {...shared} stroke={accent} strokeWidth={2} />;
  if (kind === "data") {
    const bow = 8;
    return (
      <g {...shared}>
        <path d={`M${left},${top + bow}A${width / 2},${bow} 0 0 1 ${left + width},${top + bow}V${top + height - bow}A${width / 2},${bow} 0 0 1 ${left},${top + height - bow}Z`} />
        <path d={`M${left},${top + bow}A${width / 2},${bow} 0 0 0 ${left + width},${top + bow}`} fill="none" />
      </g>
    );
  }
  return <rect x={left} y={top} width={width} height={height} rx={8} {...shared} />;
}

/** The diagram as real shapes. All styling is inside, so a saved copy looks the same. */
export function DiagramView({ diagram, picture, look, ref, zoom }: Props) {
  const colours = LOOKS[look];
  const { width, height, boxes, links, groups } = picture;
  const lines = (texts: string[], x: number, y: number, size: number, step: number) => texts.map((line, i) => <tspan key={i} x={x} y={y + (i - (texts.length - 1) / 2) * step + size * 0.35}>{line}</tspan>);
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width={width * zoom} height={height * zoom} role="img" aria-label={`${diagram.title}: a diagram with ${boxes.length} boxes`} fontFamily={SANS} className="mx-auto block max-w-none">
      <title>{diagram.title}</title>
      <defs>
        <marker id="diagram-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10Z" fill={colours.line} /></marker>
      </defs>
      <rect width={width} height={height} fill={colours.back} />
      {groups.map((group) => (
        <g key={group.label}>
          <rect x={group.x} y={group.y} width={group.width} height={group.height} rx={12} fill={colours.group} stroke={colours.line} strokeOpacity={0.6} strokeDasharray="5 4" />
          <text x={group.x + 4} y={group.y - 7} fontSize={SMALL} fontWeight="bold" fill={colours.soft}>{group.label}</text>
        </g>
      ))}
      {links.map((link) => <path key={`${link.from} ${link.to}`} d={link.path} fill="none" stroke={colours.line} strokeWidth={link.arrow ? 1.6 : 2} markerEnd={link.arrow ? "url(#diagram-arrow)" : undefined} />)}
      {boxes.map((box) => (
        <g key={box.id}>
          <Outline box={box} fill={diagram.type === "mindmap" && box.branch >= 0 ? colours.branches[box.branch % colours.branches.length] : colours.box} line={diagram.type === "mindmap" ? "none" : colours.line} accent={colours.accent} />
          <text textAnchor="middle" fontSize={TEXT} fontWeight={box.kind === "centre" ? "bold" : "normal"} fill={box.kind === "centre" ? "#ffffff" : colours.text}>{lines(box.lines, box.x, box.y + (box.kind === "data" ? 5 : 0), TEXT, LINE)}</text>
        </g>
      ))}
      {links.map((link) => link.label && (
        <g key={`${link.from} ${link.to}`}>
          <rect x={link.label.x - link.label.width / 2} y={link.label.y - link.label.height / 2} width={link.label.width} height={link.label.height} rx={4} fill={colours.back} />
          <text textAnchor="middle" fontSize={SMALL} fill={colours.soft}>{lines(link.label.lines, link.label.x, link.label.y, SMALL, 17)}</text>
        </g>
      ))}
    </svg>
  );
}
