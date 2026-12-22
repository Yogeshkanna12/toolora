import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { RestorationTool } from "@/features/photo/components/RestorationTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["restore-photo"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-photo/restore-photo",
});

export default function Page() {
  return (
    <ToolPage id="restore-photo">
      <RestorationTool />
    </ToolPage>
  );
}
