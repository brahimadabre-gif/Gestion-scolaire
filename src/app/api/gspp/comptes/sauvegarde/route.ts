import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { appareilDepuisJeton, estAdmin } from "@/lib/gspp-comptes";
import { BASE64, MORCEAU_MAX } from "@/lib/gspp-envois";

// POST /api/gspp/comptes/sauvegarde — sauvegarde complète de l'école en ligne (15/12/2026).
// En-tête x-gspp-jeton. Réservé à la direction de l'école (primaryAdmin / directeur).
// Les photos des élèves ne sont PAS envoyées (retirées par le logiciel avant l'envoi).
// Actions :
// - deposer     : { groupe, partie, total, contenu, infos } — un morceau de la sauvegarde ;
//                 renvoyer un morceau déjà reçu le remplace (reprise sûre après une coupure).
// - lister      : les sauvegardes complètes de l'école, de la plus récente à la plus ancienne ;
// - telecharger : { groupe, partie } — un morceau d'une sauvegarde complète.
// Les GARDER sauvegardes complètes les plus récentes sont conservées, les autres effacées.
const PARTIES_MAX = 200; // morceaux par sauvegarde : aucune limite pratique pour une école sans photos
const GARDER = 3;
const INCOMPLETE_HEURES = 24;
const groupeRe = /^[A-Za-z0-9_-]{8,40}$/;

const deposerSchema = z.object({
  action: z.literal("deposer"),
  groupe: z.string().regex(groupeRe),
  partie: z.number().int().min(0).max(PARTIES_MAX - 1),
  total: z.number().int().min(1).max(PARTIES_MAX),
  contenu: z.string().min(4).max(MORCEAU_MAX),
  auteur: z.string().trim().max(120).optional(),
  infos: z.object({
    tailleBrute: z.number().int().min(0).max(2_000_000_000),
    eleves: z.number().int().min(0).max(1_000_000),
    classes: z.number().int().min(0).max(10_000),
    version: z.string().trim().max(30).optional(),
  }),
});
const listerSchema = z.object({ action: z.literal("lister") });
const telechargerSchema = z.object({
  action: z.literal("telecharger"),
  groupe: z.string().regex(groupeRe),
  partie: z.number().int().min(0).max(PARTIES_MAX - 1),
});
const corpsSchema = z.discriminatedUnion("action", [deposerSchema, listerSchema, telechargerSchema]);

// Sauvegardes COMPLÈTES (tous les morceaux reçus) d'une école, plus récente d'abord.
async function sauvegardesCompletes(ecoleId: string) {
  const groupes = await db.gsppSauvegarde.groupBy({
    by: ["groupe", "total"],
    where: { ecoleId },
    _count: { _all: true },
    _sum: { taille: true },
    _max: { createdAt: true },
    _min: { createdAt: true },
  });
  return groupes
    .filter(g => g._count._all === g.total)
    .map(g => ({ groupe: g.groupe, total: g.total, taille: g._sum.taille || 0, termineLe: g._max.createdAt, commenceLe: g._min.createdAt }))
    .sort((a, b) => (b.termineLe?.getTime() || 0) - (a.termineLe?.getTime() || 0));
}

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const rl = rateLimit(`gsppsauv:${getClientIp(req)}`, 600, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de demandes. Réessayez plus tard.", 429);

    const appareil = await appareilDepuisJeton(req);
    if (!appareil) return fail("Appareil non reconnu : reconnectez-vous avec votre compte.", 401, { jetonInvalide: true });
    const moi = appareil.compte;
    if (moi.supprimeLe || !moi.active) return fail("Compte désactivé par la direction.", 403);
    if (!estAdmin(moi.role)) return fail("Seule la direction peut sauvegarder ou récupérer les données de l'école.", 403);

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const ecoleId = moi.ecoleId;

    if (corps.action === "lister") {
      const completes = await sauvegardesCompletes(ecoleId);
      const tetes = completes.length
        ? await db.gsppSauvegarde.findMany({
          where: { ecoleId, partie: 0, groupe: { in: completes.map(c => c.groupe) } },
          select: { groupe: true, tailleBrute: true, eleves: true, classes: true, version: true, auteur: true },
        })
        : [];
      const parGroupe = new Map(tetes.map(t => [t.groupe, t]));
      return ok({
        sauvegardes: completes.map(c => {
          const t = parGroupe.get(c.groupe);
          return {
            groupe: c.groupe, total: c.total, taille: c.taille, date: c.termineLe,
            tailleBrute: t?.tailleBrute ?? 0, eleves: t?.eleves ?? 0, classes: t?.classes ?? 0, version: t?.version ?? null, auteur: t?.auteur ?? "",
          };
        }),
        garder: GARDER,
      });
    }

    if (corps.action === "telecharger") {
      const completes = await sauvegardesCompletes(ecoleId);
      const s = completes.find(c => c.groupe === corps.groupe);
      if (!s) return fail("Sauvegarde introuvable ou incomplète.", 404);
      if (corps.partie >= s.total) return fail("Morceau hors de la sauvegarde.", 400);
      const m = await db.gsppSauvegarde.findUnique({
        where: { ecoleId_groupe_partie: { ecoleId, groupe: corps.groupe, partie: corps.partie } },
        select: { contenu: true, partie: true, total: true },
      });
      if (!m) return fail("Morceau introuvable.", 404);
      return ok(m);
    }

    // ===== deposer =====
    if (corps.partie >= corps.total) return fail("Morceau hors de la sauvegarde.", 400);
    if (!BASE64.test(corps.contenu)) return fail("Sauvegarde illisible.", 400);
    // Un groupe appartient à son expéditeur : impossible d'écrire dans la sauvegarde d'un autre.
    const autre = await db.gsppSauvegarde.findFirst({ where: { ecoleId, groupe: corps.groupe, NOT: { deCompteId: moi.id } }, select: { id: true } });
    if (autre) return fail("Groupe déjà utilisé.", 409);

    if (corps.partie === 0) {
      // Un envoi resté incomplet (coupure) depuis plus d'un jour est retiré.
      const vieux = new Date(Date.now() - INCOMPLETE_HEURES * 3600e3);
      const enCours = await db.gsppSauvegarde.groupBy({
        by: ["groupe", "total"], where: { ecoleId, NOT: { groupe: corps.groupe } }, _count: { _all: true }, _max: { createdAt: true },
      });
      const abandonnes = enCours.filter(g => g._count._all < g.total && (g._max.createdAt?.getTime() || 0) < vieux.getTime()).map(g => g.groupe);
      if (abandonnes.length) await db.gsppSauvegarde.deleteMany({ where: { ecoleId, groupe: { in: abandonnes } } });
    }

    const auteur = (corps.auteur || moi.displayName || moi.username).slice(0, 120);
    const donnees = {
      total: corps.total, contenu: corps.contenu, taille: corps.contenu.length,
      tailleBrute: corps.infos.tailleBrute, eleves: corps.infos.eleves, classes: corps.infos.classes,
      version: corps.infos.version || null, deCompteId: moi.id, auteur,
    };
    await db.gsppSauvegarde.upsert({
      where: { ecoleId_groupe_partie: { ecoleId, groupe: corps.groupe, partie: corps.partie } },
      update: donnees,
      create: { ecoleId, groupe: corps.groupe, partie: corps.partie, ...donnees },
      select: { id: true },
    });

    const recus = await db.gsppSauvegarde.count({ where: { ecoleId, groupe: corps.groupe } });
    const complete = recus === corps.total;
    if (complete) {
      // Garder seulement les sauvegardes complètes les plus récentes.
      const completes = await sauvegardesCompletes(ecoleId);
      const enTrop = completes.slice(GARDER).map(c => c.groupe);
      if (enTrop.length) await db.gsppSauvegarde.deleteMany({ where: { ecoleId, groupe: { in: enTrop } } });
    }
    return ok({ partie: corps.partie, recus, complete });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
