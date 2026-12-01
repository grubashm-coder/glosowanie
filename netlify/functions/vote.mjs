import { getStore } from "@netlify/blobs";
const SLOT = /^(ST|M|D|GK)\d$/;
const hash = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("fc27|" + s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
export default async (req, context) => {
  const store = getStore("votes");
  const voters = getStore({ name: "voters", consistency: "strong" });
  // jedna osoba = jeden głos: ciasteczko + hash adresu IP (wyłączysz IP zmienną VOTE_BY_IP=off)
  const ipKey = context?.ip && process.env.VOTE_BY_IP !== "off" ? "ip-" + (await hash(context.ip)) : null;
  const cookie = /(?:^|;\s*)voted=1/.test(req.headers.get("cookie") || "");
  const already = async () => cookie || (ipKey ? (await voters.get(ipKey)) !== null : false);
  if (req.method === "POST") {
    if (await already()) return Response.json({ error: "already" }, { status: 409 });
    const v = await req.json().catch(() => null);
    const ok = v && typeof v === "object" && Object.keys(v).length <= 11 &&
      Object.entries(v).every(([k, x]) => SLOT.test(k) && typeof x === "string" && x.length <= 40);
    if (!ok) return new Response("bad vote", { status: 400 });
    await store.setJSON(crypto.randomUUID(), v);
    if (ipKey) await voters.set(ipKey, "1");
    return Response.json({ ok: true }, { headers: { "set-cookie": "voted=1; Max-Age=31536000; Path=/; SameSite=Lax; Secure; HttpOnly" } });
  }
  const { blobs } = await store.list();
  const tally = {};
  for (const b of blobs) {
    const v = await store.get(b.key, { type: "json" });
    for (const [slot, id] of Object.entries(v || {})) {
      const g = slot.replace(/\d+$/, "");
      ((tally[g] ??= {})[id] ??= 0);
      tally[g][id]++;
    }
  }
  return Response.json({ total: blobs.length, tally, voted: await already() });
};
export const config = { path: "/api/vote" };
