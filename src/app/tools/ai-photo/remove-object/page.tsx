import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ObjectRemoverTool } from "@/features/photo/components/ObjectRemoverTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["remove-object"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-photo/remove-object",
});

export default function Page() {
  return (
    <ToolPage id="remove-object">
      <ObjectRemoverTool />
    </ToolPage>
  );
}
