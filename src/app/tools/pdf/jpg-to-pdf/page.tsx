import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { JpgToPdfTool } from "@/features/pdf/components/JpgToPdfTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["jpg-to-pdf"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/jpg-to-pdf",
});

export default function Page() {
  return (
    <ToolPage id="jpg-to-pdf">
      <JpgToPdfTool />
    </ToolPage>
  );
}
