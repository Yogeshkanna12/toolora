import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

interface PageMeta {
  title: string;
  description: string;
  path: string;
}

/** Page metadata with a matching canonical URL and Open Graph entry. */
export function pageMetadata({ title, description, path }: PageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      locale: "en_US",
      title,
      description,
      url: path,
      // Setting openGraph here replaces the inherited one, image included.
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: `${siteConfig.name}. ${siteConfig.tagline}` }],
    },
  };
}
