import { ToolPage } from "@/components/tools/ToolPage";
import { toolContent } from "@/config/tool-content";
import { SubtitleTool } from "@/features/video/components/SubtitleTool";
import { pageMetadata } from "@/lib/metadata";

const content = toolContent["video-subtitles"];

export const metadata = pageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: "/tools/ai-video/video-subtitles",
});

export default function Page() {
  return (
    <ToolPage id="video-subtitles">
      <SubtitleTool />
    </ToolPage>
  );
}
