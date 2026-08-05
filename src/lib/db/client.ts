import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function db(): Promise<D1Database> {
  const { env } = await getCloudflareContext({ async: true });
  if (!env.DB) {
    throw new Error("Das Cloudflare-D1-Binding DB ist nicht konfiguriert.");
  }
  return env.DB;
}
