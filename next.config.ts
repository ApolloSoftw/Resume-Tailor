import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["playwright", "pdfjs-dist", "@napi-rs/canvas"],
};

export default nextConfig;
