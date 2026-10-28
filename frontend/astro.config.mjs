import { defineConfig } from "astro/config";
import { loadEnv } from "vite";
import { productionOrigin } from "./src/lib/site.mjs";

const env = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
const site = productionOrigin(env.PUBLIC_SITE_URL);
const target = env.API_PROXY_TARGET;
if (target && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(target)) {
  throw new Error(
    "API_PROXY_TARGET must be a loopback HTTP origin with an explicit port",
  );
}
export default defineConfig({
  output: "static",
  site,
  trailingSlash: "always",
  server: { allowedHosts: ["terminal.local"] },
  devToolbar: { enabled: false },
  vite: {
    server: {
      proxy: target
        ? { "/api/v1": { target, changeOrigin: false } }
        : undefined,
    },
  },
});
