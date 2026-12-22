import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { MergeSplitTool } from "@/features/pdf/components/MergeSplitTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["merge-split-pdf"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/merge-split-pdf",
});

export default function Page() {
  return (
    <ToolPage id="merge-split-pdf">
      <MergeSplitTool />
    </ToolPage>
  );
}
