import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, logAction, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { verifierEmpreinte } from "@/lib/gspp-comptes";
import { estIdentifiantDev, signatureDisponible, signerTicket } from "@/lib/gspp-dev-temporaire";

// POST /api/gspp/comptes/dev-temporaire — appelé par le logiciel (PC / Android).
//  { action: "connexion", username, password, appareil } → { ticket, expireLe }
//  { action: "etat", username, appareil }                → { valide, expireLe }  (révocation)
const corpsSchema = z.object({
  action: z.enum(["connexion", "etat"]).default("connexion"),
  username: z.string().trim().min(1).max(20),
  password: z.string().max(60).nullish(),
  appareil: z.string().trim().min(8).max(80),
});
const REFUS = "Compte développeur temporaire invalide ou expiré.";

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const ip = getClientIp(req);
    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const username = corps.username.toUpperCase();
    if (!estIdentifiantDev(username)) return fail(REFUS, 401);
    const rl = rateLimit(`gsppdev:${corps.action}:${ip}`, corps.action === "etat" ? 120 : 10, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de tentatives. Réessayez dans quelques minutes.", 429);

    const c = await db.gsppDevTemporaire.findUnique({ where: { username } });
    const maintenant = Date.now();
    const valide = !!c && !c.revoqueLe && c.expireLe.getTime() > maintenant && (!c.appareil || c.appareil === corps.appareil);

    if (corps.action === "etat") return ok({ valide, expireLe: c && valide ? c.expireLe : null });

    if (!c || !valide || !corps.password || !(await verifierEmpreinte(corps.password, c.passwordHash))) {
      if (c && c.appareil && c.appareil !== corps.appareil) await logAction("DEV_TEMP_AUTRE_APPAREIL", null, username, ip);
      return fail(REFUS, 401);
    }
    if (!signatureDisponible()) return fail("Service momentanément indisponible.", 503);
    if (!c.appareil) await db.gsppDevTemporaire.update({ where: { id: c.id }, data: { appareil: corps.appareil, utiliseLe: new Date() } });
    const ticket = await signerTicket({ u: username, exp: c.expireLe.getTime(), dev: corps.appareil, iat: maintenant });
    await logAction("DEV_TEMP_CONNEXION", null, `${username}:${client}`, ip);
    return ok({ ticket, expireLe: c.expireLe });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
