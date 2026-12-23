export type CategoryId =
  | "pdf"
  | "image"
  | "ai-photo"
  | "ai-video"
  | "ai-assistant"
  | "ai-education"
  | "text"
  | "math"
  | "media"
  | "career";

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  /** For the small label on cards, when the name is too long for it. */
  label?: string;
  description: string;
  /** Present only once the category has working tools and its own page. */
  href?: string;
  /** Tools we intend to build. Always shown as "Coming soon", never as links. */
  planned: { name: string; description: string; keywords: string[] }[];
}

export const categories: Category[] = [
  {
    id: "pdf",
    name: "PDF & Documents",
    shortName: "PDF",
    description: "Convert, combine, split and shrink the files you send every day.",
    href: "/tools/pdf",
    planned: [],
  },
  {
    id: "image",
    name: "Image & Photos",
    shortName: "image",
    description: "Resize, compress and convert pictures for forms, sites and messages.",
    href: "/tools/image",
    planned: [],
  },
  {
    id: "ai-photo",
    name: "AI Photo Tools",
    shortName: "AI photo",
    description: "Cut out, repair and enlarge photos with AI that runs on your own device.",
    href: "/tools/ai-photo",
    planned: [],
  },
  {
    id: "ai-video",
    name: "AI Video Tools",
    shortName: "AI video",
    description: "Understand, caption and tighten videos without sending them anywhere.",
    href: "/tools/ai-video",
    planned: [],
  },
  {
    id: "ai-assistant",
    name: "AI Everyday Assistant",
    shortName: "AI assistant",
    description: "Summarise, write, translate, proofread and understand text. Ready at once, nothing to install.",
    href: "/tools/ai-assistant",
    planned: [],
  },
  {
    id: "ai-education",
    name: "AI EDUCATION TOOLS & PRODUCTIVITY TOOLS",
    shortName: "education and productivity",
    label: "Education & Productivity",
    description: "Lecture notes, diagrams, viva practice, handwriting, slides and product texts. Nothing to install.",
    href: "/tools/ai-education",
    planned: [],
  },
  {
    id: "text",
    name: "Text & Writing",
    shortName: "Text",
    description: "Count, clean and reshape text for essays, posts and code.",
    planned: [
      {
        name: "Word Counter",
        description: "Count words, characters and reading time.",
        keywords: ["count", "characters", "letters", "essay"],
      },
    ],
  },
  {
    id: "math",
    name: "Mathematics & Calculations",
    shortName: "Maths",
    description: "Quick answers for percentages, dates, units and grades.",
    planned: [
      {
        name: "Percentage Calculator",
        description: "Work out percentages, increases and discounts.",
        keywords: ["percent", "discount", "calculate", "math"],
      },
    ],
  },
  {
    id: "media",
    name: "Video & Audio",
    shortName: "Media",
    description: "Trim, convert and extract from video and sound files.",
    planned: [
      {
        name: "Audio Extractor",
        description: "Save the soundtrack of a video as an audio file.",
        keywords: ["mp3", "mp4", "sound", "video", "extract"],
      },
    ],
  },
  {
    id: "career",
    name: "Students & Job Seekers",
    shortName: "Study & Work",
    description: "Practical help with coursework, attendance and applications.",
    planned: [
      {
        name: "Attendance Calculator",
        description: "See how many classes you can miss or need to attend.",
        keywords: ["attendance", "calculate", "class", "college", "school", "student"],
      },
      {
        name: "Resume Builder",
        description: "Write and export a clean, readable CV.",
        keywords: ["cv", "job", "career", "application"],
      },
    ],
  },
];

export function getCategory(id: CategoryId): Category {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(`Unknown category: ${id}`);
  return category;
}
