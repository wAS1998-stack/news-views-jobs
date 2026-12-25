// The app's job and update pages (/app/v1/j/<id>.json, /app/v1/u/<id>.json) are served from 64 bundle files each
// (/app/v1/jd/<n>.json, /app/v1/ud/<n>.json) instead of one file per record: Cloudflare Pages deploys at most 20,000
// files, and the per-record files had taken 5,474 of them, which forced the build to drop old job pages (24 Dec 2026).
// The same hash is in build.js (appShard). The app sees the same addresses and the same JSON.
export const SHARDS = 64;
export function shardOf(id) {
  let h = 5381;
  for (const c of String(id)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h % SHARDS;
}
export async function fromShard(context, kind) {
  const raw = String((context.params && context.params.id) || "");
  const id = raw.replace(/\.json$/i, "");
  const notFound = () => new Response('{"error":"not found"}', { status: 404, headers: { "content-type": "application/json", "cache-control": "public, max-age=300", "x-robots-tag": "noindex" } });
  if (!/^[a-z0-9-]{1,160}$/.test(id)) return notFound();
  const url = new URL(`/app/v1/${kind}d/${shardOf(id)}.json`, context.request.url);
  const res = await context.env.ASSETS.fetch(url.toString());
  if (!res.ok) return notFound();
  const all = await res.json();
  if (!all || !Object.prototype.hasOwnProperty.call(all, id)) return notFound();
  return new Response(JSON.stringify(all[id]), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", "x-robots-tag": "noindex", "access-control-allow-origin": "*" } });
}
