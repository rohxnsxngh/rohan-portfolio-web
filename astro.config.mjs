import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel/serverless";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";
import rehypeMarkdownImageSizes, { remarkPublicMarkdownImages } from "./src/plugins/rehypeMarkdownImageSizes.mjs";
import rehypeLazyAutoplayVideos from "./src/plugins/rehypeLazyAutoplayVideos.mjs";

// https://astro.build/config
export default defineConfig({
  // Must be the domain the site is actually served from: `site` is what the
  // sitemap lists and what Astro.site resolves OG/Twitter image URLs against.
  // This previously pointed at rohansingh.io, which now 301s to an unrelated
  // site — so the sitemap advertised URLs on a domain this site does not own
  // and every social preview requested its image from there.
  site: "https://www.rohxnsxngh.com",
  integrations: [
    tailwind(),
    sitemap(),
  ],
  image: {
    // Use sharp for local image optimization
    service: {
      entrypoint: 'astro/assets/services/sharp',
    },
  },
  content: {
    collections: {
      blogs: "src/content/blogs",
    },
  },
  markdown: {
    // Prose images in .md files are served from public/ through the Vercel
    // optimizer with widths/sizes/quality set here, rather than copied into
    // _astro/ by astro:assets. See the plugin header.
    remarkPlugins: [remarkPublicMarkdownImages],
    rehypePlugins: [rehypeMarkdownImageSizes, rehypeLazyAutoplayVideos],
  },
  output: "server",
  adapter: vercel({
    webAnalytics: { enabled: true },
    imageService: true, // Uses Vercel's image optimization in production
    // Passing imagesConfig replaces the adapter's default wholesale, so
    // `sizes` must stay the exact list src/utils/imageSize.ts and
    // src/plugins/rehypeMarkdownImageSizes.mjs emit `w` candidates from (any
    // other width returns HTTP 400). Two changes from the default:
    // - formats: AVIF first. Browsers that send Accept: image/avif get it
    //   (typically 20-30% smaller than WebP for these photos); the rest still
    //   get WebP. Each format is its own transformation and cache entry, so
    //   an image requested by both AVIF and WebP browsers is transformed
    //   twice per width (the first AVIF request is also slower to encode).
    //   Drop AVIF here if the plan's transformation quota gets tight.
    // - minimumCacheTTL: the default is 60s, after which an optimised image
    //   is re-validated against its source. A week matches the policy
    //   scripts/vercel-cache-headers.mjs gives public/ assets. Because of
    //   it, replacing an image means giving it a new filename; a file
    //   swapped under the same name can stay stale for up to a week.
    imagesConfig: {
      sizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
      domains: [],
      formats: ["image/avif", "image/webp"],
      minimumCacheTTL: 604800,
    },
  }),
  vite: {
    resolve: {
      alias: {
        "@images": "/public/images",
        "@models": "/src/models",
        "three": "three",
      },
    },
    optimizeDeps: {
      include: ['three', 'gsap', 'lenis']
    },
    build: {
      commonjsOptions: {
        include: [/three/, /three\/examples\/jsm\/*/]
      },
      chunkSizeWarningLimit: 600,
    }
  },
});