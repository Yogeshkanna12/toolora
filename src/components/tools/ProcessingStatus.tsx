import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { TaskState } from "@/lib/use-task";

interface Props {
  state: TaskState<unknown>;
  onCancel?: () => void;
}

/**
 * Shows real progress when a tool can measure it, and an indeterminate bar
 * when it cannot. It never invents a percentage.
 */
export function ProcessingStatus({ state, onCancel }: Props) {
  const working = state.status === "working";
  const percent = working && state.value !== undefined ? Math.round(state.value * 100) : undefined;
  return (
    <>
      <p role="status" className="sr-only">
        {working ? state.label : state.status === "done" ? "Finished" : ""}
      </p>
      {working && (
        <div className="result-enter lit rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between gap-4">
            <p className="font-ui font-semibold">{state.label}</p>
            {percent !== undefined && <p className="text-sm text-muted tabular-nums">{percent}%</p>}
          </div>
          <div
            role="progressbar"
            aria-label={state.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10"
          >
            {percent === undefined ? (
              <div className="animate-indeterminate h-full w-2/5 rounded-full bg-linear-to-r from-primary to-accent" />
            ) : (
              <div className="h-full rounded-full bg-linear-to-r from-primary to-accent transition-[width] duration-500 ease-out-soft" style={{ width: `${percent}%` }} />
            )}
          </div>
          {onCancel && <Button variant="ghost" size="sm" onClick={onCancel} className="mt-4">Cancel</Button>}
        </div>
      )}
      <div role="alert">
        {state.status === "error" && (
          <div className="flex items-start gap-3 rounded-card border border-danger/40 bg-danger/5 p-5">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
            <div>
              <p className="font-ui font-semibold">That didn&apos;t work</p>
              <p className="mt-1 leading-relaxed text-white/85">{state.message}</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
