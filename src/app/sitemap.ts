import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { recentTools, tools } from "@/config/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const newest = recentTools[0].addedAt;
  return [
    { url: siteConfig.url, lastModified: newest },
    { url: `${siteConfig.url}/tools`, lastModified: newest },
    { url: `${siteConfig.url}/tools/pdf`, lastModified: newest },
    ...tools.map((tool) => ({ url: `${siteConfig.url}${tool.href}`, lastModified: tool.addedAt })),
    { url: `${siteConfig.url}/about` },
    { url: `${siteConfig.url}/contact` },
  ];
}
