import { FileText, X } from "lucide-react";
import { formatSize } from "@/lib/format-size";

interface Props {
  name: string;
  size: number;
  detail?: string;
  onRemove?: () => void;
  disabled?: boolean;
}

/** One-line summary of the file being worked on. */
export function FilePreview({ name, size, detail, onRemove, disabled }: Props) {
  return (
    <div className="flex items-center gap-4 rounded-card border border-line bg-surface py-3 pr-3 pl-5">
      <FileText aria-hidden strokeWidth={1.5} className="size-7 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-ui font-semibold" title={name}>{name}</p>
        <p className="text-sm text-muted">{[formatSize(size), detail].filter(Boolean).join(" · ")}</p>
      </div>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          disabled={disabled}
          onClick={onRemove}
          className="grid size-11 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}
