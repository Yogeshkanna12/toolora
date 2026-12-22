import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * The policy is a privacy control as much as a security one: `connect-src 'self'`
 * means the browser itself refuses to send a visitor's document to another host.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts into static HTML, hence 'unsafe-inline'.
  // 'wasm-unsafe-eval' lets PDF.js run its image decoders.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  "media-src 'self'",
  `connect-src 'self' blob: data:${isDev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // cacheComponents is deliberately left off: it keeps recently visited routes
  // mounted but hidden, which would keep a visitor's documents in memory after
  // they navigate away from a tool.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
    ];
  },
};

export default nextConfig;
