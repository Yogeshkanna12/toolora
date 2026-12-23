"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Takes focus when it appears, because the button that was pressed has gone. */
export function ResultHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h2 ref={ref} tabIndex={-1} className="result-enter scroll-mt-32 font-ui text-2xl font-semibold tracking-tight outline-none">
      {children}
    </h2>
  );
}
