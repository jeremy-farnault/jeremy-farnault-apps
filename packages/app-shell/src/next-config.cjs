// Plain CommonJS, so next.config.ts can load it without compiling it.
const path = require("node:path");
const withSerwistInit = require("@serwist/next").default;

/** Unique per build: the commit (when Vercel gives it) and the build's start. */
const BUILD_REVISION = `${process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? "local"}-${Date.now().toString(36)}`;

/** Workspace packages every app may import as TypeScript source. */
const WORKSPACE_PACKAGES = ["@jf/app-shell", "@jf/ui", "@jf/auth", "@jf/db", "@jf/changelog"];

/**
 * Every app's next.config: the workspace packages transpiled, the `ws` optional natives
 * kept out of the bundle, images from the app's S3 folder, and the Serwist service worker
 * (the shared one unless the app has its own).
 *
 * @param {import("next").NextConfig} config the app's own settings, merged in
 * `precachePages` adds prerendered pages to the worker's precache (Noter's offline shell: `/`),
 * under a revision that changes with every build, so a deploy always replaces them.
 *
 * @param {import("next").NextConfig} config the app's own settings, merged in
 * @param {{ transpile?: string[]; imagesFolder?: string; serviceWorker?: boolean | string; precachePages?: string[] }} options
 */
function withJfNext(
  config = {},
  { transpile = [], imagesFolder, serviceWorker = true, precachePages = [] } = {}
) {
  /** @type {import("next").NextConfig} */
  const nextConfig = {
    ...config,
    transpilePackages: [...WORKSPACE_PACKAGES, ...transpile],
    webpack: (webpackConfig, context) => {
      webpackConfig.externals.push({
        bufferutil: "commonjs bufferutil",
        "utf-8-validate": "commonjs utf-8-validate",
      });
      return config.webpack ? config.webpack(webpackConfig, context) : webpackConfig;
    },
  };
  if (imagesFolder) {
    nextConfig.images = {
      ...config.images,
      remotePatterns: [
        ...(config.images?.remotePatterns ?? []),
        {
          protocol: "https",
          hostname: `${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com`,
          pathname: `/${imagesFolder}/**`,
        },
      ],
    };
  }
  if (!serviceWorker) return nextConfig;
  const withSerwist = withSerwistInit({
    swSrc: typeof serviceWorker === "string" ? serviceWorker : path.join(__dirname, "sw.ts"),
    swDest: "public/sw.js",
    disable: process.env.NODE_ENV === "development",
    ...(precachePages.length
      ? {
          additionalPrecacheEntries: precachePages.map((url) => ({
            url,
            revision: BUILD_REVISION,
          })),
        }
      : {}),
  });
  return withSerwist(nextConfig);
}

module.exports = { withJfNext };
