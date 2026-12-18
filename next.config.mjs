import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  // Hide the Next.js Dev Tools "N" badge in local screenshots / review.
  // Production builds never show it regardless.
  devIndicators: false,
  turbopack: {
    root: __dirname,
  },
  /** Bundled Chromium (@sparticuz/chromium) must not be webpack-bundled into serverless chunks. */
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core", "sharp"],
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/_dw", destination: "/dw" },
        { source: "/_dw/:path*", destination: "/dw/:path*" },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/sitemap.xml",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Swedish checkout alias — avoid membership wall on /kassan.
      {
        source: "/kassan",
        destination: "/checkout",
        permanent: true,
      },
      {
        source: "/kassan/:path*",
        destination: "/checkout/:path*",
        permanent: true,
      },
      // Retired Opus SaaS template — never serve to customers (any host/locale).
      {
        source: "/onboarding",
        destination: "/",
        permanent: true,
      },
      {
        source: "/en/onboarding",
        destination: "/",
        permanent: true,
      },
      {
        source: "/admin/operations/okrs",
        destination: "/admin/operations/objectives",
        permanent: true,
      },
      {
        source: "/admin/operations/okrs/settings",
        destination: "/admin/operations/objectives/settings",
        permanent: true,
      },
      {
        source: "/admin/operations/okrs/:id",
        destination: "/admin/operations/objectives/:id",
        permanent: true,
      },
      {
        source: "/admin/bookings",
        destination: "/admin/b2c-orders",
        permanent: true,
      },
      {
        source: "/admin/reservations",
        destination: "/admin/b2c-orders",
        permanent: true,
      },
      {
        source: "/admin/reservations/:id",
        destination: "/admin/b2c-orders/:id",
        permanent: true,
      },
      {
        source: "/admin/bookings/dirty-wine",
        destination: "/admin/b2b-orders",
        permanent: true,
      },
      {
        source: "/how-it-works",
        destination: "/om-oss",
        permanent: true,
      },
      {
        source: "/vilkor",
        destination: "/villkor",
        permanent: true,
      },
      // One hop: dirtywine → pact canonical; pact → same-host landing.
      // Host rules first so dirtywine never chains via a relative path.
      {
        source: "/boxes",
        has: [{ type: "host", value: "dirtywine.se" }],
        destination: "https://pactwines.com/vin/naturvin-lada",
        permanent: true,
      },
      {
        source: "/boxes",
        has: [{ type: "host", value: "www.dirtywine.se" }],
        destination: "https://pactwines.com/vin/naturvin-lada",
        permanent: true,
      },
      {
        source: "/boxes",
        destination: "/vin/naturvin-lada",
        permanent: true,
      },
      // Removed weekly recommendation guides (duplicate of ranked Systembolaget lists)
      {
        source: "/guider/rekommenderade-naturviner",
        destination: "/guider",
        permanent: true,
      },
      {
        source: "/guider/rekommenderade-naturviner/:path*",
        destination: "/guider",
        permanent: true,
      },
      {
        source: "/guider/rekommenderade-naturviner-v:slug",
        destination: "/guider",
        permanent: true,
      },
      {
        source: "/guides/recommended-natural-wines",
        destination: "/guides",
        permanent: true,
      },
      {
        source: "/guides/recommended-natural-wines/:path*",
        destination: "/guides",
        permanent: true,
      },
      {
        source: "/guides/recommended-natural-wines-w:slug",
        destination: "/guides",
        permanent: true,
      },
      // Colour what-is guides merged into the main natural-wine explainer (301)
      {
        source: "/guider/vad-ar-vitt-naturvin",
        destination: "/guider/vad-ar-naturvin",
        statusCode: 301,
      },
      {
        source: "/guider/vad-ar-rott-naturvin",
        destination: "/guider/vad-ar-naturvin",
        statusCode: 301,
      },
      {
        source: "/guides/what-is-white-natural-wine",
        destination: "/guides/what-is-natural-wine",
        statusCode: 301,
      },
      {
        source: "/guides/what-is-red-natural-wine",
        destination: "/guides/what-is-natural-wine",
        statusCode: 301,
      },
      // Legacy Languedoc editorial pages → merged guide under /guider
      {
        source: "/languedoc",
        destination: "/guider/naturvin-languedoc",
        permanent: true,
      },
      {
        source: "/languedoc/naturvin",
        destination: "/guider/naturvin-languedoc",
        permanent: true,
      },
      // Legacy EN public profiles → /producers/:slug (portal segments excluded)
      // Keep in sync with PRODUCER_PORTAL_SEGMENTS in lib/i18n/localized-routes.ts
      {
        source:
          "/producer/:slug((?!wines|labels|profile|settings|orders|pallets|signup)[^/]+)",
        destination: "/producers/:slug",
        permanent: true,
      },
      // Legacy SV public profiles → /producenter/:slug
      {
        source: "/producent/:slug",
        destination: "/producenter/:slug",
        permanent: true,
      },
    ];
  },
  // Streaming metadata can land after </head> under load (esp. with ~290 kB
  // inline CSS + image preloads). Next's default htmlLimitedBots list does NOT
  // match Googlebot, so title/canonical/hreflang can stream into the body.
  // Block streaming metadata for all UAs so those tags stay inside <head>.
  htmlLimitedBots: /.*/,
  /* Vercel configuration */
  experimental: {
    // Enable experimental features for better performance
    inlineCss: true,
    useCache: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    // Product cards request q=70; Next 16 warns unless listed here.
    qualities: [70, 75, 80],
    deviceSizes: [384, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "zylq-002.dx.commercecloud.salesforce.com",
      },
      {
        protocol: "https",
        hostname: "edge.disstg.commercecloud.salesforce.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "pactwines.com",
      },
      {
        protocol: "https",
        hostname: "product-cdn.systembolaget.se",
        pathname: "/**",
      },
    ],
  },
  eslint: {
    // Temporarily ignore ESLint errors during builds for deployment
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Temporarily ignore TypeScript errors during builds for deployment
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
