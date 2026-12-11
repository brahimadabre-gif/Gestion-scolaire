import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { ok, fail, handle, getClientIp, rateLimit, assertSameOrigin } from "@/lib/api-helpers";

// POST /api/downloads — compte un clic sur un bouton « Télécharger » de la page /telecharger (public).
// Enregistré dans le journal (action DOWNLOAD, details = PRODUIT:PLATEFORME:version:visiteur), sans nouvelle table.
// Aucune donnée personnelle : « visiteur » est une empreinte hachée qui change chaque jour (comme /api/visits).
export const DOWNLOAD_ACTION = "DOWNLOAD";
const schema = z.object({
  produit: z.enum(["GSPP", "CANTINE"]),
  plateforme: z.enum(["WINDOWS", "ANDROID"]),
  version: z.string().trim().max(20).regex(/^[0-9A-Za-z.\-]*$/).optional(),
});
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|curl|wget|python|node-fetch/i;

export async function POST(req: Request) {
  return handle(async () => {
    assertSameOrigin(req);
    const ua = req.headers.get("user-agent") ?? "";
    if (!ua || BOT.test(ua)) return ok({ counted: false });
    const ip = getClientIp(req);
    if (!rateLimit(`dl:${ip}`, 20, 10 * 60 * 1000).allowed) return fail("Trop de requêtes", 429);
    const body = schema.parse(await req.json().catch(() => ({})));
    const day = new Date().toISOString().slice(0, 10);
    const secret = process.env.JWT_SECRET ?? "gspp";
    const visitor = createHash("sha256").update(`${ip}|${ua}|${day}|${secret}`).digest("hex").slice(0, 16);
    await db.activityLog.create({
      data: { action: DOWNLOAD_ACTION, details: `${body.produit}:${body.plateforme}:${body.version ?? ""}:${visitor}`, ipAddress: null },
    });
    return ok({ counted: true });
  });
}
