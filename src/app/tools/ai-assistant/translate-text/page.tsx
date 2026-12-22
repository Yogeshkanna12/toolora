import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { TranslateTool } from "@/features/assistant/components/TranslateTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["translate-text"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-assistant/translate-text",
});

export default function Page() {
  return (
    <ToolPage id="translate-text">
      <TranslateTool />
    </ToolPage>
  );
}
