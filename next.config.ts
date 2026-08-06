import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const e2ePersistPath = process.env.E2E_PERSIST_PATH;
initOpenNextCloudflareForDev(e2ePersistPath ? {
  persist: { path: e2ePersistPath },
  remoteBindings: false,
} : undefined);

const nextConfig: NextConfig = {
  typedRoutes: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "11mb",
    },
  },
};

export default nextConfig;
