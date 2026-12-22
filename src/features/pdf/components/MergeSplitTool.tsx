"use client";

import { useEffect, useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { MergePanel } from "./MergePanel";
import { SplitPanel } from "./SplitPanel";

type Mode = "merge" | "split";

export function MergeSplitTool() {
  const [mode, setMode] = useState<Mode>("merge");

  // Lets other pages link straight to /merge-split-pdf#split.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash is only known in the browser
    if (window.location.hash === "#split") setMode("split");
  }, []);

  return (
    <div>
      <div className="mb-5 max-w-sm">
        <OptionGroup
          legend="What do you want to do?"
          hideLegend
          value={mode}
          onChange={setMode}
          options={[{ value: "merge", label: "Merge PDFs" }, { value: "split", label: "Split a PDF" }]}
        />
      </div>
      {mode === "merge" ? <MergePanel /> : <SplitPanel />}
    </div>
  );
}
