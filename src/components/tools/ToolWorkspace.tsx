import type { ReactNode } from "react";

interface Props {
  main: ReactNode;
  settings: ReactNode;
}

/** Files on the left, settings on the right. Stacks on small screens. */
export function ToolWorkspace({ main, settings }: Props) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0 space-y-4">{main}</div>
      <aside aria-label="Settings" className="min-w-0 lit space-y-6 rounded-card border border-line bg-surface p-5 lg:sticky lg:top-24">
        {settings}
      </aside>
    </div>
  );
}
