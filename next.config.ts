import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Optional second address, for the large files only. See "Deployment size" in README.md.
const assetHost = process.env.NEXT_PUBLIC_ASSET_BASE_URL?.trim();
const assetOrigin = assetHost ? ` ${new URL(assetHost).origin}` : "";

/**
 * The policy is a privacy control as much as a security one: `connect-src 'self'`
 * means the browser itself refuses to send a visitor's document to another host.
 * The only exception is the host of the AI models, which serves files and takes none.
 * The AI text and study tools send to this site's own /api/assistant, which passes it on.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts into static HTML, hence 'unsafe-inline'.
  // 'wasm-unsafe-eval' lets PDF.js run its image decoders, and the AI tools their models.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  // blob: lets the video tools play the visitor's own file.
  "media-src 'self' blob:",
  `connect-src 'self'${assetOrigin} blob: data:${isDev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Next.js adds its image library to every function. Nothing here uses next/image, so leave it out.
  // Remove this line before using next/image, or ImageResponse with renderer "sharp".
  outputFileTracingExcludes: { "/**": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"] },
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
          // Together these allow WebAssembly threads, which make the AI tools several times faster.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
      {
        // Their names contain a fingerprint of their contents.
        source: "/models/:file(.*\\.bin)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
    ];
  },
};

export default nextConfig;
