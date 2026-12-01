import { getStore } from "@netlify/blobs";
const G = ["gk", "def", "mid", "att"];
const J = (d, s = 200) => Response.json(d, { status: s });
export default async (req) => {
  const store = getStore({ name: "cards", consistency: "strong" });
  const parts = new URL(req.url).pathname.replace(/^\/api\/cards\/?/, "").split("/").filter(Boolean);
  const idx = async () => (await store.get("index", { type: "json" })) || [];
  if (req.method === "GET") {
    if (!parts.length) return J(await idx());
    if (parts[1] === "img") {
      const r = await store.getWithMetadata("img-" + parts[0], { type: "arrayBuffer" });
      if (!r) return new Response("not found", { status: 404 });
      return new Response(r.data, { headers: { "content-type": r.metadata?.type || "image/webp", "cache-control": "public, max-age=31536000, immutable" } });
    }
    return new Response("not found", { status: 404 });
  }
  if (!process.env.ADMIN_PASSWORD) return J({ error: "Ustaw zmienną ADMIN_PASSWORD w Netlify." }, 500);
  if (req.headers.get("x-admin-password") !== process.env.ADMIN_PASSWORD) return J({ error: "Złe hasło." }, 401);
  if (req.method === "POST" && parts[0] === "auth") return J({ ok: true });
  if (req.method === "POST") {
    const fd = await req.formData(), f = fd.get("file");
    if (!f || !f.size || f.size > 4e6 || !String(f.type).startsWith("image/")) return J({ error: "Zły plik." }, 400);
    const id = crypto.randomUUID().slice(0, 8);
    await store.set("img-" + id, await f.arrayBuffer(), { metadata: { type: f.type } });
    const g = fd.get("group");
    const c = { id, name: String(fd.get("name") || "").slice(0, 80), group: G.includes(g) ? g : "att", ovr: Number(fd.get("ovr")) || 0 };
    const i = await idx(); i.push(c); await store.setJSON("index", i);
    return J(c);
  }
  if (req.method === "PATCH" && parts[0]) {
    const b = await req.json(), i = await idx(), c = i.find((x) => x.id === parts[0]);
    if (!c) return J({ error: "Brak karty." }, 404);
    if (typeof b.name === "string") c.name = b.name.slice(0, 80);
    if (G.includes(b.group)) c.group = b.group;
    if (b.ovr !== undefined) c.ovr = Number(b.ovr) || 0;
    await store.setJSON("index", i);
    return J(c);
  }
  if (req.method === "DELETE" && parts[0]) {
    await store.setJSON("index", (await idx()).filter((x) => x.id !== parts[0]));
    await store.delete("img-" + parts[0]);
    return J({ ok: true });
  }
  return J({ error: "bad request" }, 400);
};
export const config = { path: ["/api/cards", "/api/cards/*"] };
