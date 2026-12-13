import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { appareilDepuisJeton, estAdmin } from "@/lib/gspp-comptes";
import { ATTENTE_MAX_ENSEIGNANT, BASE64, DUREE_JOURS, MORCEAU_MAX, PARTIES_MAX, memeClasse } from "@/lib/gspp-envois";

// POST /api/gspp/comptes/deposer — synchronisation par Internet (13/12/2026).
// En-tête x-gspp-jeton. Corps : { classe, groupe, partie, total, contenu (morceau base64), auteur? }.
// Un paquet = un « groupe » de morceaux numérotés 0..total-1. Renvoyer un morceau déjà reçu
// le remplace simplement (reprise sûre après une coupure).
// - enseignant : dépose les données de SA classe pour la direction ;
// - direction : dépose pour une classe les données destinées à l'enseignant ; au premier
//   morceau, les anciens dépôts de cette classe pas encore relevés sont retirés.
const corpsSchema = z.object({
  classe: z.string().trim().min(1).max(60),
  groupe: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/),
  partie: z.number().int().min(0).max(PARTIES_MAX - 1),
  total: z.number().int().min(1).max(PARTIES_MAX),
  contenu: z.string().min(4).max(MORCEAU_MAX),
  auteur: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const rl = rateLimit(`gsppdepot:${getClientIp(req)}`, 2_000, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop d'envois. Réessayez plus tard.", 429);

    const appareil = await appareilDepuisJeton(req);
    if (!appareil) return fail("Appareil non reconnu : reconnectez-vous avec votre compte.", 401, { jetonInvalide: true });
    const moi = appareil.compte;
    if (moi.supprimeLe || !moi.active) return fail("Compte désactivé par la direction.", 403);

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    if (corps.partie >= corps.total) return fail("Morceau hors du paquet.", 400);
    if (!BASE64.test(corps.contenu)) return fail("Paquet illisible.", 400);
    const admin = estAdmin(moi.role);
    const auteur = (corps.auteur || moi.displayName || moi.username).slice(0, 120);
    const expireLe = new Date(Date.now() + DUREE_JOURS * 86400e3);
    let classe = corps.classe, sens = "versEnseignant";

    if (!admin) {
      if (!memeClasse(corps.classe, moi.assignedClass)) return fail("Vous ne pouvez envoyer que les données de votre classe.", 403);
      classe = (moi.assignedClass || corps.classe).trim(); sens = "versDirection";
    }
    // Un groupe appartient à son expéditeur : impossible d'écrire dans le paquet d'un autre.
    const autre = await db.gsppEnvoi.findFirst({ where: { ecoleId: moi.ecoleId, groupe: corps.groupe, NOT: { deCompteId: moi.id } }, select: { id: true } });
    if (autre) return fail("Groupe déjà utilisé.", 409);

    if (corps.partie === 0) {
      // Direction : seul le dépôt le plus récent d'une classe compte. Enseignant : un envoi
      // resté incomplet (coupure) est remplacé par le nouveau, qui le contient.
      const anciens = await db.gsppEnvoi.groupBy({
        by: ["groupe", "total"], where: { ecoleId: moi.ecoleId, sens, classe, deCompteId: admin ? undefined : moi.id, NOT: { groupe: corps.groupe } }, _count: { _all: true },
      });
      const aRetirer = anciens.filter(g => admin || g._count._all < g.total).map(g => g.groupe);
      if (aRetirer.length) await db.gsppEnvoi.deleteMany({ where: { ecoleId: moi.ecoleId, sens, classe, groupe: { in: aRetirer } } });
    }
    if (!admin) {
      const enAttente = await db.gsppEnvoi.count({ where: { ecoleId: moi.ecoleId, sens, deCompteId: moi.id } });
      if (enAttente >= ATTENTE_MAX_ENSEIGNANT) return fail("La direction n'a pas encore reçu vos derniers envois. Réessayez quand elle les aura relevés.", 429);
    }

    const donnees = { sens, classe, deCompteId: moi.id, auteur, total: corps.total, contenu: corps.contenu, taille: corps.contenu.length, expireLe };
    const envoi = await db.gsppEnvoi.upsert({
      where: { ecoleId_groupe_partie: { ecoleId: moi.ecoleId, groupe: corps.groupe, partie: corps.partie } },
      update: donnees,
      create: { ecoleId: moi.ecoleId, groupe: corps.groupe, partie: corps.partie, ...donnees },
      select: { id: true },
    });
    return ok({ id: envoi.id, partie: corps.partie });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
