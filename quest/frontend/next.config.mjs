export default {
  outputFileTracingRoot: process.cwd(),
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return ["/api", "/media"].map((prefix) => ({
      source: prefix + "/:path*",
      destination:
        (process.env.API_URL || "http://127.0.0.1:8000") +
        prefix +
        "/:path*" +
        (prefix === "/api" ? "/" : ""),
    }));
  },
};
