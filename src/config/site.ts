/**
 * Brand and site-wide settings.
 *
 * `name` is a working title. Changing it here updates the 3D introduction,
 * the navigation, metadata and the footer.
 */
export const siteConfig = {
  name: "Toolora",
  tagline: "Everyday tools. Extraordinary simplicity.",
  description:
    "Free everyday tools for PDFs, photos, videos and text. Convert, repair, translate, write and summarise, with no sign-up and no ads. Your files stay on your device.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
  heroVideo: "/video/hero.mp4",
} as const;

export const navigation = [
  { label: "Home", href: "/" },
  { label: "All Tools", href: "/tools" },
  { label: "Categories", href: "/#categories" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;
