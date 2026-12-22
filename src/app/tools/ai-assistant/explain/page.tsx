import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ExplainTool } from "@/features/assistant/components/ExplainTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent.explain;

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-assistant/explain",
});

export default function Page() {
  return (
    <ToolPage id="explain">
      <ExplainTool />
    </ToolPage>
  );
}
