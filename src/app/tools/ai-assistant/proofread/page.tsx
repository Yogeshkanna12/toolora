import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ProofreadTool } from "@/features/assistant/components/ProofreadTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent.proofread;

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-assistant/proofread",
});

export default function Page() {
  return (
    <ToolPage id="proofread">
      <ProofreadTool />
    </ToolPage>
  );
}
