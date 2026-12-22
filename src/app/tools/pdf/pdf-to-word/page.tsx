import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { PdfToWordTool } from "@/features/pdf/components/PdfToWordTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["pdf-to-word"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/pdf/pdf-to-word",
});

export default function Page() {
  return (
    <ToolPage id="pdf-to-word">
      <PdfToWordTool />
    </ToolPage>
  );
}
