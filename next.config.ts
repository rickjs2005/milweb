import type { NextConfig } from "next";
import SERVICES from "./src/data/services.json";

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
 * "yes", to the headquarters taking the address). Search engines still list them, so an old link or
 * a search result lands on the nearest part of the Light version, in its own language: the studio
 * and profile pages on "about", the contact page on "contact", the projects on "work" — and the
 * résumé, which was in English, on the English "about". Portuguese was at the root there too, under
 * its own words (`/estudio`, `/projetos`…) and the inner names the site also answered to (`/studio`,
 * `/work`…). The anchors are the Light version's own (`light.anchors` in each dictionary; a unit
 * test holds them together).
 */
const EARLIER_TO_LIGHT = [
  { from: ["/estudio", "/perfil", "/studio", "/profile"], to: "/light#sobre" },
  { from: ["/contato", "/contact"], to: "/light#contato" },
  { from: ["/projetos", "/work"], to: "/light#trabalhos" },
  { from: ["/services"], to: "/light" },
  { from: ["/cv"], to: "/en/light#about" },
  { from: ["/en/studio", "/en/profile"], to: "/en/light#about" },
  { from: ["/en/contact"], to: "/en/light#contact" },
  { from: ["/en/work"], to: "/en/light#work" },
  { from: ["/es/estudio", "/es/perfil"], to: "/es/light#sobre" },
  { from: ["/es/contacto"], to: "/es/light#contacto" },
  { from: ["/es/proyectos"], to: "/es/light#trabajos" },
];

/**
 * Each earlier project's own page goes to the Light version's work for now, and only for now (a
 * temporary redirect, so neither browsers nor search engines hold on to it): every project is to
 * have its page back at this same address.
 */
const EARLIER_PROJECTS = [
  { from: ["/projetos", "/work"], to: "/light#trabalhos" },
  { from: ["/en/work"], to: "/en/light#work" },
  { from: ["/es/proyectos"], to: "/es/light#trabajos" },
];

/**
 * The site's one address, which every page names as its own (the canonical, the sitemap), and the
 * other names the project also answers to: the www one and Vercel's own. Each of those served the
 * whole site as a copy (a search engine had listed www.milweb.com.br/light), so each hands the same
 * path and query on to the one address. The deployments' generated addresses are behind Vercel's
 * login, and the local servers answer to neither name.
 */
const SITE_ADDRESS = "https://milweb.com.br";
const OTHER_HOSTS = ["www.milweb.com.br", "milweb.vercel.app"];

/** The earlier site's pages with nothing like them here: the building's door, in Portuguese. */
const EARLIER_PAGES = ["diagnostico", "lab"];

/**
 * The pages under /en and /es that are this site's own, by the last part of their address: the
 * Light version, and the service pages back at the addresses the earlier site gave them.
 */
const OWN_PAGES = {
  en: ["light", ...SERVICES.map((service) => service.path.en)],
  es: ["light", ...SERVICES.map((service) => service.path.es)],
};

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
      // First of all: any other name of the site leads to its one address, with the same path.
      ...OTHER_HOSTS.map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${SITE_ADDRESS}/:path*`,
        permanent: true,
      })),
      // The earlier site's own page of services (its address in each language) is the Light version now.
      { source: "/servicos", destination: "/light", permanent: true },
      { source: "/en/services", destination: "/en/light", permanent: true },
      { source: "/es/servicios", destination: "/es/light", permanent: true },
      // A project's own page first (its list, below, would take it otherwise), then each page with its nearest part.
      ...EARLIER_PROJECTS.flatMap(({ from, to }) => from.map((page) => ({ source: `${page}/:project/:rest*`, destination: to, permanent: false }))),
      ...EARLIER_TO_LIGHT.flatMap(({ from, to }) => from.map((page) => ({ source: `${page}/:rest*`, destination: to, permanent: true }))),
      ...EARLIER_PAGES.map((page) => ({ source: `/${page}/:rest*`, destination: "/", permanent: true })),
      { source: "/pt/:rest*", destination: "/", permanent: true },
      // Every other page under /en and /es was the earlier site's: all but this site's own (the
      // Light version and the service pages, OWN_PAGES).
      { source: `/en/:rest((?!(?:${OWN_PAGES.en.join("|")})$).+)`, destination: "/en", permanent: true },
      { source: `/es/:rest((?!(?:${OWN_PAGES.es.join("|")})$).+)`, destination: "/es", permanent: true },
    ];
  },
};

export default nextConfig;
