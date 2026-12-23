import type { CategoryId } from "./categories";

export type ToolId =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "merge-split-pdf"
  | "compress-pdf"
  | "word-to-pdf"
  | "pdf-to-word"
  | "compress-image"
  | "resize-image"
  | "convert-image"
  | "remove-background"
  | "enhance-photo"
  | "restore-photo"
  | "remove-object"
  | "upscale-photo"
  | "summarize-video"
  | "video-subtitles"
  | "video-highlights"
  | "remove-silence"
  | "video-assistant"
  | "summarize-text"
  | "writing-assistant"
  | "translate-text"
  | "proofread"
  | "explain"
  | "lecture-notes"
  | "diagram-generator"
  | "viva-practice"
  | "handwriting-to-text"
  | "presentation-generator"
  | "product-description";

/**
 * Everything the dashboard, search, navigation and sitemap need to know about
 * a tool. To add one: extend ToolId, add an entry here, an icon in
 * components/tools/ToolIcon.tsx, page copy in config/tool-content.ts, and a route.
 */
export interface Tool {
  id: ToolId;
  name: string;
  description: string;
  category: CategoryId;
  href: string;
  /** Short labels for the "from → to" signature on tool cards. */
  from: string;
  to: string;
  keywords: string[];
  /** ISO date the tool shipped. Drives "Recently added" and the sitemap. */
  addedAt: string;
  /** Hand-picked for the "Popular tools" shelf. Not based on usage data. */
  featured: boolean;
  related: ToolId[];
}

export const tools: Tool[] = [
  {
    id: "jpg-to-pdf",
    name: "JPG to PDF",
    description: "Turn one or many JPG photos into a single, tidy PDF.",
    category: "pdf",
    href: "/tools/pdf/jpg-to-pdf",
    from: "JPG",
    to: "PDF",
    keywords: ["jpeg", "image", "photo", "picture", "scan", "convert", "combine images"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["pdf-to-jpg", "compress-image", "compress-pdf"],
  },
  {
    id: "pdf-to-jpg",
    name: "PDF to JPG",
    description: "Save any page of a PDF as a crisp JPG image.",
    category: "pdf",
    href: "/tools/pdf/pdf-to-jpg",
    from: "PDF",
    to: "JPG",
    keywords: ["jpeg", "image", "photo", "picture", "export pages", "convert", "zip"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["jpg-to-pdf", "merge-split-pdf", "pdf-to-word"],
  },
  {
    id: "merge-split-pdf",
    name: "Merge & Split PDF",
    description: "Join PDFs in any order, or pull out just the pages you need.",
    category: "pdf",
    href: "/tools/pdf/merge-split-pdf",
    from: "PDF",
    to: "PDF",
    keywords: ["combine", "join", "separate", "extract pages", "divide", "remove pages", "merger", "splitter"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["compress-pdf", "jpg-to-pdf", "pdf-to-jpg"],
  },
  {
    id: "compress-pdf",
    name: "Compress PDF",
    description: "Make a PDF smaller, with an honest estimate before you start.",
    category: "pdf",
    href: "/tools/pdf/compress-pdf",
    from: "PDF",
    to: "Smaller",
    keywords: ["reduce", "size", "shrink", "smaller", "optimize", "compressor", "email", "mb"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["merge-split-pdf", "pdf-to-jpg", "word-to-pdf"],
  },
  {
    id: "word-to-pdf",
    name: "Word to PDF",
    description: "Convert a DOCX document to a PDF with real, selectable text.",
    category: "pdf",
    href: "/tools/pdf/word-to-pdf",
    from: "DOCX",
    to: "PDF",
    keywords: ["doc", "docx", "document", "convert", "microsoft", "resume", "cv"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["pdf-to-word", "compress-pdf", "merge-split-pdf"],
  },
  {
    id: "pdf-to-word",
    name: "PDF to Word",
    description: "Rebuild a text PDF as an editable DOCX document.",
    category: "pdf",
    href: "/tools/pdf/pdf-to-word",
    from: "PDF",
    to: "DOCX",
    keywords: ["doc", "docx", "document", "convert", "edit", "editable", "microsoft"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["word-to-pdf", "merge-split-pdf", "pdf-to-jpg"],
  },
  {
    id: "compress-image",
    name: "Image Compressor",
    description: "Shrink JPG, PNG and WebP images, or hit an exact size limit.",
    category: "image",
    href: "/tools/image/compress-image",
    from: "Image",
    to: "Smaller",
    keywords: ["reduce", "size", "photo", "picture", "smaller", "jpg", "jpeg", "png", "webp", "kb", "mb", "limit", "optimize"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["resize-image", "convert-image", "jpg-to-pdf"],
  },
  {
    id: "resize-image",
    name: "Image Resizer",
    description: "Change image dimensions for forms, sites and social posts.",
    category: "image",
    href: "/tools/image/resize-image",
    from: "Image",
    to: "New size",
    keywords: ["resize", "dimensions", "crop", "scale", "photo", "picture", "pixels", "width", "height", "instagram", "square", "enlarge", "jpg", "png", "webp"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["compress-image", "convert-image", "jpg-to-pdf"],
  },
  {
    id: "convert-image",
    name: "Image Converter",
    description: "Switch pictures between JPG, PNG and WebP.",
    category: "image",
    href: "/tools/image/convert-image",
    from: "Image",
    to: "JPG, PNG, WebP",
    keywords: ["convert", "format", "change", "photo", "picture", "jpeg", "png to jpg", "webp to jpg", "jpg to png", "webp to png", "jpg to webp", "png to webp"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["compress-image", "resize-image", "pdf-to-jpg"],
  },
  {
    id: "remove-background",
    name: "Background Remover",
    description: "Cut out the subject of a photo and save it with a transparent background.",
    category: "ai-photo",
    href: "/tools/ai-photo/remove-background",
    from: "Photo",
    to: "Cut-out",
    keywords: ["background remover", "remove bg", "transparent", "cutout", "cut out", "png", "product photo", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["remove-object", "upscale-photo", "convert-image"],
  },
  {
    id: "enhance-photo",
    name: "Photo Enhancer",
    description: "Clean up grain, sharpen detail and balance the light in a dull photo.",
    category: "ai-photo",
    href: "/tools/ai-photo/enhance-photo",
    from: "Dull",
    to: "Clear",
    keywords: ["enhance", "improve", "sharpen", "noise", "denoise", "grain", "blurry", "unblur", "dark", "brightness", "contrast", "lighting", "clarity", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["restore-photo", "upscale-photo", "compress-image"],
  },
  {
    id: "restore-photo",
    name: "Photo Restoration",
    description: "Repair scratches, grain and fading in old photographs.",
    category: "ai-photo",
    href: "/tools/ai-photo/restore-photo",
    from: "Damaged",
    to: "Repaired",
    keywords: ["restore", "old photo", "scratch", "scratches", "repair", "damaged", "faded", "vintage", "family", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["enhance-photo", "remove-object", "upscale-photo"],
  },
  {
    id: "remove-object",
    name: "Object Remover",
    description: "Paint over something you do not want, and let AI fill the space.",
    category: "ai-photo",
    href: "/tools/ai-photo/remove-object",
    from: "Photo",
    to: "Tidied",
    keywords: ["erase", "eraser", "remove person", "remove people", "delete", "magic eraser", "watermark", "text", "inpaint", "clean up", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["remove-background", "restore-photo", "enhance-photo"],
  },
  {
    id: "upscale-photo",
    name: "Image Upscaler",
    description: "Enlarge small pictures 2× or 4× with cleaner edges.",
    category: "ai-photo",
    href: "/tools/ai-photo/upscale-photo",
    from: "Small",
    to: "2× or 4×",
    keywords: ["upscale", "enlarge", "bigger", "increase size", "resolution", "hd", "4k", "quality", "super resolution", "pixelated", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["enhance-photo", "resize-image", "remove-background"],
  },
  {
    id: "summarize-video",
    name: "Video Summarizer",
    description: "Get the main points, topics and key moments of a video.",
    category: "ai-video",
    href: "/tools/ai-video/summarize-video",
    from: "Video",
    to: "Summary",
    keywords: ["summary", "summarise", "summarize", "summariser", "transcript", "transcribe", "key points", "notes", "lecture", "meeting", "topics", "chapters", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["video-assistant", "video-highlights", "video-subtitles"],
  },
  {
    id: "video-subtitles",
    name: "Subtitle Generator",
    description: "Turn speech into timed subtitles you can edit and save as SRT or VTT.",
    category: "ai-video",
    href: "/tools/ai-video/video-subtitles",
    from: "Speech",
    to: "SRT, VTT",
    keywords: ["subtitle", "subtitles", "captions", "caption", "srt", "vtt", "transcribe", "transcription", "speech to text", "translate", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["summarize-video", "remove-silence", "video-assistant"],
  },
  {
    id: "video-highlights",
    name: "Video Highlights",
    description: "Find the parts most worth sharing and export them as clips.",
    category: "ai-video",
    href: "/tools/ai-video/video-highlights",
    from: "Video",
    to: "Clips",
    keywords: ["highlight", "highlights", "clips", "clip", "shorts", "reel", "reels", "best moments", "trim", "cut", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["summarize-video", "remove-silence", "video-subtitles"],
  },
  {
    id: "remove-silence",
    name: "Silence Remover",
    description: "Find the pauses in a video, review them and cut them out.",
    category: "ai-video",
    href: "/tools/ai-video/remove-silence",
    from: "Pauses",
    to: "Tight cut",
    keywords: ["silence", "silent", "pause", "pauses", "jump cut", "cut", "trim", "dead air", "shorten", "edit", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["video-subtitles", "video-highlights", "summarize-video"],
  },
  {
    id: "video-assistant",
    name: "Video Assistant",
    description: "Ask questions about a video and get answers with the exact moment.",
    category: "ai-video",
    href: "/tools/ai-video/video-assistant",
    from: "Question",
    to: "Answer",
    keywords: ["ask", "question", "questions", "chat", "answer", "assistant", "explain", "lecture", "study", "search video", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["summarize-video", "video-subtitles", "video-highlights"],
  },
  {
    id: "summarize-text",
    name: "AI Text Summarizer",
    description: "Get the main points and tasks from long text or a document.",
    category: "ai-assistant",
    href: "/tools/ai-assistant/summarize-text",
    from: "Long text",
    to: "Summary",
    keywords: ["summary", "summarise", "summarize", "summariser", "shorten", "document", "article", "notes", "key points", "action items", "meeting", "minutes", "tldr", "pdf", "docx", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["translate-text", "explain", "proofread"],
  },
  {
    id: "writing-assistant",
    name: "AI Writing Assistant",
    description: "Write emails and messages from notes, or change the tone of a text.",
    category: "ai-assistant",
    href: "/tools/ai-assistant/writing-assistant",
    from: "Notes",
    to: "Finished text",
    keywords: ["write", "writer", "writing", "rewrite", "email", "letter", "message", "formal", "casual", "tone", "paraphrase", "announcement", "description", "shorten", "expand", "generate", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["proofread", "translate-text", "summarize-text"],
  },
  {
    id: "translate-text",
    name: "AI Translator",
    description: "Translate text and documents between twelve languages.",
    category: "ai-assistant",
    href: "/tools/ai-assistant/translate-text",
    from: "Any of 12",
    to: "Any of 12",
    keywords: ["translate", "translation", "translator", "language", "languages", "english", "spanish", "french", "german", "italian", "portuguese", "russian", "arabic", "hindi", "indonesian", "chinese", "japanese", "ai"],
    addedAt: "2026-12-22",
    featured: true,
    related: ["writing-assistant", "summarize-text", "proofread"],
  },
  {
    id: "proofread",
    name: "Grammar & Proofreading",
    description: "Correct grammar, spelling and punctuation, and see why.",
    category: "ai-assistant",
    href: "/tools/ai-assistant/proofread",
    from: "Draft",
    to: "Corrected",
    keywords: ["grammar", "spelling", "spell check", "proofread", "proofreading", "punctuation", "correct", "corrector", "mistakes", "errors", "english", "essay", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["writing-assistant", "summarize-text", "explain"],
  },
  {
    id: "explain",
    name: "AI Explain & Learn",
    description: "Understand a topic or a difficult text in simple words.",
    category: "ai-assistant",
    href: "/tools/ai-assistant/explain",
    from: "Question",
    to: "Explanation",
    keywords: ["explain", "learn", "understand", "study", "student", "homework", "teach", "tutor", "simple", "definition", "meaning", "example", "step by step", "ai"],
    addedAt: "2026-12-22",
    featured: false,
    related: ["summarize-text", "video-assistant", "translate-text"],
  },
  {
    id: "lecture-notes",
    name: "Lecture-to-Notes Converter",
    description: "Turn a lecture recording or transcript into structured study notes.",
    category: "ai-education",
    href: "/tools/ai-education/lecture-notes",
    from: "Lecture",
    to: "Notes",
    keywords: ["lecture", "notes", "recording", "audio", "transcribe", "transcription", "transcript", "speech to text", "mp3", "class", "study", "student", "revision", "summary", "definitions", "practice questions", "ai"],
    addedAt: "2026-12-23",
    featured: true,
    related: ["viva-practice", "handwriting-to-text", "summarize-text"],
  },
  {
    id: "diagram-generator",
    name: "AI Diagram Generator",
    description: "Describe a process or an idea and get a real diagram to save.",
    category: "ai-education",
    href: "/tools/ai-education/diagram-generator",
    from: "Description",
    to: "Diagram",
    keywords: ["diagram", "flowchart", "flow chart", "mind map", "mindmap", "process", "architecture", "concept map", "workflow", "chart", "draw", "visual", "svg", "png", "ai"],
    addedAt: "2026-12-23",
    featured: true,
    related: ["presentation-generator", "explain", "lecture-notes"],
  },
  {
    id: "viva-practice",
    name: "AI Viva Practice Assistant",
    description: "Practise for an oral exam, one question at a time, with feedback.",
    category: "ai-education",
    href: "/tools/ai-education/viva-practice",
    from: "Topic",
    to: "Confidence",
    keywords: ["viva", "oral exam", "examination", "exam", "practice", "practise", "questions", "quiz", "interview", "defence", "defense", "thesis", "project", "student", "feedback", "ai"],
    addedAt: "2026-12-23",
    featured: false,
    related: ["lecture-notes", "explain", "presentation-generator"],
  },
  {
    id: "handwriting-to-text",
    name: "Handwritten Notes to Digital Text",
    description: "Turn photos or scans of handwriting into text that you can edit.",
    category: "ai-education",
    href: "/tools/ai-education/handwriting-to-text",
    from: "Handwriting",
    to: "Text",
    keywords: ["handwriting", "handwritten", "ocr", "scan", "photo to text", "image to text", "recognise", "recognize", "notes", "digitise", "digitize", "extract text", "pdf", "ai"],
    addedAt: "2026-12-23",
    featured: true,
    related: ["lecture-notes", "summarize-text", "proofread"],
  },
  {
    id: "presentation-generator",
    name: "AI Presentation Generator",
    description: "Make an editable PowerPoint from a document, text or topic.",
    category: "ai-education",
    href: "/tools/ai-education/presentation-generator",
    from: "Content",
    to: "PPTX",
    keywords: ["presentation", "powerpoint", "pptx", "ppt", "slides", "slide deck", "deck", "speaker notes", "outline", "talk", "ai"],
    addedAt: "2026-12-23",
    featured: true,
    related: ["diagram-generator", "summarize-text", "lecture-notes"],
  },
  {
    id: "product-description",
    name: "AI Product Description Generator",
    description: "Write product texts in three lengths from the facts you give.",
    category: "ai-education",
    href: "/tools/ai-education/product-description",
    from: "Product facts",
    to: "Descriptions",
    keywords: ["product", "description", "seller", "shop", "store", "ecommerce", "e-commerce", "listing", "marketing", "copywriting", "selling points", "highlights", "etsy", "amazon", "ai"],
    addedAt: "2026-12-23",
    featured: false,
    related: ["writing-assistant", "proofread", "translate-text"],
  },
];

export function getTool(id: ToolId): Tool {
  const tool = tools.find((item) => item.id === id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}

export const toolsByCategory = (id: CategoryId) =>
  tools.filter((tool) => tool.category === id);

/** Newest first. Tools are added at the end of the list, so that settles ties. */
export const recentTools = [...tools].reverse().sort((a, b) => b.addedAt.localeCompare(a.addedAt));
