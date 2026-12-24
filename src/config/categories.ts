export type CategoryId =
  | "pdf"
  | "image"
  | "ai-photo"
  | "ai-video"
  | "ai-assistant"
  | "ai-education";

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  /** For the small label on cards, when the name is too long for it. */
  label?: string;
  description: string;
  href: string;
}

export const categories: Category[] = [
  {
    id: "pdf",
    name: "PDF & Documents",
    shortName: "PDF",
    description: "Convert, combine, split and shrink the files you send every day.",
    href: "/tools/pdf",
  },
  {
    id: "image",
    name: "Image & Photos",
    shortName: "image",
    description: "Resize, compress and convert pictures for forms, sites and messages.",
    href: "/tools/image",
  },
  {
    id: "ai-photo",
    name: "AI Photo Tools",
    shortName: "AI photo",
    description: "Cut out, repair and enlarge photos with AI that runs on your own device.",
    href: "/tools/ai-photo",
  },
  {
    id: "ai-video",
    name: "AI Video Tools",
    shortName: "AI video",
    description: "Understand, caption and tighten videos without sending them anywhere.",
    href: "/tools/ai-video",
  },
  {
    id: "ai-assistant",
    name: "AI Everyday Assistant",
    shortName: "AI assistant",
    description: "Summarise, write, translate, proofread and understand text. Ready at once, nothing to install.",
    href: "/tools/ai-assistant",
  },
  {
    id: "ai-education",
    name: "AI EDUCATION TOOLS & PRODUCTIVITY TOOLS",
    shortName: "education and productivity",
    label: "Education & Productivity",
    description: "Lecture notes, diagrams, viva practice, handwriting, slides and product texts. Nothing to install.",
    href: "/tools/ai-education",
  },
];

export function getCategory(id: CategoryId): Category {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(`Unknown category: ${id}`);
  return category;
}
