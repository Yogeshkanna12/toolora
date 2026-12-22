export type CategoryId =
  | "pdf"
  | "image"
  | "text"
  | "math"
  | "media"
  | "career"
  | "ai";

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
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
    shortName: "Images",
    description: "Resize, compress and convert pictures without losing the detail.",
    planned: [
      {
        name: "Image Compressor",
        description: "Reduce the file size of JPG, PNG and WebP images.",
        keywords: ["reduce", "size", "shrink", "photo", "picture", "smaller"],
      },
      {
        name: "Image Resizer",
        description: "Change image dimensions for forms, sites and social posts.",
        keywords: ["dimensions", "crop", "scale", "photo", "picture"],
      },
    ],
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
  {
    id: "ai",
    name: "AI-Powered Tools",
    shortName: "AI",
    description: "Assistants for summarising and rewriting, with clear privacy terms.",
    planned: [
      {
        name: "Document Summariser",
        description: "Turn long documents into short, readable summaries.",
        keywords: ["summary", "summarize", "ai", "shorten"],
      },
    ],
  },
];

export function getCategory(id: CategoryId): Category {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(`Unknown category: ${id}`);
  return category;
}
