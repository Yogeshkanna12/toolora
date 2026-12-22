import {
  Combine, FileImage, ImageDown, ImageUpscale, Replace, FilePenLine, FileText, Images, Shrink, type LucideIcon,
} from "lucide-react";
import {
  Calculator, Clapperboard, FileStack, GraduationCap, ImageIcon, PenLine, Sparkles,
} from "lucide-react";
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
};

const categoryIcons: Record<CategoryId, LucideIcon> = {
  pdf: FileStack,
  image: ImageIcon,
  text: PenLine,
  math: Calculator,
  media: Clapperboard,
  career: GraduationCap,
  ai: Sparkles,
};

export function ToolIcon({ id, className }: { id: ToolId; className?: string }) {
  const Icon = toolIcons[id];
  return <Icon aria-hidden strokeWidth={1.5} className={className} />;
}

export function CategoryIcon({ id, className }: { id: CategoryId; className?: string }) {
  const Icon = categoryIcons[id];
  return <Icon aria-hidden strokeWidth={1.5} className={className} />;
}
