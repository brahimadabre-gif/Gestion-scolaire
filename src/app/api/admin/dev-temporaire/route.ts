import { z } from "zod";
import { db } from "@/lib/db";
import { fail, handle, logAction, ok } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/auth";
import { empreinteLogiciel } from "@/lib/gspp-comptes";
import { DUREE_MAX, DUREE_MIN, nouveauMotDePasse, nouvelIdentifiant, signatureDisponible } from "@/lib/gspp-dev-temporaire";

// GET  /api/admin/dev-temporaire — comptes développeur temporaires (30 derniers).
// POST /api/admin/dev-temporaire { minutes, note? } — crée un compte ; le mot de passe n'est renvoyé QU'UNE fois.
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin(req);
    const liste = await db.gsppDevTemporaire.findMany({
      orderBy: { createdAt: "desc" }, take: 30,
      select: { id: true, username: true, expireLe: true, appareil: true, utiliseLe: true, revoqueLe: true, note: true, createdAt: true },
    });
    return ok({ comptes: liste.map((c) => ({ ...c, appareil: c.appareil ? c.appareil.slice(0, 8) : null })), signature: signatureDisponible() });
  });
}

const corpsSchema = z.object({ minutes: z.number().int().min(DUREE_MIN).max(DUREE_MAX), note: z.string().trim().max(120).nullish() });

export async function POST(req: Request) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    if (!signatureDisponible()) return fail("La clé de signature (GSPP_DEV_CLE_PRIVEE) n'est pas encore installée sur le site.", 503);
    const { minutes, note } = corpsSchema.parse(await req.json().catch(() => ({})));
    const motDePasse = nouveauMotDePasse();
    const passwordHash = await empreinteLogiciel(motDePasse);
    const expireLe = new Date(Date.now() + minutes * 60_000);
    let username = nouvelIdentifiant();
    for (let i = 0; i < 5 && (await db.gsppDevTemporaire.findUnique({ where: { username } })); i++) username = nouvelIdentifiant();
    const c = await db.gsppDevTemporaire.create({ data: { username, passwordHash, expireLe, note: note || null, creePar: admin.id } });
    await logAction("DEV_TEMP_CREE", admin.id, `${username} (${minutes} min)`);
    return ok({ id: c.id, username, motDePasse, expireLe }, 201);
  });
}
