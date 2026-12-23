import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { HandwritingTool } from "@/features/study/components/HandwritingTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["handwriting-to-text"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/handwriting-to-text",
});

export default function Page() {
  return (
    <ToolPage id="handwriting-to-text">
      <HandwritingTool />
    </ToolPage>
  );
}
