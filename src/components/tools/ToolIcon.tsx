import {
  Combine, FileImage, ImageDown, ImageUpscale, Replace, FilePenLine, FileText, Images, Shrink, type LucideIcon,
} from "lucide-react";
import {
  AudioLines, Calculator, Captions, Clapperboard, Eraser, FileStack, GraduationCap, ImageIcon, ImagePlay, ListVideo,
  MessageCircleQuestionMark, PenLine, Scaling, ScanSearch, Scissors, Sparkles, Star, WandSparkles,
} from "lucide-react";
import { BotMessageSquare, Languages, Lightbulb, MailPlus, ScrollText, SpellCheck } from "lucide-react";
import { BookOpenCheck, BookOpenText, MicVocal, Presentation, ScanText, Tag, Workflow } from "lucide-react";
import type { CategoryId } from "@/config/categories";
import type { ToolId } from "@/config/tools";

const toolIcons: Record<ToolId, LucideIcon> = {
  "jpg-to-pdf": Images,
  "pdf-to-jpg": FileImage,
  "merge-split-pdf": Combine,
  "compress-pdf": Shrink,
  "word-to-pdf": FileText,
  "pdf-to-word": FilePenLine,
  "compress-image": ImageDown,
  "resize-image": ImageUpscale,
  "convert-image": Replace,
  "remove-background": Scissors,
  "enhance-photo": Sparkles,
  "restore-photo": ImagePlay,
  "remove-object": Eraser,
  "upscale-photo": Scaling,
  "summarize-video": ListVideo,
  "video-subtitles": Captions,
  "video-highlights": Star,
  "remove-silence": AudioLines,
  "video-assistant": MessageCircleQuestionMark,
  "summarize-text": ScrollText,
  "writing-assistant": MailPlus,
  "translate-text": Languages,
  proofread: SpellCheck,
  explain: Lightbulb,
  "lecture-notes": BookOpenText,
  "diagram-generator": Workflow,
  "viva-practice": MicVocal,
  "handwriting-to-text": ScanText,
  "presentation-generator": Presentation,
  "product-description": Tag,
};

const categoryIcons: Record<CategoryId, LucideIcon> = {
  pdf: FileStack,
  image: ImageIcon,
  "ai-photo": WandSparkles,
  "ai-video": ScanSearch,
  "ai-assistant": BotMessageSquare,
  "ai-education": BookOpenCheck,
  text: PenLine,
  math: Calculator,
  media: Clapperboard,
  career: GraduationCap,
};

export function ToolIcon({ id, className }: { id: ToolId; className?: string }) {
  const Icon = toolIcons[id];
  return <Icon aria-hidden strokeWidth={1.5} className={className} />;
}

export function CategoryIcon({ id, className }: { id: CategoryId; className?: string }) {
  const Icon = categoryIcons[id];
  return <Icon aria-hidden strokeWidth={1.5} className={className} />;
}
