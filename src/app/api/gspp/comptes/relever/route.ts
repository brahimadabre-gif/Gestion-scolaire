import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { appareilDepuisJeton } from "@/lib/gspp-comptes";
import { LOT_MAX, filtreBoite } from "@/lib/gspp-envois";

// POST /api/gspp/comptes/relever — synchronisation par Internet (13/12/2026).
// En-tête x-gspp-jeton. Corps : { acquitter?: [id], deja?: [id] }
// - acquitter : morceaux bien reçus et enregistrés par le logiciel → effacés du site ;
// - deja : morceaux déjà en main (paquet pas encore complet) → pas renvoyés.
// Réponse : { envois: [{ id, groupe, partie, total, classe, auteur, creeLe, contenu }], reste }.
const PAGE = 200;

const corpsSchema = z.object({
  acquitter: z.array(z.string().min(1).max(60)).max(4_000).optional(),
  deja: z.array(z.string().min(1).max(60)).max(4_000).optional(),
  // Taille de lot voulue (téléphone sur connexion lente : plus petit). Par défaut LOT_MAX.
  max: z.number().int().min(500_000).max(LOT_MAX).optional(),
});

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const rl = rateLimit(`gsppreleve:${getClientIp(req)}`, 2_000, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de requêtes. Réessayez plus tard.", 429);

    const appareil = await appareilDepuisJeton(req);
    if (!appareil) return fail("Appareil non reconnu : reconnectez-vous avec votre compte.", 401, { jetonInvalide: true });
    const moi = appareil.compte;
    if (moi.supprimeLe || !moi.active) return fail("Compte désactivé par la direction.", 403);

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const filtre = filtreBoite(moi);
    // Seuls les envois que ce compte a le droit de recevoir peuvent être effacés par lui.
    if (corps.acquitter?.length) await db.gsppEnvoi.deleteMany({ where: { ...filtre, id: { in: corps.acquitter } } });
    await db.gsppEnvoi.deleteMany({ where: { expireLe: { lt: new Date() } } }).catch(() => {});

    const where = corps.deja?.length ? { ...filtre, NOT: { id: { in: corps.deja } } } : filtre;
    const liste = await db.gsppEnvoi.findMany({
      where, orderBy: [{ createdAt: "asc" }, { partie: "asc" }], take: PAGE,
      select: { id: true, taille: true },
    });
    const choisis: string[] = [];
    let total = 0;
    for (const e of liste) {
      if (choisis.length && total + e.taille > (corps.max ?? LOT_MAX)) break;
      choisis.push(e.id); total += e.taille;
    }
    const envois = choisis.length ? await db.gsppEnvoi.findMany({
      where: { id: { in: choisis } }, orderBy: [{ createdAt: "asc" }, { partie: "asc" }],
      select: { id: true, groupe: true, partie: true, total: true, classe: true, auteur: true, createdAt: true, contenu: true },
    }) : [];
    return ok({
      envois: envois.map(e => ({ id: e.id, groupe: e.groupe, partie: e.partie, total: e.total, classe: e.classe, auteur: e.auteur, creeLe: e.createdAt, contenu: e.contenu })),
      // Plus de 200 morceaux en attente, ou lot plein : il en reste à relever.
      reste: liste.length > choisis.length || liste.length === PAGE,
    });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
