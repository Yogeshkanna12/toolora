import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { PdfToJpgTool } from "@/features/pdf/components/PdfToJpgTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["pdf-to-jpg"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/pdf-to-jpg",
});

export default function Page() {
  return (
    <ToolPage id="pdf-to-jpg">
      <PdfToJpgTool />
    </ToolPage>
  );
}
