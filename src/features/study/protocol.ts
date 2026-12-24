/** The tasks of the education and productivity tools, and the shape of their answers. Browser and server both import this file. */

export const DIAGRAM_TYPES = {
  flowchart: "Flowchart", mindmap: "Mind map", process: "Process diagram", architecture: "System architecture", concept: "Concept diagram", relationship: "Relationship diagram", workflow: "Workflow",
} as const;
export type DiagramType = keyof typeof DIAGRAM_TYPES;
export const NODE_KINDS = ["start", "step", "decision", "data", "end"] as const;

export interface Diagram {
  title: string;
  type: DiagramType;
  nodes: { id: string; label: string; kind: (typeof NODE_KINDS)[number]; group?: string }[];
  edges: { from: string; to: string; label?: string }[];
}

export type VivaLevel = "beginner" | "intermediate" | "advanced";
export interface VivaQuestion {
  question: string;
  /** What a good answer covers. */
  expects: string[];
}
export type Rating = "strong" | "partly" | "weak";
export interface VivaFeedback {
  rating: Rating;
  good: string[];
  missing: string[];
  /** Simple explanation of what was missing. */
  explanation: string;
  suggested: string;
}

export interface SlideCode {
  /** Such as "Python". */
  language: string;
  text: string;
  /** What the code prints. Can be empty. */
  output: string;
}
export interface Slide {
  title: string;
  /** With code, the first point says what it does and the others how it works. */
  points: { head?: string; text: string }[];
  code?: SlideCode;
  notes: string;
}
export interface Deck {
  title: string;
  subtitle: string;
  slides: Slide[];
}
/** `todo` marks a slide that still has to be written: what its code should show, or "" when the AI left it out. */
export interface DraftDeck extends Deck {
  slides: (Slide & { todo?: string })[];
}

export const TONES = { professional: "Professional", friendly: "Friendly", persuasive: "Persuasive", luxury: "Elegant", playful: "Playful", simple: "Plain and simple" } as const;
export type Tone = keyof typeof TONES;
export interface ProductInput {
  name: string;
  category: string;
  features: string;
  specs: string;
  audience: string;
}
export interface ProductTexts {
  short: string;
  standard: string;
  detailed: string;
  highlights: string[];
  sellingPoints: string[];
}

export type StudyRequest =
  | { kind: "lecture"; text: string; detail: "full" | "brief" }
  | { kind: "diagram"; description: string; type: DiagramType | "auto"; current: Diagram | null; change: string }
  | { kind: "viva-questions"; subject: string; topic: string; project: string; material: string; level: VivaLevel; count: number; asked: string[] }
  | { kind: "viva-feedback"; subject: string; topic: string; level: VivaLevel; question: string; expects: string[]; answer: string }
  | { kind: "viva-summary"; subject: string; topic: string; level: VivaLevel; rounds: { question: string; rating: Rating; missing: string[] }[] }
  | { kind: "slides"; topic: string; text: string; instructions: string; count: number }
  | { kind: "slide-details"; topic: string; text: string; instructions: string; title: string; outline: string[]; wanted: { number: number; plan: string }[] }
  | ({ kind: "product"; tone: Tone; variation: number } & ProductInput);

/** Most characters in each field. */
export const FIELD = {
  subject: 120, topic: 300, project: 4000, material: 12_000, answer: 3000, description: 4000, change: 500, instructions: 600,
  lecture: 40_000, slides: 24_000, slidesTopic: 1500, code: 2500, productName: 150, productShort: 300, productLong: 3000,
} as const;

export const SLIDES = { min: 4, max: 20 } as const;
export const NODES_MAX = 30;

/** Files go to the server in pieces that fit the request limit of common hosts, 4.5 MB. */
export const UPLOAD = {
  image: { type: "image/jpeg", bytes: 3_000_000 },
  /** 60 seconds of 16 kHz mono sound in 16 bits, and the header. */
  audio: { type: "audio/wav", bytes: 60 * 32_000 + 44, seconds: 60 },
} as const;
export type UploadKind = keyof typeof UPLOAD;

/** How the AI marks what it cannot read. */
export const UNREADABLE = "[unreadable]";
export const NO_TEXT = "[no text]";
