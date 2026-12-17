import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Set BASE_PATH and NEXT_PUBLIC_BASE_PATH to the same value (for example /carter-lane) when hosting under a sub-path.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  trailingSlash: true,
  devIndicators: false,
  images: { unoptimized: true },
};

export default nextConfig;
