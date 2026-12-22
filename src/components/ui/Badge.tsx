import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  neutral: "border-line text-muted",
  accent: "border-accent/30 text-accent",
};

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: keyof typeof tones; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 font-button text-xs whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
