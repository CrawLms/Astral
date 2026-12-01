import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // .env dosyaları Vercel çalışma zamanında okunmayabilir; build sırasında koda gömülür (repo private).
  env: {
    ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY ?? "",
    OPENAI_COMPAT_API_KEY: process.env.OPENAI_COMPAT_API_KEY ?? "",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
