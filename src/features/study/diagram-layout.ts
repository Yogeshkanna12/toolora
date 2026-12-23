import { Graph, layout } from "@dagrejs/dagre";
import type { Diagram } from "./protocol";
import { measure, SANS, wrapText, type Measure } from "./wrap";

export interface Box {
  id: string;
  kind: Diagram["nodes"][number]["kind"] | "centre";
  lines: string[];
  /** Centre. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Main branch of a mind map, for its colour. */
  branch: number;
}
export interface Link {
  from: string;
  to: string;
  path: string;
  arrow: boolean;
  branch: number;
  label: { lines: string[]; x: number; y: number; width: number; height: number } | null;
}
export interface Picture {
  width: number;
  height: number;
  boxes: Box[];
  links: Link[];
  groups: { label: string; x: number; y: number; width: number; height: number }[];
}

export const TEXT = 15;
export const LINE = 20;
export const SMALL = 13;
const EDGE = 24;

type Point = { x: number; y: number };

function boxFor(node: Diagram["nodes"][number], by: Measure, centre = false): Omit<Box, "x" | "y" | "branch"> {
  const lines = wrapText(node.label, centre ? 190 : 170, TEXT, SANS, centre, by);
  const width = Math.max(...lines.map((line) => by(line, TEXT, centre, SANS)));
  const height = lines.length * LINE;
  // A rhombus needs room around its text: half the width at the edges is empty.
  if (node.kind === "decision" && !centre) return { id: node.id, kind: node.kind, lines, width: Math.max(110, width * 1.6 + 24), height: height * 2.3 + 24 };
  return { id: node.id, kind: centre ? "centre" : node.kind, lines, width: Math.max(80, width + 34), height: height + (node.kind === "data" && !centre ? 34 : 24) };
}

/** Where the line from the centre of a box to a point leaves the box. */
function border({ x, y, width, height, kind }: Box, to: Point): Point {
  const [dx, dy] = [to.x - x, to.y - y];
  if (!dx && !dy) return { x, y };
  const [across, up] = [Math.abs(dx) / (width / 2), Math.abs(dy) / (height / 2)];
  const scale = 1 / (kind === "decision" ? across + up : Math.max(across, up));
  return { x: x + dx * scale, y: y + dy * scale };
}

const n = (value: number) => Math.round(value * 10) / 10;

function smooth(points: Point[]): string {
  if (points.length < 3) return `M${points.map(({ x, y }) => `${n(x)},${n(y)}`).join("L")}`;
  let path = `M${n(points[0].x)},${n(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const end = i === points.length - 2 ? points[i + 1] : { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
    path += `Q${n(points[i].x)},${n(points[i].y)} ${n(end.x)},${n(end.y)}`;
  }
  return path;
}

function layered(diagram: Diagram, by: Measure): Picture {
  const graph = new Graph({ compound: true });
  const names = [...new Set(diagram.nodes.map((node) => node.group).filter((group) => group !== undefined))];
  const grouped = names.length > 1 && (diagram.type === "architecture" || diagram.type === "workflow");
  graph.setGraph({ rankdir: diagram.type === "process" && diagram.nodes.length <= 4 ? "LR" : "TB", nodesep: 36, ranksep: 52, edgesep: 24, marginx: EDGE, marginy: EDGE });
  if (grouped) names.forEach((_, i) => graph.setNode(`group ${i}`, {}));
  const shapes = new Map(diagram.nodes.map((node) => [node.id, boxFor(node, by)]));
  for (const node of diagram.nodes) {
    const { width, height } = shapes.get(node.id)!;
    graph.setNode(`node ${node.id}`, { width, height });
    if (grouped && node.group) graph.setParent(`node ${node.id}`, `group ${names.indexOf(node.group)}`);
  }
  const labels = diagram.edges.map(({ label }) => {
    if (!label) return null;
    const lines = wrapText(label, 120, SMALL, SANS, false, by);
    return { lines, width: Math.max(...lines.map((line) => by(line, SMALL, false, SANS))) + 12, height: lines.length * 17 + 4 };
  });
  diagram.edges.forEach(({ from, to }, i) => graph.setEdge(`node ${from}`, `node ${to}`, labels[i] ? { width: labels[i].width, height: labels[i].height, labelpos: "c" } : {}));
  layout(graph);
  const boxes = diagram.nodes.map((node): Box => {
    const { x, y } = graph.node(`node ${node.id}`) as unknown as Point;
    return { ...shapes.get(node.id)!, x, y, branch: 0 };
  });
  const find = new Map(boxes.map((box) => [box.id, box]));
  const links = diagram.edges.map(({ from, to }, i): Link => {
    const edge = graph.edge(`node ${from}`, `node ${to}`) as unknown as Point & { points: Point[] };
    const middle = edge.points.slice(1, -1);
    const [a, b] = [find.get(from)!, find.get(to)!];
    const points = [border(a, middle[0] ?? b), ...middle, border(b, middle.at(-1) ?? a)];
    return { from, to, path: smooth(points), arrow: true, branch: 0, label: labels[i] && { ...labels[i], x: edge.x, y: edge.y } };
  });
  const groups = grouped ? names.map((label, i) => {
    const { x, y, width, height } = graph.node(`group ${i}`) as unknown as Point & { width: number; height: number };
    return { label, x: x - width / 2, y: y - height / 2, width, height };
  }) : [];
  return trim({ width: 0, height: 0, boxes, links, groups });
}

/** Moves everything to the top left and measures it. Curves stay inside the points that shape them. */
function trim(picture: Picture): Picture {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => { xs.push(x); ys.push(y); };
  for (const { x, y, width, height } of [...picture.boxes, ...picture.links.flatMap((link) => link.label ?? [])]) { add(x - width / 2, y - height / 2); add(x + width / 2, y + height / 2); }
  for (const { x, y, width, height, label } of picture.groups) { add(x, y - 22); add(Math.max(x + width, x + 16 + label.length * 8), y + height); }
  for (const { path } of picture.links) for (const [, x, y] of path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) add(Number(x), Number(y));
  const [dx, dy] = [EDGE - Math.min(...xs), EDGE - Math.min(...ys)];
  return {
    width: Math.ceil(Math.max(...xs) + dx + EDGE),
    height: Math.ceil(Math.max(...ys) + dy + EDGE),
    boxes: picture.boxes.map((box) => ({ ...box, x: n(box.x + dx), y: n(box.y + dy) })),
    links: picture.links.map((link) => ({ ...link, path: link.path.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${n(Number(x) + dx)},${n(Number(y) + dy)}`), label: link.label && { ...link.label, x: n(link.label.x + dx), y: n(link.label.y + dy) } })),
    groups: picture.groups.map((group) => ({ ...group, x: n(group.x + dx), y: n(group.y + dy) })),
  };
}

/** A mind map with branches on both sides, or null when the links do not form a tree. */
function radial(diagram: Diagram, by: Measure): Picture | null {
  const parents = new Map<string, number>();
  for (const { to } of diagram.edges) parents.set(to, (parents.get(to) ?? 0) + 1);
  const roots = diagram.nodes.filter(({ id }) => !parents.has(id));
  if (roots.length !== 1 || diagram.edges.length !== diagram.nodes.length - 1 || [...parents.values()].some((count) => count > 1)) return null;
  const root = roots[0];
  const children = new Map<string, string[]>();
  for (const { from, to } of diagram.edges) children.set(from, [...(children.get(from) ?? []), to]);
  const shapes = new Map(diagram.nodes.map((node) => [node.id, boxFor({ ...node, kind: "step" }, by, node.id === root.id)]));
  const below = (id: string): string[] => children.get(id) ?? [];
  const gap = 18;
  const tall = (id: string): number => Math.max(shapes.get(id)!.height, below(id).reduce((sum, child) => sum + tall(child) + gap, -gap));
  const main = below(root.id);
  const total = main.reduce((sum, id) => sum + tall(id) + gap, 0);
  let sum = 0;
  let turn = main.length;
  for (const [i, id] of main.entries()) if ((sum += tall(id) + gap) >= total / 2) { turn = i + 1; break; }
  const boxes: Box[] = [{ ...shapes.get(root.id)!, x: 0, y: 0, branch: -1 }];
  const links: Link[] = [];
  for (const [side, ids] of [[1, main.slice(0, turn)], [-1, main.slice(turn)]] as const) {
    const widths: number[] = [];
    const widen = (id: string, depth: number) => { widths[depth] = Math.max(widths[depth] ?? 0, shapes.get(id)!.width); below(id).forEach((child) => widen(child, depth + 1)); };
    ids.forEach((id) => widen(id, 0));
    const place = (id: string, depth: number, top: number, from: Box, branch: number) => {
      const shape = shapes.get(id)!;
      const inner = shapes.get(root.id)!.width / 2 + 56 + widths.slice(0, depth).reduce((all, width) => all + width + 48, 0);
      const box: Box = { ...shape, x: side * (inner + shape.width / 2), y: top + tall(id) / 2, branch };
      boxes.push(box);
      const [ax, bx] = [from.x + (side * from.width) / 2, box.x - (side * box.width) / 2];
      const label = diagram.edges.find((edge) => edge.to === id)?.label;
      const middle = (ax + bx) / 2;
      const lines = label ? wrapText(label, 90, SMALL, SANS, false, by) : [];
      links.push({
        from: from.id, to: id, arrow: false, branch, path: `M${n(ax)},${n(from.y)}C${n(middle)},${n(from.y)} ${n(middle)},${n(box.y)} ${n(bx)},${n(box.y)}`,
        label: label && depth ? { lines, x: middle, y: (from.y + box.y) / 2, width: Math.max(...lines.map((line) => by(line, SMALL, false, SANS))) + 10, height: lines.length * 17 + 2 } : null,
      });
      let at = top + (tall(id) - below(id).reduce((all, child) => all + tall(child) + gap, -gap)) / 2;
      for (const child of below(id)) { place(child, depth + 1, at, box, branch); at += tall(child) + gap; }
    };
    let top = -ids.reduce((all, id) => all + tall(id) + gap, -gap) / 2;
    for (const id of ids) { place(id, 0, top, boxes[0], main.indexOf(id)); top += tall(id) + gap; }
  }
  // Anything not reached would be a circle beside the tree.
  return boxes.length === diagram.nodes.length ? trim({ width: 0, height: 0, boxes, links, groups: [] }) : null;
}

export const drawDiagram = (diagram: Diagram, by: Measure = measure): Picture => (diagram.type === "mindmap" ? radial(diagram, by) : null) ?? layered(diagram, by);
