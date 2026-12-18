import type { NextConfig } from "next";

/*
 * The content security policy, for now only reported (the browser says what it would have
 * blocked and blocks nothing): the scene compiles WebAssembly from inside a script — the
 * physics engine, the mesh decoder — and builds pictures from blobs, and a policy that
 * forgot one of those would leave a black screen. The end-to-end suite walks the building
 * against the production server and fails on any report; once that has held, the header
 * loses its "-Report-Only". Only sent in production: the dev server evaluates code.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * The pages of the earlier site at milweb.com.br, which this building replaced on 4 Dec 2026 (Rick:
 * "yes", to the headquarters taking the address). What they said — services, cases, contact, the
 * lab — is inside the building now, so an old link or a search result lands at its door, in its
 * own language, instead of on a 404. Portuguese was at the root there too; English and Spanish
 * had the same prefixes, so `/en` and `/es` themselves stay what they are.
 */
const EARLIER_PAGES = [
  "catalogo-whatsapp",
  "contact",
  "criacao-de-sites",
  "diagnostico",
  "lab",
  "landing-pages",
  "loja-virtual",
  "profile",
  "services",
  "sistemas-sob-medida",
  "studio",
  "work",
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // One root layout per language and none above them: the 404 is a page of its own
    // (src/app/global-not-found.tsx).
    globalNotFound: true,
  },
  // The dev badge sits on top of the experience's own corner interface.
  devIndicators: false,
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
        // Every page: nothing may frame it, nothing sniffs a type, no referrer beyond the origin,
        // and no device feature is asked for.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Content-Security-Policy-Report-Only", value: CONTENT_SECURITY_POLICY }]
            : []),
        ],
      },
      {
        // What the floors show is copied from the light site with stable names: a day in the
        // browser, and a check with the server after that.
        source: "/portfolio/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        // 3D assets are requested with ?v=<content hash> (see the generated manifest), so a
        // given URL never changes content and can be cached for good.
        source: "/models/:path*",
        has: [{ type: "query", key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The planet's maps follow the same rule (see the manifest tools/earth writes).
        source: "/textures/:path*",
        has: [{ type: "query", key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  async redirects() {
    return [
      ...EARLIER_PAGES.map((page) => ({ source: `/${page}/:rest*`, destination: "/", permanent: true })),
      { source: "/pt/:rest*", destination: "/", permanent: true },
      // Every other page under /en and /es was the earlier site's: all but the Light version
      // (lib/experience-mode), which is this site's own.
      { source: "/en/:rest((?!light$).+)", destination: "/en", permanent: true },
      { source: "/es/:rest((?!light$).+)", destination: "/es", permanent: true },
    ];
  },
};

export default nextConfig;
