import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { LectureTool } from "@/features/study/components/LectureTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["lecture-notes"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-education/lecture-notes",
});

export default function Page() {
  return (
    <ToolPage id="lecture-notes">
      <LectureTool />
    </ToolPage>
  );
}
