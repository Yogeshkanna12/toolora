import Link from "next/link";
import { categories } from "@/config/categories";
import { siteConfig } from "@/config/site";
import { toolsByCategory } from "@/config/tools";

const columns = [
  ...categories.filter((category) => category.href).map((category) => ({
    title: category.name,
    links: toolsByCategory(category.id).map((tool) => ({ label: tool.name, href: tool.href })),
  })),
  {
    title: "Platform",
    links: [
      { label: "All tools", href: "/tools" },
      { label: "Categories", href: "/#categories" },
      { label: "About", href: "/about" },
      { label: "Feedback", href: "/contact" },
      { label: "Privacy and security", href: "/#privacy" },
    ],
  },
];

/** The icon library has no brand marks, so these two are drawn here. */
const social = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/yogeshkanna12/",
    icon: (
      <path
        fill="currentColor"
        d="M4.98 3.5a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5ZM3 9.75h3.95V21H3V9.75Zm6.4 0h3.79v1.54h.05c.53-.95 1.82-1.95 3.74-1.95 4 0 4.74 2.5 4.74 5.76V21h-3.95v-5.23c0-1.25-.02-2.86-1.8-2.86-1.81 0-2.09 1.35-2.09 2.77V21H9.4V9.75Z"
      />
    ),
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/yogesh._kanna._12/",
    icon: (
      <g fill="none" stroke="currentColor" strokeWidth="1.9">
        <rect x="3" y="3" width="18" height="18" rx="5.2" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
      </g>
    ),
  },
];

/** Three ridges at dusk, where the page meets the ground. Pure decoration. */
const Hills = () => (
  <svg aria-hidden viewBox="0 0 1440 200" preserveAspectRatio="none" className="block h-24 w-full md:h-40">
    <path fill="#2b2f45" opacity="0.55" d="M0 120 130 62l84 38 128-78 118 74 92-40 142 66 120-84 134 82 104-46 128 58 110-66 150 74v120H0Z" />
    <path fill="#1b4332" opacity="0.75" d="M0 140c120-46 220-52 350-20s230 22 360-14 250-34 380 4 230 30 350-10v100H0Z" />
    <path className="fill-surface" d="M0 172c160-34 330-30 520-8s360 14 540-8 270-14 380 6v38H0Z" />
  </svg>
);

export function Footer() {
  return (
    <footer>
      <Hills />
      <div className="bg-surface">
        <div className="container-page grid gap-12 py-16 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
          <div className="col-span-full lg:col-span-1">
            <p className="font-display text-4xl tracking-tight">{siteConfig.name}</p>
            <p className="mt-4 max-w-xs leading-relaxed text-muted">{siteConfig.tagline}</p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="font-ui text-sm font-semibold">{column.title}</h2>
              <ul className="mt-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="inline-block py-1.5 text-[0.9375rem] text-muted transition-colors hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="container-page">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-5">
            <p className="text-sm text-muted">Free for everyone. No ads, no accounts, no subscriptions.</p>
            <ul className="-mx-2.5 flex gap-1">
              {social.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${link.label} (opens in a new tab)`}
                    className="grid size-11 place-items-center rounded-control text-muted transition-[color,background-color,transform] duration-200 ease-out-soft hover:-translate-y-0.5 hover:bg-white/10 hover:text-sun"
                  >
                    <svg aria-hidden viewBox="0 0 24 24" className="size-5">{link.icon}</svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
