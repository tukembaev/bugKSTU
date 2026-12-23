import type { IncomingMessage } from "node:http";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

function relaxDevCookies(proxyRes: IncomingMessage, req: IncomingMessage) {
  const raw = proxyRes.headers["set-cookie"];
  if (!raw?.length) return;
  const browserIsHttps = Boolean(
    (req.socket as { encrypted?: boolean }).encrypted
  );
  proxyRes.headers["set-cookie"] = raw.map((cookie) => {
    let next = cookie
      .replace(/;\s*Domain=[^;]*/gi, "")
      .replace(/;\s*Partitioned/gi, "")
      .replace(/;\s*Path=[^;]*/i, "; Path=/");
    if (!/;\s*Path=/i.test(next)) next += "; Path=/";
    if (!browserIsHttps) {
      next = next
        .replace(/;\s*Secure/gi, "")
        .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
    }
    return next;
  });
}

const bugsProxy: ProxyOptions = {
  target: process.env.BUGS_API_PROXY || "http://localhost:8000",
  changeOrigin: true,
  configure: (proxy) => {
    proxy.on("proxyRes", relaxDevCookies);
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      "/bugs": bugsProxy,
    },
  },
});
