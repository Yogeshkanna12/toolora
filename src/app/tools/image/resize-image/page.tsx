import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { ResizeImageTool } from "@/features/image/components/ResizeImageTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["resize-image"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/image/resize-image",
});

export default function Page() {
  return (
    <ToolPage id="resize-image">
      <ResizeImageTool />
    </ToolPage>
  );
}
