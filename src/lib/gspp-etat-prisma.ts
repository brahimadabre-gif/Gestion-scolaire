import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { DepotEtat, InfosGroupe } from "@/lib/gspp-etat";

// Dépôt de l'état de l'école dans Neon (tables GsppEtat, GsppEtatTete, GsppEtatJournal).
const champsInfos = {
  perimetre: true, total: true, tailleBrute: true, eleves: true, classes: true, versionLogiciel: true,
  auteur: true, createdAt: true, revision: true, deAppareilId: true,
} as const;

export const depotPrisma: DepotEtat = {
  async tete(ecoleId, perimetre) {
    const t = await db.gsppEtatTete.findUnique({ where: { ecoleId_perimetre: { ecoleId, perimetre } }, select: { revision: true, groupe: true, total: true } });
    return t || null;
  },
  async avancerTete(ecoleId, perimetre, depuis, nouvelle) {
    if (depuis === 0) {
      try {
        await db.gsppEtatTete.create({ data: { ecoleId, perimetre, ...nouvelle }, select: { revision: true } });
        return true;
      } catch (e) {
        // Un autre appareil a créé la tête en même temps : clé déjà prise.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
        throw e;
      }
    }
    // Mise à jour conditionnelle : atomique dans Postgres, une seule des deux demandes simultanées réussit.
    const r = await db.gsppEtatTete.updateMany({ where: { ecoleId, perimetre, revision: depuis }, data: nouvelle });
    return r.count === 1;
  },
  async infosGroupe(ecoleId, groupe) {
    const r = await db.gsppEtat.findFirst({ where: { ecoleId, groupe }, orderBy: { partie: "asc" }, select: champsInfos });
    return (r as InfosGroupe | null) || null;
  },
  morceauxRecus: (ecoleId, groupe) => db.gsppEtat.count({ where: { ecoleId, groupe } }),
  async ecrireMorceau(m) {
    const { ecoleId, groupe, partie, ...reste } = m;
    const donnees = { ...reste, taille: m.contenu.length, revision: 0 };
    await db.gsppEtat.upsert({
      where: { ecoleId_groupe_partie: { ecoleId, groupe, partie } },
      update: donnees,
      create: { ecoleId, groupe, partie, ...donnees },
      select: { id: true },
    });
  },
  async lireMorceau(ecoleId, groupe, partie) {
    const r = await db.gsppEtat.findUnique({ where: { ecoleId_groupe_partie: { ecoleId, groupe, partie } }, select: { contenu: true } });
    return r ? r.contenu : null;
  },
  async groupeDeRevision(ecoleId, perimetre, revision) {
    const r = await db.gsppEtat.findFirst({ where: { ecoleId, perimetre, revision }, select: { groupe: true } });
    return r ? r.groupe : null;
  },
  async marquerRevision(ecoleId, groupe, revision) {
    await db.gsppEtat.updateMany({ where: { ecoleId, groupe }, data: { revision } });
  },
  async supprimerGroupe(ecoleId, groupe) {
    await db.gsppEtat.deleteMany({ where: { ecoleId, groupe, revision: 0 } });
  },
  async purgerIncomplets(ecoleId, avant) {
    await db.gsppEtat.deleteMany({ where: { ecoleId, revision: 0, createdAt: { lt: avant } } });
  },
  async purgerRevisions(ecoleId, perimetre, revisions) {
    await db.gsppEtat.deleteMany({ where: { ecoleId, perimetre, revision: { in: revisions.filter((r) => r > 0) } } });
  },
  async historique(ecoleId, perimetre) {
    const r = await db.gsppEtat.findMany({
      where: { ecoleId, partie: 0, revision: { gt: 0 }, ...(perimetre ? { perimetre } : {}) },
      orderBy: { revision: "desc" }, take: 200, select: champsInfos,
    });
    return r as InfosGroupe[];
  },
  async journal(e) {
    await db.gsppEtatJournal.create({ data: { ...e, revision: e.revision ?? null, taille: e.taille ?? null }, select: { id: true } });
  },
  compterJournal: (appareilId, action, depuis) => db.gsppEtatJournal.count({ where: { appareilId, action, createdAt: { gte: depuis } } }),
  async purgerJournal(ecoleId, avant) {
    await db.gsppEtatJournal.deleteMany({ where: { ecoleId, createdAt: { lt: avant } } });
  },
};
