import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const BOARDS = new Set([...Array.from({ length: 10 }, (_, i) => "t" + (i + 1)), "total"]);
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export default async (req: Request) => {
  const store = getStore({ name: "scores", consistency: "strong" });

  if (req.method === "GET") {
    const board = new URL(req.url).searchParams.get("board") ?? "";
    if (!BOARDS.has(board)) return json({ error: "board" }, 400);
    const rows = (await store.get("board-" + board, { type: "json" })) ?? [];
    return json({ rows });
  }

  if (req.method === "POST") {
    let b: any;
    try { b = await req.json(); } catch { return json({ error: "json" }, 400); }
    const board = String(b?.board ?? "");
    if (!BOARDS.has(board)) return json({ error: "board" }, 400);
    const score = Math.floor(Number(b?.score));
    const max = board === "total" ? 500000 : 5000;
    if (!Number.isFinite(score) || score < 1 || score > max) return json({ error: "score" }, 400);
    const av = Math.floor(Number(b?.av));
    const name = String(b?.name ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 12) || "Anónimo";
    const entry = { name, av: av >= 0 && av <= 9 ? av : 0, score, ts: Date.now() };

    const key = "board-" + board;
    const rows: any[] = (await store.get(key, { type: "json" })) ?? [];
    rows.push(entry);
    rows.sort((x, y) => y.score - x.score || x.ts - y.ts);
    await store.setJSON(key, rows.slice(0, 10));
    return json({ ok: true, ts: entry.ts });
  }

  return json({ error: "method" }, 405);
};

export const config: Config = {
  path: "/api/scores",
  method: ["GET", "POST"],
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 60 },
};
