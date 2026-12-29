/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Otherwise a stray lockfile in a parent folder makes Next treat that folder as the project.
  turbopack: { root: import.meta.dirname },
  // Not needed here, and it keeps the image optimizer closed.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default nextConfig;
