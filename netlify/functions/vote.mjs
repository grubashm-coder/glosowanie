import { getStore } from "@netlify/blobs";
const SLOT = /^(ST|M|D|GK)\d$/;
export default async (req) => {
  const store = getStore("votes");
  if (req.method === "POST") {
    const v = await req.json().catch(() => null);
    const ok = v && typeof v === "object" && Object.keys(v).length <= 11 &&
      Object.entries(v).every(([k, x]) => SLOT.test(k) && typeof x === "string" && x.length <= 40);
    if (!ok) return new Response("bad vote", { status: 400 });
    await store.setJSON(crypto.randomUUID(), v);
    return Response.json({ ok: true });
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
  return Response.json({ total: blobs.length, tally });
};
export const config = { path: "/api/vote" };
