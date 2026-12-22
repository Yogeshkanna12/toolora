import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { SummariseTool } from "@/features/assistant/components/SummariseTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["summarize-text"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-assistant/summarize-text",
});

export default function Page() {
  return (
    <ToolPage id="summarize-text">
      <SummariseTool />
    </ToolPage>
  );
}
