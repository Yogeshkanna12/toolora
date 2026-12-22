import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { SummaryTool } from "@/features/video/components/SummaryTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["summarize-video"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-video/summarize-video",
});

export default function Page() {
  return (
    <ToolPage id="summarize-video">
      <SummaryTool />
    </ToolPage>
  );
}
